import 'dotenv/config';
import { z } from 'zod';

const environmentSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  CSRF_SECRET: z.string().min(32, 'CSRF_SECRET must be at least 32 characters'),
  FRONTEND_URL: z.string().url(),
  COOKIE_SAME_SITE: z.enum(['strict', 'lax', 'none']).default('lax'),
  ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
  REMEMBER_ME_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  RESET_TOKEN_TTL_MINUTES: z.coerce.number().int().min(5).max(120).default(30),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
});

export type AppConfig = ReturnType<typeof getConfig>;

export function getConfig() {
  const parsed = environmentSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid backend environment configuration: ${details}`);
  }

  const env = parsed.data;
  return {
    port: env.PORT,
    nodeEnv: env.NODE_ENV,
    mongoUri: env.MONGODB_URI,
    jwtSecret: env.JWT_SECRET,
    csrfSecret: env.CSRF_SECRET,
    frontendUrl: env.FRONTEND_URL,
    cookieSameSite: env.COOKIE_SAME_SITE,
    cookieSecure: env.NODE_ENV === 'production' || env.COOKIE_SAME_SITE === 'none',
    accessTokenTtlMinutes: env.ACCESS_TOKEN_TTL_MINUTES,
    rememberMeDays: env.REMEMBER_ME_DAYS,
    resetTokenTtlMinutes: env.RESET_TOKEN_TTL_MINUTES,
    smtpHost: env.SMTP_HOST,
    smtpPort: env.SMTP_PORT,
    smtpSecure: env.SMTP_SECURE,
    smtpUser: env.SMTP_USER,
    smtpPassword: env.SMTP_PASSWORD,
    emailFrom: env.EMAIL_FROM,
  };
}

export function isEmailConfigured(config: AppConfig): boolean {
  return Boolean(config.smtpHost && config.smtpUser && config.smtpPassword && config.emailFrom);
}
