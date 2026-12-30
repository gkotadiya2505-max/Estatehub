import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { InquiryModel, INQUIRY_STATUSES } from '../models/inquiry.model.js';
import { NotificationModel } from '../models/notification.model.js';
import { PropertyModel } from '../models/property.model.js';
import { requireAuth, requireRole } from '../security/auth.middleware.js';
import { requireCsrf } from '../security/csrf.js';
import { sendValidationError } from '../http/validation.js';

const inquirySchema = z.object({
  propertyId: z.string().regex(/^[a-f\d]{24}$/i),
  message: z.string().trim().min(10).max(3000),
}).strict();
const sellerStatusSchema = z.object({
  status: z.enum(INQUIRY_STATUSES.filter((status) => status !== 'pending')),
}).strict();
const propertyProjection = '_id title category propertyType listingType price city locality images mainImageIndex';
const userProjection = '_id name';

export function createInquiryRouter(): Router {
  const router = Router();

  router.post('/', requireAuth, requireCsrf, async (request, response, next) => {
    const parsed = inquirySchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error.issues, 'Please check your inquiry details.');
      return;
    }

    try {
      const property = await PropertyModel.findOne({
        _id: parsed.data.propertyId,
        status: 'active',
        isDeleted: false,
      }).select('_id owner title');
      if (!property) {
        response.status(404).json({
          error: { code: 'PROPERTY_NOT_FOUND', message: 'This property is not accepting inquiries.' },
        });
        return;
      }
      if (property.owner.equals(request.authUser!._id)) {
        response.status(400).json({
          error: { code: 'SELF_INQUIRY', message: 'You cannot send an inquiry about your own property.' },
        });
        return;
      }

      const inquiry = await InquiryModel.create({
        buyer: request.authUser!._id,
        seller: property.owner,
        property: property._id,
        message: parsed.data.message,
      });
      await NotificationModel.create({
        user: property.owner,
        type: 'inquiry',
        title: 'New property inquiry',
        message: `${request.authUser!.name} sent an inquiry about ${property.title}.`,
        relatedType: 'inquiry',
        relatedId: inquiry._id,
      });
      response.status(201).json({ inquiry, message: 'Your inquiry was sent to the property seller.' });
    } catch (error) {
      next(error);
    }
  });

  router.get('/mine', requireAuth, async (request, response, next) => {
    try {
      const inquiries = await InquiryModel.find({ buyer: request.authUser!._id })
        .populate('property', propertyProjection)
        .populate('seller', userProjection)
        .sort({ createdAt: -1 })
        .lean();
      response.status(200).json({ inquiries });
    } catch (error) {
      next(error);
    }
  });

  router.get('/seller', requireAuth, requireRole('seller', 'admin', 'super_admin'), async (request, response, next) => {
    try {
      const inquiries = await InquiryModel.find({ seller: request.authUser!._id })
        .populate('property', propertyProjection)
        .populate('buyer', userProjection)
        .sort({ createdAt: -1 })
        .lean();
      response.status(200).json({ inquiries });
    } catch (error) {
      next(error);
    }
  });

  router.patch(
    '/:id/status',
    requireAuth,
    requireRole('seller', 'admin', 'super_admin'),
    requireCsrf,
    async (request, response, next) => {
      if (!isValidObjectId(request.params.id)) {
        response.status(404).json({
          error: { code: 'INQUIRY_NOT_FOUND', message: 'Inquiry not found.' },
        });
        return;
      }
      const parsed = sellerStatusSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error.issues, 'Choose a valid inquiry status.');
        return;
      }
      try {
        const inquiry = await InquiryModel.findOneAndUpdate(
          { _id: request.params.id, seller: request.authUser!._id },
          { $set: { status: parsed.data.status } },
          { returnDocument: 'after', runValidators: true },
        );
        if (!inquiry) {
          response.status(404).json({
            error: { code: 'INQUIRY_NOT_FOUND', message: 'Inquiry not found.' },
          });
          return;
        }
        await NotificationModel.create({
          user: inquiry.buyer,
          type: 'inquiry',
          title: 'Inquiry status updated',
          message: `The seller updated your inquiry to ${parsed.data.status.replace('_', ' ')}.`,
          relatedType: 'inquiry',
          relatedId: inquiry._id,
        });
        response.status(200).json({ inquiry, message: 'Inquiry status updated.' });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
