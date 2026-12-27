import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

/**
 * AdminComponent — protected shell for admin/moderator routes.
 * Contains a sidebar nav linking to sub-routes.
 * Access is controlled by AdminGuard + Supabase RLS.
 */
@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './admin.component.html',
  styleUrl: './admin.component.css',
})
export class AdminComponent {}
