import { Injectable, signal, effect } from '@angular/core';

/**
 * ThemeService — manages light/dark mode for the entire app.
 * Theme is persisted in localStorage and applied as a `data-theme` attribute
 * on the <html> element, which CSS uses to swap design tokens.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly STORAGE_KEY = 'csed_theme';

  /** 'dark' | 'light' */
  readonly theme = signal<'dark' | 'light'>(this.loadSaved());

  constructor() {
    // Whenever the signal changes, apply it to the DOM and persist it
    effect(() => {
      const t = this.theme();
      document.documentElement.setAttribute('data-theme', t);
      localStorage.setItem(this.STORAGE_KEY, t);
    });
  }

  toggle(): void {
    this.theme.update(t => (t === 'dark' ? 'light' : 'dark'));
  }

  private loadSaved(): 'dark' | 'light' {
    const saved = localStorage.getItem(this.STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    // Respect the OS preference as the initial default
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
}
