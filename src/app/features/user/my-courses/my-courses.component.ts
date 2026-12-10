import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Language } from '../../../core/enums';
import { OwnedCourse, canWatchCourse, sessionDate } from '../../../core/models/streaming.model';
import { StreamingApiService } from '../../../core/services/streaming-api.service';
import { LanguageStateService } from '../../../core/state/language-state.service';

@Component({
  selector: 'app-my-courses', standalone: true, imports: [RouterLink],
  template: `
    <section class="library"><header><h1>{{ t('كورساتي','My courses') }}</h1><a routerLink="/user/sessions">{{ t('الجلسات والأجهزة','Sessions and devices') }}</a></header>
      @if (loading()) { <p role="status">{{ t('جارٍ التحميل...','Loading...') }}</p> }
      @if (error()) { <p role="alert">{{ error() }}</p><button type="button" (click)="load()">{{ t('إعادة المحاولة','Retry') }}</button> }
      @if (!loading() && !error() && !courses().length) { <p>{{ t('لا توجد كورسات في حسابك بعد.','No courses are available in your account yet.') }}</p><a routerLink="/courses">{{ t('تصفح الكورسات','Browse courses') }}</a> }
      <div class="course-list">@for (course of courses(); track course.courseId) {
        <article><h2>{{ t(course.titleAr, course.titleEn || course.titleAr) }}</h2>
          <progress max="100" [value]="course.progressPercent" [attr.aria-label]="t('تقدم الكورس','Course progress')"></progress>
          <p>{{ course.progressPercent }}% · {{ watch(course) ? t('متاح للمشاهدة','Available to watch') : t('انتهى الوصول أو تم إيقافه','Access expired or unavailable') }}</p>
          @if (course.expiresAt) { <p>{{ t('ينتهي الوصول:','Access ends:') }} {{ date(course.expiresAt) }}</p> }
          @if (watch(course)) { <a [routerLink]="['/user/courses',course.courseId]">{{ t('متابعة التعلم','Continue learning') }}</a> }
          @else { <a [routerLink]="['/courses',course.slug]">{{ t('الشراء مجدداً','Purchase again') }}</a> }
        </article>
      }</div>
    </section>
  `,
  styles: [`
    .library { max-width:1100px; margin:auto; padding:80px 24px 48px; color:var(--sagheri-text); }
    header { display:flex; gap:20px; justify-content:space-between; align-items:center; flex-wrap:wrap; margin-bottom:28px; }
    h1 { font-size:26px; margin:0; } h2 { font-size:18px; line-height:1.6; }
    .course-list { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr)); gap:20px; }
    article { border:1px solid var(--sagheri-border); border-radius:8px; padding:24px; background:#fff; }
    a { color:var(--sagheri-primary-dark,#8f5647); font-weight:700; }
    progress { width:100%; height:8px; accent-color:var(--sagheri-secondary); } p { font-size:14px; line-height:1.8; }
    button { min-height:44px; padding:10px 16px; font:inherit; cursor:pointer; }
  `],
})
export class MyCoursesComponent {
  private readonly api = inject(StreamingApiService);
  private readonly lang = inject(LanguageStateService);
  readonly courses = signal<OwnedCourse[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly watch = canWatchCourse;
  date(value: string): string { return sessionDate(value)?.toLocaleString(this.lang.language()) || ''; }
  constructor() { this.load(); }
  t(ar: string, en: string): string { return this.lang.language() === Language.EN ? en : ar; }
  load(): void {
    this.loading.set(true); this.error.set('');
    this.api.courses().subscribe({ next: courses => { this.courses.set(courses); this.loading.set(false); },
      error: error => { this.error.set(error.message || this.t('تعذر تحميل الكورسات.','Could not load courses.')); this.loading.set(false); } });
  }
}
