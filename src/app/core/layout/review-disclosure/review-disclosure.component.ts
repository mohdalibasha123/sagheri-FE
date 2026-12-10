import { Component, inject } from '@angular/core';
import { ReviewService } from '../../services/review.service';
import { LanguageStateService } from '../../state/language-state.service';
@Component({
  selector: 'app-review-disclosure',
  standalone: true,
  template: `@if (review.allowed()) {
    <aside role="status">
      {{
        language.language() === 'en' ? review.status()?.disclosureEn : review.status()?.disclosureAr
      }}
    </aside>
  }`,
  styles: [
    `
      aside {
        margin: 0 18px 16px;
        padding: 14px 18px;
        border-inline-start: 4px solid var(--sagheri-secondary);
        background: rgba(99, 163, 158, 0.1);
        color: var(--sagheri-text);
        font-size: 14px;
        line-height: 1.9;
      }
    `,
  ],
})
export class ReviewDisclosureComponent {
  readonly review = inject(ReviewService);
  readonly language = inject(LanguageStateService);
}
