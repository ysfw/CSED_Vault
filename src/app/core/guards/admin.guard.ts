import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { map, take } from 'rxjs';
import { AuthService } from '../services/auth.service';

/**
 * AdminGuard — restricts access to routes requiring moderator or admin role.
 * Note: the actual data-layer enforcement is done by Supabase RLS.
 * This guard only prevents loading the UI for unauthorized users.
 */
export const adminGuard: CanActivateFn = () => {
  const auth   = inject(AuthService);
  const router = inject(Router);

  return auth.isModerator$.pipe(
    take(1),
    map(isMod => {
      if (isMod) return true;
      // Redirect non-moderators to home without exposing the admin route
      return router.createUrlTree(['/']);
    }),
  );
};
