import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import {
  BackendCmsPage,
  PublicContentService,
  PublicContentSnapshot,
  parseSetting,
} from '../../../core/services/public-content.service';
import { LanguageStateService } from '../../../core/state/language-state.service';
import { ProductCardComponent } from '../../../core/layout/product-card/product-card.component';
import { specialistBioParagraphs } from '../../../core/models/specialist-content';
import { specialistCardPhoto } from '../../../core/services/media-url';
import { ConsultationDialogService } from '../consultations/consultation-booking/consultation-dialog.service';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, ProductCardComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
})
export class HomeComponent {
  readonly content = inject(PublicContentService);
  private readonly language = inject(LanguageStateService);
  readonly snapshot = signal<PublicContentSnapshot | null>(null);
  readonly page = signal<BackendCmsPage | null>(null);
  readonly openFaq = signal<number | null>(null);
  readonly error = signal(false);
  readonly media = specialistCardPhoto;
  readonly consultations = inject(ConsultationDialogService);
  constructor() {
    this.content
      .homeData()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (data) => {
          this.snapshot.set(data.snapshot);
          this.page.set(data.page);
          this.error.set(false);
        },
        error: () => this.error.set(true),
      });
  }
  english(): boolean {
    return this.language.language() === 'en';
  }
  text(ar: string, en?: string): string {
    return this.english() ? en || ar : ar;
  }
  field(key: string, field: string): string {
    const section = this.page()?.sections.find((item) => item.sectionKey === key);
    const raw = this.english() ? section?.contentJsonEn : section?.contentJsonAr;
    const value =
      raw && typeof raw === 'object' ? (raw as Record<string, unknown>)[field] : undefined;
    if (typeof value === 'string') return value;
    return field === 'headline'
      ? this.text(section?.titleAr || '', section?.titleEn)
      : this.text(section?.contentAr || '', section?.contentEn);
  }
  enabled(key: string): boolean {
    const setting = this.snapshot()?.siteSettings.find((item) => item.settingKey === key);
    return setting ? parseSetting(setting) === true : false;
  }
  bio(ar: string, en?: string): string {
    return specialistBioParagraphs(this.text(ar, en))[0] || '';
  }
}
