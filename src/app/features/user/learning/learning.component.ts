import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, forkJoin, of, switchMap } from 'rxjs';
import { Language } from '../../../core/enums';
import { LessonProgress, OwnedCourse, canWatchCourse } from '../../../core/models/streaming.model';
import type { BackendCourseDetail } from '../../../core/services/public-content.service';
import { StreamingApiService } from '../../../core/services/streaming-api.service';
import { LanguageStateService } from '../../../core/state/language-state.service';
import { LessonPlayerComponent } from '../lesson-player/lesson-player.component';

@Component({
  selector: 'app-learning', standalone: true, imports: [RouterLink, LessonPlayerComponent],
  template: `
    <section class="learning-page">
      <a routerLink="/user/my-courses">{{ t('كورساتي','My courses') }}</a>
      <h1>{{ t(course()?.titleAr || '', course()?.titleEn || course()?.titleAr || '') }}</h1>
      @if (loading()) { <p role="status">{{ t('جارٍ التحميل...','Loading...') }}</p> }
      @if (error()) { <p role="alert">{{ error() }}</p> }
      @if (course(); as owned) {
        <div class="learning-layout">
          <main>
            @for (lesson of selected() ? [selected()!] : []; track lesson.lessonId) {
              <h2>{{ title(lesson.lessonId) }}</h2>
              <app-lesson-player [courseId]="owned.courseId" [lessonId]="lesson.lessonId"
                [resumePosition]="lesson.lastPositionSeconds || 0" [watchedSeconds]="lesson.watchedSeconds || 0" [previousPercent]="lesson.progressPercent || 0" />
            }
            @if (!owned.lessons.length) { <p>{{ t('لا توجد دروس متاحة حالياً.','No lessons are available yet.') }}</p> }
          </main>
          <aside [attr.aria-label]="t('دروس الكورس','Course lessons')">
            <h2>{{ t('الدروس','Lessons') }}</h2>
            @for (lesson of owned.lessons; track lesson.lessonId; let index = $index) {
              <a [routerLink]="['/user/courses',owned.courseId,'lessons',lesson.lessonId]" [class.selected]="selected()?.lessonId === lesson.lessonId" [attr.aria-current]="selected()?.lessonId === lesson.lessonId ? 'true' : null">
                <span>{{ index + 1 }}. {{ title(lesson.lessonId) }}</span><small>{{ lesson.progressPercent }}%</small>
              </a>
            }
          </aside>
        </div>
      }
    </section>
  `,
  styles: [`
    .learning-page { max-width:1200px; margin:auto; padding:80px 24px 48px; color:var(--sagheri-text); }
    h1 { font-size:25px; line-height:1.6; margin:18px 0 24px; } h2 { font-size:18px; line-height:1.7; }
    .learning-layout { display:grid; grid-template-columns:minmax(0,1fr) 260px; gap:28px; }
    main,aside { min-width:0; } aside { border-inline-start:1px solid var(--sagheri-border); padding-inline-start:20px; }
    a { color:var(--sagheri-primary-dark,#8f5647); } aside a { display:flex; justify-content:space-between; gap:12px; padding:14px 8px; border-block-end:1px solid var(--sagheri-border); text-decoration:none; font-size:14px; }
    aside a span { overflow-wrap:anywhere; } .selected { background:rgba(99,163,158,.12); font-weight:700; } small { white-space:nowrap; }
    @media(max-width:950px) { .learning-layout { grid-template-columns:1fr; } aside { border-inline-start:0; padding-inline-start:0; } }
  `],
})
export class LearningComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(StreamingApiService);
  private readonly lang = inject(LanguageStateService);
  readonly course = signal<OwnedCourse | null>(null);
  readonly lessonDetails = signal<NonNullable<BackendCourseDetail['lessons']>>([]);
  readonly selected = signal<LessonProgress | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  constructor() {
    this.route.paramMap.pipe(switchMap(params => {
      this.loading.set(true); this.error.set(''); this.selected.set(null); this.course.set(null);
      const id = params.get('courseId') || '';
      return forkJoin({ owned: this.api.course(id), lessons: this.api.lessons(id).pipe(catchError(() => of([]))) }).pipe(
        catchError(error => { this.error.set(error.message || this.t('تعذر تحميل الكورس.','Unable to load this course.')); return of(null); }));
    }), takeUntilDestroyed()).subscribe(result => {
      this.loading.set(false); if (!result) return;
      if (!canWatchCourse(result.owned)) { this.error.set(this.t('انتهى الوصول أو هذا الكورس غير متاح لحسابك.','Access expired or this course is unavailable to your account.')); return; }
      this.course.set(result.owned); this.lessonDetails.set(result.lessons);
      const id = this.route.snapshot.paramMap.get('lessonId');
      this.selected.set(result.owned.lessons.find(lesson => lesson.lessonId === id) || result.owned.lessons.find(lesson => lesson.status !== 'COMPLETED') || result.owned.lessons[0] || null);
    });
  }
  t(ar: string, en: string): string { return this.lang.language() === Language.EN ? en : ar; }
  title(id: string): string {
    const lesson = this.lessonDetails().find(lesson => lesson.id === id);
    return lesson ? this.t(lesson.titleAr, lesson.titleEn || lesson.titleAr) : this.t('الدرس','Lesson') + ' ' + ((this.course()?.lessons.findIndex(lesson => lesson.lessonId === id) ?? 0) + 1);
  }
}
