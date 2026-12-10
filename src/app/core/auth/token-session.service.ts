import { HttpBackend, HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, finalize, firstValueFrom, shareReplay, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LoginResponse } from '../models/auth.model';
import { AuthStateService } from '../state/auth-state.service';
import { LanguageStateService } from '../state/language-state.service';

@Injectable({ providedIn: 'root' })
export class TokenSessionService {
  private readonly http = new HttpClient(inject(HttpBackend));
  private readonly state = inject(AuthStateService);
  private readonly language = inject(LanguageStateService);
  private refreshing?: Observable<LoginResponse>;

  refresh(failedToken: string | null): Observable<LoginResponse> {
    if (this.refreshing) return this.refreshing;
    const initiatingSession = this.state.currentSessionId();
    const initiatingUser = this.state.currentUser()?.id;
    const run = async (): Promise<LoginResponse> => {
      if (this.state.currentSessionId() !== initiatingSession || this.state.currentUser()?.id !== initiatingUser) throw new Error('SESSION_CHANGED');
      const current = this.state.getAccessToken();
      if (current && current !== failedToken && this.state.currentUser()) {
        return { accessToken: current, user: this.state.currentUser()!, sessionId: this.state.currentSessionId() ?? undefined };
      }
      const refreshToken = this.state.getRefreshToken();
      if (!refreshToken) throw new Error('AUTH_REQUIRED');
      const sessionId = this.state.currentSessionId();
      const response = await firstValueFrom(this.http.post<{ data: LoginResponse }>(
        `${environment.apiBaseUrl}/auth/refresh`, { refreshToken }, {
          headers: { 'Accept-Language': this.language.language() }, cache: 'no-store',
        }).pipe(timeout(12000)));
      if (this.state.getRefreshToken() !== refreshToken || this.state.currentSessionId() !== sessionId) throw new Error('SESSION_CHANGED');
      const data = response.data;
      const token = data.accessToken ?? data.token;
      if (!token || !data.refreshToken || !data.user) throw new Error('INVALID_AUTH_RESPONSE');
      this.state.setUser(data.user, token, data.refreshToken, data.sessionId ?? sessionId);
      return data;
    };
    this.refreshing = defer(async () => {
      if (navigator.locks) return await navigator.locks.request('sagheri-auth-refresh', run);
      return await run();
    }).pipe(finalize(() => { this.refreshing = undefined; }), shareReplay({ bufferSize: 1, refCount: false }));
    return this.refreshing;
  }

  revoke(token: string): void {
    this.http.post(`${environment.apiBaseUrl}/auth/logout`, {}, {
      headers: new HttpHeaders({ Authorization: `Bearer ${token}`, 'Accept-Language': this.language.language() }),
      cache: 'no-store',
    }).pipe(timeout(10000)).subscribe({ error: () => {} });
  }
}
