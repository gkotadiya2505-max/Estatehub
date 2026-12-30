import { DOCUMENT } from '@angular/common';
import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

const csrfCookieName = 'estatehub_csrf';
const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/')) return next(request);

  const document = inject(DOCUMENT);
  let headers = request.headers;
  if (!safeMethods.has(request.method.toUpperCase())) {
    const csrfCookie = document.cookie
      .split(';')
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith(`${csrfCookieName}=`));
    if (csrfCookie) {
      headers = headers.set(
        'X-CSRF-Token',
        decodeURIComponent(csrfCookie.slice(csrfCookieName.length + 1)),
      );
    }
  }

  return next(request.clone({ headers, withCredentials: true }));
};
