import { Component, DestroyRef, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideRefreshCw, LucideUpload } from '@lucide/angular';
import type MuxUploaderElement from '@mux/mux-uploader';
import { Subscription } from 'rxjs';
import { Language } from '../../../core/enums';
import { LessonVideo } from '../../../core/models/streaming.model';
import { PublicContentService } from '../../../core/services/public-content.service';
import { StreamingApiService } from '../../../core/services/streaming-api.service';
import { AuthStateService } from '../../../core/state/auth-state.service';
import { LanguageStateService } from '../../../core/state/language-state.service';

interface CourseOption { id: string; titleAr: string; titleEn?: string; }
interface LessonOption { id: string; titleAr: string; titleEn?: string; }

@Component({
  selector: 'app-lesson-videos', standalone: true, imports: [FormsModule, RouterLink, LucideRefreshCw, LucideUpload],
  template: `
    <section class="video-admin"><header><h1>{{ t('فيديوهات الدروس','Lesson videos') }}</h1><a routerLink="/admin/dashboard">{{ t('لوحة التحكم','Dashboard') }}</a></header>
      @if (!auth.hasPermission('LESSONS_MANAGE')) { <p role="alert">{{ t('ليس لديك صلاحية إدارة فيديوهات الدروس.','You do not have permission to manage lesson videos.') }}</p> }
      @else {
        <div class="selectors"><label>{{ t('الكورس','Course') }}<select [ngModel]="courseId()" (ngModelChange)="selectCourse($event)"><option value="">{{ t('اختاري الكورس','Select course') }}</option>@for (course of courses(); track course.id) { <option [value]="course.id">{{ t(course.titleAr,course.titleEn || course.titleAr) }}</option> }</select></label>
          <label>{{ t('الدرس','Lesson') }}<select [ngModel]="lessonId()" (ngModelChange)="selectLesson($event)" [disabled]="!courseId() || loadingLessons()"><option value="">{{ t('اختاري الدرس','Select lesson') }}</option>@for (lesson of lessons(); track lesson.id) { <option [value]="lesson.id">{{ t(lesson.titleAr,lesson.titleEn || lesson.titleAr) }}</option> }</select></label></div>
        @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
        @if (lessonId()) {
          <div class="status-row"><h2>{{ statusLabel() }}</h2>
            <button class="icon" type="button" [disabled]="checking() || reconciling()" (click)="refresh()" [title]="t('تحديث الحالة','Refresh status')" [attr.aria-label]="t('تحديث الحالة','Refresh status')"><svg lucideRefreshCw [size]="18"></svg></button>
            @if (video()?.drmProtected) { <span class="drm">DRM</span> }
          </div>
          @if (video()?.status === 'BLOCKED') { <p>{{ t('الفيديو محظور بسبب إعدادات الحماية. راجعي إعدادات Mux.','This asset is blocked by its protection policy. Review Mux configuration.') }}</p> }
          @if (video()?.status === 'PREPARING') { <p>{{ t('اكتمل رفع الملف والفيديو قيد المعالجة.','File transfer is complete. The video is processing.') }}</p> }
          @if (confirmReplace()) {
            <div class="replace-confirm"><p>{{ t('استبدال الفيديو سيوقف إتاحة النسخة السابقة أثناء تجهيز الجديدة. هل تريدين المتابعة؟','Replacing this video removes access to the previous version while the new one processes. Continue?') }}</p>
              <button type="button" [disabled]="creating()" (click)="createUpload()">{{ t('تأكيد الاستبدال','Confirm replacement') }}</button><button type="button" (click)="confirmReplace.set(false)">{{ t('إلغاء','Cancel') }}</button>
            </div>
          }
          <div class="video-actions">
            <button type="button" [disabled]="creating() || transferring() || !video()" (click)="prepareUpload()"><svg lucideUpload [size]="18"></svg>{{ creating() ? t('جارٍ التجهيز...','Preparing...') : t('رفع فيديو','Upload video') }}</button>
            <button type="button" [disabled]="reconciling() || creating()" (click)="reconcile()">{{ t('مزامنة حالة الفيديو','Reconcile video status') }}</button>
          </div>
          <div #uploadMount class="upload-mount"></div>
          @if (uploadReady()) { <p>{{ t('اختاري ملف الفيديو للبدء.','Select a video file to begin.') }}</p><button type="button" (click)="cancelUpload()">{{ t('إلغاء الرفع','Cancel upload') }}</button> }
          @if (transferring()) {
            <progress max="100" [value]="progress()" [attr.aria-label]="t('تقدم الرفع','Upload progress')"></progress><p aria-live="polite">{{ progress() }}%</p>
            <button type="button" (click)="togglePause()">{{ paused() ? t('متابعة الرفع','Resume upload') : t('إيقاف مؤقت','Pause upload') }}</button>
            <button type="button" (click)="cancelUpload()">{{ t('إلغاء الرفع','Cancel upload') }}</button>
          }
        }
      }
    </section>
  `,
  styleUrl: './lesson-videos.component.scss',
})
export class LessonVideosComponent {
  readonly auth = inject(AuthStateService);
  readonly allowed = computed(() => this.auth.hasPermission('LESSONS_MANAGE'));
  private readonly language = inject(LanguageStateService);
  private readonly content = inject(PublicContentService);
  private readonly api = inject(StreamingApiService);
  private readonly destroy = inject(DestroyRef);
  private readonly mount = viewChild<ElementRef<HTMLDivElement>>('uploadMount');
  private uploader?: MuxUploaderElement;
  private statusRequest?: Subscription;
  private uploadRequest?: Subscription;
  private generation = 0;
  readonly courses = signal<CourseOption[]>([]);
  readonly lessons = signal<LessonOption[]>([]);
  readonly courseId = signal(''); readonly lessonId = signal('');
  readonly video = signal<LessonVideo | null>(null);
  readonly loadingLessons = signal(false); readonly checking = signal(false);
  readonly creating = signal(false); readonly reconciling = signal(false);
  readonly confirmReplace = signal(false); readonly uploadReady = signal(false);
  readonly transferring = signal(false); readonly paused = signal(false);
  readonly progress = signal(0); readonly error = signal('');

  constructor() {
    if (this.allowed()) {
      const courses = this.auth.hasPermission('COURSES_MANAGE') ? this.api.adminCourses() : this.content.courses();
      courses.subscribe({ next: courses => this.courses.set(courses.filter(course=>!course.bundle)), error: () => this.error.set(this.t('تعذر تحميل الكورسات.','Could not load courses.')) });
    }
    effect(onCleanup => {
      const id = this.lessonId();
      this.auth.currentSessionId();
      if (!id || !this.allowed()) return;
      untracked(() => this.refresh());
      const timer = setInterval(() => { if (!document.hidden) this.refresh(); }, 5000);
      onCleanup(() => { clearInterval(timer); this.statusRequest?.unsubscribe(); this.cancelUpload(); });
    });
    effect(() => {
      const locale = this.language.language();
      if (this.uploader) {
        this.uploader.locale = locale;
        const button = this.uploader.querySelector('button');
        if (button) button.textContent = this.t('اختيار ملف الفيديو','Choose video file');
      }
    });
    this.destroy.onDestroy(() => this.cancelUpload());
  }
  t(ar: string, en: string): string { return this.language.language() === Language.EN ? en : ar; }
  selectCourse(id: string): void {
    if (this.transferring() && !window.confirm(this.t('هل تريدين إلغاء الرفع الحالي؟','Cancel the current upload?'))) return;
    this.cancelUpload(); this.courseId.set(id); this.lessonId.set(''); this.lessons.set([]); this.video.set(null); this.error.set('');
    if (!id) return;
    this.loadingLessons.set(true);
    this.api.lessons(id).subscribe({
      next: lessons => { if (this.courseId() === id) { this.lessons.set(lessons); this.loadingLessons.set(false); } },
      error: () => { if (this.courseId() === id) { this.loadingLessons.set(false); this.error.set(this.t('تعذر تحميل الدروس.','Could not load lessons.')); } },
    });
  }
  selectLesson(id: string): void {
    if (this.transferring() && !window.confirm(this.t('هل تريدين إلغاء الرفع الحالي؟','Cancel the current upload?'))) return;
    this.cancelUpload(); this.video.set(null); this.lessonId.set(id); this.error.set(''); this.confirmReplace.set(false);
  }
  refresh(): void {
    const id = this.lessonId(); if (!id || (this.statusRequest && !this.statusRequest.closed)) return;
    this.checking.set(true);
    this.statusRequest = this.api.video(id).subscribe({
      next: video => { if (this.lessonId() === id) { this.video.set(video); this.checking.set(false); } },
      error: error => { this.checking.set(false); this.error.set(error.message || this.t('تعذر تحميل حالة الفيديو.','Could not load video status.')); },
    });
  }
  statusLabel(): string {
    const labels = {
      NOT_UPLOADED: ['لم يُرفع فيديو','Not uploaded'], UPLOADING: ['جارٍ الرفع','Uploading'], PREPARING: ['قيد المعالجة','Processing'],
      READY: ['جاهز للمشاهدة','Ready'], ERRORED: ['تعذرت المعالجة','Processing failed'], DELETED: ['الفيديو محذوف','Deleted'], BLOCKED: ['الفيديو محظور','Blocked'],
    };
    const value = this.video()?.status; return value ? this.t(labels[value][0], labels[value][1]) : this.t('جارٍ تحميل الحالة...','Loading status...');
  }
  prepareUpload(): void {
    if (this.video() && !['NOT_UPLOADED','DELETED'].includes(this.video()!.status)) this.confirmReplace.set(true);
    else void this.createUpload();
  }
  async createUpload(): Promise<void> {
    if (this.creating() || !this.lessonId() || !this.auth.hasPermission('LESSONS_MANAGE')) return;
    this.cancelUpload(); this.confirmReplace.set(false); this.error.set(''); this.creating.set(true);
    const generation = this.generation, id = this.lessonId();
    try { await import('@mux/mux-uploader'); }
    catch { this.creating.set(false); this.error.set(this.t('تعذر تجهيز الرفع.','Unable to prepare the uploader.')); return; }
    if (generation !== this.generation) return;
    this.uploadRequest = this.api.upload(id).subscribe({
      next: response => {
        if (generation !== this.generation || id !== this.lessonId()) return;
        this.creating.set(false);
        if (!response.uploadUrl.startsWith('https://') || Date.parse(response.expiresAt) <= Date.now()) { this.error.set(this.t('انتهت صلاحية رابط الرفع. أعيدي المحاولة.','The upload URL expired. Please retry.')); return; }
        this.video.set(response.video);
        const uploader = document.createElement('mux-uploader') as MuxUploaderElement;
        this.uploader = uploader; uploader.endpoint = response.uploadUrl; uploader.noDrop = true;
        uploader.noProgress = true; uploader.noStatus = true; uploader.noRetry = true; uploader.locale = this.language.language();
        const button = document.createElement('button'); button.type = 'button'; button.slot = 'file-select';
        button.textContent = this.t('اختيار ملف الفيديو','Choose video file');
        button.style.cssText = 'padding:12px 18px;border:1px solid #e5d6c8;border-radius:6px;background:#fff;color:#5d3f33;font:inherit;cursor:pointer';
        uploader.append(button);
        uploader.addEventListener('uploadstart', () => { this.transferring.set(true); this.uploadReady.set(false); });
        uploader.addEventListener('progress', event => this.progress.set(Math.round(event.detail)));
        uploader.addEventListener('success', () => { this.cancelUpload(); this.refresh(); });
        uploader.addEventListener('uploaderror', () => { this.cancelUpload(); this.error.set(this.t('تعذر رفع الفيديو. أعيدي اختيار ملف الفيديو للمحاولة مجدداً.','Video upload failed. Choose a video file again to retry.')); });
        this.mount()?.nativeElement.replaceChildren(uploader); this.uploadReady.set(true);
      },
      error: error => { if (generation === this.generation) { this.creating.set(false); this.error.set(error.message || this.t('رفع الفيديو غير متاح حالياً.','Video upload is currently unavailable.')); } },
    });
  }
  cancelUpload(): void {
    this.generation++; this.uploadRequest?.unsubscribe(); this.uploadRequest = undefined;
    this.uploader?.upload?.abort(); this.uploader?.remove(); this.uploader = undefined;
    this.uploadReady.set(false); this.transferring.set(false); this.creating.set(false); this.paused.set(false); this.progress.set(0);
  }
  togglePause(): void {
    if (!this.uploader?.upload) return;
    if (this.paused()) this.uploader.upload.resume(); else this.uploader.upload.pause();
    this.paused.set(!this.paused());
  }
  reconcile(): void {
    if (!this.lessonId() || this.reconciling()) return;
    const id = this.lessonId(); this.reconciling.set(true);
    this.api.reconcile(id).subscribe({ next: video => { this.reconciling.set(false); if (id === this.lessonId()) this.video.set(video); },
      error: error => { this.reconciling.set(false); this.error.set(error.message || this.t('تعذرت المزامنة.','Unable to reconcile video status.')); } });
  }
}
