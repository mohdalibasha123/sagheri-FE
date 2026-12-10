import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { LucidePlus, LucideTrash2 } from '@lucide/angular';
import {
  BackendCourseDetail,
  BackendCourseSummary,
  AgendaSection,
} from '../../../core/services/public-content.service';
import { AdminLaunchService } from '../../../core/services/admin-launch.service';
import { AuthStateService } from '../../../core/state/auth-state.service';
import { LanguageStateService } from '../../../core/state/language-state.service';

export function validMembers(
  product: BackendCourseDetail,
  products: BackendCourseSummary[],
): boolean {
  return (
    !product.bundle ||
    (!!product.includedCourseIds?.length &&
      product.includedCourseIds.every(
        (id) =>
          id !== product.id &&
          products.some((item) => item.id === id && !item.bundle && item.active === true),
      ))
  );
}
export function coursePayload(product: BackendCourseDetail): Record<string, unknown> {
  const keys = [
    'titleAr',
    'titleEn',
    'subtitleAr',
    'subtitleEn',
    'slug',
    'descriptionAr',
    'descriptionEn',
    'thumbnailUrl',
    'videoPreviewUrl',
    'priceAmount',
    'priceAmountUsd',
    'rating',
    'accessMonths',
    'badgeAr',
    'badgeEn',
    'free',
    'active',
    'displayOrder',
    'bundle',
    'includedCourseIds',
    'agenda',
  ] as const;
  return {
    ...Object.fromEntries(keys.map((key) => [key, product[key]])),
    currency: 'JOD',
    ...(!product.bundle
      ? { durationMinutes: product.durationMinutes, lessonsCount: product.lessonsCount }
      : {}),
  };
}

@Component({
  selector: 'app-admin-courses',
  standalone: true,
  imports: [FormsModule, LucidePlus, LucideTrash2],
  templateUrl: './admin-courses.component.html',
  styleUrl: '../admin-workspace.scss',
})
export class AdminCoursesComponent {
  readonly auth = inject(AuthStateService);
  private readonly api = inject(AdminLaunchService);
  private readonly language = inject(LanguageStateService);
  private readonly destroy = inject(DestroyRef);
  readonly products = signal<BackendCourseSummary[]>([]);
  readonly draft = signal<BackendCourseDetail | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly archiveId = signal<string | null>(null);
  readonly editing = signal(false);
  constructor() {
    this.load();
  }
  t(ar: string, en?: string): string {
    return this.language.language() === 'en' ? en || ar : ar;
  }
  load(): void {
    if (!this.auth.hasPermission('COURSES_MANAGE')) return;
    this.loading.set(true);
    this.api
      .get<BackendCourseSummary[]>('COURSES_MANAGE', '/admin/courses')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (items) => {
          this.products.set(items);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.error.set(this.t('تعذر تحميل الكورسات', 'Could not load products'));
        },
      });
  }
  create(bundle: boolean): void {
    this.editing.set(false);
    this.error.set('');
    this.draft.set({
      id: '',
      slug: '',
      titleAr: '',
      titleEn: '',
      descriptionAr: '',
      descriptionEn: '',
      priceAmount: 0,
      priceAmountUsd: 0,
      accessMonths: 1,
      currency: 'JOD',
      bundle,
      active: false,
      displayOrder: 0,
      includedCourseIds: [],
      agenda: [],
      durationMinutes: 0,
      lessonsCount: 0,
    });
  }
  edit(product: BackendCourseSummary): void {
    this.loading.set(true);
    this.error.set('');
    this.draft.set(null);
    const path = product.bundle ? '/admin/bundles/' : '/admin/courses/';
    this.api
      .get<BackendCourseDetail>('COURSES_MANAGE', path + encodeURIComponent(product.id))
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (detail) => {
          this.draft.set(structuredClone(detail));
          this.editing.set(true);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.error.set(this.t('تعذر تحميل التفاصيل الكاملة', 'Could not load complete detail'));
        },
      });
  }
  individuals(): BackendCourseSummary[] {
    return this.products().filter((item) => !item.bundle);
  }
  member(id: string, checked: boolean): void {
    const draft = this.draft();
    if (!draft) return;
    this.draft.set({
      ...draft,
      includedCourseIds: checked
        ? [...(draft.includedCourseIds || []), id]
        : (draft.includedCourseIds || []).filter((value) => value !== id),
    });
  }
  totals(): { minutes: number; videos: number } {
    const selected = this.individuals().filter((item) =>
      this.draft()?.includedCourseIds?.includes(item.id),
    );
    return {
      minutes: selected.reduce((sum, item) => sum + (item.durationMinutes || 0), 0),
      videos: selected.reduce((sum, item) => sum + (item.lessonsCount || 0), 0),
    };
  }
  addSection(): void {
    const draft = this.draft();
    if (draft && (draft.agenda?.length || 0) < 20)
      this.draft.set({
        ...draft,
        agenda: [
          ...(draft.agenda || []),
          { titleAr: '', titleEn: '', items: [{ textAr: '', textEn: '' }] },
        ],
      });
  }
  removeSection(index: number): void {
    const draft = this.draft();
    if (draft)
      this.draft.set({ ...draft, agenda: (draft.agenda || []).filter((_, i) => i !== index) });
  }
  addItem(section: AgendaSection): void {
    if (section.items.length < 100) section.items.push({ textAr: '', textEn: '' });
  }
  valid(): boolean {
    const draft = this.draft();
    return !!draft && validMembers(draft, this.products());
  }
  save(valid: boolean | null): void {
    const draft = this.draft();
    if (this.saving() || !valid || !draft || !this.valid()) return;
    this.saving.set(true);
    this.error.set('');
    const base = draft.bundle ? '/admin/bundles' : '/admin/courses';
    this.api
      .write<BackendCourseDetail>(
        'COURSES_MANAGE',
        this.editing() ? 'PUT' : 'POST',
        base + (this.editing() ? '/' + encodeURIComponent(draft.id) : ''),
        coursePayload(draft),
      )
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.draft.set(null);
          this.load();
        },
        error: (error) => {
          this.saving.set(false);
          this.error.set(error.message || this.t('تعذر الحفظ', 'Could not save'));
        },
      });
  }
  archive(): void {
    const id = this.archiveId();
    if (!id || this.saving()) return;
    this.saving.set(true);
    this.api
      .write('COURSES_MANAGE', 'DELETE', '/admin/bundles/' + encodeURIComponent(id))
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.archiveId.set(null);
          this.load();
        },
        error: () => {
          this.saving.set(false);
          this.error.set(this.t('تعذر الأرشفة', 'Could not archive'));
        },
      });
  }
}
