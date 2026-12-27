import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { map, take } from 'rxjs';
import { AuthService } from '../services/auth.service';

/**
 * AuthGuard — redirects unauthenticated users to the home page.
 * Used on routes like /submit that require sign-in.
 */
export const authGuard: CanActivateFn = (route, state) => {
  const auth   = inject(AuthService);
  const router = inject(Router);

  return auth.isAuthenticated$.pipe(
    take(1),
    map(isAuthenticated => {
      if (isAuthenticated) return true;
      return router.createUrlTree(['/'], {
        queryParams: { signin: 'required', from: state.url }
      });
    }),
  );
};
