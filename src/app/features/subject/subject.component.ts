import { Component, Input, OnInit, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SubjectsService } from '../../core/services/subjects.service';
import { PostsService } from '../../core/services/posts.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { Subject, Unit, Post, VoteValue } from '../../core/models/types';
import { PostCardComponent } from '../../shared/post-card/post-card.component';

type ViewMode = 'by-unit' | 'all-posts';
type SortOrder = 'newest' | 'top';
type FilterType = 'all' | 'resource' | 'advice';

/**
 * SubjectComponent — displays all posts for a subject.
 * Two views: "By Unit" (grouped) and "All Posts" (flat feed with filters).
 */
@Component({
  selector: 'app-subject',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, PostCardComponent],
  templateUrl: './subject.component.html',
  styleUrl: './subject.component.css',
})
export class SubjectComponent implements OnInit {
  @Input() id!: string;  // route param via withComponentInputBinding

  subject: Subject | null = null;
  units: Unit[] = [];
  allPosts: Post[] = [];
  loading = true;

  viewMode: ViewMode = 'by-unit';
  sortOrder: SortOrder = 'newest';
  filterType: FilterType = 'all';

  readonly filterOptions: Array<{ value: FilterType; label: string }> = [
    { value: 'all', label: 'All' },
    { value: 'resource', label: 'Resources' },
    { value: 'advice', label: 'Advice' },
  ];

  constructor(
    private readonly subjectsService: SubjectsService,
    private readonly postsService: PostsService,
    readonly auth: AuthService,
    private readonly toast: ToastService,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.loadData();
  }

  get generalPosts(): Post[] {
    return this.allPosts.filter(p => p.unit_id === null);
  }

  get filteredSortedPosts(): Post[] {
    let posts = [...this.allPosts];

    if (this.filterType !== 'all') {
      posts = posts.filter(p => p.type === this.filterType);
    }

    if (this.sortOrder === 'top') {
      posts.sort((a, b) => (b.upvotes - b.downvotes) - (a.upvotes - a.downvotes));
    } else {
      posts.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }

    return posts;
  }

  getPostsForUnit(unitId: string): Post[] {
    return this.allPosts.filter(p => p.unit_id === unitId);
  }

  setViewMode(mode: ViewMode): void {
    this.viewMode = mode;
    this.cdr.markForCheck();
  }

  setFilter(type: FilterType): void {
    this.filterType = type;
    this.cdr.markForCheck();
  }

  setSort(order: SortOrder): void {
    this.sortOrder = order;
    this.cdr.markForCheck();
  }

  async handleVote(post: Post, value: VoteValue): Promise<void> {
    if (!this.auth.currentUser) {
      this.toast.info('Sign in to vote on posts.');
      return;
    }
    try {
      await this.postsService.vote(post.id, value);
      // Optimistic update
      const prev = post.user_vote;
      if (prev === value) {
        post.user_vote = null;
        if (value === 1) post.upvotes--;
        else post.downvotes--;
      } else {
        if (prev === 1) post.upvotes--;
        else if (prev === -1) post.downvotes--;
        post.user_vote = value;
        if (value === 1) post.upvotes++;
        else post.downvotes++;
      }
      this.cdr.markForCheck();
    } catch (err) {
      console.error('[SubjectComponent] Vote failed:', err);
      this.toast.error('Vote failed. Please try again.');
    }
  }

  async handleFlag(post: Post): Promise<void> {
    if (!this.auth.currentUser) {
      this.toast.info('Sign in to flag posts.');
      return;
    }
    try {
      await this.postsService.flagPost(post.id);
      post.user_flagged = true;
      post.flag_count++;
      this.cdr.markForCheck();
      this.toast.success('Post flagged for review.');
    } catch (err) {
      console.error('[SubjectComponent] Flag failed:', err);
      this.toast.error('Could not flag the post. Please try again.');
    }
  }

  async handleDelete(post: Post): Promise<void> {
    if (!confirm('Permanently delete this post? This cannot be undone.')) return;
    try {
      await this.postsService.deletePost(post.id);
      this.allPosts = this.allPosts.filter(p => p.id !== post.id);
      this.cdr.markForCheck();
      this.toast.success('Post deleted.');
    } catch (err) {
      console.error('[SubjectComponent] Delete failed:', err);
      this.toast.error('Delete failed. Please try again.');
    }
  }

  private async loadData(): Promise<void> {
    try {
      const [subject, units, posts] = await Promise.all([
        this.subjectsService.getSubject(this.id),
        this.subjectsService.getUnits(this.id),
        this.postsService.getPostsBySubject(this.id),
      ]);
      this.subject = subject;
      this.units   = units;
      this.allPosts = posts;
    } catch (err) {
      console.error('[SubjectComponent] Failed to load:', err);
      this.toast.error('Failed to load subject data.');
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }
}
