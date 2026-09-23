import { Component, Input, Output, EventEmitter } from '@angular/core';
import { Post, VoteValue } from '../../core/models/types';

/**
 * PostCardComponent — shared post display card.
 * Handles upvote/downvote, flag, and (for mods) delete.
 * All action logic is delegated to parent via EventEmitter.
 */
@Component({
  selector: 'app-post-card',
  standalone: true,
  imports: [],
  templateUrl: './post-card.component.html',
  styleUrl: './post-card.component.css',
})
export class PostCardComponent {
  @Input({ required: true }) post!: Post;
  @Input() isModerator = false;

  @Output() voted   = new EventEmitter<VoteValue>();
  @Output() flagged = new EventEmitter<void>();
  @Output() deleted = new EventEmitter<void>();

  onVote(value: VoteValue): void {
    this.voted.emit(value);
  }

  onFlag(): void {
    this.flagged.emit();
  }

  onDelete(): void {
    this.deleted.emit();
  }

  formatTime(isoString: string): string {
    const date = new Date(isoString);
    const now  = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins  = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays  = Math.floor(diffHours / 24);

    if (diffMins < 1)   return 'just now';
    if (diffMins < 60)  return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7)   return `${diffDays}d ago`;
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
}
