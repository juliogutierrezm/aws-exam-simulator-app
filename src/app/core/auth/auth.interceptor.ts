import {
  HttpErrorResponse,
  HttpInterceptorFn,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

export function isAuthorizedApiUrl(requestUrl: string, apiBaseUrl: string): boolean {
  try {
    const base = new URL(apiBaseUrl);
    const target = new URL(requestUrl, globalThis.location?.origin ?? base.origin);
    const basePath = base.pathname.replace(/\/$/, '');
    const pathIsWithinBase = !basePath || basePath === '/'
      ? true
      : target.pathname === basePath || target.pathname.startsWith(`${basePath}/`);
    return target.origin === base.origin && pathIsWithinBase;
  } catch {
    return false;
  }
}

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (!isAuthorizedApiUrl(request.url, environment.apiBaseUrl)) return next(request);

  const auth = inject(AuthService);
  return from(auth.getAccessToken()).pipe(
    switchMap(accessToken => next(request.clone({
      setHeaders: { Authorization: `Bearer ${accessToken}` },
    })).pipe(
      catchError((error: unknown) => {
        if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
          return throwError(() => error);
        }

        return from(auth.refreshAccessToken(accessToken)).pipe(
          catchError(refreshError => {
            void auth.expireSession();
            return throwError(() => refreshError);
          }),
          switchMap(refreshedToken => next(request.clone({
            setHeaders: { Authorization: `Bearer ${refreshedToken}` },
          })).pipe(
            catchError((retryError: unknown) => {
              if (retryError instanceof HttpErrorResponse && retryError.status === 401) {
                void auth.expireSession();
              }
              return throwError(() => retryError);
            })),
          ),
        );
      }),
    )),
  );
};
