import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { User } from '@supabase/supabase-js';
import { BehaviorSubject, Observable, map } from 'rxjs';
import { SupabaseService } from './supabase.service';
import { UserRole } from '../models/types';

/**
 * AuthService — wraps Google OAuth sign-in/sign-out and exposes
 * the current user and their role as observables.
 *
 * Role lookup is done once per login against the user_roles table.
 * RLS still enforces permissions at the DB layer regardless of what
 * this service reports — this is only for UI gating (guards, nav).
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly _role$ = new BehaviorSubject<UserRole | null>(null);

  /** The current user's role, or null if a regular student. */
  readonly role$: Observable<UserRole | null> = this._role$.asObservable();

  /** True if the user is signed in. */
  readonly isAuthenticated$: Observable<boolean>;

  /** True if the user has moderator or admin role. */
  readonly isModerator$: Observable<boolean>;

  /** True if the user has admin role. */
  readonly isAdmin$: Observable<boolean>;

  constructor(
    private readonly supabase: SupabaseService,
    private readonly router: Router,
  ) {
    this.isAuthenticated$ = this.supabase.user$.pipe(
      map(user => user !== null)
    );

    this.isModerator$ = this._role$.pipe(
      map(role => role === 'moderator' || role === 'admin')
    );

    this.isAdmin$ = this._role$.pipe(
      map(role => role === 'admin')
    );

    // Fetch role whenever the user changes
    this.supabase.user$.subscribe(user => {
      if (user) {
        this.fetchRole(user.id);
      } else {
        this._role$.next(null);
      }
    });
  }

  /** Sign in via Google OAuth. Redirects back to /auth/callback. */
  async signInWithGoogle(): Promise<void> {
    const { error } = await this.supabase.client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) {
      console.error('[AuthService] Google sign-in error:', error.message);
      throw error;
    }
  }

  /** Sign out and redirect to home. */
  async signOut(): Promise<void> {
    const { error } = await this.supabase.client.auth.signOut();
    if (error) {
      console.error('[AuthService] Sign-out error:', error.message);
    }
    await this.router.navigate(['/']);
  }

  /** Snapshot of the current user (synchronous). */
  get currentUser(): User | null {
    return this.supabase.currentUser;
  }

  /** Snapshot of the current role (synchronous). */
  get currentRole(): UserRole | null {
    return this._role$.getValue();
  }

  get isModerator(): boolean {
    const r = this.currentRole;
    return r === 'moderator' || r === 'admin';
  }

  get isAdmin(): boolean {
    return this.currentRole === 'admin';
  }

  /** Fetch the user's role from user_roles table. */
  private async fetchRole(userId: string): Promise<void> {
    const { data, error } = await this.supabase.client
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      console.error('[AuthService] Role fetch error:', error.message);
      this._role$.next(null);
      return;
    }

    this._role$.next((data?.role as UserRole) ?? null);
  }
}
