import { Component, OnInit, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { SubjectsService } from '../../core/services/subjects.service';
import { PostsService } from '../../core/services/posts.service';
import { ToastService } from '../../core/services/toast.service';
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
  readonly activeYearLabel = signal<string>(typeof localStorage !== 'undefined' ? localStorage.getItem('csed_vault_home_year') || '' : '');
  readonly activeSemester = signal<number | null>(
    typeof localStorage !== 'undefined' && localStorage.getItem('csed_vault_home_semester')
      ? parseInt(localStorage.getItem('csed_vault_home_semester')!, 10)
      : null
  );

  readonly searchQuery = signal('');
  readonly showElectives = signal<boolean>(
    typeof localStorage !== 'undefined' ? localStorage.getItem('csed_vault_home_electives') === 'true' : false
  );
  readonly activeSection = signal<'academic' | 'general'>(
    (typeof localStorage !== 'undefined' ? localStorage.getItem('csed_vault_home_section') as 'academic' | 'general' | null : null) || 'academic'
  );

  /** Subjects filtered by the active year group chip, search query, and electives toggle. */
  readonly filteredSubjects = computed(() => {
    const yearLabel = this.activeYearLabel();
    const semester = this.activeSemester();
    const query = this.searchQuery().toLowerCase().trim();
    const showEl = this.showElectives();
    const section = this.activeSection();
    
    let filtered = this.subjects().filter(s => (s.section || 'academic') === section);
    
    // 1. Filter by year and semester (only for academic section)
    if (section === 'academic' && (yearLabel || semester !== null)) {
      filtered = filtered.filter(s => 
        s.year_groups?.some(yg => 
          (!yearLabel || yg.label === yearLabel) && 
          (semester === null || yg.semester === semester)
        )
      );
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
    const yearLabel = this.activeYearLabel();
    const semester = this.activeSemester();
    
    if (!yearLabel && semester === null) return '';
    
    let res = yearLabel || 'All Years';
    if (semester !== null) {
      res += ` (Semester ${semester})`;
    }
    return res;
  });

  /** Unique year labels extracted from the year groups. */
  readonly uniqueYearLabels = computed(() => {
    const labels = new Set<string>();
    for (const yg of this.yearGroups()) {
      labels.add(yg.label);
    }
    // Sort by checking the order_index of the first match
    return Array.from(labels).sort((a, b) => {
      const ygA = this.yearGroups().find(y => y.label === a)!;
      const ygB = this.yearGroups().find(y => y.label === b)!;
      return ygA.order_index - ygB.order_index;
    });
  });

  constructor(
    private readonly subjectsService: SubjectsService,
    private readonly postsService: PostsService,
    private readonly route: ActivatedRoute,
    private readonly toast: ToastService,
  ) { }

  ngOnInit(): void {
    setTimeout(() => { this.heroVisible.set(true); }, 80);
    this.loadData();
    // Show a message if the user was redirected here because sign-in is required
    if (this.route.snapshot.queryParamMap.get('signin') === 'required') {
      const from = this.route.snapshot.queryParamMap.get('from') ?? '';
      if (from.startsWith('/submit')) {
        this.toast.info('Please sign in to share a resource.');
      } else if (from.startsWith('/my-posts')) {
        this.toast.info('Please sign in to view your posts.');
      } else if (from.startsWith('/settings')) {
        this.toast.info('Please sign in to access settings.');
      } else {
        this.toast.info('Please sign in to continue.');
      }
    }
  }

  onYearChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value;
    this.activeYearLabel.set(val);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('csed_vault_home_year', val);
    }
  }

  onSemesterChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value;
    const num = val ? parseInt(val, 10) : null;
    this.activeSemester.set(num);
    if (typeof localStorage !== 'undefined') {
      if (num === null) {
        localStorage.removeItem('csed_vault_home_semester');
      } else {
        localStorage.setItem('csed_vault_home_semester', val);
      }
    }
  }

  onSearchInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.searchQuery.set(val);
  }

  toggleElectives(): void {
    this.showElectives.update(v => {
      const newVal = !v;
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('csed_vault_home_electives', String(newVal));
      }
      return newVal;
    });
  }

  setSection(section: 'academic' | 'general'): void {
    this.activeSection.set(section);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('csed_vault_home_section', section);
    }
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
