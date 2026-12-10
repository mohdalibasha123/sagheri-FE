import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import {
  BehaviorSubject,
  EMPTY,
  Observable,
  Subscription,
  catchError,
  forkJoin,
  map,
  of,
  shareReplay,
  switchMap,
  take,
  tap,
  throwError,
  timeout,
} from 'rxjs';
import { API_ENDPOINTS } from '../constants/api-endpoints';
import { ApiService } from './api.service';
import { environment } from '../../../environments/environment';

export interface PublicContentSnapshot {
  schemaVersion: number;
  generatedAt: string;
  source: string;
  courses: BackendCourseDetail[];
  bundles?: BackendCourseDetail[];
  specialists: BackendSpecialist[];
  consultationTypes: BackendConsultationType[];
  faqs: BackendFaq[];
  reviews: BackendReview[];
  cmsPages: BackendCmsPage[];
  siteSettings: BackendSiteSetting[];
}

export interface BackendCourseSummary {
  videoPreviewUrl?: string;
  id: string;
  slug: string;
  titleAr: string;
  titleEn?: string;
  subtitleAr?: string;
  subtitleEn?: string;
  descriptionAr: string;
  descriptionEn?: string;
  thumbnailUrl?: string;
  durationMinutes?: number;
  lessonsCount?: number;
  priceAmount: number;
  priceAmountUsd?: number;
  accessMonths?: number;
  bundle?: boolean;
  includedCourseIds?: string[];
  active?: boolean;
  agenda?: AgendaSection[];
  currency: string;
  rating?: number;
  reviewsCount?: number;
  badgeAr?: string;
  badgeEn?: string;
  free?: boolean;
  displayOrder?: number;
}

export interface AgendaSection {
  titleAr: string;
  titleEn: string;
  items: Array<{ textAr: string; textEn: string }>;
}

export interface BackendCourseDetail extends BackendCourseSummary {
  outcomes?: Array<{ id: string; textAr: string; textEn?: string; displayOrder?: number }>;
  lessons?: Array<{
    id: string;
    titleAr: string;
    titleEn?: string;
    descriptionAr?: string;
    descriptionEn?: string;
    durationMinutes?: number;
    videoUrl?: string;
    displayOrder?: number;
    preview?: boolean;
  }>;
}

export interface BackendLocalizedText {
  textAr: string;
  textEn?: string;
}

export interface BackendSpecialist {
  id: string;
  nameAr: string;
  nameEn?: string;
  titleAr: string;
  titleEn?: string;
  bioAr: string;
  bioEn?: string;
  imageUrl?: string;
  specialty?: string;
  specialties?: Array<string | BackendLocalizedText>;
  credentials?: Array<string | BackendLocalizedText>;
  specialtiesJson?: string;
  credentialsJson?: string;
  displayOrder?: number;
}

export interface BackendFaq {
  id: string;
  questionAr: string;
  questionEn?: string;
  answerAr: string;
  answerEn?: string;
  active?: boolean;
  displayOrder?: number;
}

export interface BackendReview {
  id: string;
  reviewerNameAr: string;
  reviewerNameEn?: string;
  contentAr: string;
  contentEn?: string;
  rating?: number;
  displayOrder?: number;
  active?: boolean;
}

export interface BackendConsultationType {
  id: string;
  code: string;
  nameAr: string;
  nameEn?: string;
  descriptionAr?: string;
  descriptionEn?: string;
  durationMinutes?: number;
  priceAmount: number;
  currency: string;
}

export interface BackendAvailability {
  id: string;
  availableDate: string;
  startTime: string;
  endTime: string;
}

export interface BackendCmsPage {
  id: string;
  pageKey: string;
  titleAr: string;
  titleEn?: string;
  sections: Array<{
    id?: string;
    sectionKey: string;
    titleAr?: string;
    titleEn?: string;
    contentAr?: string;
    contentEn?: string;
    contentJsonAr?: unknown;
    contentJsonEn?: unknown;
    metadata?: unknown;
    sectionType?: string;
    displayOrder?: number;
  }>;
  seoTitleAr?: string;
  seoTitleEn?: string;
  seoDescriptionAr?: string;
  seoDescriptionEn?: string;
  ogImageUrl?: string;
}

export interface BackendSiteSetting {
  id: string;
  settingKey: string;
  settingValue: string;
  valueType?: string;
  groupName?: string;
}

export interface PurchaseResponse {
  id: string;
  courseId: string;
  paymentStatus: string;
  totalAmount: number;
  currency: string;
  paymentReference: string;
  paymentUrl?: string;
}

export function parseSetting(
  setting: Pick<BackendSiteSetting, 'settingValue' | 'valueType'>,
): unknown {
  const type = setting.valueType?.toUpperCase();
  if (type === 'BOOLEAN') return setting.settingValue.trim().toLowerCase() === 'true';
  if (type === 'NUMBER' || type === 'INTEGER') {
    const number = Number(setting.settingValue);
    return Number.isFinite(number) ? number : null;
  }
  if (type === 'JSON' || type === 'ARRAY') {
    try {
      return JSON.parse(setting.settingValue);
    } catch {
      return null;
    }
  }
  return setting.settingValue;
}

@Injectable({ providedIn: 'root' })
export class PublicContentService {
  private readonly api = inject(ApiService);
  private readonly http = inject(HttpClient);
  private readonly fallbackAssetPath = 'assets/content-fallback.json';
  private readonly refreshSource = new BehaviorSubject(0);
  readonly stale = signal(false);
  readonly unavailable = signal(false);
  private refreshRequest?: Subscription;
  private readonly storageKey = 'sagheri_public_snapshot_v1';

  private readonly snapshot$ = this.refreshSource.pipe(
    switchMap(() =>
      this.api.get<PublicContentSnapshot>(API_ENDPOINTS.cms.staticContentSnapshot).pipe(
        timeout(12000),
        map((snapshot) => this.normalizeSnapshot(snapshot)),
        tap((snapshot) => {
          this.stale.set(false);
          this.unavailable.set(false);
          try {
            localStorage.setItem(this.storageKey, JSON.stringify(snapshot));
          } catch {
            /* Storage may be unavailable or full. */
          }
        }),
        catchError((error) => this.fallbackSnapshot(error)),
        catchError(() => {
          this.unavailable.set(true);
          return EMPTY;
        }),
      ),
    ),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  constructor() {
    const reconnect = () => this.refresh();
    window.addEventListener('online', reconnect);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('online', reconnect);
      this.refreshRequest?.unsubscribe();
    });
  }

  refresh(): void {
    this.refreshRequest?.unsubscribe();
    this.refreshSource.next(this.refreshSource.value + 1);
    this.refreshRequest = this.snapshot$.pipe(take(1)).subscribe();
  }

  snapshot(): Observable<PublicContentSnapshot> {
    return this.snapshot$;
  }

  courses(): Observable<BackendCourseSummary[]> {
    return this.snapshot$.pipe(
      map((snapshot) => snapshot.courses.filter((item) => !item.bundle && item.active !== false)),
    );
  }

  bundles(): Observable<BackendCourseDetail[]> {
    return this.snapshot$.pipe(map((snapshot) => snapshot.bundles ?? []));
  }

  liveProduct(id: string): Observable<BackendCourseDetail> {
    return forkJoin({
      courses: this.api.get<BackendCourseSummary[]>('/courses'),
      bundles: this.api.get<BackendCourseSummary[]>('/bundles'),
    }).pipe(
      switchMap(({ courses, bundles }) => {
        const product = [...courses, ...bundles].find((item) => item.id === id || item.slug === id);
        return product
          ? this.api.get<BackendCourseDetail>(`/courses/${encodeURIComponent(product.slug)}`)
          : throwError(() => new Error('Product unavailable'));
      }),
      timeout(12000),
    );
  }

  course(idOrSlug: string): Observable<BackendCourseDetail> {
    return this.snapshot$.pipe(
      map((snapshot) => {
        const course = [...snapshot.courses, ...(snapshot.bundles ?? [])].find(
          (item) => item.id === idOrSlug || item.slug === idOrSlug,
        );
        if (course) {
          return course;
        }
        throw new Error(`Course not found: ${idOrSlug}`);
      }),
    );
  }

  specialists(): Observable<BackendSpecialist[]> {
    return this.snapshot$.pipe(map((snapshot) => snapshot.specialists));
  }

  specialist(id: string): Observable<BackendSpecialist | undefined> {
    return this.snapshot$.pipe(
      map((snapshot) => snapshot.specialists.find((item) => item.id === id)),
    );
  }

  consultationTypes(): Observable<BackendConsultationType[]> {
    return this.snapshot$.pipe(map((snapshot) => snapshot.consultationTypes));
  }

  availability(specialistId: string): Observable<BackendAvailability[]> {
    return this.api
      .get<BackendAvailability[]>(API_ENDPOINTS.specialists.availability(specialistId))
      .pipe(catchError(() => of([])));
  }

  faqs(): Observable<BackendFaq[]> {
    return this.snapshot$.pipe(map((snapshot) => snapshot.faqs));
  }

  reviews(): Observable<BackendReview[]> {
    return this.snapshot$.pipe(map((snapshot) => snapshot.reviews));
  }

  cmsPage(pageKey: string): Observable<BackendCmsPage> {
    return this.api
      .get<BackendCmsPage>(API_ENDPOINTS.cms.page(pageKey))
      .pipe(catchError((error) => this.cmsPageFromSnapshot(pageKey, error)));
  }

  siteSettings(): Observable<BackendSiteSetting[]> {
    return this.snapshot$.pipe(map((snapshot) => snapshot.siteSettings));
  }

  setting(key: string): Observable<string> {
    return this.siteSettings().pipe(
      map((settings) => settings.find((setting) => setting.settingKey === key)?.settingValue ?? ''),
    );
  }

  settings(): Observable<Record<string, unknown>> {
    return this.siteSettings().pipe(
      map((settings) =>
        Object.fromEntries(settings.map((item) => [item.settingKey, parseSetting(item)])),
      ),
    );
  }

  homeData(): Observable<{
    snapshot: PublicContentSnapshot;
    page: BackendCmsPage;
    courses: BackendCourseDetail[];
    specialists: BackendSpecialist[];
    faqs: BackendFaq[];
    reviews: BackendReview[];
  }> {
    return this.snapshot$.pipe(
      map((snapshot) => ({
        snapshot,
        page: snapshot.cmsPages.find((item) => item.pageKey === 'home') ?? {
          id: 'home',
          pageKey: 'home',
          titleAr: '',
          titleEn: '',
          sections: [],
        },
        courses: snapshot.courses,
        specialists: snapshot.specialists,
        faqs: snapshot.faqs,
        reviews: snapshot.reviews,
      })),
    );
  }

  createBooking(body: unknown): Observable<unknown> {
    return this.api.post<unknown>(API_ENDPOINTS.bookings.create, body);
  }

  purchaseCourse(courseId: string, body: unknown): Observable<PurchaseResponse> {
    return this.http
      .post<{
        success: boolean;
        data: PurchaseResponse;
      }>(environment.apiBaseUrl + API_ENDPOINTS.courses.purchase(courseId), body, { cache: 'no-store' })
      .pipe(
        timeout(15000),
        map((response) => {
          if (!response.success) throw response;
          return response.data;
        }),
      );
  }

  createContactMessage(body: unknown): Observable<unknown> {
    return this.api.post<unknown>(API_ENDPOINTS.contact.create, body);
  }

  private normalizeSnapshot(snapshot: PublicContentSnapshot): PublicContentSnapshot {
    return {
      schemaVersion: snapshot.schemaVersion,
      generatedAt: snapshot.generatedAt,
      source: snapshot.source,
      courses: snapshot.courses ?? [],
      ...(snapshot.bundles ? { bundles: snapshot.bundles } : {}),
      specialists: snapshot.specialists ?? [],
      consultationTypes: snapshot.consultationTypes ?? [],
      faqs: snapshot.faqs ?? [],
      reviews: snapshot.reviews ?? [],
      cmsPages: (snapshot.cmsPages ?? []).filter((page) => page.pageKey !== 'refund-policy'),
      siteSettings: snapshot.siteSettings ?? [],
    };
  }

  private fallbackSnapshot(error: unknown): Observable<PublicContentSnapshot> {
    this.stale.set(true);
    try {
      const stored = localStorage.getItem(this.storageKey);
      if (stored) {
        const snapshot = JSON.parse(stored) as PublicContentSnapshot;
        if (snapshot.schemaVersion === 1 && Array.isArray(snapshot.courses))
          return of(this.normalizeSnapshot(snapshot));
      }
    } catch {
      /* Ignore corrupt cached public metadata. */
    }
    if (!environment.enableContentFallbackJson) {
      return throwError(() => error);
    }

    return this.http
      .get<PublicContentSnapshot>(this.fallbackAssetPath)
      .pipe(map((snapshot) => this.normalizeSnapshot(snapshot)));
  }

  private cmsPageFromSnapshot(pageKey: string, error: unknown): Observable<BackendCmsPage> {
    try {
      const stored = JSON.parse(
        localStorage.getItem(this.storageKey) || 'null',
      ) as PublicContentSnapshot | null;
      const page = stored?.cmsPages?.find((item) => item.pageKey === pageKey);
      if (page) return of(page);
    } catch {
      /* Ignore corrupt cached public metadata. */
    }
    if (!environment.enableContentFallbackJson) {
      return throwError(() => error);
    }

    return this.http.get<PublicContentSnapshot>(this.fallbackAssetPath).pipe(
      map((snapshot) => this.normalizeSnapshot(snapshot)),
      map((snapshot) => {
        const page = snapshot.cmsPages.find((item) => item.pageKey === pageKey);
        if (page) {
          return page;
        }
        return {
          id: pageKey,
          pageKey,
          titleAr: pageKey,
          titleEn: pageKey,
          sections: [],
        };
      }),
    );
  }
}
