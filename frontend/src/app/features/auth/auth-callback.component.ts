import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { SupabaseService } from '../../core/services/supabase.service';

/**
 * AuthCallbackComponent — handles the OAuth redirect from Supabase.
 * Supabase automatically parses the hash/query params from the URL
 * and emits an auth state change. We just wait for the user to be
 * set, then redirect to home.
 */
@Component({
  selector: 'app-auth-callback',
  standalone: true,
  templateUrl: './auth-callback.component.html',
  styleUrl: './auth-callback.component.css',
})
export class AuthCallbackComponent implements OnInit {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    // Wait for Supabase to process the OAuth tokens and emit the user
    const sub = this.supabase.user$.subscribe(user => {
      if (user !== null) {
        sub.unsubscribe();
        this.router.navigate(['/']);
      }
    });

    // Fallback: redirect to home after 5s regardless
    setTimeout(() => {
      sub.unsubscribe();
      this.router.navigate(['/']);
    }, 5000);
  }
}
