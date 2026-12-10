import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { AdminLaunchService } from '../../../core/services/admin-launch.service';
import { AuthStateService } from '../../../core/state/auth-state.service';
import { LanguageStateService } from '../../../core/state/language-state.service';
interface EditorialRecord {
  id?: string;
  questionAr: string;
  questionEn: string;
  answerAr: string;
  answerEn: string;
  reviewerNameAr: string;
  reviewerNameEn: string;
  contentAr: string;
  contentEn: string;
  rating: number;
  displayOrder: number;
  active: boolean;
}
@Component({
  selector: 'app-admin-editorial',
  standalone: true,
  imports: [FormsModule],
  template: `<section class="workspace">
    <h1>{{ review ? t('التقييمات', 'Reviews') : t('الأسئلة الشائعة', 'FAQs') }}</h1>
    @if (!auth.hasPermission('CMS_MANAGE')) {
      <p role="alert">{{ t('لا تتوفر الصلاحية', 'Access denied') }}</p>
    } @else {
      <div class="toolbar">
        <button type="button" (click)="create()">{{ t('إضافة', 'Add') }}</button
        ><button type="button" [disabled]="loading()" (click)="load()">
          {{ t('تحديث', 'Refresh') }}
        </button>
      </div>
      @if (error()) {
        <p role="alert" class="error">{{ error() }}</p>
      }
      @if (hideId()) {
        <div>
          <p>
            {{
              t(
                'إخفاء هذا المحتوى؟ يبقى محفوظاً في السجل.',
                'Hide this content? It remains in history.'
              )
            }}
          </p>
          <button type="button" [disabled]="busy()" (click)="hide()">
            {{ t('تأكيد', 'Confirm') }}</button
          ><button type="button" (click)="hideId.set(null)">{{ t('إلغاء', 'Cancel') }}</button>
        </div>
      }
      @if (draft(); as item) {
        <form #editor="ngForm" (ngSubmit)="save(editor.valid)">
          <fieldset [disabled]="busy()">
            <div class="grid">
              @if (review) {
                <label
                  >الاسم<input
                    name="reviewerNameAr"
                    [(ngModel)]="item.reviewerNameAr"
                    maxlength="200"
                    required /></label
                ><label
                  >Name (English)<input
                    name="reviewerNameEn"
                    [(ngModel)]="item.reviewerNameEn"
                    maxlength="200"
                    required
                    dir="ltr" /></label
                ><label
                  >التقييم<textarea
                    name="contentAr"
                    [(ngModel)]="item.contentAr"
                    maxlength="10000"
                    required
                  ></textarea></label
                ><label
                  >Review (English)<textarea
                    name="contentEn"
                    [(ngModel)]="item.contentEn"
                    maxlength="10000"
                    required
                    dir="ltr"
                  ></textarea></label
                ><label
                  >{{ t('التقييم من 5', 'Rating out of 5')
                  }}<input
                    type="number"
                    name="rating"
                    [(ngModel)]="item.rating"
                    min="1"
                    max="5"
                    step="1"
                    required
                /></label>
              } @else {
                <label
                  >السؤال<input
                    name="questionAr"
                    [(ngModel)]="item.questionAr"
                    maxlength="1000"
                    required /></label
                ><label
                  >Question (English)<input
                    name="questionEn"
                    [(ngModel)]="item.questionEn"
                    maxlength="1000"
                    required
                    dir="ltr" /></label
                ><label
                  >الإجابة<textarea
                    name="answerAr"
                    [(ngModel)]="item.answerAr"
                    maxlength="10000"
                    required
                  ></textarea></label
                ><label
                  >Answer (English)<textarea
                    name="answerEn"
                    [(ngModel)]="item.answerEn"
                    maxlength="10000"
                    required
                    dir="ltr"
                  ></textarea>
                </label>
              }
              <label
                >{{ t('الترتيب', 'Display order')
                }}<input
                  type="number"
                  name="displayOrder"
                  [(ngModel)]="item.displayOrder"
                  min="0"
                  step="1" /></label
              ><label class="check"
                ><input type="checkbox" name="active" [(ngModel)]="item.active" />{{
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
      @for (item of items(); track item.id) {
        <article>
          <h2>
            {{
              review
                ? t(item.reviewerNameAr, item.reviewerNameEn)
                : t(item.questionAr, item.questionEn)
            }}
          </h2>
          <p>{{ review ? t(item.contentAr, item.contentEn) : t(item.answerAr, item.answerEn) }}</p>
          <p>{{ item.id }}</p>
          <div class="actions">
            <label class="check"
              ><input
                type="checkbox"
                [checked]="item.active"
                [disabled]="busy()"
                (change)="toggle(item, $any($event.target).checked)"
              />{{ t('منشور', 'Published') }}</label
            ><button type="button" [disabled]="busy()" (click)="edit(item)">
              {{ t('تعديل', 'Edit') }}
            </button>
            @if (item.active) {
              <button type="button" [disabled]="busy()" (click)="hideId.set(item.id!)">
                {{ t('إخفاء', 'Hide') }}
              </button>
            }
          </div>
        </article>
      }
    }
  </section>`,
  styleUrl: '../admin-workspace.scss',
})
export class AdminEditorialComponent {
  readonly auth = inject(AuthStateService);
  private readonly api = inject(AdminLaunchService);
  private readonly language = inject(LanguageStateService);
  private readonly destroy = inject(DestroyRef);
  readonly review = inject(ActivatedRoute).snapshot.data['editorial'] === 'reviews';
  readonly items = signal<EditorialRecord[]>([]);
  readonly draft = signal<EditorialRecord | null>(null);
  readonly busy = signal(false);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly hideId = signal<string | null>(null);
  private get base() {
    return '/admin/' + (this.review ? 'reviews' : 'faqs');
  }
  constructor() {
    this.load();
  }
  t(ar: string, en: string): string {
    return this.language.language() === 'en' ? en : ar;
  }
  load(): void {
    if (!this.auth.hasPermission('CMS_MANAGE')) return;
    this.loading.set(true);
    this.api
      .get<EditorialRecord[]>('CMS_MANAGE', this.base)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (items) => {
          this.items.set(items);
          this.loading.set(false);
        },
        error: () => {
          this.error.set(this.t('تعذر تحميل المحتوى', 'Could not load content'));
          this.loading.set(false);
        },
      });
  }
  create(): void {
    this.draft.set({
      questionAr: '',
      questionEn: '',
      answerAr: '',
      answerEn: '',
      reviewerNameAr: '',
      reviewerNameEn: '',
      contentAr: '',
      contentEn: '',
      rating: 5,
      displayOrder: 0,
      active: false,
    });
  }
  edit(item: EditorialRecord): void {
    this.draft.set({ ...item });
  }
  private body(item: EditorialRecord) {
    return this.review
      ? {
          reviewerNameAr: item.reviewerNameAr,
          reviewerNameEn: item.reviewerNameEn,
          contentAr: item.contentAr,
          contentEn: item.contentEn,
          rating: item.rating,
          displayOrder: item.displayOrder,
          active: item.active,
        }
      : {
          questionAr: item.questionAr,
          questionEn: item.questionEn,
          answerAr: item.answerAr,
          answerEn: item.answerEn,
          displayOrder: item.displayOrder,
          active: item.active,
        };
  }
  save(valid: boolean | null): void {
    const item = this.draft();
    if (valid && item) this.write(item);
  }
  toggle(item: EditorialRecord, active: boolean): void {
    this.write({ ...item, active });
  }
  private write(item: EditorialRecord): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.api
      .write(
        'CMS_MANAGE',
        item.id ? 'PUT' : 'POST',
        this.base + (item.id ? '/' + encodeURIComponent(item.id) : ''),
        this.body(item),
      )
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.draft.set(null);
          this.load();
        },
        error: (error) => {
          this.busy.set(false);
          this.error.set(error.message || this.t('تعذر الحفظ', 'Could not save'));
        },
      });
  }
  hide(): void {
    const id = this.hideId();
    if (!id || this.busy()) return;
    this.busy.set(true);
    this.api
      .write('CMS_MANAGE', 'DELETE', this.base + '/' + encodeURIComponent(id))
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.hideId.set(null);
          this.load();
        },
        error: () => {
          this.busy.set(false);
          this.error.set(this.t('تعذر الإخفاء', 'Could not hide'));
        },
      });
  }
}
