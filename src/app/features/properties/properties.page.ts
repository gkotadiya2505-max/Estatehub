import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, map, of, switchMap, tap } from 'rxjs';
import { CategoryApiService } from '../../core/services/category-api.service';
import type { PropertyCategory } from '../../core/services/category-api.service';
import { AuthService } from '../../core/services/auth.service';
import { PropertyApiService } from '../../core/services/property-api.service';
import type { PropertyPage, PropertySearchParams } from '../../core/services/property-api.service';
import { WishlistService } from '../../core/services/wishlist.service';
import { getAuthErrorMessage } from '../../core/models/user.model';
import { PropertyCard } from '../../components/property-card/property-card';
import type { Property } from '../../data/property';

interface SearchForm {
  q: string;
  location: string;
  listingType: string;
  category: string;
  propertyType: string;
  minPrice: string;
  maxPrice: string;
  minBedrooms: string;
  minBathrooms: string;
  minArea: string;
  maxArea: string;
  areaUnit: string;
  furnishingStatus: string;
  minParkingSpaces: string;
  amenities: string;
  sort: string;
}

const emptySearch: SearchForm = {
  q: '',
  location: '',
  listingType: '',
  category: '',
  propertyType: '',
  minPrice: '',
  maxPrice: '',
  minBedrooms: '',
  minBathrooms: '',
  minArea: '',
  maxArea: '',
  areaUnit: '',
  furnishingStatus: '',
  minParkingSpaces: '',
  amenities: '',
  sort: 'latest',
};

type SearchResult =
  | { page: PropertyPage; error: null }
  | { page: null; error: unknown };

@Component({
  imports: [FormsModule, RouterLink, PropertyCard],
  standalone: true,
  templateUrl: './properties.page.html',
  styleUrl: './properties.page.css',
})
export class PropertiesPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly propertiesApi = inject(PropertyApiService);
  private readonly categoriesApi = inject(CategoryApiService);
  private readonly auth = inject(AuthService);
  protected readonly wishlist = inject(WishlistService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly categories = signal<PropertyCategory[]>([]);
  protected readonly categoriesErrorMessage = signal('');
  protected readonly properties = signal<Property[]>([]);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal('');
  protected readonly actionMessage = signal('');
  protected readonly page = signal(1);
  protected readonly totalPages = signal(0);
  protected readonly total = signal(0);
  protected readonly filters: SearchForm = { ...emptySearch };
  protected readonly propertyTypes = [
    'House',
    'Apartment',
    'Flat',
    'Villa',
    'Plot / Land',
    'Commercial Property',
    'Office',
    'Shop',
    'Warehouse',
  ];

  constructor() {
    this.categoriesApi
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => this.categories.set(response.categories),
        error: (error: unknown) =>
          this.categoriesErrorMessage.set(
            getAuthErrorMessage(error, 'Property categories could not be loaded.'),
          ),
      });

    if (this.auth.user()) {
      this.wishlist
        .refresh()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          error: (error: unknown) =>
            this.actionMessage.set(
              getAuthErrorMessage(error, 'Your saved properties could not be loaded.'),
            ),
        });
    }

    this.route.queryParamMap
      .pipe(
        map((params) => {
          const query: PropertySearchParams = {};
          for (const key of Object.keys(emptySearch) as (keyof SearchForm)[]) {
            const value = params.get(key);
            this.filters[key] = value ?? emptySearch[key];
            if (value) query[key] = value;
          }
          const page = params.get('page');
          this.page.set(page ? Number(page) : 1);
          query['page'] = this.page();
          query['limit'] = 12;
          return query;
        }),
        tap(() => {
          this.loading.set(true);
          this.errorMessage.set('');
        }),
        switchMap((query) =>
          this.propertiesApi.search(query).pipe(
            map((result): SearchResult => ({ page: result, error: null })),
            catchError((error: unknown) => of({ page: null, error })),
            finalize(() => this.loading.set(false)),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (result.page === null) {
          this.properties.set([]);
          this.total.set(0);
          this.totalPages.set(0);
          this.errorMessage.set(
            getAuthErrorMessage(result.error, 'Properties could not be loaded. Please try again.'),
          );
          return;
        }
        const page = result.page;
        this.properties.set(page.properties.map((property) => this.propertiesApi.toCardProperty(property)));
        this.total.set(page.pagination.total);
        this.totalPages.set(page.pagination.pages);
      });
  }

  protected search(): void {
    this.actionMessage.set('');
    for (const [field, label] of [
      ['minPrice', 'Minimum price'],
      ['maxPrice', 'Maximum price'],
      ['minArea', 'Minimum area'],
      ['maxArea', 'Maximum area'],
    ] as const) {
      const value = this.filters[field];
      if (value && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
        this.actionMessage.set(`${label} must be a valid number greater than or equal to zero.`);
        return;
      }
    }

    const minPrice = Number(this.filters.minPrice);
    const maxPrice = Number(this.filters.maxPrice);
    if (this.filters.minPrice && this.filters.maxPrice && minPrice > maxPrice) {
      this.actionMessage.set('Maximum price must be greater than or equal to minimum price.');
      return;
    }
    const minArea = Number(this.filters.minArea);
    const maxArea = Number(this.filters.maxArea);
    if (this.filters.minArea && this.filters.maxArea && minArea > maxArea) {
      this.actionMessage.set('Maximum area must be greater than or equal to minimum area.');
      return;
    }
    const queryParams: Record<string, string> = {};
    for (const [key, value] of Object.entries(this.filters)) {
      if (value && value !== 'latest') queryParams[key] = value;
    }
    void this.router.navigate(['/properties'], { queryParams });
  }

  protected clearFilters(): void {
    Object.assign(this.filters, emptySearch);
    this.actionMessage.set('');
    void this.router.navigate(['/properties']);
  }

  protected changePage(page: number): void {
    if (page < 1 || page > this.totalPages()) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page },
      queryParamsHandling: 'merge',
    });
  }

  protected toggleFavorite(propertyId: string): void {
    const user = this.auth.user();
    if (!user) {
      void this.router.navigate(['/login'], {
        queryParams: { returnUrl: this.router.url },
      });
      return;
    }

    const request = this.wishlist.has(propertyId)
      ? this.wishlist.remove(propertyId)
      : this.wishlist.add(propertyId);
    this.actionMessage.set('');
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => this.actionMessage.set(response.message),
      error: (error: unknown) =>
        this.actionMessage.set(
          getAuthErrorMessage(error, 'The wishlist could not be updated. Please try again.'),
        ),
    });
  }
}
