import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthStateService } from '../state/auth-state.service';
import { APP_ROUTES } from '../constants/app-routes';
import { ApiError } from '../models/api.model';
import { TokenSessionService } from '../auth/token-session.service';
import { STOP_ON_AUTH_FAILURE } from '../auth/auth-context';

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const authState = inject(AuthStateService);
  const tokens = inject(TokenSessionService);
  const requestToken = req.headers.get('Authorization')?.replace(/^Bearer /, '') ?? null;

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      const apiError: ApiError = {
        status: error.status,
        message: error.error?.message ?? 'An unexpected error occurred',
        errors: error.error?.errors,
        code: error.error?.code,
      };

      if (error.status === 401 && requestToken && requestToken === authState.getAccessToken()) {
        if (!req.context.get(STOP_ON_AUTH_FAILURE) && apiError.code !== 'SESSION_REVOKED' && !/\/auth\/(login|register|refresh|logout)$/.test(req.url) && authState.getRefreshToken()) {
          return tokens.refresh(requestToken).pipe(
            catchError(() => {
              if (authState.getAccessToken() === requestToken) {
                authState.clearUser('revoked');
                router.navigate([APP_ROUTES.LOGIN]);
              }
              return throwError(() => apiError);
            }),
            switchMap(response => next(req.clone({ setHeaders: { Authorization: `Bearer ${response.accessToken ?? response.token}` } })).pipe(
              catchError(retryError => {
                if (retryError.status === 401 && authState.getAccessToken() === (response.accessToken ?? response.token)) {
                  authState.clearUser('revoked');
                  router.navigate([APP_ROUTES.LOGIN]);
                }
                return throwError(() => ({ status: retryError.status, code: retryError.error?.code, message: retryError.error?.message ?? apiError.message }));
              }),
            )),
          );
        }
        authState.clearUser('revoked');
        router.navigate([APP_ROUTES.LOGIN]);
      }

      return throwError(() => apiError);
    }),
  );
};
