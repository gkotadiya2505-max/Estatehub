import { Routes } from '@angular/router';
import { HomeRoute, RoutePage } from './route-page';
import { authGuard } from './core/guards/auth.guard';
import { adminGuard } from './core/guards/admin.guard';
import { LoginPage } from './features/auth/login/login.page';
import { RegisterPage } from './features/auth/register/register.page';
import { ForgotPasswordPage } from './features/auth/forgot-password/forgot-password.page';
import { ResetPasswordPage } from './features/auth/reset-password/reset-password.page';
import { ProfilePage } from './features/account/profile.page';
import { AdminPage } from './features/account/admin.page';
import { PropertiesPage } from './features/properties/properties.page';
import { WishlistPage } from './features/properties/wishlist.page';

export const routes: Routes = [
  { path: '', component: HomeRoute, pathMatch: 'full' },
  { path: 'login', component: LoginPage },
  { path: 'register', component: RegisterPage },
  { path: 'forgot-password', component: ForgotPasswordPage },
  { path: 'reset-password', component: ResetPasswordPage },
  { path: 'profile', component: ProfilePage, canActivate: [authGuard] },
  { path: 'admin', component: AdminPage, canActivate: [adminGuard] },
  { path: 'properties', component: PropertiesPage },
  { path: 'properties/:id', component: RoutePage },
  { path: 'wishlist', component: WishlistPage, canActivate: [authGuard] },
  { path: '**', redirectTo: '' },
];
