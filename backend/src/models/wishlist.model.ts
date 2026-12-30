import { model, Schema, Types, type HydratedDocument } from 'mongoose';

export interface WishlistFields {
  user: Types.ObjectId;
  property: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type WishlistDocument = HydratedDocument<WishlistFields>;

const wishlistSchema = new Schema<WishlistFields>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    property: { type: Schema.Types.ObjectId, ref: 'Property', required: true },
  },
  { timestamps: true, versionKey: false },
);

wishlistSchema.index({ user: 1, property: 1 }, { unique: true });
wishlistSchema.index({ user: 1, createdAt: -1 });

export const WishlistModel = model<WishlistFields>('Wishlist', wishlistSchema);
