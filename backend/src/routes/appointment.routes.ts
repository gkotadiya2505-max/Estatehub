import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { AppointmentModel, APPOINTMENT_STATUSES } from '../models/appointment.model.js';
import { NotificationModel } from '../models/notification.model.js';
import { PropertyModel } from '../models/property.model.js';
import { requireAuth, requireRole } from '../security/auth.middleware.js';
import { requireCsrf } from '../security/csrf.js';
import { sendValidationError } from '../http/validation.js';

const appointmentInputSchema = z.object({
  propertyId: z.string().regex(/^[a-f\d]{24}$/i),
  preferredAt: z.string().datetime({ offset: true }),
  message: z.string().trim().max(2000).default(''),
}).strict();
const appointmentStatusSchema = z.object({
  status: z.enum(['approved', 'rejected', 'cancelled', 'completed']),
}).strict();
const propertyProjection = '_id title category propertyType listingType price city locality images mainImageIndex';
const userProjection = '_id name';

function isFutureAppointment(value: string): boolean {
  const appointmentTime = Date.parse(value);
  return Number.isFinite(appointmentTime) && appointmentTime > Date.now();
}

export function createAppointmentRouter(): Router {
  const router = Router();

  router.post('/', requireAuth, requireCsrf, async (request, response, next) => {
    const parsed = appointmentInputSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error.issues, 'Please check the appointment details.');
      return;
    }
    if (!isFutureAppointment(parsed.data.preferredAt)) {
      response.status(400).json({
        error: {
          code: 'APPOINTMENT_DATE_INVALID',
          message: 'Choose a future appointment date and time.',
        },
        fields: { preferredAt: 'Appointment date must be in the future.' },
      });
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
          error: { code: 'PROPERTY_NOT_FOUND', message: 'This property is not accepting appointments.' },
        });
        return;
      }
      if (property.owner.equals(request.authUser!._id)) {
        response.status(400).json({
          error: {
            code: 'SELF_APPOINTMENT',
            message: 'You cannot request a visit to your own property.',
          },
        });
        return;
      }
      const preferredAt = new Date(parsed.data.preferredAt);
      const conflictingAppointment = await AppointmentModel.exists({
        seller: property.owner,
        preferredAt,
        status: 'approved',
      });
      if (conflictingAppointment) {
        response.status(409).json({
          error: {
            code: 'APPOINTMENT_TIME_UNAVAILABLE',
            message: 'That time is already booked. Choose another appointment time.',
          },
        });
        return;
      }

      const appointment = await AppointmentModel.create({
        buyer: request.authUser!._id,
        seller: property.owner,
        property: property._id,
        preferredAt,
        message: parsed.data.message,
      });
      await NotificationModel.create({
        user: property.owner,
        type: 'appointment',
        title: 'New property visit request',
        message: `${request.authUser!.name} requested a visit for ${property.title}.`,
        relatedType: 'appointment',
        relatedId: appointment._id,
      });
      response.status(201).json({ appointment, message: 'Your visit request was sent to the seller.' });
    } catch (error) {
      next(error);
    }
  });

  router.get('/mine', requireAuth, async (request, response, next) => {
    try {
      const appointments = await AppointmentModel.find({ buyer: request.authUser!._id })
        .populate('property', propertyProjection)
        .populate('seller', userProjection)
        .sort({ preferredAt: 1 })
        .lean();
      response.status(200).json({ appointments });
    } catch (error) {
      next(error);
    }
  });

  router.get('/seller', requireAuth, requireRole('seller', 'admin', 'super_admin'), async (request, response, next) => {
    try {
      const appointments = await AppointmentModel.find({ seller: request.authUser!._id })
        .populate('property', propertyProjection)
        .populate('buyer', userProjection)
        .sort({ preferredAt: 1 })
        .lean();
      response.status(200).json({ appointments });
    } catch (error) {
      next(error);
    }
  });

  router.patch(
    '/:id/status',
    requireAuth,
    requireCsrf,
    async (request, response, next) => {
      if (!isValidObjectId(request.params.id)) {
        response.status(404).json({
          error: { code: 'APPOINTMENT_NOT_FOUND', message: 'Appointment not found.' },
        });
        return;
      }
      const parsed = appointmentStatusSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error.issues, 'Choose a valid appointment status.');
        return;
      }
      try {
        const appointment = await AppointmentModel.findById(request.params.id);
        if (!appointment) {
          response.status(404).json({
            error: { code: 'APPOINTMENT_NOT_FOUND', message: 'Appointment not found.' },
          });
          return;
        }
        const isBuyer = appointment.buyer.equals(request.authUser!._id);
        const isSeller = appointment.seller.equals(request.authUser!._id);
        const isAdmin =
          request.authUser!.role === 'admin' || request.authUser!.role === 'super_admin';
        const nextStatus = parsed.data.status;
        if (
          (!isBuyer && !isSeller && !isAdmin) ||
          (nextStatus === 'cancelled' && !isBuyer && !isAdmin) ||
          (nextStatus !== 'cancelled' && !isSeller && !isAdmin)
        ) {
          response.status(403).json({
            error: { code: 'FORBIDDEN', message: 'You cannot change this appointment status.' },
          });
          return;
        }
        if (nextStatus === 'approved' && appointment.status !== 'pending') {
          response.status(409).json({
            error: { code: 'INVALID_APPOINTMENT_TRANSITION', message: 'Only pending appointments can be approved.' },
          });
          return;
        }
        if (nextStatus === 'rejected' && appointment.status !== 'pending') {
          response.status(409).json({
            error: { code: 'INVALID_APPOINTMENT_TRANSITION', message: 'Only pending appointments can be rejected.' },
          });
          return;
        }
        if (nextStatus === 'completed' && appointment.status !== 'approved') {
          response.status(409).json({
            error: { code: 'INVALID_APPOINTMENT_TRANSITION', message: 'Only approved appointments can be completed.' },
          });
          return;
        }
        if (
          nextStatus === 'cancelled' &&
          appointment.status !== 'pending' &&
          appointment.status !== 'approved'
        ) {
          response.status(409).json({
            error: { code: 'INVALID_APPOINTMENT_TRANSITION', message: 'This appointment can no longer be cancelled.' },
          });
          return;
        }

        appointment.status = nextStatus;
        try {
          await appointment.save();
        } catch (error) {
          if (isDuplicateKeyError(error)) {
            response.status(409).json({
              error: {
                code: 'APPOINTMENT_TIME_UNAVAILABLE',
                message: 'That time has already been booked. Choose another appointment time.',
              },
            });
            return;
          }
          throw error;
        }
        const recipient = isBuyer ? appointment.seller : appointment.buyer;
        await NotificationModel.create({
          user: recipient,
          type: 'appointment_update',
          title: 'Appointment status updated',
          message: `The appointment status is now ${nextStatus}.`,
          relatedType: 'appointment',
          relatedId: appointment._id,
        });
        response.status(200).json({ appointment, message: 'Appointment status updated.' });
      } catch (error) {
        next(error);
      }
    },
  );

  router.patch(
    '/:id/reschedule',
    requireAuth,
    requireCsrf,
    async (request, response, next) => {
      if (!isValidObjectId(request.params.id)) {
        response.status(404).json({
          error: { code: 'APPOINTMENT_NOT_FOUND', message: 'Appointment not found.' },
        });
        return;
      }
      const parsed = z.object({
        preferredAt: z.string().datetime({ offset: true }),
        message: z.string().trim().max(2000).optional(),
      }).strict().safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error.issues, 'Please check the new appointment time.');
        return;
      }
      if (!isFutureAppointment(parsed.data.preferredAt)) {
        response.status(400).json({
          error: {
            code: 'APPOINTMENT_DATE_INVALID',
            message: 'Choose a future appointment date and time.',
          },
        });
        return;
      }
      try {
        const appointment = await AppointmentModel.findById(request.params.id);
        if (!appointment) {
          response.status(404).json({
            error: { code: 'APPOINTMENT_NOT_FOUND', message: 'Appointment not found.' },
          });
          return;
        }
        const isBuyer = appointment.buyer.equals(request.authUser!._id);
        const isSeller = appointment.seller.equals(request.authUser!._id);
        const isAdmin =
          request.authUser!.role === 'admin' || request.authUser!.role === 'super_admin';
        if (!isBuyer && !isSeller && !isAdmin) {
          response.status(403).json({
            error: { code: 'FORBIDDEN', message: 'You cannot reschedule this appointment.' },
          });
          return;
        }
        if (appointment.status !== 'pending' && appointment.status !== 'approved') {
          response.status(409).json({
            error: { code: 'INVALID_APPOINTMENT_TRANSITION', message: 'This appointment cannot be rescheduled.' },
          });
          return;
        }
        const preferredAt = new Date(parsed.data.preferredAt);
        const conflictingAppointment = await AppointmentModel.exists({
          _id: { $ne: appointment._id },
          seller: appointment.seller,
          preferredAt,
          status: 'approved',
        });
        if (conflictingAppointment) {
          response.status(409).json({
            error: {
              code: 'APPOINTMENT_TIME_UNAVAILABLE',
              message: 'That time is already booked. Choose another appointment time.',
            },
          });
          return;
        }
        appointment.preferredAt = preferredAt;
        appointment.status = 'pending';
        if (parsed.data.message !== undefined) appointment.message = parsed.data.message;
        await appointment.save();
        await NotificationModel.create({
          user: isBuyer ? appointment.seller : appointment.buyer,
          type: 'appointment_update',
          title: 'Appointment rescheduled',
          message: 'An appointment was rescheduled and needs confirmation.',
          relatedType: 'appointment',
          relatedId: appointment._id,
        });
        response.status(200).json({ appointment, message: 'Appointment rescheduled for confirmation.' });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
}

export { APPOINTMENT_STATUSES };
