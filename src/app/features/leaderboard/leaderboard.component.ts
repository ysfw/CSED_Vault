import { Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { PostsService } from '../../core/services/posts.service';
import { SupabaseService } from '../../core/services/supabase.service';
import { LeaderboardEntry } from '../../core/models/types';

/**
 * LeaderboardComponent — top contributors by identified post count.
 * Anonymous posts are excluded by design (no submitter_id stored).
 */
@Component({
  selector: 'app-leaderboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './leaderboard.component.html',
  styleUrl: './leaderboard.component.css',
})
export class LeaderboardComponent implements OnInit {
  entries: LeaderboardEntry[] = [];
  loading = true;

  constructor(
    private readonly postsService: PostsService,
    private readonly supabase: SupabaseService,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  async ngOnInit(): Promise<void> {
    try {
      const raw = await this.postsService.getLeaderboard(20);
      // Enrich with email data from auth.users via a separate call
      this.entries = await this.enrichEntries(raw);
    } catch (err) {
      console.error('[LeaderboardComponent] Failed to load:', err);
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  getDisplayName(entry: LeaderboardEntry): string {
    if (entry.email) {
      return entry.email.split('@')[0];
    }
    return entry.display_name ?? `User ${entry.submitter_id.slice(0, 6)}`;
  }

  getInitial(entry: LeaderboardEntry): string {
    return this.getDisplayName(entry).charAt(0).toUpperCase();
  }

  /**
   * Enrich leaderboard entries with display names from Supabase profiles.
   * Uses the submitter_id to look up email from auth.users metadata.
   * Falls back gracefully if the data isn't available.
   */
  private async enrichEntries(raw: LeaderboardEntry[]): Promise<LeaderboardEntry[]> {
    if (raw.length === 0) return raw;

    const ids = raw.map(e => e.submitter_id);

    // Fetch from profiles view if available; falls back gracefully if the view doesn't exist
    let profiles: Array<{ user_id: string; email: string }> | null = null;
    try {
      const result = await this.supabase.client
        .from('leaderboard_profiles')
        .select('user_id, email')
        .in('user_id', ids);
      profiles = result.data as typeof profiles;
    } catch {
      // View may not exist — degrade gracefully, show user IDs
    }

    const emailMap = new Map<string, string>();
    (profiles ?? [] as Array<{ user_id: string; email: string }>).forEach(p => emailMap.set(p.user_id, p.email));

    return raw.map(e => ({
      ...e,
      email: emailMap.get(e.submitter_id),
    }));
  }
}
