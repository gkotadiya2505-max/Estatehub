import { isValidObjectId } from 'mongoose';
import jwt from 'jsonwebtoken';
import type { RequestHandler } from 'express';
import { getConfig } from '../config.js';
import { AUTH_COOKIE_NAME } from './cookies.js';
import { UserModel, type UserRole } from '../models/user.model.js';

export const requireAuth: RequestHandler = async (request, response, next) => {
  const config = getConfig();
  const token = request.cookies?.[AUTH_COOKIE_NAME];
  if (!token) {
    response.status(401).json({ error: { code: 'AUTH_REQUIRED', message: 'Please log in to continue.' } });
    return;
  }

  let userId: string;
  let sessionVersion: number;
  try {
    const decoded = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    if (
      typeof decoded === 'string' ||
      typeof decoded.sub !== 'string' ||
      !isValidObjectId(decoded.sub) ||
      typeof decoded.ver !== 'number'
    ) {
      response.status(401).json({ error: { code: 'SESSION_INVALID', message: 'Your session is invalid.' } });
      return;
    }
    userId = decoded.sub;
    sessionVersion = decoded.ver;
  } catch (error) {
    const expired = error instanceof jwt.TokenExpiredError;
    response.status(401).json({
      error: {
        code: expired ? 'SESSION_EXPIRED' : 'SESSION_INVALID',
        message: expired ? 'Your session has expired. Please log in again.' : 'Your session is invalid.',
      },
    });
    return;
  }

  try {
    const user = await UserModel.findById(userId).select('+sessionVersion');
    if (!user || !user.isActive || sessionVersion !== user.sessionVersion) {
      response.status(401).json({ error: { code: 'AUTH_REQUIRED', message: 'Please log in to continue.' } });
      return;
    }
    request.authUser = user;
    next();
  } catch (error) {
    next(error);
  }
};

export function requireRole(...allowedRoles: UserRole[]): RequestHandler {
  return (request, response, next) => {
    if (!request.authUser) {
      response.status(401).json({ error: { code: 'AUTH_REQUIRED', message: 'Please log in to continue.' } });
      return;
    }
    if (!allowedRoles.includes(request.authUser.role)) {
      response.status(403).json({ error: { code: 'FORBIDDEN', message: 'You do not have permission to access this resource.' } });
      return;
    }
    next();
  };
}
