import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { getAuthErrorMessage } from '../../../core/models/user.model';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  imports: [ReactiveFormsModule, RouterLink],
  standalone: true,
  templateUrl: './login.page.html',
  styleUrl: '../auth-page.css',
})
export class LoginPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly form = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: ['', Validators.required],
    rememberMe: [false],
  });
  protected readonly showPassword = signal(false);
  protected readonly submitted = signal(false);
  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  constructor() {
    if (this.route.snapshot.queryParamMap.has('registered')) {
      this.notice.set('Registration complete. Log in with your new account.');
    } else if (this.route.snapshot.queryParamMap.has('reset')) {
      this.notice.set('Your password has been updated. Please log in.');
    }
  }

  protected submit(): void {
    this.submitted.set(true);
    this.errorMessage.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(true);
    this.auth
      .login(this.form.getRawValue())
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: () => {
          const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
          const safeReturnUrl =
            returnUrl?.startsWith('/') && !returnUrl.startsWith('//') && !returnUrl.includes('\\')
              ? returnUrl
              : '/profile?welcome=1';
          void this.router.navigateByUrl(safeReturnUrl);
        },
        error: (error: unknown) => {
          this.errorMessage.set(
            getAuthErrorMessage(error, 'Could not log in. Please try again.'),
          );
        },
      });
  }
}
