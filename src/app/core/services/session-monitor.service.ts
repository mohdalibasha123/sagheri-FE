import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { Subject, Subscription } from 'rxjs';
import { AuthStateService } from '../state/auth-state.service';
import { SessionState } from '../models/streaming.model';
import { StreamingApiService } from './streaming-api.service';

@Injectable({ providedIn: 'root' })
export class SessionMonitorService {
  private readonly api = inject(StreamingApiService);
  private readonly auth = inject(AuthStateService);
  private readonly router = inject(Router);
  private readonly url = signal(this.router.url);
  private request?: Subscription;
  private lastOwner?: boolean;
  readonly state = signal<SessionState | null>(null);
  readonly error = signal<string | null>(null);
  readonly loading = signal(false);
  readonly unavailable = new Subject<void>();
  readonly takeoverOpen = signal(false);
  readonly displaced = new Subject<void>();
  readonly ownershipChanged = new Subject<void>();
  readonly resumeHere = signal<(() => void) | null>(null);

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe(event => {
      if (event instanceof NavigationEnd) this.url.set(event.urlAfterRedirects);
    });
    this.auth.sessionEvents.pipe(takeUntilDestroyed()).subscribe(() => {
      this.request?.unsubscribe();
      this.lastOwner = undefined;
      this.state.set(null);
      this.takeoverOpen.set(false);
      this.loading.set(false);
      this.error.set(null);
    });
    effect(onCleanup => {
      if (!this.auth.isAuthenticated() || !this.url().startsWith('/user')) return;
      untracked(() => this.refresh());
      const timer = setInterval(() => { if (!document.hidden) this.refresh(); }, 15000);
      const focus = () => { if (!document.hidden) this.refresh(); };
      window.addEventListener('focus', focus);
      document.addEventListener('visibilitychange', focus);
      onCleanup(() => {
        clearInterval(timer); this.request?.unsubscribe(); this.request = undefined;
        window.removeEventListener('focus', focus);
        document.removeEventListener('visibilitychange', focus);
      });
    });
  }

  refresh(): void {
    if (this.request && !this.request.closed) return;
    this.loading.set(true); this.error.set(null);
    this.request = this.api.sessions().subscribe({
      next: state => { this.loading.set(false); this.accept(state); },
      error: error => { this.loading.set(false); this.error.set(error.message || 'SESSION_UNAVAILABLE'); this.unavailable.next(); },
    });
  }

  accept(state: SessionState): void {
    this.state.set(state);
    if (!state.streamingOwner && this.lastOwner !== false) this.showTakeover();
    if (state.streamingOwner && this.lastOwner === false) this.ownershipChanged.next();
    this.lastOwner = state.streamingOwner;
  }

  showTakeover(): void {
    this.displaced.next();
    this.takeoverOpen.set(true);
  }
}
