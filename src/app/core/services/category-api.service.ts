import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

export interface PropertyCategory {
  name: string;
  slug: string;
  description: string;
  propertyCount: number;
  isActive: boolean;
  isBuiltIn: boolean;
}

@Injectable({ providedIn: 'root' })
export class CategoryApiService {
  private readonly http = inject(HttpClient);

  list(): Observable<{ categories: PropertyCategory[] }> {
    return this.http.get<{ categories: PropertyCategory[] }>('/api/categories');
  }
}
