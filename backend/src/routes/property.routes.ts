import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { BUILT_IN_CATEGORIES, CategoryModel } from '../models/category.model.js';
import { PropertyModel } from '../models/property.model.js';
import { requireAuth, requireRole } from '../security/auth.middleware.js';
import { requireCsrf } from '../security/csrf.js';
import { sendValidationError } from '../http/validation.js';
import {
  createPropertySchema,
  isValidMainImageIndex,
  parsePropertySearch,
  propertySort,
  updatePropertySchema,
} from '../validation/property.js';

const publicPropertyFields =
  '_id title description category propertyType listingType price address locality city state country postalCode latitude longitude bedrooms bathrooms area areaUnit furnishingStatus parkingSpaces amenities images mainImageIndex status isFeatured isVerified owner createdAt updatedAt';
const builtInCategorySlugs = new Set<string>(
  BUILT_IN_CATEGORIES.map((category) => category.slug),
);

async function categoryIsAvailable(slug: string): Promise<boolean> {
  if (builtInCategorySlugs.has(slug)) return true;
  return Boolean(await CategoryModel.exists({ slug, isActive: true, isDeleted: false }));
}

export function createPropertyRouter(): Router {
  const router = Router();
  const sellerAccess = requireRole('seller', 'admin', 'super_admin');

  router.get('/', async (request, response, next) => {
    const parsed = parsePropertySearch(request.query);
    if (!parsed.success) {
      sendValidationError(response, parsed.issues);
      return;
    }

    try {
      const { input, filter } = parsed;
      const [properties, total] = await Promise.all([
        PropertyModel.find(filter)
          .select(publicPropertyFields)
          .populate('owner', 'name')
          .sort(propertySort(input.sort))
          .skip((input.page - 1) * input.limit)
          .limit(input.limit)
          .lean(),
        PropertyModel.countDocuments(filter),
      ]);
      response.status(200).json({
        properties,
        pagination: {
          page: input.page,
          limit: input.limit,
          total,
          pages: Math.ceil(total / input.limit),
        },
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/mine', requireAuth, sellerAccess, async (request, response, next) => {
    try {
      const properties = await PropertyModel.find({
        owner: request.authUser!._id,
        isDeleted: false,
      })
        .sort({ updatedAt: -1 })
        .lean();
      response.status(200).json({ properties });
    } catch (error) {
      next(error);
    }
  });

  router.post('/', requireAuth, sellerAccess, requireCsrf, async (request, response, next) => {
    const parsed = createPropertySchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error.issues, 'Please check the provided property information.');
      return;
    }

    try {
      if (!(await categoryIsAvailable(parsed.data.category))) {
        response.status(400).json({
          error: { code: 'CATEGORY_UNAVAILABLE', message: 'Choose an active property category.' },
          fields: { category: 'This category is unavailable.' },
        });
        return;
      }
      const property = await PropertyModel.create({
        ...parsed.data,
        owner: request.authUser!._id,
        status: 'pending',
      });
      response.status(201).json({
        property,
        message: 'Property submitted for review.',
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:id', async (request, response, next) => {
    if (!isValidObjectId(request.params.id)) {
      response.status(404).json({
        error: { code: 'PROPERTY_NOT_FOUND', message: 'Property not found.' },
      });
      return;
    }

    try {
      const property = await PropertyModel.findOne({
        _id: request.params.id,
        status: 'active',
        isDeleted: false,
      })
        .select(publicPropertyFields)
        .populate('owner', 'name')
        .lean();
      if (!property) {
        response.status(404).json({
          error: { code: 'PROPERTY_NOT_FOUND', message: 'Property not found.' },
        });
        return;
      }
      response.status(200).json({ property });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:id', requireAuth, sellerAccess, requireCsrf, async (request, response, next) => {
    if (!isValidObjectId(request.params.id)) {
      response.status(404).json({
        error: { code: 'PROPERTY_NOT_FOUND', message: 'Property not found.' },
      });
      return;
    }
    const parsed = updatePropertySchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error.issues, 'Please check the provided property information.');
      return;
    }

    try {
      const property = await PropertyModel.findOne({
        _id: request.params.id,
        owner: request.authUser!._id,
        isDeleted: false,
      });
      if (!property) {
        response.status(404).json({
          error: { code: 'PROPERTY_NOT_FOUND', message: 'Property not found.' },
        });
        return;
      }

      if (
        parsed.data.category &&
        !(await categoryIsAvailable(parsed.data.category))
      ) {
        response.status(400).json({
          error: { code: 'CATEGORY_UNAVAILABLE', message: 'Choose an active property category.' },
          fields: { category: 'This category is unavailable.' },
        });
        return;
      }

      const mergedImages = parsed.data.images ?? property.images;
      const mergedMainImageIndex = parsed.data.mainImageIndex ?? property.mainImageIndex;
      if (!isValidMainImageIndex(mergedImages, mergedMainImageIndex)) {
        sendValidationError(response, [
          {
            path: ['mainImageIndex'],
            message: 'Main image must refer to an image in the gallery.',
          },
        ]);
        return;
      }

      Object.assign(property, parsed.data);
      property.status = 'pending';
      property.isVerified = false;
      property.reviewedBy = undefined;
      property.reviewedAt = undefined;
      property.reviewNote = undefined;
      await property.save();
      response.status(200).json({ property, message: 'Property updated and submitted for review.' });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/:id/close',
    requireAuth,
    sellerAccess,
    requireCsrf,
    async (request, response, next) => {
      if (!isValidObjectId(request.params.id)) {
        response.status(404).json({
          error: { code: 'PROPERTY_NOT_FOUND', message: 'Property not found.' },
        });
        return;
      }
      if (request.body?.status !== 'sold' && request.body?.status !== 'rented') {
        response.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: 'Choose sold or rented as the final status.' },
        });
        return;
      }

      try {
        const property = await PropertyModel.findOne({
          _id: request.params.id,
          owner: request.authUser!._id,
          isDeleted: false,
          status: 'active',
        });
        if (!property) {
          response.status(404).json({
            error: { code: 'PROPERTY_NOT_FOUND', message: 'Active property not found.' },
          });
          return;
        }
        const allowedFinalStatus = property.listingType === 'Buy' ? 'sold' : 'rented';
        if (request.body.status !== allowedFinalStatus) {
          response.status(400).json({
            error: {
              code: 'INVALID_LISTING_STATUS',
              message: `A ${property.listingType.toLowerCase()} listing can only be marked ${allowedFinalStatus}.`,
            },
          });
          return;
        }
        property.status = allowedFinalStatus;
        await property.save();
        response.status(200).json({ property, message: 'Listing status updated.' });
      } catch (error) {
        next(error);
      }
    },
  );

  router.delete('/:id', requireAuth, sellerAccess, requireCsrf, async (request, response, next) => {
    if (!isValidObjectId(request.params.id)) {
      response.status(404).json({
        error: { code: 'PROPERTY_NOT_FOUND', message: 'Property not found.' },
      });
      return;
    }

    try {
      const property = await PropertyModel.findOne({
        _id: request.params.id,
        owner: request.authUser!._id,
        isDeleted: false,
      });
      if (!property) {
        response.status(404).json({
          error: { code: 'PROPERTY_NOT_FOUND', message: 'Property not found.' },
        });
        return;
      }
      property.isDeleted = true;
      property.deletedAt = new Date();
      property.status = 'unpublished';
      await property.save();
      response.status(200).json({ message: 'Property removed from public listings.' });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

