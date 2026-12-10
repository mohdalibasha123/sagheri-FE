import { Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ReviewService, ReviewOutcome, PaymentState } from '../../../core/services/review.service';
import { ApiService } from '../../../core/services/api.service';
import { LanguageStateService } from '../../../core/state/language-state.service';
import { Subscription, forkJoin } from 'rxjs';
@Component({
  selector: 'app-mock-payment',
  standalone: true,
  imports: [RouterLink],
  template: `<section class="workspace">
    <h1>{{ t('محاكاة الدفع — لا توجد رسوم حقيقية', 'Payment simulation: no real charges') }}</h1>
    @if (review.allowed() && review.status()?.paymentMode === 'MOCK') {
      <p>{{ t(review.status()?.disclosureAr || '', review.status()?.disclosureEn || '') }}</p>
      @if (payment(); as value) {
        <p>{{ value.reference }} · {{ value.status }}</p>
        <p>{{ value.totalAmount }} {{ value.currency }}</p>
        <div class="actions">
          @for (outcome of outcomes; track outcome) {
            <button type="button" [disabled]="busy() || !pending()" (click)="complete(outcome)">
              {{ outcomeLabel(outcome) }}
            </button>
          }
        </div>
      }
      <button type="button" [disabled]="busy()" (click)="load()">
        {{ t('تحديث الحالة', 'Refresh status') }}
      </button>
    } @else {
      <p>{{ t('المحاكاة غير متاحة لهذا الحساب', 'Simulation is unavailable for this account') }}</p>
    }
    @if (error()) {
      <p role="alert">{{ error() }}</p>
    }
    <a routerLink="/user/payment-history">{{ t('سجل المدفوعات', 'Payment history') }}</a>
  </section>`,
  styleUrl: '../../admin/admin-workspace.scss',
})
export class MockPaymentComponent {
  readonly review = inject(ReviewService);
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageStateService);
  private readonly destroy = inject(DestroyRef);
  private request?: Subscription;
  readonly payment = signal<PaymentState | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly outcomes: ReviewOutcome[] = ['SUCCESS', 'FAILURE', 'CANCEL'];
  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(() => {
      this.request?.unsubscribe();
      this.busy.set(false);
      this.payment.set(null);
      this.load();
    });
    effect(() => {
      if (this.review.allowed() && this.review.status()?.paymentMode === 'MOCK')
        untracked(() => this.load());
      else {
        this.request?.unsubscribe();
        this.busy.set(false);
        this.payment.set(null);
      }
    });
  }
  t(ar: string, en: string): string {
    return this.language.language() === 'en' ? en : ar;
  }
  outcomeLabel(outcome: ReviewOutcome): string {
    return outcome === 'SUCCESS'
      ? this.t('محاكاة النجاح', 'Simulate success')
      : outcome === 'FAILURE'
        ? this.t('محاكاة الفشل', 'Simulate failure')
        : this.t('محاكاة الإلغاء', 'Simulate cancellation');
  }
  pending(): boolean {
    return ['PENDING', 'INITIATED'].includes(this.payment()?.status || '');
  }
  load(): void {
    if (!this.review.allowed() || this.busy()) return;
    const reference = this.route.snapshot.paramMap.get('reference');
    if (!reference) return;
    this.busy.set(true);
    this.request = this.review
      .payment(reference)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (value) => {
          if (!this.review.allowed()) return;
          this.payment.set(value);
          this.busy.set(false);
        },
        error: () => {
          this.payment.set(null);
          this.busy.set(false);
          this.error.set(
            this.t('تعذر تحميل مرجع دفع صالح', 'Unable to load a valid payment reference'),
          );
        },
      });
  }
  complete(outcome: ReviewOutcome): void {
    const reference = this.payment()?.reference;
    if (!reference || this.busy() || !this.review.allowed() || !this.pending()) return;
    this.busy.set(true);
    this.error.set('');
    this.request = this.review
      .complete(reference, outcome)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (value) => {
          if (!this.review.allowed()) return;
          this.payment.set(value);
          if (value.status === 'PAID')
            forkJoin([this.api.get('/user/courses'), this.api.get('/user/payments')])
              .pipe(takeUntilDestroyed(this.destroy))
              .subscribe({ error: () => {} });
          this.busy.set(false);
          const target =
            value.status === 'PAID'
              ? '/payment/success'
              : value.status === 'FAILED' || value.status === 'CANCELLED'
                ? '/payment/failure'
                : '/payment/pending';
          void this.router.navigate([target], { queryParams: { reference: value.reference } });
        },
        error: () => {
          this.busy.set(false);
          this.error.set(
            this.t(
              'تعذر تنفيذ المحاكاة. لم يتم تأكيد الدفع.',
              'Simulation failed. Payment was not confirmed.',
            ),
          );
        },
      });
  }
}
