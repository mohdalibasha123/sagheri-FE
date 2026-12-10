import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  get<T>(path: string, params?: Record<string, string | number | boolean>): Observable<T> {
    return this.request('GET', path, undefined, params);
  }
  post<T>(path: string, body: unknown): Observable<T> {
    return this.request('POST', path, body);
  }
  put<T>(path: string, body: unknown): Observable<T> {
    return this.request('PUT', path, body);
  }
  patch<T>(path: string, body: unknown): Observable<T> {
    return this.request('PATCH', path, body);
  }
  delete<T>(path: string): Observable<T> {
    return this.request('DELETE', path);
  }
  private request<T>(
    method: string,
    path: string,
    body?: unknown,
    params?: Record<string, string | number | boolean>,
  ): Observable<T> {
    return this.http
      .request<T | { success: boolean; data: T }>(method, environment.apiBaseUrl + path, {
        body,
        params: params ? new HttpParams({ fromObject: params }) : undefined,
        cache: 'no-store',
      })
      .pipe(
        timeout(15000),
        map((response) => {
          if (response && typeof response === 'object' && 'success' in response) {
            if (!response.success) throw response;
            return 'data' in response ? (response.data as T) : (undefined as T);
          }
          return response as T;
        }),
      );
  }
}
