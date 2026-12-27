import {
  Component,
  OnInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PostsService } from '../../core/services/posts.service';
import { PostCardComponent } from '../../shared/components/post-card/post-card.component';
import { SupabaseService } from '../../core/services/supabase.service';
import { Post } from '../../core/models/types';

@Component({
  selector: 'app-my-posts',
  standalone: true,
  imports: [CommonModule, RouterModule, PostCardComponent],
  templateUrl: './my-posts.component.html',
  styleUrl: './my-posts.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyPostsComponent implements OnInit {
  posts: Post[] = [];
  loading = true;
  error: string | null = null;

  constructor(
    private readonly postsService: PostsService,
    private readonly supabase: SupabaseService,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  async ngOnInit(): Promise<void> {
    // Wait for the Supabase session to be established before fetching.
    // The getSession() call ensures the BehaviorSubject is populated.
    await this.supabase.client.auth.getSession();
    await this.loadMyPosts();
  }

  async loadMyPosts(): Promise<void> {
    this.loading = true;
    this.error = null;
    this.cdr.detectChanges();
    try {
      this.posts = await this.postsService.getMyPosts();
      console.log('[MyPostsComponent] Loaded posts:', this.posts.length);
    } catch (err) {
      console.error('[MyPostsComponent] Error loading posts:', err);
      this.error = 'Failed to load posts. Please try again.';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  handlePostDeleted(postId: string): void {
    this.posts = this.posts.filter((p) => p.id !== postId);
    this.cdr.detectChanges();
  }
}
