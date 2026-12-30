import { HydratedDocument, model, Schema } from 'mongoose';

export const USER_ROLES = ['user', 'buyer', 'seller', 'admin', 'super_admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export interface UserFields {
  name: string;
  email: string;
  phone: string;
  password: string;
  role: UserRole;
  isActive: boolean;
  isEmailVerified: boolean;
  sessionVersion: number;
  passwordResetTokenHash?: string;
  passwordResetExpires?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = HydratedDocument<UserFields>;

const userSchema = new Schema<UserFields>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    phone: { type: String, required: true, unique: true, trim: true },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: USER_ROLES, default: 'buyer', required: true },
    isActive: { type: Boolean, default: true, required: true },
    isEmailVerified: { type: Boolean, default: false, required: true },
    sessionVersion: { type: Number, default: 0, select: false, required: true },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
  },
  { timestamps: true, versionKey: false },
);

export const UserModel = model<UserFields>('User', userSchema);
