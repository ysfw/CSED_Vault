import { Injectable } from '@angular/core';
import { SwPush } from '@angular/service-worker';
import { SupabaseService } from './supabase.service';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class PushService {
  constructor(
    private readonly swPush: SwPush,
    private readonly supabase: SupabaseService
  ) {}

  async requestSubscription(userId: string): Promise<boolean> {
    if (!this.swPush.isEnabled) {
      console.warn('Service worker not enabled.');
      return false;
    }
    try {
      const sub = await this.swPush.requestSubscription({
        serverPublicKey: environment.vapidPublicKey
      });
      
      const subJSON = sub.toJSON();
      if (!subJSON.endpoint || !subJSON.keys) {
        throw new Error('Invalid subscription object returned from browser.');
      }
      
      // Check if this exact subscription endpoint is already stored.
      // We can't rely on upsert here because RLS blocks it when the conflicting row
      // isn't visible via the policy's USING clause, causing a 409.
      const { data: existing } = await this.supabase.client
        .from('push_subscriptions')
        .select('id')
        .eq('endpoint', subJSON.endpoint)
        .maybeSingle();

      if (!existing) {
        const { error } = await this.supabase.client
          .from('push_subscriptions')
          .insert({
            user_id: userId,
            endpoint: subJSON.endpoint,
            p256dh: subJSON.keys['p256dh'],
            auth: subJSON.keys['auth']
          });
        if (error) throw error;
      }
      return true;
    } catch (err) {
      console.error('Failed to subscribe to push notifications:', err);
      return false;
    }
  }

  async setPreferences(userId: string, yearGroupId: string | null, generalSubjectIds: string[]): Promise<void> {
    if (yearGroupId === null && generalSubjectIds.length === 0) {
      await this.supabase.client.from('user_preferences').delete().eq('user_id', userId);
    } else {
      const { data } = await this.supabase.client
        .from('user_preferences')
        .select('user_id')
        .eq('user_id', userId)
        .maybeSingle();

      if (data) {
        const { error } = await this.supabase.client
          .from('user_preferences')
          .update({ year_group_id: yearGroupId, general_subject_ids: generalSubjectIds })
          .eq('user_id', userId);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await this.supabase.client
          .from('user_preferences')
          .insert({ user_id: userId, year_group_id: yearGroupId, general_subject_ids: generalSubjectIds });
        if (error) throw new Error(error.message);
      }
    }
  }

  async getPreferences(userId: string): Promise<{ year_group_id: string | null, general_subject_ids: string[] }> {
    const { data } = await this.supabase.client
      .from('user_preferences')
      .select('year_group_id, general_subject_ids')
      .eq('user_id', userId)
      .maybeSingle();
    
    return {
      year_group_id: data?.year_group_id ?? null,
      general_subject_ids: data?.general_subject_ids ?? []
    };
  }
}
