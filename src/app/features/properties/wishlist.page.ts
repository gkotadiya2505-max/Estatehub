import { Component, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../../core/services/auth.service';
import { PropertyApiService } from '../../core/services/property-api.service';
import { WishlistService } from '../../core/services/wishlist.service';
import { getAuthErrorMessage } from '../../core/models/user.model';
import { PropertyCard } from '../../components/property-card/property-card';
import type { Property } from '../../data/property';

@Component({
  imports: [RouterLink, PropertyCard],
  standalone: true,
  templateUrl: './wishlist.page.html',
  styleUrl: './properties.page.css',
})
export class WishlistPage {
  private readonly auth = inject(AuthService);
  private readonly propertiesApi = inject(PropertyApiService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly wishlist = inject(WishlistService);
  protected readonly properties = signal<Property[]>([]);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal('');
  protected readonly actionMessage = signal('');

  constructor() {
    this.wishlist
      .refresh()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.properties.set(
            response.items.flatMap((item) =>
              item.property ? [this.propertiesApi.toCardProperty(item.property)] : [],
            ),
          );
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.errorMessage.set(
            getAuthErrorMessage(error, 'Your saved properties could not be loaded.'),
          );
        },
      });
  }

  protected toggleFavorite(propertyId: string): void {
    if (!this.auth.user()) return;
    this.wishlist
      .remove(propertyId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.properties.update((items) => items.filter((property) => property.id !== propertyId));
          this.actionMessage.set(response.message);
        },
        error: (error: unknown) =>
          this.actionMessage.set(
            getAuthErrorMessage(error, 'The wishlist could not be updated. Please try again.'),
          ),
      });
  }
}
