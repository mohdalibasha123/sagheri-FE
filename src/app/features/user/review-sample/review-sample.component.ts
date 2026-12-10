import { Component, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import {
  ReviewService,
  ReviewSample,
  canOfferReviewSample,
} from '../../../core/services/review.service';
import { SessionMonitorService } from '../../../core/services/session-monitor.service';
import { AuthStateService } from '../../../core/state/auth-state.service';
import { LanguageStateService } from '../../../core/state/language-state.service';
import { IntroVideoComponent } from '../../../core/layout/intro-video/intro-video.component';
@Component({
  selector: 'app-review-sample',
  standalone: true,
  imports: [IntroVideoComponent],
  template: `@if (eligible()) {
    <section class="sample">
      <h3>{{ t('عينة تعريفية للمراجعة فقط', 'Introductory review sample only') }}</h3>
      @if (sample(); as value) {
        <p role="status">{{ t(value.noticeAr, value.noticeEn) }}</p>
        <app-intro-video
          [url]="value.videoUrl"
          [restricted]="true"
          (interrupted)="stop()"
          [label]="t(value.noticeAr, value.noticeEn)"
        />
      } @else {
        <button type="button" [disabled]="loading()" (click)="load()">
          {{ t('عرض العينة التعريفية', 'Open introductory sample') }}
        </button>
      }
      @if (error()) {
        <p role="alert">{{ error() }}</p>
      }
    </section>
  }`,
  styles: [
    `
      .sample {
        padding: 20px 0;
        border-block-start: 2px solid var(--sagheri-secondary);
        margin-top: 24px;
      }
      h3 {
        font-size: 17px;
      }
      p {
        line-height: 1.9;
        margin-block: 12px;
      }
      button {
        min-height: 44px;
        padding: 10px 16px;
        border: 1px solid var(--sagheri-border);
        border-radius: 6px;
        font: inherit;
      }
    `,
  ],
})
export class ReviewSampleComponent {
  readonly courseId = input.required<string>();
  readonly lessonId = input.required<string>();
  readonly failureCode = input<string>();
  readonly review = inject(ReviewService);
  private readonly monitor = inject(SessionMonitorService);
  private readonly auth = inject(AuthStateService);
  private readonly language = inject(LanguageStateService);
  private readonly destroy = inject(DestroyRef);
  private request?: Subscription;
  private generation = 0;
  readonly sample = signal<ReviewSample | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  private context = '';
  constructor() {
    effect(() => {
      const context = this.courseId() + '/' + this.lessonId();
      const eligible = this.eligible();
      if (context !== this.context || !eligible) this.stop();
      this.context = context;
    });
    this.auth.sessionEvents.pipe(takeUntilDestroyed()).subscribe(() => this.stop());
    this.monitor.displaced.pipe(takeUntilDestroyed()).subscribe(() => this.stop());
    this.monitor.unavailable.pipe(takeUntilDestroyed()).subscribe(() => this.stop());
    const hidden = () => {
      if (document.hidden) this.stop();
    };
    const offline = () => this.stop();
    const timer = setInterval(() => this.verify(), 15000);
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('offline', offline);
    this.destroy.onDestroy(() => {
      clearInterval(timer);
      this.stop();
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('offline', offline);
    });
  }
  eligible(): boolean {
    return this.review.allowed() && canOfferReviewSample(this.review.status(), this.failureCode());
  }
  t(ar: string, en: string): string {
    return this.language.language() === 'en' ? en : ar;
  }
  stop(): void {
    this.generation++;
    this.request?.unsubscribe();
    this.request = undefined;
    this.sample.set(null);
    this.loading.set(false);
  }
  verify(): void {
    if (!this.sample() || !this.eligible() || (this.request && !this.request.closed)) return;
    this.request = this.review
      .sample(this.courseId(), this.lessonId())
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        error: (error) => {
          this.stop();
          this.error.set(
            error.message ||
              this.t('لم يعد الوصول للعينة متاحاً', 'Sample access is no longer available'),
          );
          if (error.code === 'STREAMING_TAKEN_OVER') this.monitor.showTakeover();
        },
      });
  }
  load(): void {
    if (!this.eligible() || this.loading()) return;
    this.stop();
    const generation = this.generation;
    this.loading.set(true);
    this.error.set('');
    this.monitor.refresh();
    this.request = this.review
      .sample(this.courseId(), this.lessonId())
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (value) => {
          if (generation !== this.generation || !this.eligible()) return;
          this.loading.set(false);
          if (
            value.sample === true &&
            value.provider === 'CLOUDINARY_INTRO' &&
            this.monitor.state()?.streamingOwner !== false
          )
            this.sample.set(value);
        },
        error: (error) => {
          if (generation !== this.generation) return;
          this.stop();
          if (error.code === 'STREAMING_TAKEN_OVER') this.monitor.showTakeover();
          else this.error.set(error.message || this.t('العينة غير متاحة', 'Sample unavailable'));
        },
      });
  }
}
