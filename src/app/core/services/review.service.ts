import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Observable, Subscription, map, switchMap, throwError } from 'rxjs';
import { ApiService } from './api.service';
import { AuthStateService } from '../state/auth-state.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { UserPurchase } from '../models/payment.model';
export interface ReviewStatus {
  enabled: boolean;
  reviewer: boolean;
  paymentMode: string;
  notificationMode: string;
  sampleVideoMode: string;
  disclosureAr: string;
  disclosureEn: string;
}
export interface ReviewSample {
  courseId: string;
  lessonId: string;
  provider: string;
  sample: boolean;
  videoUrl: string;
  noticeAr: string;
  noticeEn: string;
}
export interface PaymentState {
  reference: string;
  status: 'PENDING' | 'INITIATED' | 'PAID' | 'FAILED' | 'CANCELLED' | 'EXPIRED' | 'REFUNDED';
  provider: string;
  providerPaymentId?: string;
  totalAmount?: number;
  currency?: string;
}
export type ReviewOutcome = 'SUCCESS' | 'FAILURE' | 'CANCEL';
export function canOfferReviewSample(
  status: ReviewStatus | null,
  code: string | undefined,
): boolean {
  return (
    status?.enabled === true &&
    status.reviewer === true &&
    status.sampleVideoMode === 'PUBLIC_INTRO_SAMPLE' &&
    ['VIDEO_UNAVAILABLE', 'VIDEO_NOT_READY', 'VIDEO_PROTECTION_REQUIRED'].includes(code || '')
  );
}
@Injectable({ providedIn: 'root' })
export class ReviewService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthStateService);
  private request?: Subscription;
  private generation = 0;
  readonly status = signal<ReviewStatus | null>(null);
  readonly loading = signal(false);
  readonly allowed = computed(
    () =>
      this.auth.isAuthenticated() &&
      this.status()?.enabled === true &&
      this.status()?.reviewer === true,
  );
  constructor() {
    this.auth.sessionEvents.pipe(takeUntilDestroyed()).subscribe(() => {
      this.status.set(null);
      this.generation++;
      this.request?.unsubscribe();
    });
    effect(() => {
      this.auth.currentUser()?.id;
      this.auth.currentSessionId();
      untracked(() => this.refresh());
    });
    const timer = setInterval(() => {
      if (!document.hidden && this.auth.isAuthenticated()) this.refresh();
    }, 15000);
    const focus = () => {
      if (!document.hidden) this.refresh();
    };
    const refreshEvents = ['focus', 'online', 'pageshow'];
    for (const event of refreshEvents) window.addEventListener(event, focus);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      for (const event of refreshEvents) window.removeEventListener(event, focus);
      this.request?.unsubscribe();
    });
  }
  refresh(): void {
    const generation = ++this.generation;
    this.request?.unsubscribe();
    this.loading.set(true);
    this.request = this.api.get<ReviewStatus>('/review/status').subscribe({
      next: (status) => {
        if (generation === this.generation) {
          this.status.set(status);
          this.loading.set(false);
        }
      },
      error: () => {
        if (generation === this.generation) {
          this.status.set(null);
          this.loading.set(false);
        }
      },
    });
  }
  complete(reference: string, outcome: ReviewOutcome): Observable<PaymentState> {
    return this.allowed() && this.status()?.paymentMode === 'MOCK'
      ? this.api.post<PaymentState>(`/review/payments/${encodeURIComponent(reference)}/complete`, {
          outcome,
        })
      : throwError(() => new Error('ACCESS_DENIED'));
  }
  sample(course: string, lesson: string): Observable<ReviewSample> {
    return this.allowed() && this.status()?.sampleVideoMode === 'PUBLIC_INTRO_SAMPLE'
      ? this.api.get<ReviewSample>(
          `/review/courses/${encodeURIComponent(course)}/lessons/${encodeURIComponent(lesson)}/sample-playback`,
        )
      : throwError(() => new Error('ACCESS_DENIED'));
  }
  payment(reference: string): Observable<PaymentState> {
    return this.api.get<UserPurchase[]>('/user/payments').pipe(
      switchMap((purchases) => {
        const purchase = purchases.find((item) => item.paymentReference === reference);
        if (!purchase) return throwError(() => new Error('PAYMENT_NOT_FOUND'));
        return this.api.get<PaymentState>('/payments/' + encodeURIComponent(reference)).pipe(
          map((state) => {
            if (state.reference !== reference) throw new Error('PAYMENT_REFERENCE_MISMATCH');
            return { ...state, totalAmount: purchase.totalAmount, currency: purchase.currency };
          }),
        );
      }),
    );
  }
}
