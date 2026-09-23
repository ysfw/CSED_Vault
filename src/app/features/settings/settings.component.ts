import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PushService } from '../../core/services/push.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { SubjectsService } from '../../core/services/subjects.service';
import { YearGroup } from '../../core/models/types';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.css'
})
export class SettingsComponent implements OnInit {
  yearGroups: YearGroup[] = [];
  selectedYgId = '';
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
    this.cdr.markForCheck();
    
    // Auth uses supabase directly
    this.auth['supabase'].user$.subscribe(async (u: any) => {
      if (u) {
        const pref = await this.push.getYearGroupPreference(u.id);
        if (pref) this.selectedYgId = pref;
        this.cdr.markForCheck();
      }
    });
  }

  async saveSettings() {
    const user = this.auth.currentUser;
    if (!user) return;
    
    this.subscribing = true;
    try {
      await this.push.setYearGroupPreference(user.id, this.selectedYgId || null);
      if (this.selectedYgId) {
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
