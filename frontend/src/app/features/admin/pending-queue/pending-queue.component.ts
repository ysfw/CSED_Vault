import { Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { PostsService } from '../../../core/services/posts.service';
import { ToastService } from '../../../core/services/toast.service';
import { Post } from '../../../core/models/types';
import { PostCardComponent } from '../../../shared/components/post-card/post-card.component';

/**
 * PendingQueueComponent — shows pending posts for mod review.
 * Moderators can approve or reject (delete) posts.
 */
@Component({
  selector: 'app-pending-queue',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PostCardComponent],
  templateUrl: './pending-queue.component.html',
  styleUrl: './pending-queue.component.css',
})
export class PendingQueueComponent implements OnInit {
  posts: Post[] = [];
  loading = true;

  constructor(
    private readonly postsService: PostsService,
    private readonly toast: ToastService,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  async ngOnInit(): Promise<void> {
    await this.loadPending();
  }

  async handleReject(post: Post): Promise<void> {
    if (!confirm('Reject and permanently delete this post? Cannot be undone.')) return;
    try {
      await this.postsService.rejectPost(post.id);
      this.posts = this.posts.filter(p => p.id !== post.id);
      this.cdr.markForCheck();
      this.toast.success('Post rejected.');
    } catch {
      this.toast.error('Reject failed.');
    }
  }

  async handleApprove(post: Post): Promise<void> {
    try {
      await this.postsService.approvePost(post.id);
      this.posts = this.posts.filter(p => p.id !== post.id);
      this.cdr.markForCheck();
      this.toast.success('Post approved.');
    } catch {
      this.toast.error('Approval failed.');
    }
  }

  /** No-op handler — vote/flag actions are disabled in the flagged queue */
  noop(): void {}

  private async loadPending(): Promise<void> {
    try {
      this.posts = await this.postsService.getPendingPosts();
    } catch (err) {
      console.error('[PendingQueue] load error:', err);
      this.toast.error('Failed to load pending posts.');
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }
}
