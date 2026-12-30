import { model, Schema, Types, type HydratedDocument } from 'mongoose';

export const INQUIRY_STATUSES = [
  'pending',
  'contacted',
  'in_progress',
  'completed',
  'closed',
] as const;

export interface InquiryFields {
  buyer: Types.ObjectId;
  seller: Types.ObjectId;
  property: Types.ObjectId;
  message: string;
  status: (typeof INQUIRY_STATUSES)[number];
  createdAt: Date;
  updatedAt: Date;
}

export type InquiryDocument = HydratedDocument<InquiryFields>;

const inquirySchema = new Schema<InquiryFields>(
  {
    buyer: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    seller: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    property: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    message: { type: String, required: true, trim: true, minlength: 10, maxlength: 3000 },
    status: { type: String, enum: INQUIRY_STATUSES, default: 'pending', required: true },
  },
  { timestamps: true, versionKey: false },
);

inquirySchema.index({ buyer: 1, createdAt: -1 });
inquirySchema.index({ seller: 1, status: 1, createdAt: -1 });

export const InquiryModel = model<InquiryFields>('Inquiry', inquirySchema);
