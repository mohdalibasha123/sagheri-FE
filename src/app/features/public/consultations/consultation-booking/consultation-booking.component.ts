import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  PublicContentService,
  BackendSpecialist,
} from '../../../../core/services/public-content.service';
import { ConsultationRequestsService } from '../../../../core/services/consultation-requests.service';
import {
  ConsultationReceipt,
  ConsultationRequestInput,
} from '../../../../core/models/consultation-request.model';
import { LanguageStateService } from '../../../../core/state/language-state.service';
import { AuthStateService } from '../../../../core/state/auth-state.service';
import { ALL_COUNTRIES } from '../../../../core/constants/countries';
import { backendMediaUrl } from '../../../../core/services/media-url';

@Component({
  selector: 'app-consultation-booking',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './consultation-booking.component.html',
  styles: [
    `
      .request {
        max-width: 760px;
        margin: auto;
        padding: 40px 24px 80px;
        color: var(--sagheri-text);
      }
      header {
        display: flex;
        align-items: center;
        gap: 20px;
      }
      img {
        object-fit: contain;
        border-radius: 8px;
      }
      h1 {
        font-size: 25px;
      }
      form,
      fieldset {
        display: grid;
        gap: 18px;
      }
      fieldset {
        border: 0;
        padding: 0;
        min-width: 0;
      }
      label {
        display: grid;
        gap: 8px;
      }
      input,
      select,
      textarea,
      button {
        width: 100%;
        min-width: 0;
        min-height: 44px;
        border: 1px solid var(--sagheri-border);
        border-radius: 6px;
        padding: 10px 12px;
        font: inherit;
        background: #fff;
      }
      textarea {
        resize: vertical;
        min-height: 140px;
      }
      button {
        background: var(--sagheri-primary);
        color: white;
        cursor: pointer;
      }
      button:disabled {
        opacity: 0.6;
      }
      .error {
        color: var(--sagheri-danger);
      }
      @media (max-width: 600px) {
        header {
          align-items: flex-start;
        }
        img {
          width: 80px;
          height: 100px;
        }
      }
    `,
  ],
})
export class ConsultationBookingComponent {
  private readonly language = inject(LanguageStateService);
  private readonly content = inject(PublicContentService);
  private readonly api = inject(ConsultationRequestsService);
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthStateService);
  readonly specialist = signal<BackendSpecialist | undefined>(undefined);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly receipt = signal<ConsultationReceipt | null>(null);
  readonly countries = ALL_COUNTRIES;
  readonly media = backendMediaUrl;
  readonly form = {
    fullName: this.auth.currentUser()?.fullName || '',
    contactMethod: 'WHATSAPP' as 'EMAIL' | 'WHATSAPP',
    email: '',
    whatsappNumber: '',
    country: '',
    problemDescription: '',
    preferredContactTime: '',
  };
  constructor() {
    this.content
      .specialist(this.route.snapshot.paramMap.get('specialistId') || '')
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (item) => this.specialist.set(item),
        error: () => this.error.set(this.t('تعذر تحميل الأخصائية', 'Could not load specialist')),
      });
  }
  t(ar: string, en?: string): string {
    return this.language.language() === 'en' ? en || ar : ar;
  }
  submit(valid: boolean | null): void {
    if (this.busy() || !this.specialist()) return;
    const contact =
      this.form.contactMethod === 'EMAIL'
        ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.form.email)
        : /^\+[1-9][0-9]{7,14}$/.test(this.form.whatsappNumber);
    if (!valid || !contact || !this.form.fullName.trim() || !this.form.problemDescription.trim()) {
      this.error.set(
        this.t(
          'يرجى تعبئة الحقول المطلوبة وبيانات التواصل الصحيحة',
          'Please complete required fields and valid contact details',
        ),
      );
      return;
    }
    const body: ConsultationRequestInput = {
      specialistId: this.specialist()!.id,
      fullName: this.form.fullName.trim(),
      contactMethod: this.form.contactMethod,
      problemDescription: this.form.problemDescription.trim(),
      ...(this.form.country ? { country: this.form.country } : {}),
      ...(this.form.preferredContactTime.trim()
        ? { preferredContactTime: this.form.preferredContactTime.trim() }
        : {}),
      ...(this.form.contactMethod === 'EMAIL'
        ? { email: this.form.email.trim() }
        : { whatsappNumber: this.form.whatsappNumber }),
    };
    this.busy.set(true);
    this.error.set('');
    this.api.submit(body).subscribe({
      next: (receipt) => {
        this.receipt.set(receipt);
        this.busy.set(false);
      },
      error: () => {
        this.busy.set(false);
        this.error.set(
          this.t('تعذر إرسال الطلب. يرجى المحاولة مجدداً.', 'Unable to submit. Please try again.'),
        );
      },
    });
  }
}
