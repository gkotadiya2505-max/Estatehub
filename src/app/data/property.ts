export type PropertyPurpose = 'Buy' | 'Rent';

export interface Property {
  id: string;
  title: string;
  city: string;
  locality: string;
  category: string;
  purpose: PropertyPurpose;
  price: number;
  priceLabel: string;
  bedrooms: number;
  bathrooms: number;
  areaSqFt: number;
  areaUnit?: 'sqft' | 'sqm';
  image: string;
  imageAlt: string;
}
