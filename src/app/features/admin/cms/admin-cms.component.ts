import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AdminLaunchService } from '../../../core/services/admin-launch.service';
import { AuthStateService } from '../../../core/state/auth-state.service';
import { LanguageStateService } from '../../../core/state/language-state.service';
interface CmsSection {
  id?: string;
  sectionKey: string;
  titleAr: string;
  titleEn: string;
  contentAr: string;
  contentEn: string;
  metadataJson?: unknown;
  active: boolean;
  sectionType?: string;
  displayOrder?: number;
  contentJsonAr?: unknown;
  contentJsonEn?: unknown;
}
export function structuredObject(text: string): Record<string, unknown> | undefined {
  if (!text.trim()) return undefined;
  const value: unknown = JSON.parse(text);
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('JSON_OBJECT_REQUIRED');
  return value as Record<string, unknown>;
}
@Component({
  selector: 'app-admin-cms',
  standalone: true,
  imports: [FormsModule],
  template: `<section class="workspace">
    <h1>{{ t('محتوى المنصة', 'Platform content') }}</h1>
    @if (!auth.hasPermission('CMS_MANAGE')) {
      <p role="alert">{{ t('لا تتوفر الصلاحية', 'Access denied') }}</p>
    } @else {
      @if (error()) {
        <p role="alert" class="error">{{ error() }}</p>
      }
      <div class="toolbar">
        <button type="button" [disabled]="busy()" (click)="load()">
          {{ t('تحديث', 'Refresh') }}
        </button>
      </div>
      @if (draft(); as item) {
        <form #editor="ngForm" (ngSubmit)="save(editor.valid)">
          <fieldset [disabled]="busy()">
            <h2>{{ item.sectionKey }}</h2>
            <div class="grid">
              <label
                >العنوان<input
                  name="titleAr"
                  [(ngModel)]="item.titleAr"
                  (ngModelChange)="syncSummary('ar', 'headline', $event)"
                  required /></label
              ><label
                >English title<input
                  name="titleEn"
                  [(ngModel)]="item.titleEn"
                  (ngModelChange)="syncSummary('en', 'headline', $event)"
                  required
                  dir="ltr" /></label
              ><label
                >المحتوى<textarea
                  name="contentAr"
                  [(ngModel)]="item.contentAr"
                  (ngModelChange)="syncSummary('ar', 'body', $event)"
                  required
                ></textarea></label
              ><label
                >English content<textarea
                  name="contentEn"
                  [(ngModel)]="item.contentEn"
                  (ngModelChange)="syncSummary('en', 'body', $event)"
                  required
                  dir="ltr"
                ></textarea></label
              ><label
                >JSON عربي<textarea
                  name="contentJsonAr"
                  [(ngModel)]="jsonAr"
                  dir="ltr"
                  rows="10"
                ></textarea></label
              ><label
                >English JSON<textarea
                  name="contentJsonEn"
                  [(ngModel)]="jsonEn"
                  dir="ltr"
                  rows="10"
                ></textarea></label
              ><label
                >{{ t('نوع القسم', 'Section type')
                }}<input name="sectionType" [(ngModel)]="item.sectionType" /></label
              ><label
                >{{ t('الترتيب', 'Display order')
                }}<input name="displayOrder" type="number" [(ngModel)]="item.displayOrder" /></label
              ><label
                >Metadata JSON<textarea
                  name="metadataJson"
                  [(ngModel)]="metadata"
                  dir="ltr"
                ></textarea></label
              ><label class="check"
                ><input name="active" type="checkbox" [(ngModel)]="item.active" />{{
                  t('منشور', 'Published')
                }}</label
              >
            </div>
            <div class="actions">
              <button type="submit" class="primary" [disabled]="busy()">
                {{ t('حفظ', 'Save') }}</button
              ><button type="button" (click)="draft.set(null)">{{ t('إلغاء', 'Cancel') }}</button>
            </div>
          </fieldset>
        </form>
      }
      @for (item of sections(); track item.id) {
        <div class="list-row">
          <span>{{ item.sectionKey }} · {{ t(item.titleAr, item.titleEn) }}</span
          ><button type="button" [disabled]="busy()" (click)="edit(item)">
            {{ t('تعديل', 'Edit') }}
          </button>
        </div>
      }
    }
  </section>`,
  styleUrl: '../admin-workspace.scss',
})
export class AdminCmsComponent {
  readonly auth = inject(AuthStateService);
  private readonly api = inject(AdminLaunchService);
  private readonly language = inject(LanguageStateService);
  private readonly destroy = inject(DestroyRef);
  readonly sections = signal<CmsSection[]>([]);
  readonly draft = signal<CmsSection | null>(null);
  readonly error = signal('');
  readonly busy = signal(false);
  jsonAr = '';
  jsonEn = '';
  metadata = '';
  constructor() {
    this.load();
  }
  t(ar: string, en: string): string {
    return this.language.language() === 'en' ? en : ar;
  }
  load(): void {
    if (!this.auth.hasPermission('CMS_MANAGE')) return;
    this.api
      .get<CmsSection[]>('CMS_MANAGE', '/admin/cms-sections')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (items) => this.sections.set(items),
        error: () => this.error.set(this.t('تعذر تحميل المحتوى', 'Could not load content')),
      });
  }
  edit(item: CmsSection): void {
    this.draft.set(structuredClone(item));
    this.jsonAr = item.contentJsonAr ? JSON.stringify(item.contentJsonAr, null, 2) : '';
    this.jsonEn = item.contentJsonEn ? JSON.stringify(item.contentJsonEn, null, 2) : '';
    this.metadata =
      typeof item.metadataJson === 'string'
        ? item.metadataJson
        : item.metadataJson
          ? JSON.stringify(item.metadataJson, null, 2)
          : '';
    this.error.set('');
  }
  syncSummary(language: 'ar' | 'en', field: 'headline' | 'body', value: string): void {
    try {
      const source = structuredObject(language === 'ar' ? this.jsonAr : this.jsonEn);
      if (!source) return;
      const key =
        field === 'body' && !('body' in source) && 'subtitle' in source ? 'subtitle' : field;
      if (!(key in source)) return;
      const text = JSON.stringify({ ...source, [key]: value }, null, 2);
      if (language === 'ar') this.jsonAr = text;
      else this.jsonEn = text;
    } catch {
      /* JSON validation is shown when saving. */
    }
  }
  save(valid: boolean | null): void {
    const item = this.draft();
    if (!valid || !item || this.busy()) return;
    let ar: Record<string, unknown> | undefined, en: Record<string, unknown> | undefined;
    try {
      ar = structuredObject(this.jsonAr);
      en = structuredObject(this.jsonEn);
      if (this.metadata.trim()) JSON.parse(this.metadata);
    } catch {
      this.error.set(
        this.t(
          'أدخلي كائنات JSON صالحة للمحتوى المنظم',
          'Enter valid JSON objects for structured content',
        ),
      );
      return;
    }
    const { id, ...body } = item;
    const synced = {
      ...body,
      metadataJson: this.metadata || null,
      contentJsonAr: ar,
      contentJsonEn: en,
      titleAr: typeof ar?.['headline'] === 'string' ? ar['headline'] : item.titleAr,
      titleEn: typeof en?.['headline'] === 'string' ? en['headline'] : item.titleEn,
      contentAr:
        typeof ar?.['body'] === 'string'
          ? ar['body']
          : typeof ar?.['subtitle'] === 'string'
            ? ar['subtitle']
            : item.contentAr,
      contentEn:
        typeof en?.['body'] === 'string'
          ? en['body']
          : typeof en?.['subtitle'] === 'string'
            ? en['subtitle']
            : item.contentEn,
    };
    this.busy.set(true);
    this.api
      .write('CMS_MANAGE', 'POST', '/admin/cms-sections', synced)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.draft.set(null);
          this.load();
        },
        error: () => {
          this.busy.set(false);
          this.error.set(this.t('تعذر حفظ المحتوى', 'Could not save content'));
        },
      });
  }
}
