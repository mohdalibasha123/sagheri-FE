import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';
import {
  BackendCourseDetail,
  BackendCourseSummary,
  PublicContentService,
} from '../../../../core/services/public-content.service';
import {
  CatalogPreferencesService,
  formatDuration,
} from '../../../../core/services/catalog-preferences.service';
import { LanguageStateService } from '../../../../core/state/language-state.service';
import { IntroVideoComponent } from '../../../../core/layout/intro-video/intro-video.component';

@Component({
  selector: 'app-course-detail',
  standalone: true,
  imports: [RouterLink,IntroVideoComponent],
  templateUrl: './course-detail.component.html',
  styleUrl: './course-detail.component.scss',
})
export class CourseDetailComponent {
  readonly preferences = inject(CatalogPreferencesService);
  private readonly language = inject(LanguageStateService);
  private readonly content = inject(PublicContentService);
  private readonly route = inject(ActivatedRoute);
  readonly course = signal<BackendCourseDetail | null>(null);
  readonly included = signal<BackendCourseSummary[]>([]);
  readonly error = signal(false);
  readonly duration = formatDuration;
  constructor() {
    this.content
      .courses()
      .pipe(takeUntilDestroyed())
      .subscribe({ next: (courses) => this.included.set(courses), error: () => {} });
    this.route.paramMap
      .pipe(
        switchMap((params) => {
          this.course.set(null);
          return this.content.course(params.get('slug') || '');
        }),
        takeUntilDestroyed(),
      )
      .subscribe({ next: (course) => this.course.set(course), error: () => this.error.set(true) });
  }
  english(): boolean {
    return this.language.language() === 'en';
  }
  text(ar: string, en?: string): string {
    return this.english() ? en || ar : ar;
  }
  members(): BackendCourseSummary[] {
    return this.included().filter((item) => this.course()?.includedCourseIds?.includes(item.id));
  }
}
