import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

@Component({
  imports: [RouterLink],
  standalone: true,
  template: `
    <main class="auth-page">
      <section class="auth-card auth-card--wide" aria-labelledby="profile-title">
        <span class="auth-eyebrow">YOUR ESTATEHUB ACCOUNT</span>
        <h1 id="profile-title">My Profile</h1>
        @if (welcome) {
          <p class="auth-message auth-message--success" role="status">You’re signed in successfully.</p>
        }
        @if (user(); as account) {
          <dl class="profile-details">
            <div><dt>Full name</dt><dd>{{ account.name }}</dd></div>
            <div><dt>Email address</dt><dd>{{ account.email }}</dd></div>
            <div><dt>Mobile number</dt><dd>{{ account.phone }}</dd></div>
            <div><dt>Email status</dt><dd>{{ account.isEmailVerified ? 'Verified' : 'Not verified' }}</dd></div>
          </dl>
        }
        <p class="auth-card__bottom"><a routerLink="/" fragment="home">Back to EstateHub</a></p>
      </section>
    </main>
  `,
  styleUrl: '../auth/auth-page.css',
})
export class ProfilePage {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  protected readonly user = this.auth.user;
  protected readonly welcome = this.route.snapshot.queryParamMap.has('welcome');
}
