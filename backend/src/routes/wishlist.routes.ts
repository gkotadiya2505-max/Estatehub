import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { PropertyModel } from '../models/property.model.js';
import { WishlistModel } from '../models/wishlist.model.js';
import { requireAuth } from '../security/auth.middleware.js';
import { requireCsrf } from '../security/csrf.js';

const publicPropertyFields =
  '_id title description category propertyType listingType price address locality city state country postalCode bedrooms bathrooms area areaUnit furnishingStatus parkingSpaces amenities images mainImageIndex status isFeatured isVerified owner createdAt updatedAt';

export function createWishlistRouter(): Router {
  const router = Router();

  router.get('/', requireAuth, async (request, response, next) => {
    try {
      const entries = await WishlistModel.find({ user: request.authUser!._id })
        .sort({ createdAt: -1 })
        .populate({
          path: 'property',
          match: { status: 'active', isDeleted: false },
          select: publicPropertyFields,
        })
        .lean();
      const items = entries.filter((entry) => entry.property !== null);
      response.status(200).json({ items, count: items.length });
    } catch (error) {
      next(error);
    }
  });

  router.put(
    '/:propertyId',
    requireAuth,
    requireCsrf,
    async (request, response, next) => {
      if (!isValidObjectId(request.params.propertyId)) {
        response.status(404).json({
          error: { code: 'PROPERTY_NOT_FOUND', message: 'Property not found.' },
        });
        return;
      }
      try {
        const property = await PropertyModel.exists({
          _id: request.params.propertyId,
          status: 'active',
          isDeleted: false,
        });
        if (!property) {
          response.status(404).json({
            error: { code: 'PROPERTY_NOT_FOUND', message: 'Active property not found.' },
          });
          return;
        }
        await WishlistModel.updateOne(
          { user: request.authUser!._id, property: request.params.propertyId },
          { $setOnInsert: { user: request.authUser!._id, property: request.params.propertyId } },
          { upsert: true, runValidators: true },
        );
        response.status(200).json({ message: 'Property saved to your wishlist.' });
      } catch (error) {
        next(error);
      }
    },
  );

  router.delete(
    '/:propertyId',
    requireAuth,
    requireCsrf,
    async (request, response, next) => {
      if (!isValidObjectId(request.params.propertyId)) {
        response.status(404).json({
          error: { code: 'PROPERTY_NOT_FOUND', message: 'Property not found.' },
        });
        return;
      }
      try {
        await WishlistModel.deleteOne({
          user: request.authUser!._id,
          property: request.params.propertyId,
        });
        response.status(200).json({ message: 'Property removed from your wishlist.' });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
