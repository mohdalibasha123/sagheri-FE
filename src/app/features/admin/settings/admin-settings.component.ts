import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { BackendSiteSetting, parseSetting } from '../../../core/services/public-content.service';
import { AdminLaunchService } from '../../../core/services/admin-launch.service';
import { AuthStateService } from '../../../core/state/auth-state.service';
import { LanguageStateService } from '../../../core/state/language-state.service';
interface Setting extends BackendSiteSetting {
  publicVisible: boolean;
}
@Component({
  selector: 'app-admin-settings',
  standalone: true,
  imports: [FormsModule],
  template: `<section class="workspace">
    <h1>{{ t('إعدادات الموقع', 'Site settings') }}</h1>
    @if (!auth.hasPermission('SETTINGS_MANAGE')) {
      <p role="alert">{{ t('لا تتوفر الصلاحية', 'Access denied') }}</p>
    } @else {
      @if (error()) {
        <p role="alert" class="error">{{ error() }}</p>
      }
      @for (item of items(); track item.settingKey) {
        <article>
          <h2>{{ item.settingKey }}</h2>
          <form #setting="ngForm" (ngSubmit)="save(item, setting.valid)">
            @if (item.valueType?.toUpperCase() === 'BOOLEAN') {
              <label class="check"
                ><input
                  type="checkbox"
                  [checked]="item.settingValue === 'true'"
                  (change)="item.settingValue = $any($event.target).checked ? 'true' : 'false'"
                />{{ t('مفعّل', 'Enabled') }}</label
              >
            } @else {
              <label
                >{{ item.valueType
                }}<textarea
                  name="settingValue"
                  [(ngModel)]="item.settingValue"
                  required
                  dir="ltr"
                ></textarea>
              </label>
            }
            <label class="check"
              ><input name="publicVisible" type="checkbox" [(ngModel)]="item.publicVisible" />{{
                t('إعداد عام', 'Public setting')
              }}</label
            ><button type="submit" [disabled]="busy()">{{ t('حفظ', 'Save') }}</button>
          </form>
        </article>
      }
    }
  </section>`,
  styleUrl: '../admin-workspace.scss',
})
export class AdminSettingsComponent {
  readonly auth = inject(AuthStateService);
  private readonly api = inject(AdminLaunchService);
  private readonly language = inject(LanguageStateService);
  private readonly destroy = inject(DestroyRef);
  readonly items = signal<Setting[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  constructor() {
    if (this.auth.hasPermission('SETTINGS_MANAGE'))
      this.api
        .get<Setting[]>('SETTINGS_MANAGE', '/admin/settings')
        .pipe(takeUntilDestroyed())
        .subscribe({
          next: (items) => this.items.set(items),
          error: () => this.error.set(this.t('تعذر تحميل الإعدادات', 'Could not load settings')),
        });
  }
  t(ar: string, en: string): string {
    return this.language.language() === 'en' ? en : ar;
  }
  save(item: Setting, valid: boolean | null): void {
    if (!valid || this.busy()) return;
    if (item.valueType?.toUpperCase() === 'JSON' && parseSetting(item) === null) {
      this.error.set(this.t('قيمة JSON غير صالحة', 'Invalid JSON value'));
      return;
    }
    this.busy.set(true);
    const { settingKey, settingValue, valueType, groupName, publicVisible } = item;
    this.api
      .write('SETTINGS_MANAGE', 'POST', '/admin/settings', {
        settingKey,
        settingValue,
        valueType,
        groupName,
        publicVisible,
      })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => this.busy.set(false),
        error: () => {
          this.busy.set(false);
          this.error.set(this.t('تعذر الحفظ', 'Could not save'));
        },
      });
  }
}
