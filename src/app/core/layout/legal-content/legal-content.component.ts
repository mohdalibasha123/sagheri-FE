import { Component, computed, inject, input } from '@angular/core';
import { BackendCmsPage } from '../../services/public-content.service';
import { LanguageStateService } from '../../state/language-state.service';

@Component({
  selector: 'app-legal-content',
  standalone: true,
  template: `<section>
    <h3>{{ title() }}</h3>
    @if (content().heading) {
      <h4>{{ content().heading }}</h4>
    }
    <ol>
      @for (clause of content().items; track clause.number) {
        <li [value]="clause.number">{{ clause.body }}</li>
      }
    </ol>
  </section>`,
  styles: [
    `
      section {
        padding-block: 16px;
        border-block-start: 1px solid var(--sagheri-border);
      }
      h3,
      h4 {
        font-size: 16px;
        color: var(--sagheri-text);
      }
      li {
        line-height: 1.9;
        margin-block: 10px;
        white-space: pre-line;
      }
      ol {
        list-style: decimal;
        padding-inline-start: 24px;
      }
    `,
  ],
})
export class LegalContentComponent {
  readonly page = input.required<BackendCmsPage>();
  private readonly language = inject(LanguageStateService);
  readonly title = computed(() =>
    this.language.language() === 'en'
      ? this.page().titleEn || this.page().titleAr
      : this.page().titleAr,
  );
  readonly content = computed(() => {
    const section = this.page().sections.find((item) => item.sectionType === 'LEGAL_CONTENT');
    const raw = this.language.language() === 'en' ? section?.contentJsonEn : section?.contentJsonAr;
    const value =
      raw && typeof raw === 'object'
        ? (raw as { heading?: string; items?: Array<{ number: number; body: string }> })
        : {};
    return {
      heading: typeof value.heading === 'string' ? value.heading : '',
      items: Array.isArray(value.items)
        ? value.items.filter(
            (item) => item && typeof item.body === 'string' && Number.isFinite(item.number),
          )
        : [],
    };
  });
}
