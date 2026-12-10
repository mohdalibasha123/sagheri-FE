import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  ConsultationRequestsService,
  RequestArea,
} from '../../core/services/consultation-requests.service';
import {
  CustomerRequest,
  StaffRequest,
  Page,
  RequestStatus,
} from '../../core/models/consultation-request.model';
import { AuthStateService } from '../../core/state/auth-state.service';
import { LanguageStateService } from '../../core/state/language-state.service';
import { sessionDate } from '../../core/models/streaming.model';

@Component({
  selector: 'app-consultation-requests',
  standalone: true,
  imports: [FormsModule],
  template: ` <section class="workspace">
    <h1>{{ t('طلبات الاستشارة', 'Consultation requests') }}</h1>
    @if (!allowed()) {
      <p role="alert">{{ t('لا تتوفر الصلاحية', 'Access denied') }}</p>
    } @else {
      <div class="toolbar">
        <button type="button" [disabled]="loading()" (click)="load(page())">
          {{ t('تحديث', 'Refresh') }}</button
        ><span>{{ total() }} {{ t('طلب', 'requests') }}</span>
      </div>
      @if (error()) {
        <p role="alert" class="error">{{ error() }}</p>
      }
      @if (loading()) {
        <p role="status">{{ t('جارٍ التحميل', 'Loading') }}</p>
      }
      <div class="list">
        @for (item of receipts(); track item.id) {
          <article>
            <h2>{{ item.id }}</h2>
            <p>{{ statusLabel(item.status) }} · {{ date(item.createdAt) }}</p>
          </article>
        }
        @for (item of staff(); track item.id) {
          <article>
            <h2>{{ item.fullName }}</h2>
            <p>
              {{ t(item.specialistNameAr, item.specialistNameEn) }} · {{ date(item.createdAt) }}
            </p>
            <p>{{ item.contactMethod === 'EMAIL' ? item.email : item.whatsappNumber }}</p>
            <p>{{ item.country }}</p>
            <p>{{ item.problemDescription }}</p>
            <p>{{ item.preferredContactTime }}</p>
            <form #request="ngForm" (ngSubmit)="update(item, request.valid)">
              <label
                >{{ t('الحالة', 'Status')
                }}<select name="status" [(ngModel)]="item.status">
                  @for (status of statuses; track status) {
                    <option [value]="status">{{ statusLabel(status) }}</option>
                  }
                </select></label
              ><label
                >{{ t('ملاحظات الموظف', 'Staff notes')
                }}<textarea
                  name="staffNotes"
                  [(ngModel)]="item.staffNotes"
                  maxlength="5000"
                ></textarea></label
              ><button class="primary" type="submit" [disabled]="saving() !== null">
                {{ saving() === item.id ? t('جارٍ الحفظ', 'Saving') : t('حفظ', 'Save') }}
              </button>
            </form>
          </article>
        }
      </div>
      @if (!loading() && !receipts().length && !staff().length && !error()) {
        <p>{{ t('لا توجد طلبات', 'No requests') }}</p>
      }
      <div class="actions">
        <button type="button" [disabled]="loading() || page() === 0" (click)="load(page() - 1)">
          {{ t('السابق', 'Previous') }}</button
        ><span>{{ page() + 1 }} / {{ pages() || 1 }}</span
        ><button
          type="button"
          [disabled]="loading() || page() + 1 >= pages()"
          (click)="load(page() + 1)"
        >
          {{ t('التالي', 'Next') }}
        </button>
      </div>
    }
  </section>`,
  styleUrl: '../admin/admin-workspace.scss',
})
export class ConsultationRequestsComponent {
  private readonly api = inject(ConsultationRequestsService);
  private readonly auth = inject(AuthStateService);
  private readonly language = inject(LanguageStateService);
  private readonly destroy = inject(DestroyRef);
  readonly area = (inject(ActivatedRoute).snapshot.data['requestArea'] || 'user') as RequestArea;
  readonly receipts = signal<CustomerRequest[]>([]);
  readonly staff = signal<StaffRequest[]>([]);
  readonly page = signal(0);
  readonly pages = signal(0);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly saving = signal<string | null>(null);
  readonly error = signal('');
  readonly statuses: RequestStatus[] = ['NEW', 'CONTACTED', 'COMPLETED', 'CANCELLED'];
  constructor() {
    this.load(0);
  }
  allowed(): boolean {
    return this.area === 'user'
      ? this.auth.isAuthenticated()
      : this.auth.hasPermission(this.area === 'admin' ? 'BOOKINGS_MANAGE' : 'BOOKINGS_OWN_READ');
  }
  t(ar: string, en?: string): string {
    return this.language.language() === 'en' ? en || ar : ar;
  }
  date(value: string): string {
    return sessionDate(value)?.toLocaleString(this.language.language()) || '';
  }
  statusLabel(status: RequestStatus): string {
    return this.t(
      { NEW: 'جديد', CONTACTED: 'تم التواصل', COMPLETED: 'مكتمل', CANCELLED: 'ملغى' }[status],
      { NEW: 'New', CONTACTED: 'Contacted', COMPLETED: 'Completed', CANCELLED: 'Cancelled' }[
        status
      ],
    );
  }
  load(page: number): void {
    if (!this.allowed() || this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    const request =
      this.area === 'user' ? this.api.customer(page) : this.api.staff(this.area, page);
    request.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: (result) => {
        this.page.set(result.page);
        this.pages.set(result.totalPages);
        this.total.set(result.totalElements);
        if (this.area === 'user') {
          this.receipts.set(
            result.items.map(({ id, specialistId, status, createdAt }) => ({
              id,
              specialistId,
              status,
              createdAt,
            })),
          );
          this.staff.set([]);
        } else this.staff.set((result as Page<StaffRequest>).items);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set(this.t('تعذر تحميل الطلبات', 'Could not load requests'));
      },
    });
  }
  update(item: StaffRequest, valid: boolean | null): void {
    if (!valid || this.area === 'user' || !this.allowed() || this.saving()) return;
    this.saving.set(item.id);
    this.api
      .update(this.area, item.id, item.status, item.staffNotes || '')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.saving.set(null);
          this.load(this.page());
        },
        error: () => {
          this.saving.set(null);
          this.error.set(this.t('تعذر حفظ الطلب', 'Could not save request'));
        },
      });
  }
}
