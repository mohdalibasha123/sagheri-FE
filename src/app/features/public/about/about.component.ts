import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  PublicContentService,
  BackendCmsPage,
} from '../../../core/services/public-content.service';
import { LanguageStateService } from '../../../core/state/language-state.service';

@Component({
  selector: 'app-about',
  standalone: true,
  template: `<section class="about">
    <img src="sagheri-logo.png" alt="Sagheri" width="100" height="100" />
    <h1>{{ title() }}</h1>
    <p>{{ body() }}</p>
    @if (error()) {
      <p role="alert">{{ t('تعذر تحميل المحتوى', 'Could not load content') }}</p>
    }
  </section>`,
  styles: [
    `
      .about {
        max-width: 900px;
        padding: 48px 24px 80px;
        margin: auto;
        color: var(--sagheri-text);
      }
      h1 {
        font-size: 28px;
        margin: 24px 0;
      }
      p {
        font-size: 17px;
        line-height: 2;
        white-space: pre-line;
      }
    `,
  ],
})
export class AboutComponent {
  private readonly content = inject(PublicContentService);
  private readonly language = inject(LanguageStateService);
  readonly page = signal<BackendCmsPage | null>(null);
  readonly error = signal(false);
  constructor() {
    this.content
      .cmsPage('about')
      .pipe(takeUntilDestroyed())
      .subscribe({ next: (page) => this.page.set(page), error: () => this.error.set(true) });
  }
  t(ar: string, en?: string): string {
    return this.language.language() === 'en' ? en || ar : ar;
  }
  title(): string {
    const section = this.page()?.sections.find((item) => item.sectionKey === 'about_platform');
    return this.t(section?.titleAr || '', section?.titleEn);
  }
  body(): string {
    const section = this.page()?.sections.find((item) => item.sectionKey === 'about_platform');
    return this.t(section?.contentAr || '', section?.contentEn);
  }
}
