import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LucideLogOut, LucideRefreshCw } from '@lucide/angular';
import { Language } from '../../../core/enums';
import { sessionDate } from '../../../core/models/streaming.model';
import { StreamingApiService } from '../../../core/services/streaming-api.service';
import { SessionMonitorService } from '../../../core/services/session-monitor.service';
import { AuthStateService } from '../../../core/state/auth-state.service';
import { LanguageStateService } from '../../../core/state/language-state.service';

@Component({
  selector: 'app-sessions', standalone: true, imports: [RouterLink, LucideLogOut, LucideRefreshCw],
  template: `
    <section class="sessions-page">
      <header><h1>{{ t('الجلسات والأجهزة','Sessions and devices') }}</h1>
        <button class="icon" type="button" [disabled]="monitor.loading()" (click)="monitor.refresh()" [title]="t('تحديث','Refresh')" [attr.aria-label]="t('تحديث','Refresh')"><svg lucideRefreshCw [size]="20"></svg></button>
      </header>
      <div class="session-actions"><a routerLink="/user/my-courses">{{ t('كورساتي','My courses') }}</a><button type="button" [disabled]="busy() || !monitor.state()" (click)="confirm.set('others')">{{ t('تسجيل الخروج من الجلسات الأخرى','Sign out other sessions') }}</button></div>
      @if (monitor.error() || error()) { <p role="alert">{{ error() || t('تعذر تحميل الجلسات. يرجى إعادة المحاولة.','Could not load sessions. Please retry.') }}</p> }
      @if (monitor.loading() && !monitor.state()) { <p role="status">{{ t('جارٍ تحميل الجلسات...','Loading sessions...') }}</p> }
      @if (confirm()) {
        <div class="confirmation" role="region" [attr.aria-label]="t('تأكيد تسجيل الخروج','Confirm sign out')">
          <p>{{ confirm() === 'others' ? t('هل تريدين تسجيل الخروج من كل الجلسات الأخرى؟','Sign out every other session?') : t('هل تريدين إنهاء هذه الجلسة؟','Sign out this session?') }}</p>
          <button type="button" [disabled]="busy()" (click)="revoke()">{{ t('تأكيد','Confirm') }}</button>
          <button type="button" [disabled]="busy()" (click)="confirm.set(null)">{{ t('إلغاء','Cancel') }}</button>
        </div>
      }
      <div class="session-list">
        @for (session of monitor.state()?.sessions || []; track session.id) {
          <article class="session-row">
            <div class="session-heading"><h2>{{ session.device || t('جهاز غير معروف','Unknown device') }}</h2>
              @if (session.current) { <span>{{ t('الجلسة الحالية','Current session') }}</span> }
              @if (session.streamingOwner) { <span class="owner">{{ t('المشاهدة مفعلة','Streaming owner') }}</span> }
            </div>
            <dl><div><dt>{{ t('عنوان الشبكة','IP address') }}</dt><dd dir="ltr">{{ session.ipAddress }}</dd></div>
              <div><dt>{{ t('الموقع التقريبي','Approximate location') }}</dt><dd>{{ session.locationSource === 'TRUSTED_PROXY_COUNTRY' && session.location ? country(session.location) : t('الموقع غير متاح','Location unavailable') }}</dd></div>
              <div><dt>{{ t('تسجيل الدخول','Signed in') }}</dt><dd>{{ date(session.createdAt) }}</dd></div>
              <div><dt>{{ t('آخر نشاط','Last activity') }}</dt><dd>{{ date(session.lastSeenAt) }}</dd></div></dl>
            <button type="button" [disabled]="busy()" (click)="confirm.set(session.id)"><svg lucideLogOut [size]="16"></svg>{{ t('تسجيل الخروج','Sign out') }}</button>
          </article>
        }
      </div>
    </section>
  `,
  styleUrl: './sessions.component.scss',
})
export class SessionsComponent {
  readonly monitor = inject(SessionMonitorService);
  private readonly api = inject(StreamingApiService);
  private readonly auth = inject(AuthStateService);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageStateService);
  readonly confirm = signal<string | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  constructor() { this.monitor.refresh(); }
  t(ar: string, en: string): string { return this.language.language() === Language.EN ? en : ar; }
  date(value: string | null): string { return sessionDate(value)?.toLocaleString(this.language.language()) || this.t('غير متاح','Unavailable'); }
  country(code: string): string {
    if (!/^[A-Z]{2}$/.test(code)) return this.t('الموقع غير متاح','Location unavailable');
    return new Intl.DisplayNames([this.language.language()], { type: 'region' }).of(code) || code;
  }
  revoke(): void {
    const id = this.confirm(); if (!id || this.busy()) return;
    const current = this.monitor.state()?.sessions.find(session => session.id === id)?.current;
    this.busy.set(true); this.error.set('');
    (id === 'others' ? this.api.revokeOthers() : this.api.revokeSession(id)).subscribe({
      next: () => {
        this.busy.set(false); this.confirm.set(null);
        if (current) { this.auth.clearUser('revoked'); void this.router.navigate(['/auth/login']); }
        else this.monitor.refresh();
      },
      error: error => { this.busy.set(false); this.error.set(error.message || this.t('تعذر إنهاء الجلسة.','Unable to sign out this session.')); this.monitor.refresh(); },
    });
  }
}
