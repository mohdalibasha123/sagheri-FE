import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, ActivatedRoute } from '@angular/router';
import { of, Subject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CatalogPreferencesService, formatDuration } from './catalog-preferences.service';
import {
  PublicContentService,
  BackendCourseDetail,
  parseSetting,
  PublicContentSnapshot,
} from './public-content.service';
import { LanguageStateService } from '../state/language-state.service';
import { canWatchCourse, OwnedCourse, sessionDate } from '../models/streaming.model';
import { validMembers, coursePayload } from '../../features/admin/courses/admin-courses.component';
import { structuredObject } from '../../features/admin/cms/admin-cms.component';
import { ConsultationBookingComponent } from '../../features/public/consultations/consultation-booking/consultation-booking.component';
import { ConsultationRequestsService } from './consultation-requests.service';
import { ConsultationReceipt } from '../models/consultation-request.model';
import { UserRole } from '../enums';
import { AuthStateService } from '../state/auth-state.service';
import { AdminLaunchService } from './admin-launch.service';
import { backendMediaUrl } from './media-url';

const product: BackendCourseDetail = {
  id: 'stable-course',
  slug: 'course',
  titleAr: 'كورس',
  titleEn: 'Course',
  descriptionAr: 'وصف',
  priceAmount: 70,
  priceAmountUsd: 100,
  currency: 'JOD',
  accessMonths: 6,
  active: true,
  bundle: false,
  agenda: [{ titleAr: 'التغذية', titleEn: 'Nutrition', items: [{ textAr: 'نص', textEn: 'Text' }] }],
};
const snapshot: PublicContentSnapshot = {
  schemaVersion: 1,
  generatedAt: '',
  source: 'test fixture',
  courses: [product],
  bundles: [],
  specialists: [],
  consultationTypes: [],
  faqs: [],
  reviews: [],
  cmsPages: [],
  siteSettings: [],
};

describe('Launch currency and public data contracts', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    localStorage.clear();
  });
  const preferences = () => {
    const service = TestBed.inject(CatalogPreferencesService);
    http
      .expectOne(environment.apiBaseUrl + '/catalog/preferences?currency=JOD')
      .flush({ data: { supportedCurrencies: ['JOD', 'USD'], currency: 'JOD' } });
    return service;
  };
  it('uses independent USD/JOD amounts and does not change currency with language', () => {
    const service = preferences();
    expect(service.amount(product)).toBe(70);
    TestBed.inject(LanguageStateService).toggleLanguage();
    expect(service.currency()).toBe('JOD');
    service.select('USD');
    http
      .expectOne(environment.apiBaseUrl + '/catalog/preferences?currency=USD')
      .flush({ data: { currency: 'USD' } });
    expect(service.amount(product)).toBe(100);
    expect(localStorage.getItem('sagheri_catalog_currency')).toBe('USD');
  });
  it('restores an explicit override independently of residence', () => {
    localStorage.setItem('sagheri_catalog_currency', 'USD');
    const service = TestBed.inject(CatalogPreferencesService);
    http
      .expectOne(environment.apiBaseUrl + '/catalog/preferences?currency=USD')
      .flush({ data: { currency: 'USD' } });
    service.residence('JO');
    http
      .expectOne(environment.apiBaseUrl + '/catalog/preferences?country=JO&currency=USD')
      .flush({ data: { currency: 'USD' } });
    expect(service.currency()).toBe('USD');
  });
  it('uses Jordan/non-Jordan defaults without consulting nationality', () => {
    const service = preferences();
    service.residence('JO');
    http
      .expectOne(environment.apiBaseUrl + '/catalog/preferences?country=JO')
      .flush({ data: { currency: 'JOD' } });
    expect(service.currency()).toBe('JOD');
    service.residence('SA');
    http
      .expectOne(environment.apiBaseUrl + '/catalog/preferences?country=SA')
      .flush({ data: { currency: 'USD' } });
    expect(service.currency()).toBe('USD');
  });
  it('does not relabel a missing USD price as the JOD amount', () => {
    const service = preferences();
    service.select('USD');
    http.expectOne(environment.apiBaseUrl + '/catalog/preferences?currency=USD')
      .flush({ data: { currency: 'USD' } });
    expect(service.amount({ ...product, priceAmountUsd: undefined })).toBeNull();
  });
  it('formats full minute precision in both languages', () => {
    expect(formatDuration(126, true)).toBe('2 hours 6 minutes');
    expect(formatDuration(276, true)).toBe('4 hours 36 minutes');
    expect(formatDuration(126, false)).toContain('6 دقيقة');
    expect(formatDuration(50, true)).toBe('50 minutes');
  });
  it('parses string false, numeric and JSON settings by their type', () => {
    expect(parseSetting({ settingValue: 'false', valueType: 'BOOLEAN' })).toBe(false);
    expect(parseSetting({ settingValue: '24', valueType: 'NUMBER' })).toBe(24);
    expect(parseSetting({ settingValue: '["JOD","USD"]', valueType: 'JSON' })).toEqual([
      'JOD',
      'USD',
    ]);
    expect(parseSetting({ settingValue: 'invalid', valueType: 'JSON' })).toBeNull();
  });
  it('refreshes and persists public snapshot after an admin write without active catalog subscribers', () => {
    const auth = TestBed.inject(AuthStateService);
    auth.setUser(
      {
        id: 'admin',
        email: 'admin@test.example',
        roles: [UserRole.ADMIN],
        permissions: ['COURSES_MANAGE'],
        createdAt: '',
      },
      'token',
      'refresh',
    );
    TestBed.inject(AdminLaunchService)
      .write('COURSES_MANAGE', 'PUT', '/admin/courses/stable-course', coursePayload(product))
      .subscribe();
    http
      .expectOne(environment.apiBaseUrl + '/admin/courses/stable-course')
      .flush({ success: true, data: product });
    http
      .expectOne(environment.apiBaseUrl + '/cms/static-content-snapshot')
      .flush({ success: true, data: snapshot });
    expect(JSON.parse(localStorage.getItem('sagheri_public_snapshot_v1')!).courses[0].id).toBe(
      'stable-course',
    );
  });
  it('uses only persisted public content offline, then replaces it on reconnect', () => {
    localStorage.setItem('sagheri_public_snapshot_v1', JSON.stringify(snapshot));
    const service = TestBed.inject(PublicContentService);
    const results: PublicContentSnapshot[] = [];
    service.snapshot().subscribe((value) => results.push(value));
    http
      .expectOne(environment.apiBaseUrl + '/cms/static-content-snapshot')
      .flush({}, { status: 503, statusText: 'Offline' });
    expect(results[0].courses[0].priceAmountUsd).toBe(100);
    expect(service.stale()).toBe(true);
    window.dispatchEvent(new Event('online'));
    http
      .expectOne(environment.apiBaseUrl + '/cms/static-content-snapshot')
      .flush({
        success: true,
        data: { ...snapshot, courses: [{ ...product, priceAmountUsd: 101 }] },
      });
    expect(results.at(-1)?.courses[0].priceAmountUsd).toBe(101);
    expect(service.stale()).toBe(false);
  });
  it('does not simulate a successful purchase offline even with cached public prices', () => {
    localStorage.setItem('sagheri_public_snapshot_v1', JSON.stringify(snapshot));
    const failure = vi.fn();
    TestBed.inject(PublicContentService)
      .purchaseCourse('stable-course', { currency: 'USD' })
      .subscribe({ error: failure });
    const req = http.expectOne(environment.apiBaseUrl + '/courses/stable-course/purchase');
    expect(req.request.body.currency).toBe('USD');
    req.flush({}, { status: 503, statusText: 'Offline' });
    expect(failure).toHaveBeenCalledOnce();
  });
  it('requires live catalog lookup for checkout and resolves a bundle by stable ID', () => {
    const service = TestBed.inject(PublicContentService);
    let detail: BackendCourseDetail | undefined;
    service.liveProduct('bundle-id').subscribe((value) => (detail = value));
    http.expectOne(environment.apiBaseUrl + '/courses').flush({ success: true, data: [product] });
    http
      .expectOne(environment.apiBaseUrl + '/bundles')
      .flush({
        success: true,
        data: [{ ...product, id: 'bundle-id', slug: 'bundle', bundle: true }],
      });
    http
      .expectOne(environment.apiBaseUrl + '/courses/bundle')
      .flush({ success: true, data: { ...product, id: 'bundle-id', bundle: true } });
    expect(detail?.id).toBe('bundle-id');
  });
  it('never sends unauthorized admin writes', () => {
    const error = vi.fn();
    TestBed.inject(AdminLaunchService)
      .write('COURSES_MANAGE', 'POST', '/admin/bundles', {})
      .subscribe({ error });
    expect(error).toHaveBeenCalled();
    http.expectNone(environment.apiBaseUrl + '/admin/bundles');
  });
  it('resolves specialist image assets at the backend origin', () => {
    expect(new URL(backendMediaUrl('/images/specialists/bayan.jpeg')).origin).toBe(
      environment.backendOrigin,
    );
    expect(backendMediaUrl('javascript:alert(1)')).toBe('');
  });
});

describe('Launch product and access rules', () => {
  it('rejects empty, nested, self, and inactive bundle membership', () => {
    const bundle = {
      ...product,
      id: 'bundle-id',
      bundle: true,
      includedCourseIds: ['stable-course'],
    };
    expect(validMembers(bundle, [product])).toBe(true);
    for (const invalid of [[], ['bundle-id'], ['inactive'], ['other-bundle']])
      expect(
        validMembers({ ...bundle, includedCourseIds: invalid }, [
          product,
          { ...product, id: 'inactive', active: false },
          { ...product, id: 'other-bundle', bundle: true },
        ]),
      ).toBe(false);
  });
  it('preserves agenda/members as arrays and excludes lesson entities from admin writes', () => {
    const payload = coursePayload({
      ...product,
      bundle: true,
      includedCourseIds: ['stable-course'],
      lessons: [{ id: 'private-lesson', titleAr: 'درس' }],
    });
    expect(Array.isArray(payload['agenda'])).toBe(true);
    expect(payload['includedCourseIds']).toEqual(['stable-course']);
    expect(payload['currency']).toBe('JOD');
    expect(payload).not.toHaveProperty('lessons');
    expect(payload).not.toHaveProperty('id');
  });
  it('accepts structured CMS objects and rejects serialized JSON strings/arrays', () => {
    expect(structuredObject('{"body":"text"}')).toEqual({ body: 'text' });
    expect(() => structuredObject('"text"')).toThrow();
    expect(() => structuredObject('[]')).toThrow();
  });
  it('retains history but blocks expired ACTIVE access and permits renewed/completed access', () => {
    const owned = {
      courseId: product.id,
      slug: product.slug,
      titleAr: product.titleAr,
      progressPercent: 80,
      accessStatus: 'ACTIVE',
      grantedAt: '',
      completedAt: null,
      lessons: [],
      expiresAt: '2099-01-01T00:00:00',
      accessExpired: false,
    } as OwnedCourse;
    expect(canWatchCourse({ ...owned, accessExpired: true })).toBe(false);
    expect(canWatchCourse({ ...owned, expiresAt: '2000-01-01T00:00:00' })).toBe(false);
    expect(canWatchCourse({ ...owned, accessStatus: 'COMPLETED' })).toBe(true);
    expect(owned.progressPercent).toBe(80);
    expect(sessionDate('2099-01-01T00:00:00')?.toISOString()).toBe('2099-01-01T00:00:00.000Z');
  });
});

describe('Consultation request form contract', () => {
  let component: ConsultationBookingComponent;
  let submit: ReturnType<typeof vi.fn>;
  let pending: Subject<ConsultationReceipt>;
  beforeEach(() => {
    localStorage.clear();
    pending = new Subject();
    submit = vi.fn(() => pending);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: new Map([['specialistId', 'specialist-id']]) } },
        },
        {
          provide: PublicContentService,
          useValue: { specialist: () => of({ id: 'specialist-id', nameAr: 'أخصائية', bioAr: '' }) },
        },
        { provide: ConsultationRequestsService, useValue: { submit } },
      ],
    });
    component = TestBed.createComponent(ConsultationBookingComponent).componentInstance;
    component.form.fullName = 'Customer';
    component.form.problemDescription = 'Support requested';
  });
  afterEach(() => localStorage.clear());
  it('submits only email for EMAIL and prevents duplicate pending requests', () => {
    component.form.contactMethod = 'EMAIL';
    component.form.email = 'customer@example.com';
    component.form.whatsappNumber = 'invalid-unused';
    component.submit(true);
    component.submit(true);
    expect(submit).toHaveBeenCalledOnce();
    const body = submit.mock.calls[0][0];
    expect(body.email).toBe('customer@example.com');
    expect(body).not.toHaveProperty('whatsappNumber');
    expect(body).not.toHaveProperty('bookingDate');
    expect(body).not.toHaveProperty('consultationTypeId');
  });
  it('submits only international WhatsApp and restores controls after failure', () => {
    component.form.whatsappNumber = '+962790000000';
    component.form.email = 'invalid-unused';
    component.submit(true);
    expect(submit.mock.calls[0][0].whatsappNumber).toBe('+962790000000');
    expect(submit.mock.calls[0][0]).not.toHaveProperty('email');
    pending.error(new Error('Offline'));
    expect(component.busy()).toBe(false);
    expect(component.receipt()).toBeNull();
  });
  it('rejects missing, local-only and malformed contact details', () => {
    for (const phone of ['', '0790000000', '+0123456789', '+123']) {
      component.form.whatsappNumber = phone;
      component.submit(true);
    }
    expect(submit).not.toHaveBeenCalled();
    component.form.contactMethod = 'EMAIL';
    component.form.email = 'invalid';
    component.submit(true);
    expect(submit).not.toHaveBeenCalled();
  });
  it('shows only the returned bilingual confirmation after success', () => {
    component.form.whatsappNumber = '+962790000000';
    component.submit(true);
    pending.next({
      id: 'request-id',
      status: 'NEW',
      confirmationAr: 'تم استلام طلبك. سيتم التواصل معك خلال ٢٤ ساعة.',
      confirmationEn: 'We received your request. We will contact you within 24 hours.',
    });
    expect(component.receipt()?.id).toBe('request-id');
    expect(component.receipt()?.confirmationAr).toContain('٢٤');
    expect(component.busy()).toBe(false);
  });
});
