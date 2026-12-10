import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AdminLaunchService } from '../../../core/services/admin-launch.service';
import { AuthStateService } from '../../../core/state/auth-state.service';
import { LanguageStateService } from '../../../core/state/language-state.service';
import { OwnedCourse, sessionDate } from '../../../core/models/streaming.model';
interface Customer {
  id: string;
  fullName: string;
  email: string;
}
@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [RouterLink, FormsModule],
  template: `<section class="workspace">
    <h1>{{ t('العملاء وتقدم التعلم', 'Customers and learning progress') }}</h1>
    @if (error()) {
      <p role="alert">{{ error() }}</p>
    }
    @if (loading()) {
      <p role="status">{{ t('جارٍ التحميل', 'Loading') }}</p>
    }
    @if (!userId && auth.hasPermission('USERS_MANAGE')) {
      <details>
        <summary>{{ t('إنشاء حساب أخصائية', 'Create consultant account') }}</summary>
        <form #consultant="ngForm" (ngSubmit)="createConsultant(consultant.valid)">
          <label
            >{{ t('الاسم الكامل', 'Full name')
            }}<input name="fullName" [(ngModel)]="consultantForm.fullName" required maxlength="200"
          /></label>
          <label
            >{{ t('البريد الإلكتروني', 'Email')
            }}<input
              name="email"
              type="email"
              email
              [(ngModel)]="consultantForm.email"
              required
              maxlength="254"
          /></label>
          <label
            >{{ t('كلمة المرور', 'Password')
            }}<input
              name="password"
              type="password"
              [(ngModel)]="consultantForm.password"
              required
              minlength="8"
              autocomplete="new-password"
          /></label>
          <button type="submit" [disabled]="creating()">{{ t('إنشاء', 'Create') }}</button
          ><a routerLink="/admin/specialists">{{
            t('ربط حساب الأخصائية', 'Link specialist account')
          }}</a>
        </form>
      </details>
    }
    @for (user of users(); track user.id) {
      <div class="list-row">
        <span>{{ user.fullName }} · {{ user.email }}</span>
        @if (auth.hasPermission('PROGRESS_READ')) {
          <a [routerLink]="['/admin/users', user.id]">{{
            t('الكورسات والتقدم', 'Courses and progress')
          }}</a>
        }
      </div>
    }
    @if (userId) {
      <a routerLink="/admin/users">{{ t('العملاء', 'Customers') }}</a>
      @for (course of courses(); track course.courseId) {
        <article>
          <h2>{{ t(course.titleAr, course.titleEn) }}</h2>
          <p>
            {{ course.progressPercent }}% · {{ course.accessStatus }} ·
            {{ course.accessExpired ? t('منتهي', 'Expired') : t('ساري', 'Current') }}
          </p>
          <p>{{ t('تاريخ المنح', 'Granted') }}: {{ date(course.grantedAt) }}</p>
          <p>{{ t('انتهاء الوصول', 'Access expiry') }}: {{ date(course.expiresAt) }}</p>
          <p>{{ t('تاريخ الإكمال', 'Completed') }}: {{ date(course.completedAt) }}</p>
          @for (lesson of course.lessons; track lesson.lessonId) {
            <p>
              {{ lesson.lessonId }} · {{ lesson.status }} · {{ lesson.progressPercent }}% ·
              {{ lesson.watchedSeconds }}s · {{ date(lesson.lastAccessedAt) }} ·
              {{ t('موضع المشاهدة', 'Resume position') }}: {{ lesson.lastPositionSeconds }}s ·
              {{ t('الإكمال', 'Completed') }}: {{ date(lesson.completedAt) }}
            </p>
          }
        </article>
      }
    }
  </section>`,
  styleUrl: '../admin-workspace.scss',
})
export class AdminUsersComponent {
  readonly auth = inject(AuthStateService);
  private readonly api = inject(AdminLaunchService);
  private readonly language = inject(LanguageStateService);
  private readonly destroy = inject(DestroyRef);
  readonly userId = inject(ActivatedRoute).snapshot.paramMap.get('id');
  readonly users = signal<Customer[]>([]);
  readonly courses = signal<OwnedCourse[]>([]);
  readonly error = signal('');
  readonly loading = signal(true);
  readonly creating = signal(false);
  readonly consultantForm = { fullName: '', email: '', password: '' };
  constructor() {
    if (this.userId)
      this.api
        .get<OwnedCourse[]>(
          'PROGRESS_READ',
          '/admin/users/' + encodeURIComponent(this.userId) + '/courses',
        )
        .pipe(takeUntilDestroyed(this.destroy))
        .subscribe({
          next: (items) => {
            this.courses.set(items);
            this.loading.set(false);
          },
          error: () => {
            this.error.set(
              this.t(
                'تعذر تحميل سجل التقدم أو لا تتوفر الصلاحية',
                'Unable to load progress history or access denied',
              ),
            );
            this.loading.set(false);
          },
        });
    else
      this.api
        .get<Customer[]>('USERS_MANAGE', '/admin/users')
        .pipe(takeUntilDestroyed(this.destroy))
        .subscribe({
          next: (items) => {
            this.users.set(items);
            this.loading.set(false);
          },
          error: () => {
            this.error.set(
              this.t(
                'تعذر تحميل العملاء أو لا تتوفر الصلاحية',
                'Unable to load customers or access denied',
              ),
            );
            this.loading.set(false);
          },
        });
  }
  t(ar: string, en?: string): string {
    return this.language.language() === 'en' ? en || ar : ar;
  }
  createConsultant(valid: boolean | null): void {
    if (!valid || this.creating()) return;
    this.creating.set(true);
    this.error.set('');
    this.api
      .write<Customer>('USERS_MANAGE', 'POST', '/admin/users', {
        ...this.consultantForm,
        roles: ['CONSULTANT'],
      })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (user) => {
          this.users.update((items) => [user, ...items]);
          this.consultantForm.password = '';
          this.creating.set(false);
        },
        error: (error) => {
          this.error.set(error.message || this.t('تعذر إنشاء الحساب', 'Could not create account'));
          this.consultantForm.password = '';
          this.creating.set(false);
        },
      });
  }
  date(value: string | null | undefined): string {
    return value
      ? sessionDate(value)?.toLocaleString(this.language.language()) || ''
      : this.t('غير متاح', 'Unavailable');
  }
}
