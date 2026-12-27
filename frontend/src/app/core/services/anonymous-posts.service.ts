import { Injectable } from '@angular/core';
import { Post, PostType } from '../models/types';

const STORAGE_KEY = 'csed_anon_posts';

/**
 * AnonymousPostsService — manages anonymous posts that are cached locally
 * in localStorage. Anonymous posts are never linked to a user server-side.
 * This allows us to show them only on the device that submitted them.
 *
 * Posts are removed from the local cache once they appear in server results
 * (i.e. they have been approved and are now publicly visible).
 */
@Injectable({ providedIn: 'root' })
export class AnonymousPostsService {

  /**
   * Save an anonymous post to localStorage immediately after submission.
   * The post data is everything needed to render a PostCard.
   */
  save(post: Post): void {
    const stored = this.loadAll();
    // Avoid duplicates
    const filtered = stored.filter(p => p.id !== post.id);
    filtered.unshift(post);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
    } catch {
      // localStorage unavailable (private browsing, quota exceeded) — silent fail
    }
  }

  /**
   * Load all locally-cached anonymous posts, merging with the given server
   * posts. Any cached post whose ID already appears in serverPosts (approved)
   * is automatically evicted from the cache.
   */
  merge(serverPosts: Post[]): Post[] {
    const cached = this.loadAll();
    if (cached.length === 0) return serverPosts;

    const serverIds = new Set(serverPosts.map(p => p.id));

    // Keep only cached posts that aren't already visible from server
    const localOnly = cached.filter(p => !serverIds.has(p.id));

    // Evict approved posts from the cache
    const evicted = cached.filter(p => serverIds.has(p.id));
    if (evicted.length > 0) {
      this.evict(evicted.map(p => p.id));
    }

    // Local anonymous posts go first (most recently submitted), then server posts
    return [...localOnly, ...serverPosts];
  }

  /** Evict a specific post by user action (e.g. dismissed). */
  evict(ids: string[]): void {
    const stored = this.loadAll().filter(p => !ids.includes(p.id));
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    } catch { /* silent */ }
  }

  /** Return the IDs of all locally-cached anonymous posts. */
  getCachedIds(): string[] {
    return this.loadAll().map(p => p.id);
  }

  /**
   * Update the status of locally-cached posts from server-fetched statuses.
   * All status changes (pending → rejected, pending → approved) are reflected
   * locally. Anonymous posts are NEVER evicted here because their submitter_id
   * is NULL — they'll never appear in the server query so we must keep them in
   * the local cache and update the badge instead.
   */
  updateStatuses(updates: { id: string; status: string }[]): void {
    const stored = this.loadAll();

    const refreshed = stored.map(post => {
      const update = updates.find(u => u.id === post.id);
      if (!update) return post;
      return { ...post, status: update.status as Post['status'] };
    });

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(refreshed));
    } catch { /* silent */ }
  }

  private loadAll(): Post[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Post[]) : [];
    } catch {
      return [];
    }
  }
}
