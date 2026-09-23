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

  readonly searchQuery = signal('');
  readonly showElectives = signal(false);

  /** Subjects filtered by the active year group chip, search query, and electives toggle. */
  readonly filteredSubjects = computed(() => {
    const active = this.activeYearGroupId();
    const query = this.searchQuery().toLowerCase().trim();
    const showEl = this.showElectives();
    
    let filtered = this.subjects();
    
    // 1. Filter by year group
    if (active !== null) {
      filtered = filtered.filter(s => s.year_groups?.some(yg => yg.id === active));
    }
    
    // 2. Filter out electives if toggle is off
    if (!showEl) {
      filtered = filtered.filter(s => !s.is_elective);
    }
    
    // 3. Filter by search query
    if (query) {
      filtered = filtered.filter(s => 
        s.name.toLowerCase().includes(query) || 
        s.code.toLowerCase().includes(query)
      );
    }
    
    return filtered;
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

  onSearchInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.searchQuery.set(val);
  }

  toggleElectives(): void {
    this.showElectives.update(v => !v);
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
