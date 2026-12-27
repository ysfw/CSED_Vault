import { Injectable } from '@angular/core';
import { createClient, SupabaseClient, User, Session } from '@supabase/supabase-js';
import { BehaviorSubject, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/**
 * Core Supabase service — wraps the Supabase JS client and exposes
 * the authenticated user/session as reactive observables.
 * All other services inject this to make DB calls.
 */
@Injectable({ providedIn: 'root' })
export class SupabaseService {
  readonly client: SupabaseClient;

  private readonly _user$ = new BehaviorSubject<User | null>(null);
  private readonly _session$ = new BehaviorSubject<Session | null>(null);

  /** Observable of the currently authenticated user (null if signed out). */
  readonly user$: Observable<User | null> = this._user$.asObservable();

  /** Observable of the current session. */
  readonly session$: Observable<Session | null> = this._session$.asObservable();

  constructor() {
    this.client = createClient(environment.supabaseUrl, environment.supabaseKey);

    // Bootstrap from existing session (e.g. page refresh)
    this.client.auth.getSession().then(({ data }) => {
      this._session$.next(data.session);
      this._user$.next(data.session?.user ?? null);
    });

    // Keep state in sync with Supabase auth events
    this.client.auth.onAuthStateChange((_event, session) => {
      this._session$.next(session);
      this._user$.next(session?.user ?? null);
    });
  }

  /** Synchronous snapshot of the current user. */
  get currentUser(): User | null {
    return this._user$.getValue();
  }

  /** Synchronous snapshot of the current session. */
  get currentSession(): Session | null {
    return this._session$.getValue();
  }
}
