import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ReviewService, PaymentState } from '../../../core/services/review.service';
import { LanguageStateService } from '../../../core/state/language-state.service';
import { Subscription } from 'rxjs';
@Component({
  selector: 'app-payment-result',
  standalone: true,
  imports: [RouterLink],
  template: `<section class="workspace">
    <h1>{{ t('حالة الدفع', 'Payment status') }}</h1>
    @if (loading()) {
      <p role="status">{{ t('جارٍ التحقق من الحالة', 'Verifying status') }}</p>
    }
    @if (payment(); as value) {
      <h2>{{ label(value.status) }}</h2>
      <p>{{ value.reference }}</p>
      <p>{{ value.totalAmount }} {{ value.currency }}</p>
    }
    @if (error()) {
      <p role="alert">{{ error() }}</p>
    }
    <div class="actions">
      <button type="button" [disabled]="loading()" (click)="load()">
        {{ t('تحديث', 'Refresh') }}</button
      ><a routerLink="/user/my-courses">{{ t('كورساتي', 'My courses') }}</a
      ><a routerLink="/user/payment-history">{{ t('سجل المدفوعات', 'Payment history') }}</a>
    </div>
  </section>`,
  styleUrl: '../../admin/admin-workspace.scss',
})
export class PaymentResultComponent {
  private readonly review = inject(ReviewService);
  private readonly route = inject(ActivatedRoute);
  private readonly language = inject(LanguageStateService);
  private readonly destroy = inject(DestroyRef);
  private request?: Subscription;
  readonly payment = signal<PaymentState | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(() => {
      this.request?.unsubscribe();
      this.loading.set(false);
      this.payment.set(null);
      this.load();
    });
  }
  t(ar: string, en: string): string {
    return this.language.language() === 'en' ? en : ar;
  }
  label(status: PaymentState['status']): string {
    return status === 'PAID'
      ? this.t('تم تأكيد الدفع', 'Payment confirmed')
      : status === 'FAILED'
        ? this.t('فشل الدفع', 'Payment failed')
        : status === 'CANCELLED'
          ? this.t('تم إلغاء الدفع', 'Payment cancelled')
          : status === 'REFUNDED'
            ? this.t('مسترد', 'Refunded')
            : status === 'EXPIRED'
              ? this.t('انتهت صلاحية الدفع', 'Payment expired')
              : this.t('الدفع قيد المعالجة', 'Payment pending');
  }
  load(): void {
    if (this.loading()) return;
    const reference = this.route.snapshot.queryParamMap.get('reference');
    if (!reference) {
      this.error.set(this.t('لا يوجد مرجع دفع للتحقق منه', 'No payment reference to verify'));
      return;
    }
    this.loading.set(true);
    this.error.set('');
    this.request = this.review
      .payment(reference)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (value) => {
          this.payment.set(value);
          this.loading.set(false);
        },
        error: () => {
          this.payment.set(null);
          this.loading.set(false);
          this.error.set(this.t('تعذر التحقق من الدفع', 'Could not verify payment'));
        },
      });
  }
}
