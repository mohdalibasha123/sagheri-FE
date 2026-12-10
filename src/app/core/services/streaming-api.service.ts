import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';
import { STOP_ON_AUTH_FAILURE } from '../auth/auth-context';
import { AuthStateService } from '../state/auth-state.service';
import { LanguageStateService } from '../state/language-state.service';
import { ApiResponse } from '../models/api.model';
import { LessonProgress, LessonVideo, OwnedCourse, Playback, ProgressUpdate, SessionState, VideoUpload } from '../models/streaming.model';
import type { BackendCourseDetail, BackendCourseSummary } from './public-content.service';

@Injectable({ providedIn: 'root' })
export class StreamingApiService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthStateService);
  private readonly language = inject(LanguageStateService);

  private request<T>(method: string, path: string, body?: unknown): Observable<T> {
    return this.http.request<ApiResponse<T>>(method, environment.apiBaseUrl + path, {
      body, cache: 'no-store', context: new HttpContext().set(STOP_ON_AUTH_FAILURE, true),
    }).pipe(timeout(12000), map(response => {
      if (!response.success) throw response;
      return response.data;
    }));
  }
  courses(): Observable<OwnedCourse[]> { return this.request('GET', '/user/courses'); }
  adminCourses(): Observable<BackendCourseSummary[]> { return this.request('GET', '/admin/courses'); }
  lessons(course: string): Observable<NonNullable<BackendCourseDetail['lessons']>> {
    return this.request('GET', `/courses/${encodeURIComponent(course)}/lessons`);
  }
  course(id: string): Observable<OwnedCourse> { return this.request('GET', `/user/courses/${encodeURIComponent(id)}`); }
  start(course: string, lesson: string, clientId: string, takeover = false): Observable<Playback> {
    return this.request('POST', `/user/courses/${encodeURIComponent(course)}/lessons/${encodeURIComponent(lesson)}/playback`, { clientId, takeover });
  }
  heartbeat(lease: string, renew: boolean): Observable<Playback> {
    return this.request('POST', `/user/playback/${encodeURIComponent(lease)}/heartbeat?renew=${renew}`, {});
  }
  preview(course: string, lesson: string): Observable<Playback> {
    return this.request('GET', `/courses/${encodeURIComponent(course)}/lessons/${encodeURIComponent(lesson)}/preview`);
  }
  release(lease: string): void {
    this.keepalive('DELETE', `/user/playback/${encodeURIComponent(lease)}`);
  }
  progressKeepalive(course: string, lesson: string, progress: ProgressUpdate): void {
    this.keepalive('PATCH', `/user/courses/${encodeURIComponent(course)}/lessons/${encodeURIComponent(lesson)}/progress`, progress);
  }
  private keepalive(method: string, path: string, body?: unknown): void {
    const token = this.auth.getAccessToken();
    if (!token) return;
    void fetch(environment.apiBaseUrl + path, {
      method, keepalive: true, cache: 'no-store', ...(body ? { body: JSON.stringify(body) } : {}),
      headers: { Authorization: `Bearer ${token}`, 'Accept-Language': this.language.language(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    }).catch(() => {});
  }
  sessions(): Observable<SessionState> { return this.request('GET', '/user/sessions'); }
  revokeSession(id: string): Observable<void> { return this.request('DELETE', `/user/sessions/${encodeURIComponent(id)}`); }
  revokeOthers(): Observable<void> { return this.request('DELETE', '/user/sessions'); }
  progress(course: string, lesson: string, progress: ProgressUpdate): Observable<LessonProgress> {
    return this.request('PATCH', `/user/courses/${encodeURIComponent(course)}/lessons/${encodeURIComponent(lesson)}/progress`, progress);
  }
  upload(lesson: string): Observable<VideoUpload> { return this.request('POST', `/admin/lessons/${encodeURIComponent(lesson)}/video/upload`); }
  video(lesson: string): Observable<LessonVideo> { return this.request('GET', `/admin/lessons/${encodeURIComponent(lesson)}/video`); }
  reconcile(lesson: string): Observable<LessonVideo> { return this.request('POST', `/admin/lessons/${encodeURIComponent(lesson)}/video/reconcile`); }
}
