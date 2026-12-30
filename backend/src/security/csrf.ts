import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { getConfig } from '../config.js';
import { CSRF_COOKIE_NAME, csrfCookieOptions } from './cookies.js';

export function createCsrfToken(secret: string): string {
  const nonce = randomBytes(32).toString('hex');
  const signature = createHmac('sha256', secret).update(nonce).digest('hex');
  return `${nonce}.${signature}`;
}

function isSignedTokenValid(token: string, secret: string): boolean {
  const [nonce, signature] = token.split('.');
  if (!nonce || !signature || !/^[a-f0-9]{64}$/.test(nonce) || !/^[a-f0-9]{64}$/.test(signature)) {
    return false;
  }

  const expected = createHmac('sha256', secret).update(nonce).digest();
  const provided = Buffer.from(signature, 'hex');
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

export const requireCsrf: RequestHandler = (request, response, next) => {
  const config = getConfig();
  const origin = request.get('origin');
  if (origin && origin !== config.frontendUrl) {
    response.status(403).json({
      error: { code: 'ORIGIN_NOT_ALLOWED', message: 'This request origin is not allowed.' },
    });
    return;
  }

  const cookieToken = request.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = request.get('x-csrf-token');
  if (
    !cookieToken ||
    !headerToken ||
    cookieToken !== headerToken ||
    !isSignedTokenValid(cookieToken, config.csrfSecret)
  ) {
    response.status(403).json({
      error: { code: 'CSRF_INVALID', message: 'Security token is missing or invalid. Reload and try again.' },
    });
    return;
  }

  next();
};

export function issueCsrfCookie(config = getConfig()): string {
  return createCsrfToken(config.csrfSecret);
}

export function csrfCookieSettings(config = getConfig()) {
  return csrfCookieOptions(config);
}
