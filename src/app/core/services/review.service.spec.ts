import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ReviewService, ReviewStatus, canOfferReviewSample } from './review.service';
import { AuthStateService } from '../state/auth-state.service';
import { UserRole } from '../enums';
import { environment } from '../../../environments/environment';
import { IntroVideoComponent } from '../layout/intro-video/intro-video.component';

const status: ReviewStatus = {
  enabled: true,
  reviewer: true,
  paymentMode: 'MOCK',
  notificationMode: 'SIMULATED',
  sampleVideoMode: 'PUBLIC_INTRO_SAMPLE',
  disclosureAr: '',
  disclosureEn: '',
};
describe('Server-authorized review controls', () => {
  let service: ReviewService, http: HttpTestingController, auth: AuthStateService;
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthStateService);
    auth.setUser(
      {
        id: 'user',
        email: 'private@example.com',
        roles: [UserRole.CUSTOMER],
        permissions: [],
        createdAt: '',
      },
      'token',
      'refresh',
      'session',
    );
    service = TestBed.inject(ReviewService);
    TestBed.tick();
  });
  afterEach(() => {
    http.verify();
    localStorage.clear();
  });
  it('requires both server flags, not a local reviewer marker', () => {
    localStorage.setItem('reviewer', 'true');
    expect(service.allowed()).toBe(false);
    const request = http.expectOne(environment.apiBaseUrl + '/review/status');
    expect(request.request.cache).toBe('no-store');
    request.flush({ success: true, data: { ...status, reviewer: false } });
    expect(service.allowed()).toBe(false);
  });
  it('sends the selected outcome to its own review endpoint and never a webhook', () => {
    http
      .expectOne(environment.apiBaseUrl + '/review/status')
      .flush({ success: true, data: status });
    service.complete('payment-reference', 'CANCEL').subscribe();
    const request = http.expectOne(
      environment.apiBaseUrl + '/review/payments/payment-reference/complete',
    );
    expect(request.request.body).toEqual({ outcome: 'CANCEL' });
    request.flush({
      success: true,
      data: { reference: 'payment-reference', status: 'CANCELLED', provider: 'MOCK' },
    });
    http.expectNone(environment.apiBaseUrl + '/payments/webhook');
  });
  it('refreshes empty disclosures and mode flags on reconnect without persisted review data', () => {
    http.expectOne(environment.apiBaseUrl + '/review/status')
      .flush({ success: true, data: { ...status, disclosureEn: 'Outdated disclosure' } });
    expect(service.allowed()).toBe(true);
    window.dispatchEvent(new Event('online'));
    const request = http.expectOne(environment.apiBaseUrl + '/review/status');
    expect(request.request.cache).toBe('no-store');
    request.flush({ success: true, data: status });
    expect(service.status()?.disclosureEn).toBe('');
    expect(service.status()?.paymentMode).toBe('MOCK');
    expect(service.status()?.notificationMode).toBe('SIMULATED');
    expect(service.status()?.sampleVideoMode).toBe('PUBLIC_INTRO_SAMPLE');
    expect(service.allowed()).toBe(true);
    expect(canOfferReviewSample(service.status(), 'VIDEO_UNAVAILABLE')).toBe(true);
    window.dispatchEvent(new Event('pageshow'));
    http.expectOne(environment.apiBaseUrl + '/review/status')
      .flush({ success: true, data: { ...status, enabled: false } });
    expect(service.allowed()).toBe(false);
    expect(localStorage.getItem('reviewStatus')).toBeNull();
  });
  it('clears review privilege immediately on logout/session change', () => {
    http
      .expectOne(environment.apiBaseUrl + '/review/status')
      .flush({ success: true, data: status });
    expect(service.allowed()).toBe(true);
    auth.clearUser();
    expect(service.allowed()).toBe(false);
    expect(service.status()).toBeNull();
  });
  it('fails closed when status is unavailable and cannot simulate a success', () => {
    http
      .expectOne(environment.apiBaseUrl + '/review/status')
      .flush({}, { status: 503, statusText: 'Unavailable' });
    const failed = vi.fn();
    service.complete('reference', 'SUCCESS').subscribe({ error: failed });
    expect(failed).toHaveBeenCalledOnce();
    expect(service.allowed()).toBe(false);
  });
  it('offers samples only for missing-video provider codes, never takeover or access/auth errors', () => {
    for (const code of ['VIDEO_UNAVAILABLE', 'VIDEO_NOT_READY', 'VIDEO_PROTECTION_REQUIRED'])
      expect(canOfferReviewSample(status, code)).toBe(true);
    for (const code of [
      'SESSION_REVOKED',
      'STREAMING_TAKEN_OVER',
      'PLAYBACK_LEASE_EXPIRED',
      'COURSE_ACCESS_DENIED',
      'ACCESS_DENIED',
      'NETWORK_UNAVAILABLE',
    ])
      expect(canOfferReviewSample(status, code)).toBe(false);
    expect(canOfferReviewSample({ ...status, reviewer: false }, 'VIDEO_UNAVAILABLE')).toBe(false);
    http
      .expectOne(environment.apiBaseUrl + '/review/status')
      .flush({ success: true, data: status });
  });
  it('preserves the encoded API intro URL and rejects executable URL schemes', () => {
    http
      .expectOne(environment.apiBaseUrl + '/review/status')
      .flush({ success: true, data: status });
    const fixture = TestBed.createComponent(IntroVideoComponent);
    const value = 'https://res.cloudinary.com/example/video/upload/f_mp4,vc_h264,ac_aac/%D8%A3.mp4';
    fixture.componentRef.setInput('url', value);
    expect(fixture.componentInstance.source()).toBe(value);
    fixture.componentRef.setInput('url', 'javascript:alert(1)');
    expect(fixture.componentInstance.source()).toBe('');
  });
  it('rejects foreign or invalid references before requesting a payment status', () => {
    http
      .expectOne(environment.apiBaseUrl + '/review/status')
      .flush({ success: true, data: status });
    const failure = vi.fn();
    service.payment('foreign-reference').subscribe({ error: failure });
    http.expectOne(environment.apiBaseUrl + '/user/payments').flush({ success: true, data: [] });
    http.expectNone(environment.apiBaseUrl + '/payments/foreign-reference');
    expect(failure).toHaveBeenCalledOnce();
  });
  it('shows persisted status and the amount/currency frozen on the owned purchase', () => {
    http
      .expectOne(environment.apiBaseUrl + '/review/status')
      .flush({ success: true, data: status });
    const response = vi.fn();
    service.payment('owned-reference').subscribe(response);
    http
      .expectOne(environment.apiBaseUrl + '/user/payments')
      .flush({
        success: true,
        data: [{ paymentReference: 'owned-reference', totalAmount: 380, currency: 'USD' }],
      });
    http
      .expectOne(environment.apiBaseUrl + '/payments/owned-reference')
      .flush({
        success: true,
        data: { reference: 'owned-reference', status: 'PAID', provider: 'MOCK' },
      });
    expect(response).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'PAID', totalAmount: 380, currency: 'USD' }),
    );
  });
});
