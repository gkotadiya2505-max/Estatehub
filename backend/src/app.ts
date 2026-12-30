import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import { getConfig } from './config.js';
import { adminRouter } from './routes/admin.routes.js';
import { createAppointmentRouter } from './routes/appointment.routes.js';
import { createCategoryRouter } from './routes/category.routes.js';
import { createAuthRouter, type PasswordResetMailer } from './routes/auth.routes.js';
import { createInquiryRouter } from './routes/inquiry.routes.js';
import { createNotificationRouter } from './routes/notification.routes.js';
import { createPropertyRouter } from './routes/property.routes.js';
import { sendPasswordResetEmail } from './services/email.service.js';
import { createWishlistRouter } from './routes/wishlist.routes.js';

interface AppOptions {
  passwordResetMailer?: PasswordResetMailer;
}

export function createApp(options: AppOptions = {}) {
  const config = getConfig();
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: config.frontendUrl,
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
    }),
  );
  app.use((request, response, next) => {
    const origin = request.get('origin');
    if (origin && origin !== config.frontendUrl) {
      response.status(403).json({
        error: { code: 'ORIGIN_NOT_ALLOWED', message: 'This request origin is not allowed.' },
      });
      return;
    }
    next();
  });
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get('/api/health', (_request, response) => {
    response.status(200).json({ status: 'ok' });
  });
  app.use(
    '/api/auth',
    createAuthRouter({
      config,
      mailer:
        options.passwordResetMailer ??
        ((email, resetUrl) => sendPasswordResetEmail(config, email, resetUrl)),
    }),
  );
  app.use('/api/admin', adminRouter);
  app.use('/api/categories', createCategoryRouter());
  app.use('/api/properties', createPropertyRouter());
  app.use('/api/wishlist', createWishlistRouter());
  app.use('/api/inquiries', createInquiryRouter());
  app.use('/api/appointments', createAppointmentRouter());
  app.use('/api/notifications', createNotificationRouter());
  app.use('/api', (_request, response) => {
    response.status(404).json({ error: { code: 'NOT_FOUND', message: 'API endpoint not found.' } });
  });

  const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
    const status =
      typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number'
        ? error.status
        : undefined;
    if (status === 400 || status === 413) {
      response.status(status).json({
        error: {
          code: status === 413 ? 'BODY_TOO_LARGE' : 'INVALID_JSON',
          message: status === 413 ? 'Request body is too large.' : 'Request body is invalid.',
        },
      });
      return;
    }

    console.error('Unexpected API request failure.');
    response.status(500).json({
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected server error occurred.' },
    });
  };
  app.use(errorHandler);

  return app;
}

export const app = createApp();
