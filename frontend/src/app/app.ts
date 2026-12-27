import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NavComponent } from './shared/components/nav/nav.component';
import { ToastComponent } from './shared/components/toast/toast.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, NavComponent, ToastComponent],
  template: `
    <app-nav />
    <main class="app-main">
      <router-outlet />
    </main>
    <app-toast />
  `,
  styles: [`
    .app-main {
      padding-top: var(--nav-height);
      min-height: 100dvh;
    }
  `],
})
export class App {}
