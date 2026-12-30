import { Component } from '@angular/core';

@Component({
  standalone: true,
  template: `
    <main class="auth-page">
      <section class="auth-card">
        <span class="auth-eyebrow">ESTATEHUB ADMIN</span>
        <h1>Administrator access verified</h1>
        <p class="auth-card__intro">No admin management tools are enabled in this application yet.</p>
      </section>
    </main>
  `,
  styleUrl: '../auth/auth-page.css',
})
export class AdminPage {}
