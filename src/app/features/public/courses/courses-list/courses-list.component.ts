import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  PublicContentService,
  BackendCourseSummary,
} from '../../../../core/services/public-content.service';
import { LanguageStateService } from '../../../../core/state/language-state.service';
import { ProductCardComponent } from '../../../../core/layout/product-card/product-card.component';

@Component({
  selector: 'app-courses-list',
  standalone: true,
  imports: [ProductCardComponent],
  templateUrl: './courses-list.component.html',
  styleUrl: './courses-list.component.scss',
})
export class CoursesListComponent {
  readonly content = inject(PublicContentService);
  private readonly language = inject(LanguageStateService);
  readonly courses = signal<BackendCourseSummary[]>([]);
  readonly bundles = signal<BackendCourseSummary[]>([]);
  readonly error = signal(false);
  constructor() {
    this.content
      .snapshot()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (snapshot) => {
          this.courses.set(snapshot.courses.filter((item) => !item.bundle));
          this.bundles.set(snapshot.bundles ?? []);
          this.error.set(false);
        },
        error: () => this.error.set(true),
      });
  }
  text(ar: string, en: string): string {
    return this.language.language() === 'en' ? en : ar;
  }
}
