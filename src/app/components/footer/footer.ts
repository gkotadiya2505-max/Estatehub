import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';

@Component({
  imports: [RouterLink],
  selector: 'app-footer',
  standalone: true,
  templateUrl: './footer.html',
})
export class Footer {
  protected readonly openLegal = signal<'privacy' | 'terms' | null>(null);
  private readonly router = inject(Router);

  constructor() {
    this.openPolicyFromFragment(this.router.parseUrl(this.router.url).fragment);
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        this.openPolicyFromFragment(this.router.parseUrl(event.urlAfterRedirects).fragment);
      });
  }

  protected openPolicy(policy: 'privacy' | 'terms'): void {
    this.openLegal.set(policy);
  }

  private openPolicyFromFragment(fragment: string | null): void {
    this.openLegal.set(fragment === 'privacy' || fragment === 'terms' ? fragment : null);
  }
}
