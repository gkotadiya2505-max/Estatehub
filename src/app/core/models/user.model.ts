export type UserRole = 'user' | 'buyer' | 'seller' | 'admin' | 'super_admin';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  isEmailVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  user: AuthUser;
  message: string;
}

export interface ApiMessage {
  message: string;
}

export interface ApiErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
  };
  fields?: Record<string, string>;
}

export function getAuthErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === 'object' && error !== null && 'error' in error) {
    const body = error.error;
    if (typeof body === 'object' && body !== null && 'error' in body) {
      const details = body.error;
      const fieldErrors =
        'fields' in body &&
        typeof body.fields === 'object' &&
        body.fields !== null &&
        !Array.isArray(body.fields)
          ? Object.entries(body.fields)
              .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
              .map(([field, message]) => `${field}: ${message}`)
          : [];
      if (
        typeof details === 'object' &&
        details !== null &&
        'message' in details &&
        typeof details.message === 'string'
      ) {
        return fieldErrors.length
          ? `${details.message} ${fieldErrors.join(' ')}`
          : details.message;
      }

      if (fieldErrors.length) return fieldErrors.join(' ');
    }

    if (typeof body === 'object' && body !== null && 'message' in body && typeof body.message === 'string') {
      return body.message;
    }
  }
  return fallback;
}
