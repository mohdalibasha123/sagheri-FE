import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucidePlay, LucideX } from '@lucide/angular';
import { BackendCourseSummary } from '../../services/public-content.service';
import {
  CatalogPreferencesService,
  formatDuration,
} from '../../services/catalog-preferences.service';
import { LanguageStateService } from '../../state/language-state.service';
import { backendMediaUrl } from '../../services/media-url';

@Component({
  selector: 'app-product-card',
  standalone: true,
  imports: [RouterLink, LucidePlay, LucideX],
  template: `<article class="course-card">
    <div class="course-media" [class.has-promo]="!!promo()">
      @if (promo(); as source) {
        <video #player [hidden]="!promoOpen()" [controls]="promoOpen()" playsinline preload="none"
          [attr.aria-label]="t(product().titleAr, product().titleEn)" (error)="stopPromo(player, true)"></video>
        @if (promoOpen()) {
        <button type="button" class="promo-close" (click)="stopPromo(player)" [title]="t('إغلاق المقدمة','Close introduction')" [attr.aria-label]="t('إغلاق المقدمة','Close introduction')">
          <svg lucideX [size]="18" aria-hidden="true"></svg>
        </button>
        } @else {
          <button type="button" class="promo-play" (click)="playPromo(player, source)"
            [title]="t('تشغيل المقدمة','Play introduction')"
            [attr.aria-label]="t('تشغيل المقدمة','Play introduction') + ': ' + t(product().titleAr, product().titleEn)">
            <svg lucidePlay [size]="24" aria-hidden="true"></svg>
          </button>
          @if (promoFailed()) {
            <p class="promo-error" role="status">{{ t('تعذر التشغيل. حاولي مجدداً.','Unable to play. Try again.') }}</p>
          }
        }
      }
      @if (!promo() || !promoOpen()) {
        @if (thumbnail() && thumbnail() !== failedThumbnail()) {
          <img [src]="thumbnail()" alt="" loading="lazy" (error)="failedThumbnail.set(thumbnail())" />
        } @else {
          <img class="brand-placeholder" src="sagheri-logo.png" alt="" loading="lazy" />
        }
      }
    </div>
    @if (promo()) {
      <p class="promo-caption"><strong>{{ t('مقدمة الكورس', 'Course introduction') }}</strong>
        <span>{{ t('فيديو تعريفي، وليس درساً كاملاً', 'Preview only, not a full lesson') }}</span></p>
    }
    <div class="course-body">
      <small>{{
        product().bundle ? t('باقة', 'Bundle') : t(product().badgeAr || '', product().badgeEn)
      }}</small>
      <h3>{{ t(product().titleAr, product().titleEn) }}</h3>
      <p>{{ t(product().descriptionAr, product().descriptionEn) }}</p>
      <div class="meta">
        <span>{{ duration(product().durationMinutes, english()) }}</span
        ><span>{{ product().lessonsCount }} {{ t('فيديو', 'videos') }}</span>
      </div>
      @if (product().accessMonths) {
        <p>{{ product().accessMonths }} {{ t('أشهر وصول للمحتوى', 'months of access') }}</p>
      }
      @if (product().rating && product().reviewsCount) {
        <p>{{ product().rating }} / 5 ({{ product().reviewsCount }})</p>
      }
      <strong class="price">{{ preferences.price(product()) }}</strong>
      <a
        class="action"
        [routerLink]="[product().bundle ? '/bundles' : '/courses', product().slug]"
        >{{ t('عرض المحتوى والتفاصيل', 'View content and details') }}</a
      >
    </div>
  </article>`,
  styles: [
    `
      .course-card {
        height: 100%;
        display: flex;
        flex-direction: column;
        border: 1px solid var(--sagheri-border);
        border-radius: 8px;
        background: #fff;
        overflow: hidden;
        color: var(--sagheri-text);
      }
      .course-media {
        position: relative;
        --media-height: 180px;
        height: var(--media-height);
        flex-shrink: 0;
        overflow: hidden;
        background: var(--sagheri-card);
      }
      .course-media.has-promo { background: #000; }
      .course-media img, .course-media video {
        width: 100%;
        height: 100%;
        object-fit: contain;
      }
      .course-media video[hidden] { display: none; }
      .course-media.has-promo .brand-placeholder { background: var(--sagheri-card); width: min(100%, 180px); margin-inline: auto; }
      .brand-placeholder { padding: 28px; }
      .promo-play, .promo-close {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        min-height: 44px;
        padding: 8px 12px;
        border: 1px solid var(--sagheri-border);
        border-radius: 6px;
        background: var(--sagheri-bg);
        color: var(--sagheri-primary-dark);
        cursor: pointer;
        font-size: 14px;
      }
      .promo-play { position: absolute; inset: 0; margin: auto; width: 54px; height: 54px; border-radius: 50%; }
      .promo-close { position: absolute; inset-block-start: 8px; inset-inline-end: 8px; min-width: 44px; }
      .promo-error { position: absolute; inset-inline: 4px; inset-block-end: 4px; text-align: center; color: #fff; background: #000; }
      .promo-caption { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 10px; padding: 8px 12px; background: var(--sagheri-card); border-block-end: 1px solid var(--sagheri-border); }
      .promo-caption strong { color: var(--sagheri-primary-dark); }
      .promo-caption span { color: var(--sagheri-muted); font-size: 13px; }
      .course-body {
        padding: 24px;
        display: flex;
        flex-direction: column;
        flex: 1;
        gap: 12px;
      }
      h3 {
        font-size: 20px;
        line-height: 1.6;
        margin: 0;
      }
      p {
        font-size: 14px;
        line-height: 1.8;
        margin: 0;
      }
      small {
        color: var(--sagheri-primary);
      }
      .meta {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        font-size: 13px;
      }
      .price {
        font-size: 22px;
        color: var(--sagheri-primary-dark);
        margin-top: auto;
      }
      .action {
        display: block;
        text-align: center;
        padding: 12px;
        border-radius: 6px;
        background: var(--sagheri-primary);
        color: #fff;
        text-decoration: none;
        font-size: 14px;
      }
      :host {
        display: block;
        min-width: 0;
      }
    `,
  ],
})
export class ProductCardComponent {
  readonly product = input.required<BackendCourseSummary>();
  readonly preferences = inject(CatalogPreferencesService);
  private readonly language = inject(LanguageStateService);
  readonly duration = formatDuration;
  readonly thumbnail = computed(() => backendMediaUrl(this.product().thumbnailUrl));
  readonly failedThumbnail = signal('');
  readonly promo = computed(() => this.product().bundle ? '' : backendMediaUrl(this.product().videoPreviewUrl));
  readonly promoOpen = signal(false);
  readonly promoFailed = signal(false);
  playPromo(player: HTMLVideoElement, source: string): void {
    this.promoFailed.set(false);
    this.promoOpen.set(true);
    player.hidden = false;
    player.src = source;
    // Keep play() in the tap handler so mobile browsers allow playback with audio.
    void player.play().catch((error: DOMException) => {
      if (player.hasAttribute('src') && error.name !== 'AbortError') this.stopPromo(player, true);
    });
  }
  stopPromo(player: HTMLVideoElement, failed = false): void {
    if (!player.hasAttribute('src')) return;
    player.pause();
    player.removeAttribute('src');
    player.load();
    this.promoOpen.set(false);
    this.promoFailed.set(failed);
  }
  english(): boolean {
    return this.language.language() === 'en';
  }
  t(ar: string, en?: string): string {
    return this.english() ? en || ar : ar;
  }
}
