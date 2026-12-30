import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { NotificationModel } from '../models/notification.model.js';
import { requireAuth } from '../security/auth.middleware.js';
import { requireCsrf } from '../security/csrf.js';

export function createNotificationRouter(): Router {
  const router = Router();

  router.get('/', requireAuth, async (request, response, next) => {
    const rawLimit = request.query['limit'];
    const limit = rawLimit === undefined ? 25 : Number(rawLimit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      response.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Limit must be between 1 and 100.' },
      });
      return;
    }
    try {
      const [notifications, unreadCount] = await Promise.all([
        NotificationModel.find({ user: request.authUser!._id })
          .sort({ createdAt: -1 })
          .limit(limit)
          .lean(),
        NotificationModel.countDocuments({ user: request.authUser!._id, readAt: { $exists: false } }),
      ]);
      response.status(200).json({ notifications, unreadCount });
    } catch (error) {
      next(error);
    }
  });

  router.patch(
    '/read-all',
    requireAuth,
    requireCsrf,
    async (request, response, next) => {
      try {
        const result = await NotificationModel.updateMany(
          { user: request.authUser!._id, readAt: { $exists: false } },
          { $set: { readAt: new Date() } },
        );
        response.status(200).json({ updated: result.modifiedCount });
      } catch (error) {
        next(error);
      }
    },
  );

  router.patch(
    '/:id/read',
    requireAuth,
    requireCsrf,
    async (request, response, next) => {
      if (!isValidObjectId(request.params.id)) {
        response.status(404).json({
          error: { code: 'NOTIFICATION_NOT_FOUND', message: 'Notification not found.' },
        });
        return;
      }
      try {
        const notification = await NotificationModel.findOneAndUpdate(
          { _id: request.params.id, user: request.authUser!._id },
          { $set: { readAt: new Date() } },
          { returnDocument: 'after' },
        );
        if (!notification) {
          response.status(404).json({
            error: { code: 'NOTIFICATION_NOT_FOUND', message: 'Notification not found.' },
          });
          return;
        }
        response.status(200).json({ notification });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
