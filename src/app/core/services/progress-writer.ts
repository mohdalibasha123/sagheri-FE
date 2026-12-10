import { Injectable, inject, signal } from '@angular/core';
import { ProgressUpdate } from '../models/streaming.model';
import { AuthStateService } from '../state/auth-state.service';
import { StreamingApiService } from './streaming-api.service';

interface Save { course: string; lesson: string; value: ProgressUpdate; session: string | null; user: string; }

@Injectable()
export class ProgressWriter {
  private readonly api = inject(StreamingApiService);
  private readonly auth = inject(AuthStateService);
  private pending?: Save;
  private saving = false;
  readonly failed = signal(false);

  enqueue(course: string, lesson: string, value: ProgressUpdate): void {
    const user = this.auth.currentUser()?.id;
    if (!user) return;
    this.pending = { course, lesson, value, user, session: this.auth.currentSessionId() };
    this.drain();
  }
  private drain(): void {
    if (this.saving || !this.pending) return;
    const save = this.pending; this.pending = undefined;
    if (save.user !== this.auth.currentUser()?.id || save.session !== this.auth.currentSessionId()) return;
    this.saving = true;
    const finish = () => { this.saving = false; this.drain(); };
    this.api.progress(save.course,save.lesson,save.value).subscribe({
      next: () => this.failed.set(false), error: () => { this.failed.set(true); finish(); }, complete: finish,
    });
  }
}
