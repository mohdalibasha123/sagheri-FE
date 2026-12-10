import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { LanguageStateService } from '../../../core/state/language-state.service';
import { sessionDate } from '../../../core/models/streaming.model';
interface Purchase {
  id: string;
  courseId: string;
  courseTitleAr: string;
  courseTitleEn: string;
  paymentStatus: string;
  paymentReference: string;
  totalAmount: number;
  currency: string;
  createdAt: string;
}
@Component({
  selector: 'app-payment-history',
  standalone: true,
  imports: [RouterLink],
  template: `<section class="workspace">
    <h1>{{ t('سجل المدفوعات', 'Payment history') }}</h1>
    @if (error()) {
      <p role="alert">{{ error() }}</p>
    }
    <button type="button" [disabled]="loading()" (click)="load()">
      {{ t('تحديث', 'Refresh') }}
    </button>
    @for (item of payments(); track item.id) {
      <article>
        <h2>{{ t(item.courseTitleAr, item.courseTitleEn) }}</h2>
        <p>{{ item.totalAmount }} {{ item.currency }} · {{ item.paymentStatus }}</p>
        <p>{{ date(item.createdAt) }}</p>
        <a routerLink="/payment/pending" [queryParams]="{ reference: item.paymentReference }">{{
          item.paymentReference
        }}</a>
      </article>
    }
  </section>`,
  styleUrl: '../../admin/admin-workspace.scss',
})
export class PaymentHistoryComponent {
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageStateService);
  private readonly destroy = inject(DestroyRef);
  readonly payments = signal<Purchase[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  constructor() {
    this.load();
  }
  t(ar: string, en: string): string {
    return this.language.language() === 'en' ? en : ar;
  }
  date(value: string): string {
    return sessionDate(value)?.toLocaleString(this.language.language()) || '';
  }
  load(): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    this.api
      .get<Purchase[]>('/user/payments')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (items) => {
          this.payments.set(items);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.error.set(this.t('تعذر تحميل المدفوعات', 'Could not load payments'));
        },
      });
  }
}
