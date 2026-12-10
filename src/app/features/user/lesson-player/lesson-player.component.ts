import { Component, DestroyRef, ElementRef, effect, inject, input, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import type MuxPlayerElement from '@mux/mux-player';
import { Language } from '../../../core/enums';
import { ProgressUpdate } from '../../../core/models/streaming.model';
import { PlaybackController } from '../../../core/services/playback-controller';
import { SessionMonitorService } from '../../../core/services/session-monitor.service';
import { StreamingApiService } from '../../../core/services/streaming-api.service';
import { LanguageStateService } from '../../../core/state/language-state.service';
import { ProgressWriter } from '../../../core/services/progress-writer';
import { ReviewSampleComponent } from '../review-sample/review-sample.component';

@Component({
  selector: 'app-lesson-player', standalone: true, imports: [RouterLink,ReviewSampleComponent], providers: [PlaybackController, ProgressWriter],
  template: `
    <div class="player-frame">
      <div #mount class="player-mount"></div>
      @if (controller.phase() !== 'ACTIVE') {
        <div class="player-state" role="status" aria-live="polite">
          @switch (controller.phase()) {
            @case ('IDLE') { <button type="button" (click)="start()">{{ t('تشغيل الدرس','Play lesson') }}</button> }
            @case ('STARTING') { <p>{{ t('جارٍ تجهيز المشاهدة...','Preparing playback...') }}</p> }
            @case ('WAITING') {
              <p>{{ t('جارٍ نقل المشاهدة بأمان. ستتوفر عند انتهاء المشاهدة السابقة.','Switching playback securely. Playback becomes available after the previous authorization expires.') }}</p>
              <strong>{{ controller.countdown() }} {{ t('ثانية','seconds') }}</strong>
            }
            @case ('SUSPENDED') { <p>{{ t('المشاهدة متوقفة.','Playback paused.') }}</p><button type="button" (click)="controller.authorizeResume()">{{ t('متابعة','Continue') }}</button> }
            @case ('TAKEN_OVER') {
              <p>{{ t('تم نقل المشاهدة إلى جلسة أخرى.','Playback moved to another session.') }}</p>
              <button type="button" (click)="monitor.takeoverOpen.set(true)">{{ t('خيارات المشاهدة','Playback options') }}</button>
            }
            @case ('ERROR') {
              <p>{{ errorMessage() }}</p>
              <button type="button" [disabled]="controller.busy()" (click)="controller.retry()">{{ t('إعادة المحاولة','Retry') }}</button>
              <a routerLink="/user/sessions">{{ t('مراجعة الجلسات','Review sessions') }}</a>
            }
          }
        </div>
      }
    </div>
    @if (writer.failed()) { <p class="progress-error" role="status">{{ t('تعذر حفظ تقدمك. سنحاول مع التحديث القادم.','Your progress could not be saved. We will retry on the next update.') }}</p> }
    @if (!preview()) { <app-review-sample [courseId]="courseId()" [lessonId]="lessonId()" [failureCode]="controller.phase() === 'ERROR' ? controller.error()?.code : undefined" /> }
  `,
  styleUrl: './lesson-player.component.scss',
})
export class LessonPlayerComponent {
  readonly courseId = input.required<string>();
  readonly lessonId = input.required<string>();
  readonly preview = input(false);
  readonly resumePosition = input(0);
  readonly watchedSeconds = input(0);
  readonly previousPercent = input(0);
  readonly writer = inject(ProgressWriter);
  readonly controller = inject(PlaybackController);
  readonly monitor = inject(SessionMonitorService);
  private readonly api = inject(StreamingApiService);
  private readonly language = inject(LanguageStateService);
  private readonly destroy = inject(DestroyRef);
  private readonly mount = viewChild<ElementRef<HTMLDivElement>>('mount');
  private player?: MuxPlayerElement;
  private renderGeneration = 0;
  private renderedToken?: string;
  private position = 0;
  private watched = 0;
  private percent = 0;
  private wasPlaying = false;
  private lastTick = 0;
  private lastSave = 0;
  private stopping = false;
  private destroyed = false;
  private activeCourse = '';
  private activeLesson = '';
  private activePreview = false;
  private leaving = false;

  constructor() {
    this.controller.stopMedia = () => this.detach();
    const resume = () => this.controller.retry(true);
    effect(onCleanup => {
      if (!this.preview()) this.monitor.resumeHere.set(resume);
      onCleanup(() => { if (this.monitor.resumeHere() === resume) this.monitor.resumeHere.set(null); });
    });
    effect(() => {
      const course = this.courseId(), lesson = this.lessonId(), preview = this.preview();
      untracked(() => {
        this.controller.stop();
        this.activeCourse = course; this.activeLesson = lesson; this.activePreview = preview;
        this.position = this.resumePosition(); this.watched = this.watchedSeconds(); this.percent = this.previousPercent();
      });
    });
    effect(() => {
      const playback = this.controller.playback();
      const phase = this.controller.phase();
      const mount = this.mount()?.nativeElement;
      if (phase !== 'ACTIVE') { this.detach(); return; }
      if (mount && playback?.playbackToken && (this.renderedToken !== playback.playbackToken || !this.player)) void this.render(mount);
    });
    const hidden = () => { if (document.hidden) this.controller.suspend(); else this.controller.authorizeResume(); };
    const offline = () => this.controller.fail({ code: 'NETWORK_UNAVAILABLE' });
    const resumeAuthorization = () => { if (!document.hidden) this.controller.authorizeResume(); };
    const leave = () => {
      if (this.player && !this.activePreview) this.api.progressKeepalive(this.activeCourse,this.activeLesson,this.progressValue());
      this.leaving = true; this.controller.stop(); this.leaving = false;
    };
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('offline', offline);
    window.addEventListener('online', resumeAuthorization);
    window.addEventListener('pageshow', resumeAuthorization);
    window.addEventListener('pagehide', leave);
    this.destroy.onDestroy(() => {
      this.controller.stop(); this.destroyed = true;
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('offline', offline); window.removeEventListener('online', resumeAuthorization);
      window.removeEventListener('pageshow', resumeAuthorization); window.removeEventListener('pagehide', leave);
      if (this.monitor.resumeHere() === resume) this.monitor.resumeHere.set(null);
    });
  }

  t(ar: string, en: string): string { return this.language.language() === Language.EN ? en : ar; }
  start(): void { this.controller.start(this.courseId(), this.lessonId(), this.preview()); }

  errorMessage(): string {
    const error = this.controller.error();
    switch (error?.code) {
      case 'VIDEO_UNAVAILABLE': return this.t('المشاهدة غير متاحة حالياً.','Video playback is currently unavailable.');
      case 'VIDEO_NOT_READY': return this.t('الفيديو قيد التجهيز. يرجى المحاولة لاحقاً.','The video is still processing. Please try later.');
      case 'VIDEO_PROTECTION_REQUIRED': return this.t('هذا الفيديو غير متاح لحين إعداد حمايته.','This video is unavailable until protection is configured.');
      case 'COURSE_ACCESS_DENIED': return this.t('لا يتوفر وصول لهذا الكورس في حسابك.','Your account does not have access to this course.');
      case 'PLAYBACK_LEASE_EXPIRED': return this.t('انتهت جلسة المشاهدة. أعيدي المحاولة للمتابعة.','Your playback session expired. Retry to continue.');
      case 'NETWORK_UNAVAILABLE': return this.t('انقطع الاتصال. توقفت المشاهدة.','Connection lost. Playback has stopped.');
      default: return error?.message || this.t('تعذر تشغيل الفيديو.','Unable to play this video.');
    }
  }

  private async render(mount: HTMLDivElement): Promise<void> {
    this.detach();
    const generation = ++this.renderGeneration;
    try { await import('@mux/mux-player'); }
    catch { if (generation === this.renderGeneration && !this.destroyed) this.controller.fail({ code: 'VIDEO_UNAVAILABLE' }); return; }
    if (generation !== this.renderGeneration || this.destroyed || this.controller.phase() !== 'ACTIVE' || document.hidden) return;
    const playback = this.controller.playback();
    if (!playback?.playbackToken || !playback.playbackId) return;
    const player = document.createElement('mux-player') as MuxPlayerElement;
    this.player = player; this.renderedToken = playback.playbackToken;
    player.disableTracking = true; player.disableCookies = true;
    player.streamType = 'on-demand'; player.preload = 'metadata';
    player.tokens = { playback: playback.playbackToken, thumbnail: playback.thumbnailToken || undefined,
      storyboard: playback.storyboardToken || undefined, ...(playback.drmToken ? { drm: playback.drmToken } : {}) };
    player.setAttribute('disable-remote-playback', '');
    player.setAttribute('disablepictureinpicture', '');
    player.style.cssText = 'width:100%;height:100%;--cast-button:none;--airplay-button:none;--pip-button:none;--media-accent-color:#63a39e';
    for (const event of ['mediaenterpiprequest', 'mediaentercastrequest', 'mediaairplayrequest']) {
      player.addEventListener(event, event => { event.preventDefault(); event.stopImmediatePropagation(); }, true);
    }
    player.addEventListener('loadedmetadata', () => {
      if (this.player !== player || this.controller.phase() !== 'ACTIVE') return;
      const video = player.media?.shadowRoot?.querySelector('video');
      if (video) {
        video.disablePictureInPicture = true; video.disableRemotePlayback = true;
        video.setAttribute('controlsList', 'nodownload noremoteplayback');
        video.addEventListener('enterpictureinpicture', () => { void document.exitPictureInPicture?.().catch(() => {}); this.controller.suspend(); });
        video.remote?.addEventListener('connect', () => this.controller.suspend());
        video.addEventListener('webkitpresentationmodechanged', () => {
          const presentation = video as HTMLVideoElement & { webkitPresentationMode?: string; webkitSetPresentationMode?: (mode: string) => void };
          if (presentation.webkitPresentationMode === 'picture-in-picture') {
            presentation.webkitSetPresentationMode?.('inline'); this.controller.suspend();
          }
        });
      }
      if (this.position > 0) player.currentTime = Math.min(this.position, Number.isFinite(player.duration) ? Math.max(0, player.duration - 1) : this.position);
      if (this.wasPlaying && this.controller.phase() === 'ACTIVE') void player.play().catch(() => {});
    });
    player.addEventListener('play', () => {
      if (this.controller.phase() !== 'ACTIVE' || document.hidden) { this.controller.suspend(); return; }
      this.wasPlaying = true; this.lastTick = Date.now();
    });
    player.addEventListener('timeupdate', () => this.onTime());
    player.addEventListener('pause', () => { if (!this.stopping) { this.onTime(); this.wasPlaying = false; this.flush(); } });
    player.addEventListener('ended', () => { this.onTime(); this.flush(); });
    player.addEventListener('error', () => { if (this.player === player) this.controller.fail({ code: 'VIDEO_PROVIDER_ERROR' }); });
    player.playbackId = playback.playbackId;
    mount.replaceChildren(player);
  }

  private onTime(): void {
    const player = this.player;
    if (!player || this.stopping) return;
    const elapsed = (Date.now() - this.lastTick) / 1000;
    const delta = player.currentTime - this.position;
    if (this.wasPlaying && delta > 0 && delta < 6 && elapsed >= 0 && elapsed < 6) this.watched += delta;
    this.lastTick = Date.now(); this.position = player.currentTime || 0;
    if (Number.isFinite(player.duration) && player.duration > 0) this.percent = Math.max(this.percent, Math.min(100, Math.floor(this.watched / player.duration * 100)));
    if (Date.now() - this.lastSave >= 15000) this.flush();
  }

  private flush(): void {
    if (this.activePreview || !this.player || this.destroyed || this.leaving) return;
    this.lastSave = Date.now();
    this.writer.enqueue(this.activeCourse,this.activeLesson,this.progressValue());
  }

  private progressValue(): ProgressUpdate {
    return { progressPercent: this.percent, watchedSeconds: Math.floor(this.watched), lastPositionSeconds: Math.floor(this.position) };
  }

  private detach(): void {
    this.renderGeneration++;
    if (!this.player || this.stopping) return;
    this.onTime(); this.stopping = true; this.flush();
    const player = this.player;
    this.wasPlaying = !player.paused; player.pause(); player.playbackId = undefined; player.tokens = undefined;
    player.removeAttribute('src'); player.remove();
    this.player = undefined; this.renderedToken = undefined; this.stopping = false;
  }
}
