import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { Property } from '../../data/property';

export interface ApiProperty {
  _id: string;
  title: string;
  description: string;
  category: string;
  propertyType: string;
  listingType: 'Buy' | 'Rent';
  price: number;
  address: string;
  locality: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  latitude?: number;
  longitude?: number;
  bedrooms: number;
  bathrooms: number;
  area: number;
  areaUnit: 'sqft' | 'sqm';
  furnishingStatus: string;
  parkingSpaces: number;
  amenities: string[];
  images: string[];
  mainImageIndex: number;
  status: string;
  isFeatured: boolean;
  isVerified: boolean;
}

export interface PropertyPage {
  properties: ApiProperty[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export type PropertySearchParams = Record<
  string,
  string | number | null | undefined
>;

@Injectable({ providedIn: 'root' })
export class PropertyApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = '/api/properties';

  search(params: PropertySearchParams = {}): Observable<PropertyPage> {
    let httpParams = new HttpParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== null && value !== undefined && value !== '') {
        httpParams = httpParams.set(key, String(value));
      }
    }
    return this.http.get<PropertyPage>(this.apiUrl, { params: httpParams });
  }

  get(id: string): Observable<ApiProperty> {
    return this.http
      .get<{ property: ApiProperty }>(`${this.apiUrl}/${encodeURIComponent(id)}`)
      .pipe(map((response) => response.property));
  }

  toCardProperty(property: ApiProperty): Property {
    const image =
      property.images[property.mainImageIndex] ??
      property.images[0] ??
      '';
    const formattedPrice = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(property.price);
    return {
      id: property._id,
      title: property.title,
      city: property.city,
      locality: property.locality,
      category: property.category,
      purpose: property.listingType,
      price: property.price,
      priceLabel: formattedPrice,
      bedrooms: property.bedrooms,
      bathrooms: property.bathrooms,
      areaSqFt: property.area,
      areaUnit: property.areaUnit,
      image,
      imageAlt: `${property.propertyType} in ${property.locality}, ${property.city}`,
    };
  }
}
