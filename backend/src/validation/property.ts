import { z } from 'zod';
import type { PropertyFields } from '../models/property.model.js';
import {
  AREA_UNITS,
  FURNISHING_STATUSES,
  LISTING_TYPES,
  PROPERTY_TYPES,
} from '../models/property.model.js';

export interface PropertyFilter {
  status?: PropertyFields['status'];
  isDeleted?: boolean;
  title?: string | RegExp;
  description?: string | RegExp;
  address?: string | RegExp;
  locality?: string | RegExp;
  city?: string | RegExp;
  state?: string | RegExp;
  category?: string;
  listingType?: PropertyFields['listingType'];
  propertyType?: PropertyFields['propertyType'];
  price?: number | { $gte?: number; $lte?: number };
  bedrooms?: number | { $gte?: number };
  bathrooms?: number | { $gte?: number };
  area?: number | { $gte?: number; $lte?: number };
  areaUnit?: PropertyFields['areaUnit'];
  furnishingStatus?: PropertyFields['furnishingStatus'];
  parkingSpaces?: number | { $gte?: number };
  amenities?: string[] | { $all: string[] };
  $and?: PropertyFilter[];
  $or?: PropertyFilter[];
}

const imageUrlSchema = z
  .string()
  .url()
  .refine((value) => new URL(value).protocol === 'https:', 'Property images must use HTTPS.');

const propertyFieldsSchema = z
  .object({
    title: z.string().trim().min(5).max(120),
    description: z.string().trim().min(30).max(10000),
    category: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80),
    propertyType: z.enum(PROPERTY_TYPES),
    listingType: z.enum(LISTING_TYPES),
    price: z.number().finite().positive().max(10_000_000_000),
    address: z.string().trim().min(3).max(200),
    locality: z.string().trim().min(2).max(100),
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().min(2).max(100),
    country: z.string().trim().min(2).max(100),
    postalCode: z.string().trim().regex(/^[A-Za-z0-9 -]{3,12}$/),
    latitude: z.number().finite().min(-90).max(90).optional(),
    longitude: z.number().finite().min(-180).max(180).optional(),
    bedrooms: z.number().int().min(0).max(100),
    bathrooms: z.number().int().min(0).max(100),
    area: z.number().finite().positive().max(10_000_000),
    areaUnit: z.enum(AREA_UNITS),
    furnishingStatus: z.enum(FURNISHING_STATUSES),
    parkingSpaces: z.number().int().min(0).max(50).default(0),
    amenities: z.array(z.string().trim().min(1).max(80)).max(40).default([]),
    images: z.array(imageUrlSchema).max(20).default([]),
    mainImageIndex: z.number().int().min(0).max(19).default(0),
  })
  .strict();

function validateCoordinates(
  value: { latitude?: number; longitude?: number; images?: string[]; mainImageIndex?: number },
  context: z.RefinementCtx,
): void {
  if ((value.latitude === undefined) !== (value.longitude === undefined)) {
    context.addIssue({
      code: 'custom',
      path: ['latitude'],
      message: 'Latitude and longitude must be provided together.',
    });
  }
  if (
    value.images &&
    value.mainImageIndex !== undefined &&
    !isValidMainImageIndex(value.images, value.mainImageIndex)
  ) {
    context.addIssue({
      code: 'custom',
      path: ['mainImageIndex'],
      message: 'Main image must refer to an image in the gallery.',
    });
  }
}

export function isValidMainImageIndex(
  images: readonly string[],
  mainImageIndex: number,
): boolean {
  return (
    mainImageIndex >= 0 &&
    (images.length === 0 ? mainImageIndex === 0 : mainImageIndex < images.length)
  );
}

export const createPropertySchema = propertyFieldsSchema.superRefine(validateCoordinates);
export const updatePropertySchema = propertyFieldsSchema
  .partial()
  .strict()
  .superRefine(validateCoordinates)
  .refine((value) => Object.keys(value).length > 0, 'At least one property field is required.');

export type CreatePropertyInput = z.infer<typeof createPropertySchema>;

const searchQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  location: z.string().trim().max(120).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  listingType: z.enum(LISTING_TYPES).optional(),
  propertyType: z.enum(PROPERTY_TYPES).optional(),
  category: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80).optional(),
  minPrice: z.coerce.number().finite().min(0).optional(),
  maxPrice: z.coerce.number().finite().min(0).optional(),
  minBedrooms: z.coerce.number().int().min(0).max(100).optional(),
  minBathrooms: z.coerce.number().int().min(0).max(100).optional(),
  minArea: z.coerce.number().finite().min(0).optional(),
  maxArea: z.coerce.number().finite().min(0).optional(),
  areaUnit: z.enum(AREA_UNITS).optional(),
  furnishingStatus: z.enum(FURNISHING_STATUSES).optional(),
  minParkingSpaces: z.coerce.number().int().min(0).max(50).optional(),
  amenities: z.string().trim().max(1000).optional(),
  sort: z.enum(['latest', 'oldest', 'price_asc', 'price_desc']).default('latest'),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
}).strict();

export type PropertySearchInput = z.infer<typeof searchQuerySchema>;

function escapedRegex(value: string): RegExp {
  return new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
}

export function parsePropertySearch(query: unknown):
  | { success: true; input: PropertySearchInput; filter: PropertyFilter }
  | { success: false; issues: z.ZodIssue[] } {
  const parsed = searchQuerySchema.safeParse(query);
  if (!parsed.success) return { success: false, issues: parsed.error.issues };

  const input = parsed.data;
  const filter: PropertyFilter = {
    status: 'active',
    isDeleted: false,
  };
  const clauses: PropertyFilter[] = [];

  if (input.q) {
    const expression = escapedRegex(input.q);
    clauses.push({
      $or: [
        { title: expression },
        { description: expression },
        { address: expression },
        { locality: expression },
        { city: expression },
        { state: expression },
      ],
    });
  }
  if (input.location) {
    const expression = escapedRegex(input.location);
    clauses.push({
      $or: [
        { address: expression },
        { locality: expression },
        { city: expression },
        { state: expression },
      ],
    });
  }
  if (input.city) filter.city = escapedRegex(input.city);
  if (input.state) filter.state = escapedRegex(input.state);
  if (input.listingType) filter.listingType = input.listingType;
  if (input.propertyType) filter.propertyType = input.propertyType;
  if (input.category) filter.category = input.category;
  if (input.minPrice !== undefined || input.maxPrice !== undefined) {
    filter.price = {};
    if (input.minPrice !== undefined) filter.price.$gte = input.minPrice;
    if (input.maxPrice !== undefined) filter.price.$lte = input.maxPrice;
  }
  if (input.minBedrooms !== undefined) filter.bedrooms = { $gte: input.minBedrooms };
  if (input.minBathrooms !== undefined) filter.bathrooms = { $gte: input.minBathrooms };
  if (input.minArea !== undefined || input.maxArea !== undefined) {
    filter.area = {};
    if (input.minArea !== undefined) filter.area.$gte = input.minArea;
    if (input.maxArea !== undefined) filter.area.$lte = input.maxArea;
  }
  if (input.areaUnit) filter.areaUnit = input.areaUnit;
  if (input.furnishingStatus) filter.furnishingStatus = input.furnishingStatus;
  if (input.minParkingSpaces !== undefined) {
    filter.parkingSpaces = { $gte: input.minParkingSpaces };
  }
  if (input.amenities) {
    const requestedAmenities = [...new Set(input.amenities.split(',').map((item) => item.trim()).filter(Boolean))];
    if (requestedAmenities.length > 0) filter.amenities = { $all: requestedAmenities };
  }
  if (
    input.minPrice !== undefined &&
    input.maxPrice !== undefined &&
    input.minPrice > input.maxPrice
  ) {
    return {
      success: false,
      issues: [
        {
          code: 'custom',
          path: ['maxPrice'],
          message: 'Maximum price must be greater than or equal to minimum price.',
        },
      ],
    };
  }
  if (
    input.minArea !== undefined &&
    input.maxArea !== undefined &&
    input.minArea > input.maxArea
  ) {
    return {
      success: false,
      issues: [
        {
          code: 'custom',
          path: ['maxArea'],
          message: 'Maximum area must be greater than or equal to minimum area.',
        },
      ],
    };
  }
  if (clauses.length > 0) filter.$and = clauses;

  return { success: true, input, filter };
}

export function propertySort(sort: PropertySearchInput['sort']): Record<string, 1 | -1> {
  switch (sort) {
    case 'oldest':
      return { createdAt: 1 as const };
    case 'price_asc':
      return { price: 1 as const, createdAt: -1 as const };
    case 'price_desc':
      return { price: -1 as const, createdAt: -1 as const };
    case 'latest':
      return { createdAt: -1 as const };
  }
}
