import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { AuthService } from './auth.service';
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
  ) {}

  /** Fetch all visible posts for a subject (with optional unit filter). */
  async getPostsBySubject(subjectId: string, unitId?: string | 'general'): Promise<Post[]> {
    let query = this.supabase.client
      .from('posts')
      .select('*, unit:units(id, title, order_index)')
      .eq('subject_id', subjectId)
      .eq('hidden', false)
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

  /** Fetch flagged (hidden) posts for the moderation queue. */
  async getFlaggedPosts(): Promise<Post[]> {
    const { data, error } = await this.supabase.client
      .from('posts')
      .select('*, unit:units(id, title, order_index)')
      .eq('hidden', true)
      .order('flag_count', { ascending: false });

    if (error) throw new Error(`[PostsService] getFlaggedPosts: ${error.message}`);
    
    const posts = (data ?? []) as Post[];
    return this.enrichWithProfiles(posts);
  }

  /** Submit a new post. Anonymity is enforced here: if anonymous is true,
   *  submitter_id is omitted entirely — not stored anywhere. */
  async submitPost(payload: SubmitPostPayload): Promise<Post> {
    const user = this.auth.currentUser;
    if (!user) throw new Error('[PostsService] User must be authenticated to submit a post.');

    const record: Record<string, unknown> = {
      subject_id:  payload.subject_id,
      unit_id:     payload.unit_id,
      type:        payload.type,
      title:       payload.title,
      blurb:       payload.blurb,
      // anonymous = true → submitter_id is never set (not even internally)
      submitter_id: payload.anonymous ? null : user.id,
    };

    if (payload.type === 'resource') {
      record['url']        = payload.url;
      record['link_title'] = payload.link_title ?? null;
    }

    const { data, error } = await this.supabase.client
      .from('posts')
      .insert(record)
      .select()
      .single();

    if (error) throw new Error(`[PostsService] submitPost: ${error.message}`);
    return data as Post;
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
   * Flag a post. Idempotent — duplicate flags are ignored (unique constraint).
   * The DB trigger auto-hides the post at 5 flags.
   */
  async flagPost(postId: string): Promise<void> {
    const user = this.auth.currentUser;
    if (!user) throw new Error('[PostsService] Must be authenticated to flag.');

    const { error } = await this.supabase.client
      .from('flags')
      .insert({ post_id: postId, user_id: user.id });

    // Ignore unique-constraint violation (user already flagged this post)
    if (error && !error.message.includes('unique')) {
      throw new Error(`[PostsService] flagPost: ${error.message}`);
    }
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
   * Unhide a post from the flagged queue (moderator/admin only).
   * Use this to restore a post that was incorrectly auto-hidden.
   */
  async unhidePost(postId: string): Promise<void> {
    const { error } = await this.supabase.client
      .from('posts')
      .update({ hidden: false, flag_count: 0 })
      .eq('id', postId);

    if (error) throw new Error(`[PostsService] unhidePost: ${error.message}`);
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
      .eq('hidden', false);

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

    const { data: flags } = await this.supabase.client
      .from('flags')
      .select('post_id')
      .eq('user_id', user.id)
      .in('post_id', postIds);

    const voteMap = new Map<string, VoteValue>();
    (votes ?? []).forEach(v => voteMap.set(v.post_id, v.value as VoteValue));

    const flagSet = new Set<string>();
    (flags ?? []).forEach(f => flagSet.add(f.post_id));

    return posts.map(post => ({
      ...post,
      user_vote:    voteMap.get(post.id) ?? null,
      user_flagged: flagSet.has(post.id),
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
        .select('user_id, email, full_name, avatar_url')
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
