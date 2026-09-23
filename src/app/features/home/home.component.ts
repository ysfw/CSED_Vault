import { Component, OnInit, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SubjectsService } from '../../core/services/subjects.service';
import { PostsService } from '../../core/services/posts.service';
import { Subject, YearGroup } from '../../core/models/types';

/**
 * HomeComponent — subjects grid with year-group filter chips.
 */
@Component({
  selector: 'app-home',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
})
export class HomeComponent implements OnInit {
  readonly subjects = signal<Subject[]>([]);
  readonly yearGroups = signal<YearGroup[]>([]);
  readonly loading = signal(true);
  readonly heroVisible = signal(false);
  readonly activeYearGroupId = signal<string | null>(null);

  /** Subjects filtered by the active year group chip. */
  readonly filteredSubjects = computed(() => {
    const active = this.activeYearGroupId();
    const all = this.subjects();
    if (active === null) return all;
    return all.filter(s => s.year_groups?.some(yg => yg.id === active));
  });

  /** Label of the currently active year group filter (for heading). */
  readonly activeYearGroupLabel = computed(() => {
    const id = this.activeYearGroupId();
    if (!id) return '';
    const yg = this.yearGroups().find(y => y.id === id);
    return yg ? `${yg.label} (Semester ${yg.semester})` : '';
  });

  constructor(
    private readonly subjectsService: SubjectsService,
    private readonly postsService: PostsService,
  ) { }

  ngOnInit(): void {
    setTimeout(() => { this.heroVisible.set(true); }, 80);
    this.loadData();
  }

  setFilter(yearGroupId: string | null): void {
    this.activeYearGroupId.set(yearGroupId);
  }

  onFilterChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value;
    this.setFilter(val || null);
  }

  private async loadData(): Promise<void> {
    try {
      const [subjects, yearGroups, postCounts] = await Promise.all([
        this.subjectsService.getSubjects(),
        this.subjectsService.getYearGroups(),
        this.postsService.getPostCountsBySubject(),
      ]);

      this.subjects.set(subjects.map(s => ({ ...s, post_count: postCounts[s.id] ?? 0 })));
      this.yearGroups.set(yearGroups);
    } catch (err) {
      console.error('[HomeComponent] Failed to load:', err);
    } finally {
      this.loading.set(false);
    }
  }
}
