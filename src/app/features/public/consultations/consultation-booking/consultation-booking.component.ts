import { Component, DestroyRef, effect, inject, signal } from '@angular/core';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { LucideX, LucideSend, LucideCircleCheck } from '@lucide/angular';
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
import { specialistCardPhoto } from '../../../../core/services/media-url';

@Component({
  selector: 'app-consultation-booking',
  standalone: true,
  imports: [FormsModule, LucideX, LucideSend, LucideCircleCheck],
  templateUrl: './consultation-booking.component.html',
  styleUrl: './consultation-booking.component.scss',
})
export class ConsultationBookingComponent {
  private readonly language = inject(LanguageStateService);
  private readonly content = inject(PublicContentService);
  private readonly api = inject(ConsultationRequestsService);
  private readonly route = inject(ActivatedRoute);
  private readonly data = inject<{ specialistId: string }>(DIALOG_DATA, { optional: true });
  private readonly dialogRef = inject(DialogRef, { optional: true });
  private readonly auth = inject(AuthStateService);
  private readonly destroyRef = inject(DestroyRef);
  readonly specialist = signal<BackendSpecialist | undefined>(undefined);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly receipt = signal<ConsultationReceipt | null>(null);
  readonly countries = ALL_COUNTRIES;
  readonly media = specialistCardPhoto;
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
    effect(() => {
      if (this.dialogRef) this.dialogRef.disableClose = this.busy();
    });
    this.content
      .specialist(this.data?.specialistId || this.route.snapshot.paramMap.get('specialistId') || '')
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (item) => this.specialist.set(item),
        error: () => this.error.set(this.t('تعذر تحميل الأخصائية', 'Could not load specialist')),
      });
  }
  t(ar: string, en?: string): string {
    return this.language.language() === 'en' ? en || ar : ar;
  }
  get direction(): 'rtl' | 'ltr' {
    return this.language.language() === 'en' ? 'ltr' : 'rtl';
  }
  close(): void {
    if (!this.busy()) this.dialogRef?.close();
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
    this.api.submit(body).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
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
