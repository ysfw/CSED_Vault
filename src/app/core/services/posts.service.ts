import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';
import { AnonymousPostsService } from './anonymous-posts.service';
import { Post, SubmitPostPayload, VoteValue, LeaderboardEntry } from '../models/types';

/**
 * PostsService — CRUD for posts, voting, flagging, and moderation.
 * All permission enforcement lives in Supabase RLS; this service
 * only calls the API and surfaces errors.
 */
@Injectable({ providedIn: 'root' })
export class PostsService {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly auth: AuthService,
    private readonly anonPosts: AnonymousPostsService,
  ) {}

  /** Fetch all visible posts for a subject (with optional unit filter). */
  async getPostsBySubject(subjectId: string, unitId?: string | 'general'): Promise<Post[]> {
    let query = this.supabase.client
      .from('posts')
      .select('*, unit:units(id, title, order_index)')
      .eq('subject_id', subjectId)
      .eq('status', 'approved')
      .order('created_at', { ascending: false });

    if (unitId === 'general') {
      query = query.is('unit_id', null);
    } else if (unitId) {
      query = query.eq('unit_id', unitId);
    }

    const { data, error } = await query;
    if (error) throw new Error(`[PostsService] getPostsBySubject: ${error.message}`);

    const posts = (data ?? []) as Post[];
    const enrichedWithVotes = await this.enrichWithUserVotes(posts);
    return this.enrichWithProfiles(enrichedWithVotes);
  }

  /** Fetch pending posts for the moderation queue. */
  async getPendingPosts(): Promise<Post[]> {
    const { data, error } = await this.supabase.client
      .from('posts')
      .select('*, unit:units(id, title, order_index)')
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (error) throw new Error(`[PostsService] getPendingPosts: ${error.message}`);
    
    const posts = (data ?? []) as Post[];
    return this.enrichWithProfiles(posts);
  }

  /** Submit a new post. Anonymity is enforced here: if anonymous is true,
   *  submitter_id is omitted entirely — not stored anywhere.
   *  Returns the post ID (pre-generated client-side) so the caller can cache
   *  anonymous posts locally without needing a SELECT after insert. */
  async submitPost(payload: SubmitPostPayload): Promise<string> {
    const user = this.auth.currentUser;
    if (!user) throw new Error('[PostsService] User must be authenticated to submit a post.');

    // Pre-generate the UUID client-side so we know the ID without a follow-up SELECT.
    const id = crypto.randomUUID();

    const record: Record<string, unknown> = {
      id,
      subject_id:  payload.subject_id,
      unit_id:     payload.unit_id,
      type:        payload.type,
      title:       payload.title,
      blurb:       payload.blurb,
      status:      'pending',
      // anonymous = true → submitter_id is never set (not even internally)
      submitter_id: payload.anonymous ? null : user.id,
    };

    if (payload.type === 'resource') {
      record['url']        = payload.url;
      record['link_title'] = payload.link_title ?? null;
    }

    const { error } = await this.supabase.client
      .from('posts')
      .insert(record);

    if (error) throw new Error(`[PostsService] submitPost: ${error.message}`);
    return id;
  }

  /**
   * Cast or retract a vote on a post.
   * - If user already voted with the same value → retract (delete).
   * - If user voted with a different value → replace (upsert).
   * - Otherwise → insert.
   */
  async vote(postId: string, value: VoteValue): Promise<void> {
    const user = this.auth.currentUser;
    if (!user) throw new Error('[PostsService] Must be authenticated to vote.');

    // Check existing vote
    const { data: existing } = await this.supabase.client
      .from('votes')
      .select('id, value')
      .eq('post_id', postId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (existing) {
      if (existing.value === value) {
        // Same vote → retract
        const { error } = await this.supabase.client
          .from('votes')
          .delete()
          .eq('id', existing.id);
        if (error) throw new Error(`[PostsService] vote retract: ${error.message}`);
        return;
      }
      // Different vote → update
      const { error } = await this.supabase.client
        .from('votes')
        .update({ value })
        .eq('id', existing.id);
      if (error) throw new Error(`[PostsService] vote update: ${error.message}`);
      return;
    }

    // New vote → insert
    const { error } = await this.supabase.client
      .from('votes')
      .insert({ post_id: postId, user_id: user.id, value });
    if (error) throw new Error(`[PostsService] vote insert: ${error.message}`);
  }



  /**
   * Permanently delete a post (moderator/admin only — enforced by RLS).
   * No soft-delete; deletion is permanent as per spec.
   */
  async deletePost(postId: string): Promise<void> {
    const { error } = await this.supabase.client
      .from('posts')
      .delete()
      .eq('id', postId);

    if (error) throw new Error(`[PostsService] deletePost: ${error.message}`);
  }

  /**
   * Reject a post from the pending queue (moderator/admin only).
   */
  async rejectPost(postId: string): Promise<void> {
    const { error } = await this.supabase.client
      .from('posts')
      .update({ status: 'rejected' })
      .eq('id', postId);

    if (error) throw new Error(`[PostsService] rejectPost: ${error.message}`);
  }

  /**
   * Fetch posts authored by the currently logged-in user.
   * Also merges any locally-cached anonymous posts (stored client-side only).
   */
  async getMyPosts(): Promise<Post[]> {
    const user = this.auth.currentUser;
    if (!user) return [];

    const { data, error } = await this.supabase.client
      .from('posts')
      .select(`
        *,
        subject:subjects ( id, name, code ),
        unit:units ( id, title, order_index )
      `)
      .eq('submitter_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[PostsService] getMyPosts error:', error.message);
      return [];
    }
    
    const serverPosts = (data ?? []) as Post[];
    const enriched = await this.enrichWithProfiles(serverPosts);

    // Sync the status of locally-cached anonymous posts via the DB function.
    const cachedIds = this.anonPosts.getCachedIds();
    let statusMap = new Map<string, string>();

    if (cachedIds.length > 0) {
      const { data: statuses } = await this.supabase.client
        .rpc('get_post_statuses', { post_ids: cachedIds });

      if (statuses && statuses.length > 0) {
        const updates = statuses as { id: string; status: string }[];

        // Build a quick lookup map to apply statuses in-memory.
        updates.forEach(u => statusMap.set(u.id, u.status));

        // Persist updated statuses to localStorage so badges survive page reloads.
        this.anonPosts.updateStatuses(updates);

        // Evict approved anonymous posts from local cache — they are now public
        // and visible to all users. Keeping them in cache would show a stale
        // "Pending" badge instead of reflecting their real approved state.
        const approvedIds = updates
          .filter(u => u.status === 'approved')
          .map(u => u.id);
        if (approvedIds.length > 0) {
          this.anonPosts.evict(approvedIds);
        }
      }
    }

    // Merge with locally-cached anonymous posts (excluding approved ones, which
    // were just evicted above). Apply fresh statuses in-memory so the UI
    // reflects the latest state without another localStorage read.
    const merged = this.anonPosts.merge(enriched);
    return merged.map(post => {
      const freshStatus = statusMap.get(post.id);
      return freshStatus ? { ...post, status: freshStatus as Post['status'] } : post;
    });
  }


  /**
   * Approve a post from the pending queue (moderator/admin only).
   */
  async approvePost(postId: string): Promise<void> {
    const { error } = await this.supabase.client
      .from('posts')
      .update({ status: 'approved' })
      .eq('id', postId);

    if (error) throw new Error(`[PostsService] approvePost: ${error.message}`);
  }

  /** Fetch leaderboard entries (top contributors). */
  async getLeaderboard(limit = 20): Promise<LeaderboardEntry[]> {
    const { data, error } = await this.supabase.client
      .from('leaderboard')
      .select('submitter_id, post_count')
      .limit(limit);

    if (error) throw new Error(`[PostsService] getLeaderboard: ${error.message}`);
    return (data ?? []) as LeaderboardEntry[];
  }

  /** Fetch post counts grouped by subject for the home screen cards. */
  async getPostCountsBySubject(): Promise<Record<string, number>> {
    const { data, error } = await this.supabase.client
      .from('posts')
      .select('subject_id')
      .eq('status', 'approved');

    if (error) throw new Error(`[PostsService] getPostCountsBySubject: ${error.message}`);

    const counts: Record<string, number> = {};
    (data ?? []).forEach(row => {
      counts[row.subject_id] = (counts[row.subject_id] ?? 0) + 1;
    });
    return counts;
  }

  /**
   * Enrich a list of posts with the current user's vote values.
   * A single bulk query fetches all votes for these posts.
   */
  private async enrichWithUserVotes(posts: Post[]): Promise<Post[]> {
    const user = this.auth.currentUser;
    if (!user || posts.length === 0) return posts;

    const postIds = posts.map(p => p.id);

    const { data: votes } = await this.supabase.client
      .from('votes')
      .select('post_id, value')
      .eq('user_id', user.id)
      .in('post_id', postIds);

    const voteMap = new Map<string, VoteValue>();
    (votes ?? []).forEach(v => voteMap.set(v.post_id, v.value as VoteValue));

    return posts.map(post => ({
      ...post,
      user_vote:    voteMap.get(post.id) ?? null,
    }));
  }

  /** Fetch profiles for non-anonymous submitters to show real names / avatars. */
  private async enrichWithProfiles(posts: Post[]): Promise<Post[]> {
    if (posts.length === 0) return posts;

    // Filter out anonymous posts
    const submitterIds = Array.from(new Set(posts.map(p => p.submitter_id).filter(Boolean))) as string[];
    if (submitterIds.length === 0) return posts;

    let profiles: any[] | null = null;
    try {
      const { data } = await this.supabase.client
        .from('leaderboard_profiles')
        .select('user_id, full_name, avatar_url')
        .in('user_id', submitterIds);
      profiles = data as any[] | null;
    } catch {
      // Ignore
    }

    const profileMap = new Map<string, any>();
    if (profiles) {
      profiles.forEach((p: any) => profileMap.set(p.user_id, p));
    }

    return posts.map(post => {
      if (!post.submitter_id) return post;
      const profile = profileMap.get(post.submitter_id);
      return {
        ...post,
        submitter_email: profile?.email ?? null,
        submitter_full_name: profile?.full_name ?? null,
        submitter_avatar_url: profile?.avatar_url ?? null,
      };
    });
  }
}
