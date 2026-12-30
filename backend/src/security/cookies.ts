import type { CookieOptions, Response } from 'express';
import type { AppConfig } from '../config.js';

export const AUTH_COOKIE_NAME = 'estatehub_session';
export const CSRF_COOKIE_NAME = 'estatehub_csrf';

export function authCookieOptions(config: AppConfig): CookieOptions {
  return {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
    path: '/api',
  };
}

export function setAuthCookie(
  response: Response,
  config: AppConfig,
  token: string,
  maxAge: number,
): void {
  response.cookie(AUTH_COOKIE_NAME, token, { ...authCookieOptions(config), maxAge });
}

export function clearAuthCookie(response: Response, config: AppConfig): void {
  response.clearCookie(AUTH_COOKIE_NAME, authCookieOptions(config));
}

export function csrfCookieOptions(config: AppConfig): CookieOptions {
  return {
    httpOnly: false,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
    path: '/',
    maxAge: 2 * 60 * 60 * 1000,
  };
}
