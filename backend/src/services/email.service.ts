import nodemailer from 'nodemailer';
import { isEmailConfigured, type AppConfig } from '../config.js';

export class EmailNotConfiguredError extends Error {
  constructor() {
    super('Password reset email is not configured.');
    this.name = 'EmailNotConfiguredError';
  }
}

export class EmailDeliveryError extends Error {
  constructor() {
    super('Password reset email could not be delivered.');
    this.name = 'EmailDeliveryError';
  }
}

export async function sendPasswordResetEmail(
  config: AppConfig,
  email: string,
  resetUrl: string,
): Promise<void> {
  if (!isEmailConfigured(config)) {
    throw new EmailNotConfiguredError();
  }

  const transporter = nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpSecure,
    auth: { user: config.smtpUser, pass: config.smtpPassword },
  });

  try {
    await transporter.sendMail({
      from: config.emailFrom,
      to: email,
      subject: 'Reset your EstateHub password',
      text: `Use this link within ${config.resetTokenTtlMinutes} minutes to reset your password: ${resetUrl}`,
      html: `<p>Use this link within ${config.resetTokenTtlMinutes} minutes to reset your password:</p><p><a href="${resetUrl}">Reset password</a></p>`,
    });
  } catch {
    throw new EmailDeliveryError();
  }
}
