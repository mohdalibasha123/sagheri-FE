import { HttpInterceptorFn, HttpRequest, HttpHandlerFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthStateService } from '../state/auth-state.service';
import { LanguageStateService } from '../state/language-state.service';
import { environment } from '../../../environments/environment';

export const authInterceptor: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
) => {
  const authState = inject(AuthStateService);
  const language = inject(LanguageStateService);
  const base = new URL(environment.apiBaseUrl, document.baseURI);
  const url = new URL(req.url, document.baseURI);
  if (url.origin !== base.origin || !(url.pathname === base.pathname || url.pathname.startsWith(base.pathname + '/'))) return next(req);
  const token = authState.getAccessToken();
  return next(req.clone({ setHeaders: {
    'Accept-Language': language.language(), ...(token ? { Authorization: `Bearer ${token}` } : {}),
  } }));
};
