import { Component, DestroyRef, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, map, of, switchMap, tap } from 'rxjs';
import { DEMO_PROPERTIES } from './data/demo-properties';
import type { Property } from './data/property';
import { PropertyApiService } from './core/services/property-api.service';
import type { ApiProperty } from './core/services/property-api.service';
import { getAuthErrorMessage } from './core/models/user.model';

@Component({
  imports: [DecimalPipe, RouterLink],
  standalone: true,
  templateUrl: './route-page.html',
  styleUrl: './route-page.css',
})
export class RoutePage {
  private readonly route = inject(ActivatedRoute);
  private readonly propertyApi = inject(PropertyApiService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly property = signal<Property | null>(null);
  protected readonly apiProperty = signal<ApiProperty | null>(null);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal('');

  constructor() {
    this.route.paramMap
      .pipe(
        map((params) => params.get('id') ?? ''),
        switchMap((id) => {
          const demo = DEMO_PROPERTIES.find((item) => item.id === id) ?? null;
          this.property.set(demo);
          this.apiProperty.set(null);
          this.errorMessage.set('');
          if (demo) {
            this.loading.set(false);
            return of(null);
          }

          this.loading.set(true);
          return this.propertyApi.get(id).pipe(
            catchError((error: unknown) => {
              this.errorMessage.set(
                getAuthErrorMessage(error, 'This listing could not be loaded. Please try again.'),
              );
              return of(null);
            }),
            tap((property) => this.apiProperty.set(property)),
            finalize(() => this.loading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}

@Component({
  standalone: true,
  template: '',
})
export class HomeRoute {}
