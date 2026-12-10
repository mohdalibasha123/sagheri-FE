import {
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { LanguageStateService } from '../../state/language-state.service';
import { backendMediaUrl } from '../../services/media-url';
@Component({
  selector: 'app-intro-video',
  standalone: true,
  host: { '[class.compact]': 'compact()' },
  template: `@if (source()) {
    <div class="intro-video" [class.fit-source]="fitSource()" [style.--video-ratio]="aspectRatio()">
      <video
        #video
        controls
        playsinline
        preload="metadata"
        [src]="source()"
        (loadedmetadata)="updateAspectRatio(video)"
        (resize)="updateAspectRatio(video)"
        (canplay)="ready.set(true)"
        (error)="failed.set(true)"
        [attr.aria-label]="label()"
      ></video>
      @if (!ready() && !failed()) {
        <p role="status">{{ t('جارٍ تحميل مقدمة الكورس', 'Loading course introduction') }}</p>
      }
    </div>
    @if (failed()) {
      <div class="video-error" role="alert">
        <p>{{ t('تعذر تشغيل الفيديو', 'Unable to play this video') }}</p>
        <button type="button" (click)="retry()">{{ t('إعادة المحاولة', 'Retry') }}</button>
      </div>
    }
  }`,
  styles: [
    `
      :host {
        display: block;
      }
      .intro-video {
        position: relative;
        width: 100%;
        aspect-ratio: 16/9;
        background: var(--sagheri-dark-block);
      }
      .intro-video.fit-source {
        --ratio: var(--video-ratio, 0.5625);
        width: min(100%, calc(var(--intro-max-height, min(62svh, 600px)) * var(--ratio)));
        aspect-ratio: var(--ratio);
        margin-inline: auto;
        overflow: hidden;
        border-radius: 8px;
      }
      video {
        width: 100%;
        height: 100%;
        object-fit: contain;
      }
      .intro-video p {
        position: absolute;
        inset: 35% 16px auto;
        color: white;
        text-align: center;
        pointer-events: none;
      }
      .video-error {
        padding: 12px 0;
        color: var(--sagheri-text);
      }
      :host(.compact) .intro-video p,
      :host(.compact) .video-error {
        position: absolute;
        inset: 0;
        display: grid;
        place-content: center;
        gap: 8px;
        padding: 12px 54px;
        background: var(--sagheri-card);
        color: var(--sagheri-text);
        text-align: center;
      }
      :host(.compact) .intro-video { position: static; }
      button {
        min-height: 44px;
        padding: 10px 16px;
        font: inherit;
        border: 1px solid var(--sagheri-border);
        border-radius: 6px;
      }
    `,
  ],
})
export class IntroVideoComponent {
  readonly url = input.required<string>();
  readonly label = input('');
  readonly restricted = input(false);
  readonly fitSource = input(false);
  readonly compact = input(false);
  readonly aspectRatio = signal<number | null>(null);
  readonly interrupted = output<void>();
  readonly ready = signal(false);
  readonly failed = signal(false);
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private readonly language = inject(LanguageStateService);
  constructor() {
    effect(() => {
      this.url();
      untracked(() => {
        this.ready.set(false);
        this.failed.set(false);
        this.aspectRatio.set(null);
        this.video()?.nativeElement.pause();
      });
    });
    effect((onCleanup) => {
      const video = this.video()?.nativeElement;
      const restricted = this.restricted();
      if (video) {
        video.disablePictureInPicture = restricted;
        video.disableRemotePlayback = restricted;
        const stop = () => {
          if (restricted) this.interrupted.emit();
        };
        video.addEventListener('enterpictureinpicture', stop);
        video.remote?.addEventListener('connect', stop);
        onCleanup(() => {
          video.removeEventListener('enterpictureinpicture', stop);
          video.remote?.removeEventListener('connect', stop);
        });
      }
    });
    inject(DestroyRef).onDestroy(() => {
      const video = this.video()?.nativeElement;
      if (video) {
        video.pause();
        video.removeAttribute('src');
        video.load();
      }
    });
  }
  updateAspectRatio(video: HTMLVideoElement): void {
    if (!video.videoWidth || !video.videoHeight) return;
    this.aspectRatio.set(video.videoWidth / video.videoHeight);
    this.ready.set(true);
  }
  source(): string {
    const value = this.url();
    try {
      const url = new URL(value, document.baseURI);
      return ['https:', 'http:'].includes(url.protocol)
        ? value.startsWith('/')
          ? backendMediaUrl(value)
          : value
        : '';
    } catch {
      return '';
    }
  }
  t(ar: string, en: string): string {
    return this.language.language() === 'en' ? en : ar;
  }
  retry(): void {
    this.failed.set(false);
    this.ready.set(false);
    this.video()?.nativeElement.load();
  }
}
