import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { Playback } from '../models/streaming.model';
import { AuthStateService } from '../state/auth-state.service';
import { StreamingApiService } from './streaming-api.service';
import { SessionMonitorService } from './session-monitor.service';

export type PlayerPhase = 'IDLE' | 'STARTING' | 'WAITING' | 'ACTIVE' | 'SUSPENDED' | 'ERROR' | 'TAKEN_OVER';

@Injectable()
export class PlaybackController {
  private readonly api = inject(StreamingApiService);
  private readonly auth = inject(AuthStateService);
  private readonly monitor = inject(SessionMonitorService);
  private readonly destroy = inject(DestroyRef);
  private timer?: ReturnType<typeof setInterval>;
  private request?: Subscription;
  private generation = 0;
  private nextHeartbeat = 0;
  private nextRenew = 0;
  private context?: { course: string; lesson: string; preview: boolean };
  readonly phase = signal<PlayerPhase>('IDLE');
  readonly playback = signal<Playback | null>(null);
  readonly error = signal<{ code?: string; message?: string } | null>(null);
  readonly now = signal(Date.now());
  readonly busy = signal(false);
  readonly countdown = computed(() => Math.max(0, Math.ceil((Date.parse(this.playback()?.availableAt || '') - this.now()) / 1000)) || 0);
  stopMedia: () => void = () => {};

  constructor() {
    this.auth.sessionEvents.pipe(takeUntilDestroyed()).subscribe(() => this.stop('IDLE'));
    this.monitor.displaced.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.context && !this.context.preview) this.stop('TAKEN_OVER');
    });
    this.monitor.unavailable.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.context && !this.context.preview) this.fail({ code: 'NETWORK_UNAVAILABLE' });
    });
    this.destroy.onDestroy(() => this.stop('IDLE'));
  }

  start(course: string, lesson: string, preview = false, takeover = false): void {
    if (this.busy()) return;
    this.stop('IDLE');
    this.context = { course, lesson, preview };
    this.phase.set('STARTING'); this.error.set(null); this.busy.set(true);
    const generation = this.generation;
    const request = preview ? this.api.preview(course, lesson) : this.api.start(course, lesson, crypto.randomUUID(), takeover);
    this.request = request.subscribe({
      next: response => { if (generation === this.generation) { this.busy.set(false); this.accept(response); } },
      error: error => { if (generation === this.generation) this.fail(error); },
    });
  }

  retry(takeover = false): void {
    if (!this.context || this.busy()) return;
    if (!takeover && this.playback()?.leaseId && Date.parse(this.playback()!.leaseExpiresAt || '') > Date.now()) {
      this.beat(true);
    } else {
      const { course, lesson, preview } = this.context;
      this.start(course, lesson, preview, takeover);
    }
  }

  suspend(): void {
    if (['ACTIVE', 'WAITING', 'STARTING'].includes(this.phase())) {
      this.stopTransport(); this.phase.set('SUSPENDED');
    }
  }

  authorizeResume(): void {
    if (!this.context || this.busy() || this.phase() === 'TAKEN_OVER' || this.phase() === 'ERROR') return;
    if (this.context.preview) { this.retry(); return; }
    if (this.playback()?.leaseId && Date.parse(this.playback()!.leaseExpiresAt || '') > Date.now()) this.beat(true);
    else this.fail({ code: 'PLAYBACK_LEASE_EXPIRED' });
  }

  private accept(response: Playback): void {
    const old = this.playback();
    if (response.state === 'WAITING') {
      this.stopMedia();
      if (!response.leaseId || !response.leaseExpiresAt) { this.fail({ code: 'VIDEO_UNAVAILABLE' }); return; }
      this.playback.set(response); this.phase.set('WAITING');
    } else {
      const merged: Playback = response.playbackToken ? response : {
        ...response, playbackId: old?.playbackId ?? null,
        playbackToken: old?.playbackToken ?? null, thumbnailToken: old?.thumbnailToken ?? null,
        storyboardToken: old?.storyboardToken ?? null, drmToken: old?.drmToken ?? null,
        tokenExpiresAt: old?.tokenExpiresAt ?? null,
      };
      if (!merged.playbackId || !merged.playbackToken || !(Date.parse(merged.tokenExpiresAt || '') > Date.now()) ||
          (!this.context?.preview && (!merged.leaseId || !(Date.parse(merged.leaseExpiresAt || '') > Date.now())))) {
        this.fail({ code: 'PLAYBACK_LEASE_EXPIRED' }); return;
      }
      this.playback.set(merged);
      if (response.playbackToken) this.nextRenew = Math.min(Date.now() + (response.renewAfterSeconds || 30) * 1000, Date.parse(merged.tokenExpiresAt!) - 10000);
      this.phase.set(document.hidden ? 'SUSPENDED' : 'ACTIVE');
    }
    this.error.set(null);
    this.nextHeartbeat = Date.now() + Math.max(1, response.heartbeatSeconds || 10) * 1000;
    if (!this.timer) this.timer = setInterval(() => this.tick(), 1000);
    this.now.set(Date.now());
  }

  private tick(): void {
    const now = Date.now(); this.now.set(now);
    const current = this.playback();
    if (!current) return;
    if (this.phase() === 'ACTIVE' && Date.parse(current.tokenExpiresAt || '') <= now) {
      this.fail({ code: 'PLAYBACK_LEASE_EXPIRED' }); return;
    }
    if (current.leaseId && Date.parse(current.leaseExpiresAt || '') <= now) {
      this.fail({ code: 'PLAYBACK_LEASE_EXPIRED' }); return;
    }
    const due = this.context?.preview ? now >= this.nextRenew : now >= this.nextHeartbeat;
    if (due && !this.busy() && !document.hidden) this.beat(this.phase() === 'WAITING' || now >= this.nextRenew);
  }

  private beat(renew: boolean): void {
    if (!this.context || this.busy()) return;
    const current = this.playback();
    if (!this.context.preview && !current?.leaseId) { this.fail({ code: 'PLAYBACK_LEASE_EXPIRED' }); return; }
    this.busy.set(true);
    const generation = this.generation;
    this.request = (this.context.preview
      ? this.api.preview(this.context.course, this.context.lesson)
      : this.api.heartbeat(current!.leaseId!, renew)).subscribe({
      next: response => { if (generation === this.generation) { this.busy.set(false); this.accept(response); } },
      error: error => { if (generation === this.generation) this.fail(error); },
    });
  }

  fail(error: { code?: string; message?: string }): void {
    this.stopTransport(); this.error.set(error);
    if (error.code === 'STREAMING_TAKEN_OVER') {
      this.stop('TAKEN_OVER'); this.monitor.showTakeover();
    } else this.phase.set('ERROR');
  }

  private stopTransport(): void {
    this.generation++; this.request?.unsubscribe(); this.request = undefined;
    this.busy.set(false); if (this.timer) clearInterval(this.timer); this.timer = undefined;
    this.stopMedia();
  }

  stop(phase: PlayerPhase = 'IDLE'): void {
    const lease = this.playback()?.leaseId;
    this.stopTransport(); this.playback.set(null); this.phase.set(phase);
    if (lease) this.api.release(lease);
  }
}
