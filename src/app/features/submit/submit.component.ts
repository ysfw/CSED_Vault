import { Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { SubjectsService } from '../../core/services/subjects.service';
import { PostsService } from '../../core/services/posts.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { AnonymousPostsService } from '../../core/services/anonymous-posts.service';
import { Subject, Unit, Post, PostType, SubmitPostPayload } from '../../core/models/types';

/**
 * SubmitComponent — smart post submission form.
 * Adapts between "Resource" (link required) and "Advice" (text only) modes.
 * Anonymity: when toggled, submitter_id is omitted entirely — not stored.
 */
@Component({
  selector: 'app-submit',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink],
  templateUrl: './submit.component.html',
  styleUrl: './submit.component.css',
})
export class SubmitComponent implements OnInit {
  subjects: Subject[] = [];
  units: Unit[] = [];

  subjectSearch = '';
  dropdownOpen = false;
  selectedSubjectSection: 'academic' | 'general' = 'academic';

  get filteredSubjects(): Subject[] {
    if (!this.subjectSearch.trim()) return this.subjects;
    const q = this.subjectSearch.toLowerCase().trim();
    return this.subjects.filter(s => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q));
  }

  formData = {
    subject_id: '',
    type: 'resource' as PostType,
    url: '',
    title: '',
    blurb: '',
    anonymous: false,
  };

  unitSelection = '';   // 'general' or unit UUID
  submitted  = false;
  submitting = false;
  isSuccess  = false;
  redirectCountdown = 5;

  constructor(
    private readonly subjectsService: SubjectsService,
    private readonly postsService: PostsService,
    private readonly auth: AuthService,
    private readonly toast: ToastService,
    private readonly anonPosts: AnonymousPostsService,
    private readonly route: ActivatedRoute,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  async ngOnInit(): Promise<void> {
    this.subjects = await this.subjectsService.getSubjects();

    // Pre-select subject if passed as query param
    const subjectParam = this.route.snapshot.queryParamMap.get('subject');
    if (subjectParam) {
      const subject = this.subjects.find(s => s.id === subjectParam);
      if (subject) {
        this.formData.subject_id = subjectParam;
        this.selectedSubjectSection = subject.section || 'academic';
        this.subjectSearch = subject.code ? `${subject.code} — ${subject.name}` : subject.name;
        if (this.selectedSubjectSection === 'general') {
          this.unitSelection = 'general';
        } else {
          await this.loadUnits(subjectParam);
        }
      }
    }
    this.cdr.markForCheck();
  }

  get blurbPlaceholder(): string {
    if (this.formData.type === 'resource') {
      return 'e.g. Best visual explanation of dynamic programming I found \u2014 the examples are really clear';
    }
    return 'e.g. Start problem sets a week early. TA office hours on Tuesday are way less crowded than Thursday.';
  }

  setType(type: PostType): void {
    this.formData.type = type;
    if (type === 'advice') {
      this.formData.url = '';
    }
  }

  onSearchChange(): void {
    this.dropdownOpen = true;
    if (this.formData.subject_id) {
      this.formData.subject_id = '';
      this.unitSelection = '';
      this.units = [];
    }
  }

  async selectSubject(subject: Subject): Promise<void> {
    this.formData.subject_id = subject.id;
    this.selectedSubjectSection = subject.section || 'academic';
    this.subjectSearch = subject.code ? `${subject.code} — ${subject.name}` : subject.name;
    this.dropdownOpen = false;
    this.unitSelection = '';
    this.units = [];
    if (this.selectedSubjectSection === 'general') {
      this.unitSelection = 'general';
    } else {
      await this.loadUnits(subject.id);
    }
    this.cdr.markForCheck();
  }

  onSubjectBlur(): void {
    // Timeout to allow mousedown on options to register
    setTimeout(() => {
      this.dropdownOpen = false;
      // If they typed something but didn't select a valid subject, clear it
      if (!this.formData.subject_id) {
        this.subjectSearch = '';
      }
      this.cdr.markForCheck();
    }, 200);
  }

  async handleSubmit(): Promise<void> {
    this.submitted = true;

    // Validation
    if (!this.formData.subject_id) return;
    if (!this.unitSelection) {
      this.toast.error('Please select a lecture or "General".');
      return;
    }
    if (!this.formData.title.trim()) return;
    if (this.formData.type === 'resource' && !this.formData.url) return;
    if (!this.formData.blurb.trim()) return;

    this.submitting = true;
    try {
      const payload: SubmitPostPayload = {
        subject_id: this.formData.subject_id,
        unit_id:    this.unitSelection === 'general' ? null : this.unitSelection,
        type:       this.formData.type,
        title:      this.formData.title.trim(),
        url:        this.formData.url || undefined,
        blurb:      this.formData.blurb.trim(),
        anonymous:  this.formData.anonymous,
      };

      const postId = await this.postsService.submitPost(payload);

      // If submitted anonymously, cache the post locally so it appears in "My Posts"
      // on this device only — it is never linked to the user server-side.
      if (payload.anonymous) {
        const selectedSubject = this.subjects.find(s => s.id === payload.subject_id);
        const selectedUnit    = this.units.find(u => u.id === payload.unit_id);

        const cachedPost: Post = {
          id:           postId,
          subject_id:   payload.subject_id,
          unit_id:      payload.unit_id ?? null,
          type:         payload.type,
          title:        payload.title,
          blurb:        payload.blurb,
          url:          payload.url ?? null,
          link_title:   null,
          thumbnail_url: null,
          submitter_id: null,
          upvotes:      0,
          downvotes:    0,
          status:       'pending',
          created_at:   new Date().toISOString(),
          // Populated fields for display
          unit: selectedUnit ? { id: selectedUnit.id, subject_id: payload.subject_id, title: selectedUnit.title, order_index: selectedUnit.order_index, created_at: '' } : null,
        };
        this.anonPosts.save(cachedPost);
      }

      this.isSuccess = true;
      this.cdr.detectChanges();

      const interval = setInterval(() => {
        this.redirectCountdown--;
        if (this.redirectCountdown <= 0) {
          clearInterval(interval);
          window.location.href = `/subjects/${payload.subject_id}`;
        }
        this.cdr.detectChanges();
      }, 1000);

    } catch (err) {
      console.error('[SubmitComponent] Submit failed:', err);
      this.toast.error('Submission failed. Please try again.');
      this.submitting = false;
      this.cdr.detectChanges();
    }
  }

  private async loadUnits(subjectId: string): Promise<void> {
    try {
      this.units = await this.subjectsService.getUnits(subjectId);
    } catch {
      this.units = [];
    }
  }
}
