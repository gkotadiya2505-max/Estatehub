import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { ApiMessage } from '../models/user.model';
import { ApiProperty } from './property-api.service';

export interface WishlistItem {
  property: ApiProperty | null;
}

export interface WishlistResponse {
  items: WishlistItem[];
  count: number;
}

@Injectable({ providedIn: 'root' })
export class WishlistService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = '/api/wishlist';
  private readonly ids = signal<Set<string>>(new Set());

  readonly propertyIds = this.ids.asReadonly();
  readonly count = computed(() => this.ids().size);

  refresh(): Observable<WishlistResponse> {
    return this.http.get<WishlistResponse>(this.apiUrl).pipe(
      tap((response) => {
        this.ids.set(
          new Set(
            response.items
              .map((item) => item.property?._id)
              .filter((id): id is string => typeof id === 'string'),
          ),
        );
      }),
    );
  }

  add(propertyId: string): Observable<ApiMessage> {
    return this.http.put<ApiMessage>(`${this.apiUrl}/${encodeURIComponent(propertyId)}`, {}).pipe(
      tap(() =>
        this.ids.update((current) => new Set(current).add(propertyId)),
      ),
    );
  }

  remove(propertyId: string): Observable<ApiMessage> {
    return this.http.delete<ApiMessage>(`${this.apiUrl}/${encodeURIComponent(propertyId)}`).pipe(
      tap(() =>
        this.ids.update((current) => {
          const next = new Set(current);
          next.delete(propertyId);
          return next;
        }),
      ),
    );
  }

  clear(): void {
    this.ids.set(new Set());
  }

  has(propertyId: string): boolean {
    return this.ids().has(propertyId);
  }
}
