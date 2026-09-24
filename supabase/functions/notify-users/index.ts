import { serve } from "https://deno.land/std@0.177.0/http/server.ts"
import { createClient } from "npm:@supabase/supabase-js@2"
import webPush from "npm:web-push@3.6.4"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    // Service role key bypasses RLS to read all subscriptions and preferences
    const supabase = createClient(supabaseUrl!, supabaseServiceKey!)

    const payload = await req.json()

    // Only handle UPDATE events where status just became 'approved'.
    // The trigger in migration 015 already enforces this, but we double-check here
    // for safety in case the function is ever called manually or by other webhooks.
    if (
      payload.type !== 'UPDATE' ||
      payload.table !== 'posts' ||
      payload.record?.status !== 'approved' ||
      payload.old_record?.status === 'approved'
    ) {
      return new Response('Not an approval update — skipping', { headers: corsHeaders, status: 200 })
    }

    const post = payload.record
    const subjectId = post.subject_id

    // 1. Fetch the subject to determine its section and build the label later
    const { data: subj } = await supabase
      .from('subjects')
      .select('code, name, section')
      .eq('id', subjectId)
      .single()

    // 2. Get target users based on subject section and mapping
    let userIds: string[] = []
    
    if (subj?.section === 'general') {
      // General subjects are strictly opt-in via general_subject_ids array
      const { data: prefData } = await supabase
        .from('user_preferences')
        .select('user_id')
        .contains('general_subject_ids', [subjectId])
      userIds = (prefData ?? []).map(r => r.user_id)
    } else {
      // Academic subjects: check year_groups mapping
      const { data: ygData } = await supabase
        .from('subject_year_groups')
        .select('year_group_id')
        .eq('subject_id', subjectId)
        
      const yearGroupIds = (ygData ?? []).map(r => r.year_group_id)

      if (yearGroupIds.length > 0) {
        const { data: prefData } = await supabase
          .from('user_preferences')
          .select('user_id')
          .in('year_group_id', yearGroupIds)
        userIds = (prefData ?? []).map(r => r.user_id)
      } else {
        // Fallback for unmapped academic subjects (broadcast)
        const { data: allSubs } = await supabase
          .from('push_subscriptions')
          .select('user_id')
        userIds = (allSubs ?? []).map(r => r.user_id)
      }
    }

    // 3. Exclude no one — authors receive approval notifications as confirmation
    //    that their submission was accepted. In a multi-user scenario this is
    //    also useful to validate the notification pipeline.
    const targetUserIds = userIds

    if (targetUserIds.length === 0) {
      return new Response('No users to notify', { headers: corsHeaders, status: 200 })
    }

    const { data: subsData, error: subsErr } = await supabase
      .from('push_subscriptions')
      .select('*')
      .in('user_id', targetUserIds)

    if (subsErr || !subsData || subsData.length === 0) {
      return new Response('No push subscriptions found', { headers: corsHeaders, status: 200 })
    }

    // 4. Setup Web Push VAPID
    const vapidSubject = Deno.env.get('VAPID_SUBJECT') || 'mailto:admin@csedvault.com'
    const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY')
    const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY')

    if (!vapidPublicKey || !vapidPrivateKey) {
      throw new Error('Missing VAPID keys in environment')
    }

    webPush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey)

    // 5. Build the notification payload
    const subjectLabel = subj ? (subj.code ? `${subj.code} – ${subj.name}` : subj.name) : 'A subject'
    const resourceType = post.type === 'advice' ? 'New advice' : 'New resource'
    // Deep-link directly to the subject page — clicked notification opens /subjects/<id>
    const targetUrl = `/subjects/${subjectId}`

    const notificationPayload = JSON.stringify({
      notification: {
        title: `${resourceType} approved in ${subjectLabel}`,
        body: post.title
          ? `"${post.title}" is now live. Check it out!`
          : 'A new post is now live. Check it out!',
        icon: '/assets/logo.png',
        // Angular Service Worker reads data.onActionClick.default to handle
        // notification clicks. 'navigateLastFocusedOrOpen' focuses an existing
        // tab at the URL or opens a new one if none is open.
        data: {
          onActionClick: {
            default: {
              operation: 'navigateLastFocusedOrOpen',
              url: targetUrl,
            }
          }
        }
      }
    })

    // 6. Send pushes in parallel — clean up expired/invalid subscriptions
    const sendPromises = subsData.map(sub => {
      const pushSubscription = {
        endpoint: sub.endpoint,
        keys: {
          p256dh: sub.p256dh,
          auth: sub.auth
        }
      }
      return webPush.sendNotification(pushSubscription, notificationPayload).catch(async err => {
        // 410 Gone / 404 Not Found means the subscription is no longer valid
        if (err.statusCode === 410 || err.statusCode === 404) {
          await supabase.from('push_subscriptions').delete().eq('id', sub.id)
        }
      })
    })

    await Promise.all(sendPromises)

    return new Response(JSON.stringify({ success: true, notified: subsData.length }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200
    })

  } catch (error) {
    console.error('Error in notify-users function:', error)
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500
    })
  }
})
