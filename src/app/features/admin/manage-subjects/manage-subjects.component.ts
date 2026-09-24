import { Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SubjectsService } from '../../../core/services/subjects.service';
import { ToastService } from '../../../core/services/toast.service';
import { Subject, Unit, YearGroup } from '../../../core/models/types';

/**
 * ManageSubjectsComponent — admin screen to:
 * 1. Manage the year group label list (add / rename / delete)
 * 2. Create/edit/delete subjects and tag them with year groups
 * 3. Manage units per subject (expandable inline)
 *
 * All mutations are gated by Supabase RLS (admin-only policies).
 */
@Component({
  selector: 'app-manage-subjects',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  templateUrl: './manage-subjects.component.html',
  styleUrl: './manage-subjects.component.css',
})
export class ManageSubjectsComponent implements OnInit {
  subjects: Subject[] = [];
  yearGroups: YearGroup[] = [];
  unitsBySubject = new Map<string, Unit[]>();
  loading = true;
  adding  = false;

  // Filtering state
  searchQuery = '';
  
  get filterYearLabel() { return this._filterYearLabel; }
  set filterYearLabel(val: string) {
    this._filterYearLabel = val;
    if (typeof localStorage !== 'undefined') localStorage.setItem('csed_vault_admin_year', val);
  }
  private _filterYearLabel = typeof localStorage !== 'undefined' ? localStorage.getItem('csed_vault_admin_year') || '' : '';

  get filterSemester() { return this._filterSemester; }
  set filterSemester(val: string) {
    this._filterSemester = val;
    if (typeof localStorage !== 'undefined') localStorage.setItem('csed_vault_admin_semester', val);
  }
  private _filterSemester = typeof localStorage !== 'undefined' ? localStorage.getItem('csed_vault_admin_semester') || '' : '';

  get showElectives() { return this._showElectives; }
  set showElectives(val: boolean) {
    this._showElectives = val;
    if (typeof localStorage !== 'undefined') localStorage.setItem('csed_vault_admin_electives', String(val));
  }
  private _showElectives = typeof localStorage !== 'undefined' ? localStorage.getItem('csed_vault_admin_electives') !== 'false' : true;

  get filteredSubjects(): Subject[] {
    let list = this.subjects;
    
    if (this.filterYearLabel || this.filterSemester) {
      const semester = this.filterSemester ? parseInt(this.filterSemester, 10) : null;
      list = list.filter(s => s.year_groups?.some(yg => 
        (!this.filterYearLabel || yg.label === this.filterYearLabel) &&
        (semester === null || yg.semester === semester)
      ));
    }
    
    if (!this.showElectives) {
      list = list.filter(s => !s.is_elective);
    }
    if (this.searchQuery.trim()) {
      const q = this.searchQuery.toLowerCase().trim();
      list = list.filter(s => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q));
    }
    return list;
  }

  get uniqueYearLabels(): string[] {
    const labels = new Set<string>();
    for (const yg of this.yearGroups) {
      labels.add(yg.label);
    }
    return Array.from(labels).sort((a, b) => {
      const ygA = this.yearGroups.find(y => y.label === a)!;
      const ygB = this.yearGroups.find(y => y.label === b)!;
      return ygA.order_index - ygB.order_index;
    });
  }

  // Year group panel state
  showYearGroups    = false;
  newYgLabel        = '';
  newYgSemester: 1 | 2 = 1;
  editingYgId: string | null = null;
  editYgLabel       = '';

  // Per-subject year group selection state (subjectId → Set of yearGroupIds)
  private ygSelections = new Map<string, Set<string>>();
  ygPanelSubjectId: string | null = null;

  // Subject form state
  newSubject = { code: '', name: '', description: '', is_elective: false, section: 'academic' as 'academic' | 'general' };
  newSubjectYgIds: string[] = [];
  newUnitTitles: Record<string, string> = {};

  expandedSubjectId: string | null   = null;
  editingSubjectId: string | null    = null;
  editingUnitId: string | null       = null;
  editSubjectName = '';
  editSubjectIsElective = false;
  editSubjectSection: 'academic' | 'general' = 'academic';
  editUnitTitle   = '';

  constructor(
    private readonly subjectsService: SubjectsService,
    private readonly toast: ToastService,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  async ngOnInit(): Promise<void> {
    await this.loadAll();
  }

  // ─── Year group helpers ──────────────────────────────────────────────────────

  isYgSelected(subjectId: string, ygId: string): boolean {
    return this.ygSelections.get(subjectId)?.has(ygId) ?? false;
  }

  toggleYgSelection(subject: Subject, yg: YearGroup, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    if (!this.ygSelections.has(subject.id)) {
      this.ygSelections.set(subject.id, new Set());
    }
    const set = this.ygSelections.get(subject.id)!;
    checked ? set.add(yg.id) : set.delete(yg.id);
  }

  toggleYgPanel(subject: Subject): void {
    if (this.ygPanelSubjectId === subject.id) {
      this.ygPanelSubjectId = null;
      this.cdr.markForCheck();
      return;
    }
    // Pre-populate selection from current subject year_groups
    const currentIds = (subject.year_groups ?? []).map(yg => yg.id);
    this.ygSelections.set(subject.id, new Set(currentIds));
    this.ygPanelSubjectId = subject.id;
    this.cdr.markForCheck();
  }

  async saveYgTags(subject: Subject): Promise<void> {
    const selected = Array.from(this.ygSelections.get(subject.id) ?? []);
    try {
      await this.subjectsService.setSubjectYearGroups(subject.id, selected);
      // Update local subject's year_groups for immediate UI refresh
      subject.year_groups = this.yearGroups.filter(yg => selected.includes(yg.id));
      this.ygPanelSubjectId = null;
      this.cdr.markForCheck();
      this.toast.success('Year group tags saved.');
    } catch {
      this.toast.error('Failed to save year group tags.');
    }
  }

  // ─── Year group CRUD ─────────────────────────────────────────────────────────

  startYgEdit(yg: YearGroup): void {
    this.editingYgId = yg.id;
    this.editYgLabel = yg.label;
    this.cdr.markForCheck();
  }

  cancelYgEdit(): void {
    this.editingYgId = null;
    this.cdr.markForCheck();
  }

  async saveYgEdit(yg: YearGroup): Promise<void> {
    if (!this.editYgLabel.trim()) return;
    try {
      await this.subjectsService.updateYearGroup(yg.id, { label: this.editYgLabel.trim() });
      yg.label = this.editYgLabel.trim();
      // Also update any in-memory subjects that reference this yg
      this.subjects.forEach(s => {
        const found = s.year_groups?.find(g => g.id === yg.id);
        if (found) found.label = yg.label;
      });
      this.cancelYgEdit();
      this.toast.success('Year group renamed.');
    } catch {
      this.toast.error('Failed to rename year group.');
    }
  }

  async addYg(): Promise<void> {
    if (!this.newYgLabel.trim()) {
      this.toast.error('Label cannot be empty.');
      return;
    }
    try {
      const yg = await this.subjectsService.createYearGroup(
        this.newYgLabel.trim(),
        this.newYgSemester,
        this.yearGroups.length,
      );
      this.yearGroups = [...this.yearGroups, yg];
      this.newYgLabel = '';
      this.newYgSemester = 1;
      this.cdr.markForCheck();
      this.toast.success(`"${yg.label}" (Sem ${yg.semester}) added.`);
    } catch {
      this.toast.error('Failed to add year group.');
    }
  }

  async deleteYg(yg: YearGroup): Promise<void> {
    if (!confirm(`Delete year group "${yg.label}"? This will remove this tag from all subjects.`)) return;
    try {
      await this.subjectsService.deleteYearGroup(yg.id);
      this.yearGroups = this.yearGroups.filter(g => g.id !== yg.id);
      // Remove from all subjects in memory
      this.subjects.forEach(s => {
        s.year_groups = (s.year_groups ?? []).filter(g => g.id !== yg.id);
      });
      this.cdr.markForCheck();
      this.toast.success(`"${yg.label}" deleted.`);
    } catch {
      this.toast.error('Failed to delete year group.');
    }
  }

  // ─── Subject CRUD ─────────────────────────────────────────────────────────────

  getUnits(subjectId: string): Unit[] {
    return this.unitsBySubject.get(subjectId) ?? [];
  }

  async toggleUnits(subjectId: string): Promise<void> {
    if (this.expandedSubjectId === subjectId) {
      this.expandedSubjectId = null;
      this.cdr.markForCheck();
      return;
    }
    this.expandedSubjectId = subjectId;
    if (!this.unitsBySubject.has(subjectId)) {
      const units = await this.subjectsService.getUnits(subjectId);
      this.unitsBySubject.set(subjectId, units);
    }
    this.cdr.markForCheck();
  }

  async addSubject(): Promise<void> {
    if (!this.newSubject.name.trim()) {
      this.toast.error('Name is required.');
      return;
    }
    if (this.newSubject.section === 'academic') {
      if (!this.newSubject.code.trim()) {
        this.toast.error('Code is required for academic subjects.');
        return;
      }
      if (this.newSubjectYgIds.length === 0) {
        this.toast.error('Please select at least one year group.');
        return;
      }
    }

    this.adding = true;
    try {
      const s = await this.subjectsService.createSubject({
        code: this.newSubject.section === 'academic' ? this.newSubject.code.trim() : null!,
        name: this.newSubject.name.trim(),
        description: this.newSubject.description.trim() || null,
        is_elective: this.newSubject.is_elective,
        section: this.newSubject.section
      });

      // Optionally link initial year groups
      if (this.newSubjectYgIds.length > 0) {
        await this.subjectsService.setSubjectYearGroups(s.id, this.newSubjectYgIds);
        const linkedYgs = this.yearGroups.filter(yg => this.newSubjectYgIds.includes(yg.id));
        if (linkedYgs.length > 0) {
          s.year_groups = linkedYgs;
          
          // Also track this selection locally for the tagging panel
          let set = this.ygSelections.get(s.id);
          if (!set) {
            set = new Set<string>();
            this.ygSelections.set(s.id, set);
          }
          this.newSubjectYgIds.forEach(id => set.add(id));
        }
      }

      this.subjects = [...this.subjects, s].sort((a, b) => a.name.localeCompare(b.name));
      this.newSubject = { code: '', name: '', description: '', is_elective: false, section: 'academic' };
      this.newSubjectYgIds = [];
      this.toast.success(`Subject "${s.name}" added.`);
    } catch (err) {
      console.error('[ManageSubjects] addSubject error:', err);
      this.toast.error('Failed to add subject.');
    } finally {
      this.adding = false;
      this.cdr.markForCheck();
    }
  }

  startEditSubject(subject: Subject): void {
    this.editingSubjectId = subject.id;
    this.editSubjectName  = subject.name;
    this.editSubjectIsElective = subject.is_elective || false;
    this.editSubjectSection = subject.section || 'academic';
    this.cdr.markForCheck();
  }

  async saveSubjectEdit(subject: Subject): Promise<void> {
    if (!this.editSubjectName.trim()) return;
    try {
      await this.subjectsService.updateSubject(subject.id, { 
        name: this.editSubjectName.trim(),
        is_elective: this.editSubjectIsElective,
        section: this.editSubjectSection
      });
      subject.name = this.editSubjectName.trim();
      subject.is_elective = this.editSubjectIsElective;
      subject.section = this.editSubjectSection;
      this.cancelEdit();
      this.cdr.markForCheck();
      this.toast.success('Subject updated.');
    } catch {
      this.toast.error('Failed to update subject.');
    }
  }

  async deleteSubject(subject: Subject): Promise<void> {
    if (!confirm(`Delete "${subject.name}"? This will delete ALL its units and posts. Cannot be undone.`)) return;
    try {
      await this.subjectsService.deleteSubject(subject.id);
      this.subjects = this.subjects.filter(s => s.id !== subject.id);
      this.cdr.markForCheck();
      this.toast.success(`"${subject.name}" deleted.`);
    } catch {
      this.toast.error('Failed to delete subject.');
    }
  }

  // ─── Unit CRUD ────────────────────────────────────────────────────────────────

  async addUnit(subjectId: string): Promise<void> {
    const title = this.newUnitTitles[subjectId]?.trim();
    if (!title) {
      this.toast.error('Unit title cannot be empty.');
      return;
    }
    const existing = this.unitsBySubject.get(subjectId) ?? [];
    try {
      const unit = await this.subjectsService.createUnit({ subject_id: subjectId, title, order_index: existing.length });
      this.unitsBySubject.set(subjectId, [...existing, unit]);
      this.newUnitTitles[subjectId] = '';
      this.cdr.markForCheck();
      this.toast.success(`Unit "${unit.title}" added.`);
    } catch {
      this.toast.error('Failed to add unit.');
    }
  }

  startEditUnit(unit: Unit): void {
    this.editingUnitId = unit.id;
    this.editUnitTitle = unit.title;
    this.cdr.markForCheck();
  }

  async saveUnitEdit(unit: Unit): Promise<void> {
    if (!this.editUnitTitle.trim()) return;
    try {
      await this.subjectsService.updateUnit(unit.id, { title: this.editUnitTitle.trim() });
      unit.title = this.editUnitTitle.trim();
      this.cancelEdit();
      this.cdr.markForCheck();
      this.toast.success('Unit updated.');
    } catch {
      this.toast.error('Failed to update unit.');
    }
  }

  async deleteUnit(unit: Unit): Promise<void> {
    if (!confirm(`Delete unit "${unit.title}"? Posts tagged to this unit will become general.`)) return;
    try {
      await this.subjectsService.deleteUnit(unit.id);
      for (const [subjectId, units] of this.unitsBySubject.entries()) {
        this.unitsBySubject.set(subjectId, units.filter(u => u.id !== unit.id));
      }
      this.cdr.markForCheck();
      this.toast.success('Unit deleted.');
    } catch {
      this.toast.error('Failed to delete unit.');
    }
  }

  cancelEdit(): void {
    this.editingSubjectId = null;
    this.editingUnitId    = null;
  }

  // ─── Initial load ─────────────────────────────────────────────────────────────

  private async loadAll(): Promise<void> {
    try {
      const [subjects, yearGroups] = await Promise.all([
        this.subjectsService.getSubjects(),
        this.subjectsService.getYearGroups(),
      ]);
      this.subjects   = subjects;
      this.yearGroups = yearGroups;
    } catch (err) {
      console.error('[ManageSubjects] load error:', err);
      this.toast.error('Failed to load data.');
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }
}
