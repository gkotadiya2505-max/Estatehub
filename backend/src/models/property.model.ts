import { model, Schema, Types, type HydratedDocument } from 'mongoose';

export const PROPERTY_TYPES = [
  'House',
  'Apartment',
  'Flat',
  'Villa',
  'Plot / Land',
  'Commercial Property',
  'Office',
  'Shop',
  'Warehouse',
] as const;
export const LISTING_TYPES = ['Buy', 'Rent'] as const;
export const LISTING_STATUSES = [
  'pending',
  'active',
  'rejected',
  'unpublished',
  'sold',
  'rented',
] as const;
export const AREA_UNITS = ['sqft', 'sqm'] as const;
export const FURNISHING_STATUSES = ['unfurnished', 'semi-furnished', 'furnished'] as const;

export type PropertyFields = {
  owner: Types.ObjectId;
  title: string;
  description: string;
  category: string;
  propertyType: (typeof PROPERTY_TYPES)[number];
  listingType: (typeof LISTING_TYPES)[number];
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
  areaUnit: (typeof AREA_UNITS)[number];
  furnishingStatus: (typeof FURNISHING_STATUSES)[number];
  parkingSpaces: number;
  amenities: string[];
  images: string[];
  mainImageIndex: number;
  status: (typeof LISTING_STATUSES)[number];
  isFeatured: boolean;
  isVerified: boolean;
  reviewedBy?: Types.ObjectId;
  reviewedAt?: Date;
  reviewNote?: string;
  isDeleted: boolean;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type PropertyDocument = HydratedDocument<PropertyFields>;

const propertySchema = new Schema<PropertyFields>(
  {
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, minlength: 5, maxlength: 120 },
    description: { type: String, required: true, trim: true, minlength: 30, maxlength: 10000 },
    category: { type: String, required: true, trim: true, lowercase: true, index: true },
    propertyType: { type: String, enum: PROPERTY_TYPES, required: true },
    listingType: { type: String, enum: LISTING_TYPES, required: true },
    price: { type: Number, required: true, min: 1 },
    address: { type: String, required: true, trim: true, maxlength: 200 },
    locality: { type: String, required: true, trim: true, maxlength: 100 },
    city: { type: String, required: true, trim: true, maxlength: 100, index: true },
    state: { type: String, required: true, trim: true, maxlength: 100, index: true },
    country: { type: String, required: true, trim: true, maxlength: 100 },
    postalCode: { type: String, required: true, trim: true, maxlength: 12 },
    latitude: { type: Number, min: -90, max: 90 },
    longitude: { type: Number, min: -180, max: 180 },
    bedrooms: { type: Number, required: true, min: 0, max: 100 },
    bathrooms: { type: Number, required: true, min: 0, max: 100 },
    area: { type: Number, required: true, min: 1 },
    areaUnit: { type: String, enum: AREA_UNITS, required: true },
    furnishingStatus: { type: String, enum: FURNISHING_STATUSES, required: true },
    parkingSpaces: { type: Number, required: true, min: 0, max: 50, default: 0 },
    amenities: { type: [String], default: [] },
    images: { type: [String], default: [] },
    mainImageIndex: { type: Number, min: 0, default: 0 },
    status: { type: String, enum: LISTING_STATUSES, default: 'pending', required: true },
    isFeatured: { type: Boolean, default: false, required: true },
    isVerified: { type: Boolean, default: false, required: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    reviewNote: { type: String, maxlength: 1000 },
    isDeleted: { type: Boolean, default: false, required: true, index: true },
    deletedAt: { type: Date },
  },
  { timestamps: true, versionKey: false },
);

propertySchema.index({ status: 1, isDeleted: 1, listingType: 1, city: 1, price: 1 });
propertySchema.index({ owner: 1, isDeleted: 1, createdAt: -1 });

export const PropertyModel = model<PropertyFields>('Property', propertySchema);
