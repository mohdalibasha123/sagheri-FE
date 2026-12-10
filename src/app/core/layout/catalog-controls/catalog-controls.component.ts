import { Component, inject } from '@angular/core';
import { LanguageStateService } from '../../state/language-state.service';
import { CatalogPreferencesService } from '../../services/catalog-preferences.service';

@Component({
  selector: 'app-catalog-controls',
  standalone: true,
  template: `<div class="catalog-controls">
    <button type="button" class="language-toggle" (click)="language.toggleLanguage()">
      {{ language.language() === 'en' ? 'العربية' : 'English' }}</button
    ><select
      [value]="preferences.currency()"
      (change)="preferences.select($any($event.target).value)"
      [attr.aria-label]="language.language() === 'en' ? 'Currency' : 'العملة'"
    >
      <option value="JOD">JOD</option>
      <option value="USD">USD</option>
    </select>
  </div>`,
  styles: [
    `
      .catalog-controls {
        display: flex;
        gap: 8px;
        padding: 12px 18px;
        align-items: center;
        min-height: 64px;
      }
      button,
      select {
        min-height: 40px;
        border: 1px solid var(--sagheri-border);
        border-radius: 6px;
        color: var(--sagheri-primary-dark);
        background: #fff;
        padding: 8px 12px;
        font: inherit;
        font-size: 14px;
      }
      button {
        cursor: pointer;
      }
    `,
  ],
})
export class CatalogControlsComponent {
  readonly language = inject(LanguageStateService);
  readonly preferences = inject(CatalogPreferencesService);
}
