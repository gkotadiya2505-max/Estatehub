import { Router } from 'express';
import { BUILT_IN_CATEGORIES, CategoryModel } from '../models/category.model.js';
import { PropertyModel } from '../models/property.model.js';

export function createCategoryRouter(): Router {
  const router = Router();

  router.get('/', async (_request, response, next) => {
    try {
      const [customCategories, counts] = await Promise.all([
        CategoryModel.find({ isActive: true, isDeleted: false })
          .sort({ sortOrder: 1, name: 1 })
          .lean(),
        PropertyModel.aggregate([
          { $match: { status: 'active', isDeleted: false } },
          { $group: { _id: '$category', count: { $sum: 1 } } },
        ]),
      ]);
      const propertyCounts = new Map<string, number>(
        counts.map((item: { _id: string; count: number }) => [item._id, item.count]),
      );
      const categories = [
        ...BUILT_IN_CATEGORIES.map((category) => ({
          ...category,
          isActive: true,
          isBuiltIn: true,
          propertyCount: propertyCounts.get(category.slug) ?? 0,
        })),
        ...customCategories.map((category) => ({
          ...category,
          isBuiltIn: false,
          propertyCount: propertyCounts.get(category.slug) ?? 0,
        })),
      ];
      response.status(200).json({ categories });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
