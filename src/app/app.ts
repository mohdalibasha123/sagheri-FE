import { Component, OnInit, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { LanguageStateService } from './core/state/language-state.service';
import { PublicNavigationComponent } from './core/layout/public-navigation/public-navigation.component';
import { TakeoverDialogComponent } from './core/layout/takeover-dialog/takeover-dialog.component';
import { CatalogControlsComponent } from './core/layout/catalog-controls/catalog-controls.component';
import { ReviewDisclosureComponent } from './core/layout/review-disclosure/review-disclosure.component';
import { PublicContentService } from './core/services/public-content.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, PublicNavigationComponent, TakeoverDialogComponent, CatalogControlsComponent, ReviewDisclosureComponent],
  template: `
    <app-public-navigation />
    <app-takeover-dialog />
    <div class="route-content"><app-catalog-controls /><app-review-disclosure />
      @if (content.unavailable()) { <div class="content-alert" role="alert"><span>{{ langState.language()==='en' ? 'Public content is currently unavailable.' : 'المحتوى العام غير متاح حالياً.' }}</span><button type="button" (click)="content.refresh()">{{ langState.language()==='en' ? 'Retry' : 'إعادة المحاولة' }}</button></div> }
      <router-outlet />
    </div>
  `,
  styles: [`
    :host { display: block; }
    .route-content { min-height: 100dvh; min-width: 0; padding-right: 140px; }
    .content-alert { display:flex; align-items:center; flex-wrap:wrap; gap:12px; margin:0 18px 16px; padding-block:12px; border-block-end:1px solid var(--sagheri-border); font-size:14px; line-height:1.8; color:var(--sagheri-text); }
    .content-alert button { min-height:40px; padding:8px 12px; border:1px solid var(--sagheri-border); border-radius:6px; background:#fff; font:inherit; }
    @media (max-width: 767px) {
      .route-content { padding-right: 0; padding-bottom: calc(68px + env(safe-area-inset-bottom, 0px)); }
    }
  `],
})
export class App implements OnInit {
  readonly langState = inject(LanguageStateService);
  readonly content = inject(PublicContentService);

  ngOnInit(): void {
    this.content.refresh();
    // Language state initializes direction via effect in LanguageStateService
  }
}
