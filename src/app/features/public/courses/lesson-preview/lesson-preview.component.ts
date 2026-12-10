import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LessonPlayerComponent } from '../../../user/lesson-player/lesson-player.component';
import { LanguageStateService } from '../../../../core/state/language-state.service';
import { Language } from '../../../../core/enums';

@Component({
  selector: 'app-lesson-preview', standalone: true, imports: [LessonPlayerComponent, RouterLink],
  template: `<section class="preview-page"><h1>{{ t('معاينة الكورس','Course preview') }}</h1>
    <app-lesson-player [courseId]="courseId" [lessonId]="lessonId" [preview]="true" />
    <a routerLink="/courses">{{ t('العودة للكورسات','Back to courses') }}</a></section>`,
  styles: [`.preview-page { max-width:1100px; margin:auto; padding:80px 24px 48px; color:var(--sagheri-text); } h1 { font-size:26px; margin-bottom:24px; } a { display:inline-block; margin-top:24px; color:var(--sagheri-primary); }`],
})
export class LessonPreviewComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly language = inject(LanguageStateService);
  readonly courseId = this.route.snapshot.paramMap.get('courseId') || '';
  readonly lessonId = this.route.snapshot.paramMap.get('lessonId') || '';
  t(ar: string, en: string): string { return this.language.language() === Language.EN ? en : ar; }
}
