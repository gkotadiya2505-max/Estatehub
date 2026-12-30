import { model, Schema, Types, type HydratedDocument } from 'mongoose';

export const NOTIFICATION_TYPES = [
  'inquiry',
  'appointment',
  'appointment_update',
  'property_review',
  'account',
] as const;

export interface NotificationFields {
  user: Types.ObjectId;
  type: (typeof NOTIFICATION_TYPES)[number];
  title: string;
  message: string;
  relatedType?: 'property' | 'inquiry' | 'appointment';
  relatedId?: Types.ObjectId;
  readAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type NotificationDocument = HydratedDocument<NotificationFields>;

const notificationSchema = new Schema<NotificationFields>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 1000 },
    relatedType: { type: String, enum: ['property', 'inquiry', 'appointment'] },
    relatedId: { type: Schema.Types.ObjectId },
    readAt: { type: Date },
  },
  { timestamps: true, versionKey: false },
);

notificationSchema.index({ user: 1, readAt: 1, createdAt: -1 });

export const NotificationModel = model<NotificationFields>('Notification', notificationSchema);
