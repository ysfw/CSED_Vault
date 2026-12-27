import { Component, HostListener, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AsyncPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { ThemeService } from '../../../core/services/theme.service';

/**
 * Global navigation — floating pill style, detached from the top.
 * Single-line on desktop (hamburger on mobile).
 * Glassmorphism with backdrop-blur applied only to this fixed element.
 */
@Component({
  selector: 'app-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, AsyncPipe, FormsModule],
  templateUrl: './nav.component.html',
  styleUrl: './nav.component.css',
})
export class NavComponent {
  readonly scrolled   = signal(false);
  readonly menuOpen   = signal(false);

  constructor(
    readonly auth: AuthService,
    readonly theme: ThemeService,
    private readonly toast: ToastService,
  ) {}

  @HostListener('window:scroll')
  onScroll(): void {
    this.scrolled.set(window.scrollY > 20);
  }

  toggleMenu(): void {
    this.menuOpen.update(v => !v);
  }

  closeMenu(): void {
    this.menuOpen.set(false);
  }

  async signIn(): Promise<void> {
    try {
      await this.auth.signInWithGoogle();
    } catch {
      this.toast.error('Sign-in failed. Please try again.');
    }
  }

  async signOut(): Promise<void> {
    await this.auth.signOut();
    this.toast.info('You have been signed out.');
  }
}
