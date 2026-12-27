import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PushService } from '../../core/services/push.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { SubjectsService } from '../../core/services/subjects.service';
import { YearGroup, Subject } from '../../core/models/types';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.css'
})
export class SettingsComponent implements OnInit {
  yearGroups: YearGroup[] = [];
  generalSubjects: Subject[] = [];
  selectedYgId = '';
  selectedGeneralSubjectIds = new Set<string>();
  subscribing = false;

  constructor(
    public readonly auth: AuthService,
    private readonly push: PushService,
    private readonly toast: ToastService,
    private readonly subjectsService: SubjectsService,
    private readonly cdr: ChangeDetectorRef
  ) {}

  async ngOnInit() {
    this.yearGroups = await this.subjectsService.getYearGroups();
    const allSubjects = await this.subjectsService.getSubjects();
    this.generalSubjects = allSubjects.filter(s => s.section === 'general');
    this.cdr.markForCheck();
    
    // Auth uses supabase directly
    this.auth['supabase'].user$.subscribe(async (u: any) => {
      if (u) {
        const pref = await this.push.getPreferences(u.id);
        if (pref.year_group_id) this.selectedYgId = pref.year_group_id;
        this.selectedGeneralSubjectIds = new Set(pref.general_subject_ids || []);
        this.cdr.markForCheck();
      }
    });
  }

  toggleGeneralSubject(subjectId: string, event: Event) {
    const checked = (event.target as HTMLInputElement).checked;
    if (checked) {
      this.selectedGeneralSubjectIds.add(subjectId);
    } else {
      this.selectedGeneralSubjectIds.delete(subjectId);
    }
  }

  async saveSettings() {
    const user = this.auth.currentUser;
    if (!user) return;
    
    this.subscribing = true;
    try {
      const arr = Array.from(this.selectedGeneralSubjectIds);
      await this.push.setPreferences(user.id, this.selectedYgId || null, arr);
      if (this.selectedYgId || arr.length > 0) {
        const success = await this.push.requestSubscription(user.id);
        if (success) {
          this.toast.success('Push notifications enabled!');
        } else {
          this.toast.error('Failed to enable push notifications (browser blocked or not supported).');
        }
      } else {
        this.toast.info('Notification preferences updated (disabled).');
      }
    } catch (e) {
      this.toast.error('Error saving settings.');
    } finally {
      this.subscribing = false;
    }
  }
}
