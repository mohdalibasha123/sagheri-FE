import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../../../core/auth/auth.service';
import { UserProfile } from '../../../core/models/auth.model';
import { LanguageStateService } from '../../../core/state/language-state.service';
@Component({
  selector: 'app-user-profile',
  standalone: true,
  template: `<section class="workspace">
    <h1>{{ t('ملفي الشخصي', 'My profile') }}</h1>
    @if (error()) {
      <p role="alert">{{ t('تعذر تحميل الملف الشخصي', 'Could not load profile') }}</p>
    }
    @if (profile(); as user) {
      <dl>
        <dt>{{ t('الاسم', 'Name') }}</dt>
        <dd>{{ user.fullName || user.firstName }} {{ user.lastName }}</dd>
        <dt>{{ t('البريد الإلكتروني', 'Email') }}</dt>
        <dd>{{ user.email }}</dd>
        <dt>{{ t('تاريخ الميلاد', 'Date of birth') }}</dt>
        <dd>{{ user.dateOfBirth }}</dd>
        <dt>{{ t('الجنسية', 'Nationality') }}</dt>
        <dd>{{ user.nationality }}</dd>
      </dl>
    }
  </section>`,
  styles: [
    `
      .workspace {
        max-width: 900px;
        margin: auto;
        padding: 32px 24px 80px;
      }
      h1 {
        font-size: 26px;
        margin-bottom: 24px;
      }
      dt {
        margin-top: 18px;
        font-size: 14px;
        color: var(--sagheri-muted);
      }
      dd {
        margin: 6px 0 0;
        overflow-wrap: anywhere;
      }
    `,
  ],
})
export class UserProfileComponent {
  private readonly auth = inject(AuthService);
  private readonly language = inject(LanguageStateService);
  readonly profile = signal<UserProfile | null>(null);
  readonly error = signal(false);
  constructor() {
    this.auth
      .getCurrentUser()
      .pipe(takeUntilDestroyed())
      .subscribe({ next: (user) => this.profile.set(user), error: () => this.error.set(true) });
  }
  t(ar: string, en: string): string {
    return this.language.language() === 'en' ? en : ar;
  }
}
