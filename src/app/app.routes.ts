import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { adminGuard } from './core/guards/admin.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/home/home.component').then(m => m.HomeComponent),
  },
  {
    path: 'subjects/:id',
    loadComponent: () =>
      import('./features/subject/subject.component').then(m => m.SubjectComponent),
  },
  {
    path: 'submit',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/submit/submit.component').then(m => m.SubmitComponent),
  },
  {
    path: 'leaderboard',
    loadComponent: () =>
      import('./features/leaderboard/leaderboard.component').then(m => m.LeaderboardComponent),
  },
  {
    path: 'my-posts',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/my-posts/my-posts.component').then(m => m.MyPostsComponent),
  },
  {
    path: 'settings',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/settings/settings.component').then(m => m.SettingsComponent),
  },
  {
    path: 'auth/callback',
    loadComponent: () =>
      import('./features/auth/auth-callback.component').then(m => m.AuthCallbackComponent),
  },
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./features/admin/admin.component').then(m => m.AdminComponent),
    children: [
      {
        path: '',
        redirectTo: 'subjects',
        pathMatch: 'full',
      },
      {
        path: 'subjects',
        loadComponent: () =>
          import('./features/admin/manage-subjects/manage-subjects.component').then(
            m => m.ManageSubjectsComponent,
          ),
      },
      {
        path: 'pending',
        loadComponent: () =>
          import('./features/admin/pending-queue/pending-queue.component').then(
            m => m.PendingQueueComponent,
          ),
      },
    ],
  },
  {
    path: '**',
    redirectTo: '',
  },
];
