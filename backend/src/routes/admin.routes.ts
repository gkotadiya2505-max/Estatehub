import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { BUILT_IN_CATEGORIES, CategoryModel } from '../models/category.model.js';
import { LISTING_STATUSES, PropertyModel } from '../models/property.model.js';
import { USER_ROLES, UserModel } from '../models/user.model.js';
import { requireAuth, requireRole } from '../security/auth.middleware.js';
import { requireCsrf } from '../security/csrf.js';
import { sendValidationError } from '../http/validation.js';

const router = Router();
const adminAccess = [requireAuth, requireRole('admin', 'super_admin')];
const superAdminAccess = [requireAuth, requireRole('super_admin')];
const builtInCategorySlugs = new Set<string>(
  BUILT_IN_CATEGORIES.map((category) => category.slug),
);
const propertyListSchema = z.object({
  status: z.enum(LISTING_STATUSES).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
}).strict();
const userListSchema = z.object({
  q: z.string().trim().max(120).optional(),
  role: z.enum(USER_ROLES).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
}).strict();
const categoryInputSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80),
  description: z.string().trim().max(500).default(''),
  sortOrder: z.number().int().min(0).max(10000).default(0),
}).strict();
const categoryUpdateSchema = categoryInputSchema.partial().strict();

function escapedRegex(value: string): RegExp {
  return new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
}

router.get('/session', ...adminAccess, (_request, response) => {
  response.status(200).json({ authorized: true });
});

router.get('/users', ...adminAccess, async (request, response, next) => {
  const parsed = userListSchema.safeParse(request.query);
  if (!parsed.success) {
    sendValidationError(response, parsed.error.issues);
    return;
  }
  const { q, role, page, limit } = parsed.data;
  const filter = {
    ...(role ? { role } : {}),
    ...(q
      ? {
          $or: [
            { name: escapedRegex(q) },
            { email: escapedRegex(q) },
          ],
        }
      : {}),
  };
  try {
    const [users, total] = await Promise.all([
      UserModel.find(filter)
        .select('_id name email phone role isActive isEmailVerified createdAt updatedAt')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      UserModel.countDocuments(filter),
    ]);
    response.status(200).json({
      users,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    next(error);
  }
});

router.patch('/users/:id/role', ...superAdminAccess, requireCsrf, async (request, response, next) => {
  if (!isValidObjectId(request.params.id)) {
    response.status(404).json({
      error: { code: 'USER_NOT_FOUND', message: 'User not found.' },
    });
    return;
  }
  const parsed = z.object({
    role: z.enum(['buyer', 'seller', 'admin', 'super_admin']),
  }).strict().safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error.issues);
    return;
  }

  try {
    const user = await UserModel.findByIdAndUpdate(
      request.params.id,
      { $set: { role: parsed.data.role }, $inc: { sessionVersion: 1 } },
      { returnDocument: 'after', runValidators: true },
    ).select('_id name email role isActive');
    if (!user) {
      response.status(404).json({
        error: { code: 'USER_NOT_FOUND', message: 'User not found.' },
      });
      return;
    }
    response.status(200).json({ user, message: 'User role updated. Their current session was revoked.' });
  } catch (error) {
    next(error);
  }
});

router.get('/properties', ...adminAccess, async (request, response, next) => {
  const parsed = propertyListSchema.safeParse(request.query);
  if (!parsed.success) {
    sendValidationError(response, parsed.error.issues);
    return;
  }
  const { status, page, limit } = parsed.data;
  const filter = {
    isDeleted: false,
    ...(status ? { status } : {}),
  };
  try {
    const [properties, total] = await Promise.all([
      PropertyModel.find(filter)
        .populate('owner', 'name email')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      PropertyModel.countDocuments(filter),
    ]);
    response.status(200).json({
      properties,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    next(error);
  }
});

router.patch(
  '/properties/:id/review',
  ...adminAccess,
  requireCsrf,
  async (request, response, next) => {
    if (!isValidObjectId(request.params.id)) {
      response.status(404).json({
        error: { code: 'PROPERTY_NOT_FOUND', message: 'Property not found.' },
      });
      return;
    }
    const parsed = z.object({
      status: z.enum(['active', 'rejected']),
      reviewNote: z.string().trim().max(1000).default(''),
    }).strict().safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error.issues);
      return;
    }

    try {
      const property = await PropertyModel.findOne({
        _id: request.params.id,
        isDeleted: false,
      });
      if (!property) {
        response.status(404).json({
          error: { code: 'PROPERTY_NOT_FOUND', message: 'Property not found.' },
        });
        return;
      }
      property.status = parsed.data.status;
      property.isVerified = parsed.data.status === 'active';
      property.reviewedBy = request.authUser!._id;
      property.reviewedAt = new Date();
      property.reviewNote = parsed.data.reviewNote;
      await property.save();
      response.status(200).json({
        property,
        message: parsed.data.status === 'active' ? 'Property approved.' : 'Property rejected.',
      });
    } catch (error) {
      next(error);
    }
  },
);

router.patch(
  '/properties/:id/featured',
  ...adminAccess,
  requireCsrf,
  async (request, response, next) => {
    if (!isValidObjectId(request.params.id)) {
      response.status(404).json({
        error: { code: 'PROPERTY_NOT_FOUND', message: 'Property not found.' },
      });
      return;
    }
    const parsed = z.object({ isFeatured: z.boolean() }).strict().safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error.issues);
      return;
    }
    try {
      const property = await PropertyModel.findOneAndUpdate(
        { _id: request.params.id, isDeleted: false, status: 'active' },
        { $set: { isFeatured: parsed.data.isFeatured } },
        { returnDocument: 'after', runValidators: true },
      );
      if (!property) {
        response.status(404).json({
          error: { code: 'ACTIVE_PROPERTY_NOT_FOUND', message: 'Active property not found.' },
        });
        return;
      }
      response.status(200).json({ property, message: 'Featured status updated.' });
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  '/properties/:id/restore',
  ...superAdminAccess,
  requireCsrf,
  async (request, response, next) => {
    if (!isValidObjectId(request.params.id)) {
      response.status(404).json({
        error: { code: 'PROPERTY_NOT_FOUND', message: 'Property not found.' },
      });
      return;
    }
    try {
      const property = await PropertyModel.findOneAndUpdate(
        { _id: request.params.id, isDeleted: true },
        { $set: { isDeleted: false, deletedAt: null, status: 'pending', isVerified: false } },
        { returnDocument: 'after', runValidators: true },
      );
      if (!property) {
        response.status(404).json({
          error: { code: 'DELETED_PROPERTY_NOT_FOUND', message: 'Deleted property not found.' },
        });
        return;
      }
      response.status(200).json({ property, message: 'Property restored and submitted for review.' });
    } catch (error) {
      next(error);
    }
  },
);

router.get('/categories', ...adminAccess, async (_request, response, next) => {
  try {
    const categories = await CategoryModel.find({ isDeleted: false })
      .sort({ sortOrder: 1, name: 1 })
      .lean();
    response.status(200).json({ categories });
  } catch (error) {
    next(error);
  }
});

router.post('/categories', ...adminAccess, requireCsrf, async (request, response, next) => {
  const parsed = categoryInputSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error.issues);
    return;
  }
  if (builtInCategorySlugs.has(parsed.data.slug)) {
    response.status(409).json({
      error: { code: 'CATEGORY_RESERVED', message: 'That category is built into EstateHub.' },
    });
    return;
  }
  try {
    const category = await CategoryModel.create(parsed.data);
    response.status(201).json({ category });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
      response.status(409).json({
        error: { code: 'CATEGORY_EXISTS', message: 'A category already uses that slug.' },
      });
      return;
    }
    next(error);
  }
});

router.patch('/categories/:id', ...adminAccess, requireCsrf, async (request, response, next) => {
  if (!isValidObjectId(request.params.id)) {
    response.status(404).json({
      error: { code: 'CATEGORY_NOT_FOUND', message: 'Category not found.' },
    });
    return;
  }
  const parsed = categoryUpdateSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error.issues);
    return;
  }
  if (Object.keys(parsed.data).length === 0) {
    response.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Provide at least one category field to update.' },
    });
    return;
  }
  if (parsed.data.slug && builtInCategorySlugs.has(parsed.data.slug)) {
    response.status(409).json({
      error: { code: 'CATEGORY_RESERVED', message: 'That category slug is built into EstateHub.' },
    });
    return;
  }
  try {
    const category = await CategoryModel.findOneAndUpdate(
      { _id: request.params.id, isDeleted: false },
      { $set: parsed.data },
      { returnDocument: 'after', runValidators: true },
    );
    if (!category) {
      response.status(404).json({
        error: { code: 'CATEGORY_NOT_FOUND', message: 'Category not found.' },
      });
      return;
    }
    response.status(200).json({ category });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
      response.status(409).json({
        error: { code: 'CATEGORY_EXISTS', message: 'A category already uses that slug.' },
      });
      return;
    }
    next(error);
  }
});

router.delete('/categories/:id', ...adminAccess, requireCsrf, async (request, response, next) => {
  if (!isValidObjectId(request.params.id)) {
    response.status(404).json({
      error: { code: 'CATEGORY_NOT_FOUND', message: 'Category not found.' },
    });
    return;
  }
  try {
    const category = await CategoryModel.findOne({ _id: request.params.id, isDeleted: false });
    if (!category) {
      response.status(404).json({
        error: { code: 'CATEGORY_NOT_FOUND', message: 'Category not found.' },
      });
      return;
    }
    if (builtInCategorySlugs.has(category.slug)) {
      response.status(409).json({
        error: { code: 'CATEGORY_RESERVED', message: 'Built-in categories cannot be deleted.' },
      });
      return;
    }
    const propertiesUsingCategory = await PropertyModel.exists({
      category: category.slug,
      isDeleted: false,
    });
    if (propertiesUsingCategory) {
      response.status(409).json({
        error: {
          code: 'CATEGORY_IN_USE',
          message: 'Move or remove the category from its property listings before deleting it.',
        },
      });
      return;
    }
    category.isDeleted = true;
    category.isActive = false;
    await category.save();
    response.status(200).json({ message: 'Category deleted.' });
  } catch (error) {
    next(error);
  }
});

export { router as adminRouter };
