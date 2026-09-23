-- Migration 015: Update notification trigger to fire on approval, not on insert
-- The old trigger fired every time a post was inserted (even before moderation).
-- This replaces it with a trigger that fires when status transitions to 'approved'.

-- Drop the old INSERT trigger
DROP TRIGGER IF EXISTS trigger_notify_users_on_post ON public.posts;

-- Drop the old function
DROP FUNCTION IF EXISTS public.notify_users_on_post();

-- Create updated function that fires only when status changes TO 'approved'
CREATE OR REPLACE FUNCTION public.notify_users_on_approve()
RETURNS TRIGGER AS $$
DECLARE
  edge_function_url text := 'https://stlzikdboqpnolxibsnq.supabase.co/functions/v1/notify-users';
  anon_key text := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN0bHppa2Rib3Fwbm9seGlic25xIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTAxNTExMTcsImV4cCI6MjEwNTcyNzExN30.CQikcTwuHB2zmikRnaL7WD0pcFieLOopADKtyzwcRbg';
  payload jsonb;
BEGIN
  -- Only fire when status transitions to 'approved'
  IF NEW.status = 'approved' AND (OLD.status IS DISTINCT FROM 'approved') THEN
    payload := json_build_object(
      'type',   'UPDATE',
      'table',  'posts',
      'record', row_to_json(NEW),
      'old_record', row_to_json(OLD)
    );

    PERFORM net.http_post(
      url     := edge_function_url,
      headers := jsonb_build_object(
        'Content-Type',  'application/json',
        'Authorization', 'Bearer ' || anon_key
      ),
      body := payload
    );
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Attach the new trigger (UPDATE only)
DROP TRIGGER IF EXISTS trigger_notify_users_on_approve ON public.posts;

CREATE TRIGGER trigger_notify_users_on_approve
AFTER UPDATE ON public.posts
FOR EACH ROW
EXECUTE FUNCTION public.notify_users_on_approve();
