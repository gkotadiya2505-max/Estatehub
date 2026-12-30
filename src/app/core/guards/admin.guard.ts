import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../services/auth.service';

export const adminGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  const routeForUser = () => {
    const user = auth.user();
    return user?.role === 'admin' || user?.role === 'super_admin'
      ? true
      : router.createUrlTree(['/']);
  };

  if (auth.user()) return routeForUser();
  return auth.restoreSession().pipe(map(routeForUser));
};
