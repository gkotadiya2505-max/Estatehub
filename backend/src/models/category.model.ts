import { model, Schema, type HydratedDocument } from 'mongoose';

export const BUILT_IN_CATEGORIES = [
  { name: 'Residential', slug: 'residential', description: 'Homes for everyday living.' },
  { name: 'Commercial', slug: 'commercial', description: 'Business and retail spaces.' },
  { name: 'Apartments', slug: 'apartments', description: 'Apartments and flats.' },
  { name: 'Villas', slug: 'villas', description: 'Independent villas and houses.' },
  { name: 'Plots', slug: 'plots', description: 'Land and development plots.' },
  { name: 'Farm Houses', slug: 'farm-houses', description: 'Farm houses and rural homes.' },
] as const;

export interface CategoryFields {
  name: string;
  slug: string;
  description: string;
  isActive: boolean;
  sortOrder: number;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type CategoryDocument = HydratedDocument<CategoryFields>;

const categorySchema = new Schema<CategoryFields>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      unique: true,
    },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    isActive: { type: Boolean, default: true, required: true },
    sortOrder: { type: Number, default: 0, min: 0, max: 10000 },
    isDeleted: { type: Boolean, default: false, required: true, index: true },
  },
  { timestamps: true, versionKey: false },
);

categorySchema.index({ isActive: 1, isDeleted: 1, sortOrder: 1 });

export const CategoryModel = model<CategoryFields>('Category', categorySchema);
