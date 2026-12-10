import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import {
  BackendCmsPage,
  BackendCourseDetail,
  PublicContentService,
  PurchaseResponse,
} from '../../../core/services/public-content.service';
import { CatalogPreferencesService } from '../../../core/services/catalog-preferences.service';
import { LanguageStateService } from '../../../core/state/language-state.service';
import { AuthStateService } from '../../../core/state/auth-state.service';
import { LegalContentComponent } from '../../../core/layout/legal-content/legal-content.component';
import { ALL_COUNTRIES } from '../../../core/constants/countries';
import { StreamingApiService } from '../../../core/services/streaming-api.service';
import { OwnedCourse, canWatchCourse } from '../../../core/models/streaming.model';
import { ReviewService } from '../../../core/services/review.service';

@Component({
  selector: 'app-course-checkout',
  standalone: true,
  imports: [FormsModule, RouterLink, LegalContentComponent],
  template: ` <section class="checkout">
    <a routerLink="/courses">{{ t('العودة للكورسات', 'Back to courses') }}</a>
    <h1>{{ t('إتمام الشراء', 'Checkout') }}</h1>
    @if (loading()) {
      <p role="status">{{ t('جارٍ التحميل', 'Loading') }}</p>
    }
    @if (error()) {
      <p role="alert">{{ error() }}</p>
    }
    @if (course(); as product) {
      <h2>{{ t(product.titleAr, product.titleEn) }}</h2>
      <p>{{ preferences.price(product) }}</p>
      <p>
        {{ product.accessMonths }}
        {{ t('شهر وصول من تأكيد الدفع', 'months of access from payment confirmation') }}
      </p>
    }
    @if (purchase(); as receipt) {
      <div role="status">
        <h2>{{ t('تم إنشاء طلب الشراء', 'Purchase created') }}</h2>
        <p>{{ receipt.totalAmount }} {{ receipt.currency }}</p>
        <p>{{ receipt.paymentReference }}</p>
        <p>{{ receipt.paymentStatus }}</p>
        @if (paymentUrl()) {
          <a [href]="paymentUrl()">{{ t('متابعة الدفع', 'Continue to payment') }}</a>
        }
        <a routerLink="/user/my-courses">{{ t('كورساتي', 'My courses') }}</a>
      </div>
    } @else if (alreadyOwned()) {
      <p>{{ t('هذا الكورس متاح في حسابك', 'This course is already available in your account') }}</p>
      <a [routerLink]="['/user/courses', course()!.id]">{{
        t('متابعة التعلم', 'Continue learning')
      }}</a>
    } @else if (course() && terms() && privacy()) {
      <form #checkout="ngForm" (ngSubmit)="submit(checkout.valid)">
        <fieldset [disabled]="busy()">
          <div class="row">
            <label
              >{{ t('الاسم الأول', 'First name')
              }}<input name="firstName" [(ngModel)]="form.firstName" required /></label
            ><label
              >{{ t('اسم العائلة', 'Last name')
              }}<input name="lastName" [(ngModel)]="form.lastName" required
            /></label>
          </div>
          <label
            >{{ t('البريد الإلكتروني', 'Email')
            }}<input name="email" type="email" email [(ngModel)]="form.email" required
          /></label>
          <div class="row">
            <label
              >{{ t('رمز الدولة', 'Calling code')
              }}<input
                name="phoneCountryCode"
                [(ngModel)]="form.phoneCountryCode"
                required
                pattern="\\+[0-9]{1,4}"
                dir="ltr" /></label
            ><label
              >{{ t('رقم الهاتف', 'Phone')
              }}<input
                name="phoneNumber"
                type="tel"
                [(ngModel)]="form.phoneNumber"
                required
                dir="ltr"
            /></label>
          </div>
          <label
            >{{ t('بلد الإقامة', 'Country of residence')
            }}<select
              name="country"
              [ngModel]="form.country"
              (ngModelChange)="country($event)"
              required
            >
              <option value="">{{ t('اختاري الدولة', 'Select country') }}</option>
              @for (country of countries; track country.code) {
                <option [value]="country.code">{{ t(country.nameAr, country.nameEn) }}</option>
              }
            </select></label
          >
          <label
            >{{ t('الحالة الحالية', 'Current status')
            }}<select name="motherStatus" [(ngModel)]="form.motherStatus">
              <option value="PREGNANT">{{ t('حامل', 'Pregnant') }}</option>
              <option value="BREASTFEEDING">{{ t('مرضع', 'Breastfeeding') }}</option>
              <option value="PREGNANT_AND_BREASTFEEDING">
                {{ t('حامل ومرضع', 'Pregnant and breastfeeding') }}
              </option>
              <option value="NONE">{{ t('لا ينطبق', 'None') }}</option>
              <option value="OTHER">{{ t('أخرى', 'Other') }}</option>
            </select></label
          >
          <details>
            <summary>
              <a routerLink="/terms" target="_blank">{{ t('الشروط والأحكام', 'Terms') }}</a>
            </summary>
            <app-legal-content [page]="terms()!" />
          </details>
          <details>
            <summary>
              <a routerLink="/privacy" target="_blank">{{ t('سياسة الخصوصية', 'Privacy') }}</a>
            </summary>
            <app-legal-content [page]="privacy()!" />
          </details>
          <button type="submit" [disabled]="busy() || preferences.amount(course()!) === null">
            {{
              busy() ? t('جارٍ الإرسال', 'Submitting') : t('تأكيد طلب الشراء', 'Confirm purchase')
            }}
          </button>
        </fieldset>
      </form>
    }
  </section>`,
  styles: [
    `
      .checkout {
        max-width: 780px;
        margin: auto;
        padding: 36px 24px 80px;
        color: var(--sagheri-text);
      }
      h1 {
        font-size: 26px;
      }
      h2 {
        font-size: 20px;
      }
      fieldset {
        border: 0;
        padding: 0;
        display: grid;
        gap: 18px;
        min-width: 0;
      }
      label {
        display: grid;
        gap: 8px;
        font-size: 14px;
      }
      input,
      select,
      button {
        min-height: 44px;
        padding: 10px 12px;
        font: inherit;
        border: 1px solid var(--sagheri-border);
        border-radius: 6px;
        min-width: 0;
        width: 100%;
      }
      button {
        background: var(--sagheri-primary);
        color: white;
        cursor: pointer;
      }
      button:disabled {
        opacity: 0.6;
      }
      .row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 16px;
      }
      details {
        padding-block: 12px;
        border-block-start: 1px solid var(--sagheri-border);
      }
      a {
        color: var(--sagheri-primary-dark);
      }
      @media (max-width: 600px) {
        .row {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class CourseCheckoutComponent {
  readonly preferences = inject(CatalogPreferencesService);
  private readonly language = inject(LanguageStateService);
  private readonly content = inject(PublicContentService);
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthStateService);
  private readonly streaming = inject(StreamingApiService);
  private readonly review = inject(ReviewService);
  readonly owned = signal<OwnedCourse[]>([]);
  readonly alreadyOwned = computed(
    () =>
      !this.course()?.bundle &&
      !this.review.allowed() &&
      this.owned().some((item) => item.courseId === this.course()?.id && canWatchCourse(item)),
  );
  readonly course = signal<BackendCourseDetail | null>(null);
  readonly terms = signal<BackendCmsPage | null>(null);
  readonly privacy = signal<BackendCmsPage | null>(null);
  readonly purchase = signal<PurchaseResponse | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly countries = ALL_COUNTRIES;
  readonly form = {
    firstName: this.auth.currentUser()?.firstName || '',
    lastName: this.auth.currentUser()?.lastName || '',
    email: this.auth.currentUser()?.email || '',
    phoneCountryCode: '',
    phoneNumber: '',
    country: this.auth.currentUser()?.country || '',
    motherStatus: this.auth.currentUser()?.motherStatus || 'NONE',
  };
  constructor() {
    forkJoin({
      product: this.content.liveProduct(this.route.snapshot.paramMap.get('courseId') || ''),
      terms: this.content.cmsPage('terms'),
      privacy: this.content.cmsPage('privacy'),
      owned: this.streaming.courses(),
    })
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (data) => {
          this.course.set(data.product);
          this.terms.set(data.terms);
          this.privacy.set(data.privacy);
          this.owned.set(data.owned);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.error.set(
            this.t(
              'تعذر تحميل بيانات الشراء المباشرة. أعيدي تحميل الصفحة عند عودة الاتصال.',
              'Unable to load live checkout. Reload when the connection is restored.',
            ),
          );
        },
      });
    if (this.form.country) this.preferences.residence(this.form.country);
  }
  t(ar: string, en?: string): string {
    return this.language.language() === 'en' ? en || ar : ar;
  }
  country(value: string): void {
    this.form.country = value;
    this.preferences.residence(value);
  }
  paymentUrl(): string {
    const value = this.purchase()?.paymentUrl;
    if (!value) return '';
    try {
      const url = new URL(value, document.baseURI);
      return url.protocol === 'https:' || url.origin === location.origin ? url.href : '';
    } catch {
      return '';
    }
  }
  submit(valid: boolean | null): void {
    if (
      this.busy() ||
      !valid ||
      !this.course() ||
      !this.auth.isAuthenticated() ||
      !this.auth.getAccessToken() ||
      this.alreadyOwned()
    )
      return;
    this.busy.set(true);
    this.error.set('');
    this.content
      .purchaseCourse(this.course()!.id, { ...this.form, currency: this.preferences.currency() })
      .subscribe({
        next: (result) => {
          this.purchase.set(result);
          this.busy.set(false);
        },
        error: () => {
          this.busy.set(false);
          this.error.set(
            this.t(
              'تعذر إنشاء طلب الشراء. لم يتم منح وصول. يرجى المحاولة مجدداً.',
              'Purchase could not be created. No access was granted. Please try again.',
            ),
          );
        },
      });
  }
}
