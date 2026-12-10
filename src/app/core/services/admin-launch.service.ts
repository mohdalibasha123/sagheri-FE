import { Injectable, inject } from '@angular/core';
import { Observable, tap, throwError } from 'rxjs';
import { ApiService } from './api.service';
import { PublicContentService } from './public-content.service';
import { AuthStateService } from '../state/auth-state.service';

@Injectable({ providedIn: 'root' })
export class AdminLaunchService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthStateService);
  private readonly content = inject(PublicContentService);
  get<T>(permission: string, path: string): Observable<T> {
    return this.auth.hasPermission(permission)
      ? this.api.get<T>(path)
      : throwError(() => new Error('ACCESS_DENIED'));
  }
  write<T>(
    permission: string,
    method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
  ): Observable<T> {
    if (!this.auth.hasPermission(permission)) return throwError(() => new Error('ACCESS_DENIED'));
    const request =
      method === 'DELETE'
        ? this.api.delete<T>(path)
        : method === 'PUT'
          ? this.api.put<T>(path, body)
          : method === 'PATCH'
            ? this.api.patch<T>(path, body)
            : this.api.post<T>(path, body);
    return request.pipe(tap(() => this.content.refresh()));
  }
}
