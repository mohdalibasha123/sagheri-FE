import { A11yModule } from '@angular/cdk/a11y';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideX } from '@lucide/angular';
import { Language } from '../../enums';
import { LanguageStateService } from '../../state/language-state.service';
import { SessionMonitorService } from '../../services/session-monitor.service';

@Component({
  selector: 'app-takeover-dialog', standalone: true, imports: [RouterLink, A11yModule, LucideX],
  template: `
    @if (monitor.takeoverOpen()) {
      <div class="takeover-backdrop">
        <section class="takeover-dialog" role="dialog" aria-modal="true" aria-labelledby="takeover-title"
          aria-describedby="takeover-body" cdkTrapFocus [cdkTrapFocusAutoCapture]="true" (keydown.escape)="close()">
          <button class="dismiss" type="button" (click)="close()" [title]="t('إغلاق','Close')" [attr.aria-label]="t('إغلاق','Close')"><svg lucideX [size]="20"></svg></button>
          <h2 id="takeover-title">{{ t('تم نقل المشاهدة إلى جلسة أخرى','Playback moved to another session') }}</h2>
          <p id="takeover-body">{{ t('تم تفعيل مشاهدة الدورات على جلسة أخرى لحسابك. توقفت المشاهدة هنا. إذا لم تكن أنت، راجع الجلسات وأنهِ أي جلسة لا تعرفها.','Course playback was activated in another session of your account. Playback has stopped here. If this was not you, review your sessions and sign out any you do not recognize.') }}</p>
          @if (monitor.resumeHere()) {
            <p>{{ t('المتابعة هنا ستوقف المشاهدة في الجلسة الأخرى. قد يستغرق الانتقال نحو ٩٠ ثانية.','Continuing here stops the other player. Switching may take about 90 seconds.') }}</p>
          }
          <div class="actions">
            <a routerLink="/user/sessions" (click)="close()">{{ t('مراجعة الجلسات','Review sessions') }}</a>
            @if (monitor.resumeHere()) { <button type="button" (click)="resume()">{{ t('متابعة المشاهدة هنا','Continue watching here') }}</button> }
            <button type="button" class="quiet" (click)="close()">{{ t('إغلاق','Close') }}</button>
          </div>
        </section>
      </div>
    }
  `,
  styles: [`
    .takeover-backdrop { position:fixed; inset:0; z-index:1000; background:rgba(40,30,25,.45); display:grid; place-items:center; padding:16px; }
    .takeover-dialog { position:relative; width:min(100%,480px); max-height:90dvh; overflow:auto; padding:28px; border:1px solid var(--sagheri-border); border-radius:8px; background:var(--sagheri-bg); color:var(--sagheri-text); }
    h2 { font-size:21px; padding-inline-end:28px; margin:0 0 16px; line-height:1.5; }
    p { font-size:14px; line-height:1.9; margin:0 0 18px; }
    .dismiss { position:absolute; inset-inline-end:12px; top:12px; width:36px; height:36px; display:grid; place-items:center; border:0; background:transparent; cursor:pointer; }
    .actions { display:flex; flex-wrap:wrap; gap:10px; }
    .actions a,.actions button { padding:10px 14px; min-height:44px; border:1px solid var(--sagheri-primary); border-radius:6px; font:inherit; font-size:14px; color:#fff; background:var(--sagheri-primary); text-decoration:none; cursor:pointer; }
    .actions .quiet { background:transparent; color:var(--sagheri-primary); }
  `],
})
export class TakeoverDialogComponent {
  readonly monitor = inject(SessionMonitorService);
  private readonly language = inject(LanguageStateService);
  t(ar: string, en: string): string { return this.language.language() === Language.EN ? en : ar; }
  close(): void { this.monitor.takeoverOpen.set(false); }
  resume(): void { this.close(); this.monitor.resumeHere()?.(); }
}
