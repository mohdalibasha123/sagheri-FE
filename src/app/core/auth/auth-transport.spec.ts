import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { authInterceptor } from '../interceptors/auth.interceptor';
import { errorInterceptor } from '../interceptors/error.interceptor';
import { UserRole } from '../enums';
import { AuthStateService } from '../state/auth-state.service';
import { StreamingApiService } from '../services/streaming-api.service';
import { sessionDate } from '../models/streaming.model';

describe('Session-aware HTTP transport', () => {
  let http: HttpClient, backend: HttpTestingController, state: AuthStateService;
  const user = { id: 'user', email: 'user@example.com', roles: [UserRole.CUSTOMER], permissions: [], createdAt: '' };
  const base = environment.apiBaseUrl;
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor,errorInterceptor])), provideHttpClientTesting()] });
    http = TestBed.inject(HttpClient); backend = TestBed.inject(HttpTestingController); state = TestBed.inject(AuthStateService);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    state.setUser(user, 'access-1','refresh-1','session-1');
  });
  afterEach(() => { backend.verify(); localStorage.clear(); });

  it('sends bearer and language only to the configured API origin and path', () => {
    http.get(base + '/user/sessions').subscribe();
    const request = backend.expectOne(base + '/user/sessions');
    expect(request.request.headers.get('Authorization')).toBe('Bearer access-1');
    expect(request.request.headers.get('Accept-Language')).toBe('ar'); request.flush({});
    http.put('https://upload.example.com/temporary', 'video').subscribe();
    const upload = backend.expectOne('https://upload.example.com/temporary');
    expect(upload.request.headers.has('Authorization')).toBe(false); expect(upload.request.headers.has('Accept-Language')).toBe(false); upload.flush({});
    http.get('/assets/content-fallback.json').subscribe();
    const asset = backend.expectOne('/assets/content-fallback.json'); expect(asset.request.headers.has('Authorization')).toBe(false); asset.flush({});
  });
  it('serializes refresh and rotates credentials within the same session', async () => {
    http.get(base + '/first').subscribe(); http.get(base + '/second').subscribe();
    backend.expectOne(base + '/first').flush({}, { status:401,statusText:'Unauthorized' });
    backend.expectOne(base + '/second').flush({}, { status:401,statusText:'Unauthorized' });
    await new Promise(resolve => setTimeout(resolve, 0));
    const refresh = backend.expectOne(base + '/auth/refresh');
    expect(refresh.request.body).toEqual({ refreshToken:'refresh-1' });
    refresh.flush({ success:true,data:{ accessToken:'access-2',refreshToken:'refresh-2',sessionId:'session-1',user } });
    await new Promise(resolve => setTimeout(resolve, 0));
    for (const path of ['/first','/second']) {
      const retry = backend.expectOne(base + path); expect(retry.request.headers.get('Authorization')).toBe('Bearer access-2'); retry.flush({});
    }
    expect(state.currentSessionId()).toBe('session-1'); expect(state.getRefreshToken()).toBe('refresh-2');
  });
  it('clears revoked credentials without attempting refresh', () => {
    const stopped = vi.fn(); state.sessionEvents.subscribe(stopped);
    http.get(base + '/user/sessions').subscribe({ error: () => {} });
    backend.expectOne(base + '/user/sessions').flush({ code:'SESSION_REVOKED',message:'Revoked' }, { status:401,statusText:'Unauthorized' });
    expect(stopped).toHaveBeenCalledWith('revoked'); expect(state.isAuthenticated()).toBe(false);
    backend.expectNone(base + '/auth/refresh');
  });
  it('does not clear a newer login when an old retried request fails', async () => {
    http.get(base + '/first').subscribe({ error: () => {} });
    backend.expectOne(base + '/first').flush({}, { status:401,statusText:'Unauthorized' });
    await new Promise(resolve => setTimeout(resolve, 0));
    backend.expectOne(base + '/auth/refresh').flush({ success:true,data:{ accessToken:'access-2',refreshToken:'refresh-2',sessionId:'session-1',user } });
    await new Promise(resolve => setTimeout(resolve, 0));
    const retry = backend.expectOne(base + '/first');
    state.setUser(user,'new-login','new-refresh','session-2');
    retry.flush({ code:'SESSION_REVOKED' }, { status:401,statusText:'Unauthorized' });
    expect(state.getAccessToken()).toBe('new-login');
    expect(state.currentSessionId()).toBe('session-2');
    expect(TestBed.inject(Router).navigate).not.toHaveBeenCalled();
  });
  it('fails streaming auth immediately instead of playing through a refresh', () => {
    TestBed.inject(StreamingApiService).heartbeat('lease',true).subscribe({ error: () => {} });
    backend.expectOne(base + '/user/playback/lease/heartbeat?renew=true').flush({ code:'SESSION_REVOKED' }, { status:401,statusText:'Unauthorized' });
    backend.expectNone(base + '/auth/refresh'); expect(state.isAuthenticated()).toBe(false);
  });
  it('keeps structured video errors on the current route', () => {
    const failure = vi.fn();
    TestBed.inject(StreamingApiService).start('course','lesson','client').subscribe({ error:failure });
    const request = backend.expectOne(base + '/user/courses/course/lessons/lesson/playback');
    expect(request.request.cache).toBe('no-store'); expect(request.request.body).toEqual({ clientId:'client',takeover:false });
    request.flush({ code:'COURSE_ACCESS_DENIED',message:'Access denied' }, { status:403,statusText:'Forbidden' });
    expect(failure).toHaveBeenCalledWith(expect.objectContaining({ code:'COURSE_ACCESS_DENIED',status:403 }));
    expect(TestBed.inject(Router).navigate).not.toHaveBeenCalled();
  });
  it('responds to cross-tab session replacement and logout', () => {
    const stopped = vi.fn(); state.sessionEvents.subscribe(stopped);
    localStorage.setItem('sagheri_session_id','session-2');
    window.dispatchEvent(new StorageEvent('storage', { key:'sagheri_session_id' }));
    expect(stopped).toHaveBeenCalledWith('changed'); expect(state.currentSessionId()).toBe('session-2');
    localStorage.removeItem('sagheri_current_user');
    window.dispatchEvent(new StorageEvent('storage', { key:'sagheri_current_user' }));
    expect(stopped).toHaveBeenCalledWith('logout'); expect(state.isAuthenticated()).toBe(false);
  });
  it('interprets server LocalDateTime session timestamps as UTC', () => {
    expect(sessionDate('2026-11-04T12:00:00')?.toISOString()).toBe('2026-11-04T12:00:00.000Z');
    expect(sessionDate('2026-11-04T12:00:00Z')?.toISOString()).toBe('2026-11-04T12:00:00.000Z');
    expect(sessionDate(null)).toBeNull();
  });
});
