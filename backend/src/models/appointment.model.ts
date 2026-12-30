import { model, Schema, Types, type HydratedDocument } from 'mongoose';

export const APPOINTMENT_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'cancelled',
  'completed',
] as const;

export interface AppointmentFields {
  buyer: Types.ObjectId;
  seller: Types.ObjectId;
  property: Types.ObjectId;
  preferredAt: Date;
  message: string;
  status: (typeof APPOINTMENT_STATUSES)[number];
  createdAt: Date;
  updatedAt: Date;
}

export type AppointmentDocument = HydratedDocument<AppointmentFields>;

const appointmentSchema = new Schema<AppointmentFields>(
  {
    buyer: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    seller: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    property: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    preferredAt: { type: Date, required: true },
    message: { type: String, trim: true, maxlength: 2000, default: '' },
    status: { type: String, enum: APPOINTMENT_STATUSES, default: 'pending', required: true },
  },
  { timestamps: true, versionKey: false },
);

appointmentSchema.index({ buyer: 1, createdAt: -1 });
appointmentSchema.index({ seller: 1, preferredAt: 1, status: 1 });
appointmentSchema.index(
  { seller: 1, preferredAt: 1 },
  { unique: true, partialFilterExpression: { status: 'approved' } },
);

export const AppointmentModel = model<AppointmentFields>('Appointment', appointmentSchema);
