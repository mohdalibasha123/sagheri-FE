import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminLaunchService } from '../../../core/services/admin-launch.service';
import { BackendSpecialist } from '../../../core/services/public-content.service';
import { AuthStateService } from '../../../core/state/auth-state.service';
import { LanguageStateService } from '../../../core/state/language-state.service';
import { SpecialistBiographyComponent } from '../../public/consultations/specialist-profile/specialist-biography.component';
interface Specialist extends BackendSpecialist {
  userId: string | null;
  active?: boolean;
}
interface Consultant {
  id: string;
  fullName: string;
  email: string;
  roles: string[];
}

@Component({
  selector: 'app-admin-specialists',
  standalone: true,
  imports: [FormsModule, RouterLink, SpecialistBiographyComponent],
  template: `<section class="workspace">
    <h1>{{ t('الأخصائيات والحسابات المرتبطة', 'Specialists and linked accounts') }}</h1>
    @if (!auth.hasPermission('SPECIALISTS_MANAGE')) {
      <p role="alert">{{ t('لا تتوفر الصلاحية', 'Access denied') }}</p>
    } @else {
      @if (error()) {
        <p role="alert" class="error">{{ error() }}</p>
      }
      @if (draft(); as specialist) {
        <form #editor="ngForm" (ngSubmit)="save(editor.valid)">
          <fieldset [disabled]="busy()">
            <h2>{{ t(specialist.nameAr, specialist.nameEn) }}</h2>
            <div class="grid">
              <label>الاسم<input name="nameAr" [(ngModel)]="specialist.nameAr" required /></label
              ><label
                >English name<input
                  name="nameEn"
                  [(ngModel)]="specialist.nameEn"
                  required
                  dir="ltr" /></label
              ><label
                >المسمى<input name="titleAr" [(ngModel)]="specialist.titleAr" required /></label
              ><label
                >English title<input
                  name="titleEn"
                  [(ngModel)]="specialist.titleEn"
                  required
                  dir="ltr" /></label
              ><label
                >النبذة العربية (HTML)<textarea
                  name="bioAr"
                  [(ngModel)]="specialist.bioAr"
                  required
                  rows="8"
                ></textarea></label
              ><label
                >English biography (HTML)<textarea
                  name="bioEn"
                  [(ngModel)]="specialist.bioEn"
                  required
                  rows="8"
                  dir="ltr"
                ></textarea></label
              ><label
                >{{ t('رابط الصورة', 'Image URL')
                }}<input name="imageUrl" [(ngModel)]="specialist.imageUrl" dir="ltr"
              /></label>
              <label
                >{{ t('الحساب المرتبط', 'Linked consultant account')
                }}<select name="userId" [(ngModel)]="specialist.userId">
                  <option [ngValue]="null">{{ t('غير مرتبط', 'Unlinked') }}</option>
                  @for (user of consultants(); track user.id) {
                    <option [value]="user.id">{{ user.fullName }} · {{ user.email }}</option>
                  }
                  @if (specialist.userId && !known(specialist.userId)) {
                    <option [value]="specialist.userId">{{ specialist.userId }}</option>
                  }
                </select></label
              >
              <label
                >{{ t('النشر', 'Publication')
                }}<select name="active" [(ngModel)]="specialist.active" required>
                  <option [ngValue]="undefined">
                    {{ t('اختاري حالة النشر', 'Choose publication status') }}
                  </option>
                  <option [ngValue]="true">{{ t('منشور', 'Published') }}</option>
                  <option [ngValue]="false">{{ t('غير منشور', 'Inactive') }}</option>
                </select></label
              >
            </div>
            <app-specialist-biography [bio]="t(specialist.bioAr, specialist.bioEn)" />
            <div class="actions">
              <button type="submit" class="primary" [disabled]="busy()">
                {{ t('حفظ', 'Save') }}</button
              ><button type="button" (click)="draft.set(null)">{{ t('إلغاء', 'Cancel') }}</button
              ><a routerLink="/admin/users">{{
                t('إنشاء حساب أخصائية', 'Create consultant account')
              }}</a>
            </div>
          </fieldset>
        </form>
      }
      @for (specialist of specialists(); track specialist.id) {
        <div class="list-row">
          <span>{{ t(specialist.nameAr, specialist.nameEn) }}</span
          ><button type="button" [disabled]="busy()" (click)="edit(specialist)">
            {{ t('تعديل وربط الحساب', 'Edit and link account') }}
          </button>
        </div>
      }
    }
  </section>`,
  styleUrl: '../admin-workspace.scss',
})
export class AdminSpecialistsComponent {
  readonly auth = inject(AuthStateService);
  private readonly api = inject(AdminLaunchService);
  private readonly language = inject(LanguageStateService);
  private readonly destroy = inject(DestroyRef);
  readonly specialists = signal<Specialist[]>([]);
  readonly consultants = signal<Consultant[]>([]);
  readonly draft = signal<Specialist | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  constructor() {
    this.load();
    if (this.auth.hasPermission('USERS_MANAGE'))
      this.api
        .get<Consultant[]>('USERS_MANAGE', '/admin/users')
        .pipe(takeUntilDestroyed())
        .subscribe({
          next: (users) =>
            this.consultants.set(users.filter((user) => user.roles.includes('CONSULTANT'))),
          error: () => {},
        });
  }
  t(ar: string, en?: string): string {
    return this.language.language() === 'en' ? en || ar : ar;
  }
  known(id: string): boolean {
    return this.consultants().some((user) => user.id === id);
  }
  load(): void {
    if (!this.auth.hasPermission('SPECIALISTS_MANAGE')) return;
    this.api
      .get<Specialist[]>('SPECIALISTS_MANAGE', '/admin/specialists')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (items) => this.specialists.set(items),
        error: () => this.error.set(this.t('تعذر تحميل الأخصائيات', 'Could not load specialists')),
      });
  }
  edit(item: Specialist): void {
    this.draft.set(structuredClone(item));
  }
  save(valid: boolean | null): void {
    const item = this.draft();
    if (!valid || !item || this.busy() || typeof item.active !== 'boolean') return;
    this.busy.set(true);
    const {
      nameAr,
      nameEn,
      titleAr,
      titleEn,
      bioAr,
      bioEn,
      imageUrl,
      specialty,
      specialtiesJson,
      credentialsJson,
      userId,
      active,
      displayOrder,
    } = item;
    this.api
      .write('SPECIALISTS_MANAGE', 'PUT', '/admin/specialists/' + encodeURIComponent(item.id), {
        nameAr,
        nameEn,
        titleAr,
        titleEn,
        bioAr,
        bioEn,
        imageUrl,
        specialty,
        specialtiesJson,
        credentialsJson,
        userId,
        active,
        displayOrder,
      })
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
}
