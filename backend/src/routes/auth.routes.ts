import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { isEmailConfigured, type AppConfig } from '../config.js';
import { UserModel, type UserDocument } from '../models/user.model.js';
import { EmailDeliveryError, EmailNotConfiguredError, sendPasswordResetEmail } from '../services/email.service.js';
import { requireAuth, requireRole } from '../security/auth.middleware.js';
import { AUTH_COOKIE_NAME, clearAuthCookie, setAuthCookie } from '../security/cookies.js';
import { csrfCookieSettings, issueCsrfCookie, requireCsrf } from '../security/csrf.js';
import { sendValidationError } from '../http/validation.js';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(128, 'Password must be at most 128 characters.')
  .regex(
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/,
    'Password must include uppercase, lowercase, a number, and a special character.',
  );

const emailSchema = z.string().trim().email('Enter a valid email address.').max(254).transform((email) => email.toLowerCase());

const registrationSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your full name.').max(100),
    email: emailSchema,
    phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number.'),
    password: passwordSchema,
    confirmPassword: z.string().max(128),
    acceptTerms: z.boolean().refine((accepted) => accepted, 'Accept the terms to register.'),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.password !== value.confirmPassword) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmPassword'],
        message: 'Passwords do not match.',
      });
    }
  });

const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, 'Enter your password.').max(128),
    rememberMe: z.boolean().default(false),
  })
  .strict();

const forgotPasswordSchema = z.object({ email: emailSchema }).strict();
const resetPasswordSchema = z
  .object({
    token: z.string().regex(/^[A-Za-z0-9_-]{40,100}$/, 'Reset link is invalid or expired.'),
    password: passwordSchema,
  })
  .strict();

export type PasswordResetMailer = (email: string, resetUrl: string) => Promise<void>;

interface AuthRouterOptions {
  config: AppConfig;
  mailer?: PasswordResetMailer;
}

interface PublicUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserDocument['role'];
  isActive: boolean;
  isEmailVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
}

function toPublicUser(user: UserDocument): PublicUser {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive,
    isEmailVerified: user.isEmailVerified,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function isDuplicateKeyError(error: unknown): error is { code: number; keyPattern?: Record<string, unknown> } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  );
}

function duplicateMessage(error: { keyPattern?: Record<string, unknown> }): string {
  return error.keyPattern?.phone
    ? 'An account already uses this mobile number.'
    : 'An account already uses this email address.';
}

export function createAuthRouter(options: AuthRouterOptions): Router {
  const { config } = options;
  const mailer =
    options.mailer ??
    ((email: string, resetUrl: string) => sendPasswordResetEmail(config, email, resetUrl));
  const router = Router();
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many login attempts. Try again later.' } },
  });
  const forgotPasswordLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 3,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many reset attempts. Try again later.' } },
  });

  router.get('/csrf', (_request, response) => {
    response.cookie('estatehub_csrf', issueCsrfCookie(config), csrfCookieSettings(config));
    response.status(200).json({ csrf: 'issued' });
  });

  router.post('/register', requireCsrf, async (request, response, next) => {
    const parsed = registrationSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error.issues);
      return;
    }

    const { name, email, phone, password } = parsed.data;
    try {
      const emailExists = await UserModel.exists({ email });
      if (emailExists) {
        response.status(409).json({
          error: { code: 'EMAIL_IN_USE', message: 'An account already uses this email address.' },
        });
        return;
      }

      const normalizedPhone = `+91${phone}`;
      const phoneExists = await UserModel.exists({ phone: normalizedPhone });
      if (phoneExists) {
        response.status(409).json({
          error: { code: 'PHONE_IN_USE', message: 'An account already uses this mobile number.' },
        });
        return;
      }

      const passwordHash = await bcrypt.hash(password, 12);
      const user = await UserModel.create({
        name,
        email,
        phone: normalizedPhone,
        password: passwordHash,
        role: 'buyer',
      });
      response.status(201).json({ user: toPublicUser(user), message: 'Registration successful.' });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        response.status(409).json({
          error: { code: error.keyPattern?.phone ? 'PHONE_IN_USE' : 'EMAIL_IN_USE', message: duplicateMessage(error) },
        });
        return;
      }
      next(error);
    }
  });

  router.post('/login', loginLimiter, requireCsrf, async (request, response, next) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error.issues);
      return;
    }

    try {
      const user = await UserModel.findOne({ email: parsed.data.email }).select('+password +sessionVersion');
      const passwordMatches =
        user !== null && (await bcrypt.compare(parsed.data.password, user.password));
      if (!user || !user.isActive || !passwordMatches) {
        response.status(401).json({
          error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' },
        });
        return;
      }

      const lifetimeSeconds = parsed.data.rememberMe
        ? config.rememberMeDays * 24 * 60 * 60
        : config.accessTokenTtlMinutes * 60;
      const token = jwt.sign(
        { sub: user._id.toString(), ver: user.sessionVersion },
        config.jwtSecret,
        { algorithm: 'HS256', expiresIn: lifetimeSeconds },
      );
      setAuthCookie(response, config, token, lifetimeSeconds * 1000);
      response.status(200).json({ user: toPublicUser(user), message: 'Login successful.' });
    } catch (error) {
      next(error);
    }
  });

  router.post('/logout', requireCsrf, async (request, response, next) => {
    const token = request.cookies?.[AUTH_COOKIE_NAME];
    if (token) {
      try {
        const decoded = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
        if (
          typeof decoded !== 'string' &&
          typeof decoded.sub === 'string' &&
          isValidObjectId(decoded.sub)
        ) {
          await UserModel.updateOne({ _id: decoded.sub }, { $inc: { sessionVersion: 1 } });
        }
      } catch (error) {
        if (!(error instanceof jwt.JsonWebTokenError)) {
          next(error);
          return;
        }
      }
    }

    clearAuthCookie(response, config);
    response.status(200).json({ message: 'Logged out.' });
  });

  router.get('/me', requireAuth, (request, response) => {
    response.status(200).json({ user: toPublicUser(request.authUser!) });
  });

  router.post('/forgot-password', forgotPasswordLimiter, requireCsrf, async (request, response, next) => {
    const parsed = forgotPasswordSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error.issues);
      return;
    }
    if (!isEmailConfigured(config)) {
      response.status(503).json({
        error: {
          code: 'EMAIL_NOT_CONFIGURED',
          message: 'Password reset email is not configured. Contact support for help.',
        },
      });
      return;
    }

    try {
      const user = await UserModel.findOne({ email: parsed.data.email });
      if (!user || !user.isActive) {
        response.status(200).json({
          message: 'If an account exists for this address, password reset instructions will be sent.',
        });
        return;
      }

      const resetToken = randomBytes(32).toString('base64url');
      const resetTokenHash = createHash('sha256').update(resetToken).digest('hex');
      const expiresAt = new Date(Date.now() + config.resetTokenTtlMinutes * 60 * 1000);
      await UserModel.updateOne(
        { _id: user._id },
        { passwordResetTokenHash: resetTokenHash, passwordResetExpires: expiresAt },
      );
      const resetUrl = new URL('/reset-password', config.frontendUrl);
      resetUrl.searchParams.set('token', resetToken);

      try {
        await mailer(parsed.data.email, resetUrl.toString());
      } catch (error) {
        await UserModel.updateOne(
          { _id: user._id, passwordResetTokenHash: resetTokenHash },
          { $unset: { passwordResetTokenHash: 1, passwordResetExpires: 1 } },
        );
        if (error instanceof EmailNotConfiguredError || error instanceof EmailDeliveryError) {
          response.status(503).json({
            error: { code: 'EMAIL_DELIVERY_FAILED', message: error.message },
          });
          return;
        }
        next(error);
        return;
      }

      response.status(200).json({
        message: 'If an account exists for this address, password reset instructions will be sent.',
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/reset-password', requireCsrf, async (request, response, next) => {
    const parsed = resetPasswordSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error.issues);
      return;
    }

    try {
      const resetTokenHash = createHash('sha256').update(parsed.data.token).digest('hex');
      const passwordHash = await bcrypt.hash(parsed.data.password, 12);
      const user = await UserModel.findOneAndUpdate(
        {
          passwordResetTokenHash: resetTokenHash,
          passwordResetExpires: { $gt: new Date() },
        },
        {
          password: passwordHash,
          $unset: { passwordResetTokenHash: 1, passwordResetExpires: 1 },
          $inc: { sessionVersion: 1 },
        },
        { returnDocument: 'after', runValidators: true },
      );
      if (!user) {
        response.status(400).json({
          error: { code: 'RESET_TOKEN_INVALID', message: 'Reset link is invalid or expired.' },
        });
        return;
      }
      response.status(200).json({ message: 'Password reset successful. Please log in.' });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

export { requireAuth, requireRole };
