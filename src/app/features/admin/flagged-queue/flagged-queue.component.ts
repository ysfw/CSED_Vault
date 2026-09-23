import { Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { PostsService } from '../../../core/services/posts.service';
import { ToastService } from '../../../core/services/toast.service';
import { Post } from '../../../core/models/types';
import { PostCardComponent } from '../../../shared/post-card/post-card.component';

/**
 * FlaggedQueueComponent — shows hidden (auto-flagged) posts for mod review.
 * Moderators can permanently delete or restore (unhide) posts.
 */
@Component({
  selector: 'app-flagged-queue',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PostCardComponent],
  templateUrl: './flagged-queue.component.html',
  styleUrl: './flagged-queue.component.css',
})
export class FlaggedQueueComponent implements OnInit {
  posts: Post[] = [];
  loading = true;

  constructor(
    private readonly postsService: PostsService,
    private readonly toast: ToastService,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  async ngOnInit(): Promise<void> {
    await this.loadFlagged();
  }

  async handleDelete(post: Post): Promise<void> {
    if (!confirm('Permanently delete this post? Cannot be undone.')) return;
    try {
      await this.postsService.deletePost(post.id);
      this.posts = this.posts.filter(p => p.id !== post.id);
      this.cdr.markForCheck();
      this.toast.success('Post deleted.');
    } catch {
      this.toast.error('Delete failed.');
    }
  }

  async handleUnhide(post: Post): Promise<void> {
    try {
      await this.postsService.unhidePost(post.id);
      this.posts = this.posts.filter(p => p.id !== post.id);
      this.cdr.markForCheck();
      this.toast.success('Post restored.');
    } catch {
      this.toast.error('Restore failed.');
    }
  }

  /** No-op handler — vote/flag actions are disabled in the flagged queue */
  noop(): void {}

  private async loadFlagged(): Promise<void> {
    try {
      this.posts = await this.postsService.getFlaggedPosts();
    } catch (err) {
      console.error('[FlaggedQueue] load error:', err);
      this.toast.error('Failed to load flagged posts.');
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }
}
