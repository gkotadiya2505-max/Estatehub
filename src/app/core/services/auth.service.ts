import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, shareReplay, switchMap, tap, throwError } from 'rxjs';
import {
  type ApiMessage,
  type AuthResponse,
  type AuthUser,
  getAuthErrorMessage,
} from '../models/user.model';

export interface RegisterRequest {
  name: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
  acceptTerms: boolean;
}

export interface LoginRequest {
  email: string;
  password: string;
  rememberMe: boolean;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = '/api/auth';
  private csrfReady = false;
  private csrfRequest: Observable<void> | null = null;

  readonly user = signal<AuthUser | null>(null);
  readonly statusMessage = signal<string | null>(null);

  restoreSession(): Observable<AuthUser | null> {
    return this.ensureCsrfCookie().pipe(
      switchMap(() => this.http.get<{ user: AuthUser }>(`${this.apiUrl}/me`)),
      map((response) => response.user),
      tap((user) => {
        this.user.set(user);
        this.statusMessage.set(null);
      }),
      catchError((error: unknown) => {
        this.user.set(null);
        if (error instanceof HttpErrorResponse && error.status === 401) {
          this.statusMessage.set(null);
          return of(null);
        }
        this.statusMessage.set(
          getAuthErrorMessage(error, 'Could not connect to the authentication service. Try again later.'),
        );
        return of(null);
      }),
    );
  }

  login(credentials: LoginRequest): Observable<AuthResponse> {
    return this.ensureCsrfCookie().pipe(
      switchMap(() => this.http.post<AuthResponse>(`${this.apiUrl}/login`, credentials)),
      tap((response) => {
        this.user.set(response.user);
        this.statusMessage.set(null);
      }),
    );
  }

  register(request: RegisterRequest): Observable<AuthResponse> {
    return this.ensureCsrfCookie().pipe(
      switchMap(() => this.http.post<AuthResponse>(`${this.apiUrl}/register`, request)),
    );
  }

  logout(): Observable<void> {
    return this.ensureCsrfCookie().pipe(
      switchMap(() => this.http.post<ApiMessage>(`${this.apiUrl}/logout`, {})),
      tap(() => this.user.set(null)),
      map(() => undefined),
    );
  }

  requestPasswordReset(email: string): Observable<ApiMessage> {
    return this.ensureCsrfCookie().pipe(
      switchMap(() => this.http.post<ApiMessage>(`${this.apiUrl}/forgot-password`, { email })),
    );
  }

  resetPassword(token: string, password: string): Observable<ApiMessage> {
    return this.ensureCsrfCookie().pipe(
      switchMap(() =>
        this.http.post<ApiMessage>(`${this.apiUrl}/reset-password`, { token, password }),
      ),
    );
  }

  private ensureCsrfCookie(): Observable<void> {
    if (this.csrfReady) return of(undefined);
    if (this.csrfRequest) return this.csrfRequest;

    const request = this.http.get(`${this.apiUrl}/csrf`).pipe(
      map(() => undefined),
      tap(() => {
        this.csrfReady = true;
      }),
      catchError((error: unknown) => {
        this.csrfReady = false;
        return throwError(() => error);
      }),
      finalize(() => {
        this.csrfRequest = null;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.csrfRequest = request;
    return request;
  }
}
