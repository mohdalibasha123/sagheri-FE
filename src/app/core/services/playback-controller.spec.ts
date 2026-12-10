import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { Playback } from '../models/streaming.model';
import { AuthStateService } from '../state/auth-state.service';
import { StreamingApiService } from './streaming-api.service';
import { SessionMonitorService } from './session-monitor.service';
import { PlaybackController } from './playback-controller';

describe('Playback lifecycle', () => {
  let controller: PlaybackController;
  let start: Subject<Playback>;
  let heartbeat: Subject<Playback>;
  let auth: { sessionEvents: Subject<'logout' | 'revoked' | 'changed'> };
  let monitor: { displaced: Subject<void>; unavailable: Subject<void>; showTakeover: ReturnType<typeof vi.fn> };
  let api: { start: ReturnType<typeof vi.fn>; heartbeat: ReturnType<typeof vi.fn>; preview: ReturnType<typeof vi.fn>; release: ReturnType<typeof vi.fn> };
  const active = (overrides: Partial<Playback> = {}): Playback => ({
    leaseId: 'lease-1', lessonId: 'lesson', state: 'ACTIVE', availableAt: new Date().toISOString(),
    leaseExpiresAt: new Date(Date.now() + 45000).toISOString(), playbackId: 'opaque-id', playbackToken: 'private-test-token',
    thumbnailToken: 'thumb', storyboardToken: 'story', drmToken: 'drm', tokenExpiresAt: new Date(Date.now() + 90000).toISOString(),
    heartbeatSeconds: 10, renewAfterSeconds: 30, ...overrides,
  });
  const waiting = (): Playback => active({ state: 'WAITING', availableAt: new Date(Date.now() + 90000).toISOString(),
    playbackId: null, playbackToken: null, thumbnailToken: null, storyboardToken: null, drmToken: null, tokenExpiresAt: null });

  beforeEach(() => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-04T12:00:00Z'));
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    start = new Subject(); heartbeat = new Subject();
    auth = { sessionEvents: new Subject() };
    monitor = { displaced: new Subject(), unavailable: new Subject(), showTakeover: vi.fn() };
    api = { start: vi.fn(() => start), heartbeat: vi.fn(() => heartbeat), preview: vi.fn(() => start), release: vi.fn() };
    TestBed.configureTestingModule({ providers: [PlaybackController,
      { provide: StreamingApiService, useValue: api }, { provide: AuthStateService, useValue: auth }, { provide: SessionMonitorService, useValue: monitor }] });
    controller = TestBed.inject(PlaybackController); controller.stopMedia = vi.fn();
  });
  afterEach(() => { controller.stop(); TestBed.resetTestingModule(); vi.useRealTimers(); });

  it('generates a distinct memory-only client ID for each player acquisition', () => {
    controller.start('course','lesson'); start.next(active());
    controller.stop(); controller.start('course','other');
    const first = api.start.mock.calls[0][2], second = api.start.mock.calls[1][2];
    expect(first).toMatch(/^[\da-f-]{36}$/); expect(second).not.toBe(first);
    expect(api.start.mock.calls[0][3]).toBe(false);
  });
  it('keeps WAITING unplayable and polls the same lease with renew=true', () => {
    controller.start('course','lesson'); start.next(waiting());
    expect(controller.phase()).toBe('WAITING'); expect(controller.playback()?.playbackToken).toBeNull();
    vi.advanceTimersByTime(10000);
    expect(api.start).toHaveBeenCalledTimes(1); expect(api.heartbeat).toHaveBeenCalledWith('lease-1', true);
    heartbeat.next(active()); expect(controller.phase()).toBe('ACTIVE');
  });
  it('does not authorize playback when only the WAITING countdown reaches zero', () => {
    controller.start('course','lesson'); start.next({ ...waiting(), availableAt: new Date(Date.now() + 1000).toISOString() });
    vi.advanceTimersByTime(2000);
    expect(controller.countdown()).toBe(0); expect(controller.phase()).toBe('WAITING');
  });
  it('has one timer and never overlaps heartbeats', () => {
    controller.start('course','lesson'); start.next(active());
    expect(vi.getTimerCount()).toBe(1); vi.advanceTimersByTime(25000);
    expect(api.heartbeat).toHaveBeenCalledTimes(1);
  });
  it('preserves all tokens on ordinary heartbeats with null token fields', () => {
    controller.start('course','lesson'); start.next(active()); vi.advanceTimersByTime(10000);
    expect(api.heartbeat).toHaveBeenCalledWith('lease-1', false);
    heartbeat.next(active({ playbackId: null, playbackToken: null, thumbnailToken: null, storyboardToken: null, drmToken: null, tokenExpiresAt: null }));
    expect(controller.playback()?.playbackToken).toBe('private-test-token');
    expect(controller.playback()?.drmToken).toBe('drm');
    expect(controller.playback()?.thumbnailToken).toBe('thumb');
  });
  it('requests token renewal and replaces the token set together', () => {
    api.heartbeat.mockImplementation((_lease: string, renew: boolean) => of(renew ? active() : active({
      playbackToken: null, playbackId: null, thumbnailToken: null, storyboardToken: null, drmToken: null, tokenExpiresAt: null,
    })));
    controller.start('course','lesson'); start.next(active()); vi.advanceTimersByTime(30000);
    expect(api.heartbeat.mock.calls.map(call => call[1])).toEqual([false,false,true]);
  });
  it('stops media and timers on a network failure and requires explicit recovery', () => {
    api.heartbeat.mockReturnValue(throwError(() => ({ status: 0 })));
    controller.start('course','lesson'); start.next(active()); vi.advanceTimersByTime(10000);
    expect(controller.phase()).toBe('ERROR'); expect(controller.stopMedia).toHaveBeenCalled(); expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(20000); expect(api.heartbeat).toHaveBeenCalledTimes(1);
  });
  it('destroys a displaced lease and never takes over without an explicit action', () => {
    api.heartbeat.mockReturnValue(throwError(() => ({ code: 'STREAMING_TAKEN_OVER' })));
    controller.start('course','lesson'); start.next(active()); vi.advanceTimersByTime(10000);
    expect(controller.phase()).toBe('TAKEN_OVER'); expect(controller.playback()).toBeNull(); expect(monitor.showTakeover).toHaveBeenCalled();
    expect(api.start).toHaveBeenCalledTimes(1); controller.retry(true);
    expect(api.start.mock.calls[1][3]).toBe(true);
  });
  it('stops on account-wide takeover even without a heartbeat response', () => {
    controller.start('course','lesson'); start.next(active()); monitor.displaced.next();
    expect(controller.phase()).toBe('TAKEN_OVER'); expect(api.release).toHaveBeenCalledWith('lease-1'); expect(vi.getTimerCount()).toBe(0);
  });
  it('stops on session revocation or logout', () => {
    controller.start('course','lesson'); start.next(active()); auth.sessionEvents.next('revoked');
    expect(controller.phase()).toBe('IDLE'); expect(controller.playback()).toBeNull(); expect(vi.getTimerCount()).toBe(0);
  });
  it('fails closed when a tab wakes after its lease expired', () => {
    controller.start('course','lesson'); start.next(active()); controller.suspend();
    expect(vi.getTimerCount()).toBe(0); vi.advanceTimersByTime(46000); controller.authorizeResume();
    expect(controller.phase()).toBe('ERROR'); expect(controller.error()?.code).toBe('PLAYBACK_LEASE_EXPIRED');
  });
  it('reauthorizes an unexpired suspended player before remounting', () => {
    controller.start('course','lesson'); start.next(active()); controller.suspend(); controller.authorizeResume();
    expect(controller.phase()).toBe('SUSPENDED'); expect(api.heartbeat).toHaveBeenCalledWith('lease-1', true);
    heartbeat.next(active()); expect(controller.phase()).toBe('ACTIVE');
  });
  it('stops at token expiry even if the network request is still pending', () => {
    controller.start('course','lesson'); start.next(active({ tokenExpiresAt: new Date(Date.now() + 5000).toISOString() }));
    vi.advanceTimersByTime(5000); expect(controller.phase()).toBe('ERROR'); expect(vi.getTimerCount()).toBe(0);
  });
  it('ignores stale start responses after teardown', () => {
    controller.start('course','lesson'); controller.stop(); start.next(active());
    expect(controller.playback()).toBeNull(); expect(controller.phase()).toBe('IDLE');
  });
  it('uses only the public preview endpoint for preview lessons', () => {
    controller.start('course','lesson', true); start.next(active({ leaseId: null, leaseExpiresAt: null }));
    expect(api.preview).toHaveBeenCalledWith('course','lesson'); expect(api.start).not.toHaveBeenCalled();
    controller.stop(); expect(api.release).not.toHaveBeenCalled();
  });
  it('renews previews at the token interval rather than every lease heartbeat', () => {
    controller.start('course','lesson', true); start.next(active({ leaseId:null,leaseExpiresAt:null }));
    vi.advanceTimersByTime(29000); expect(api.preview).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000); expect(api.preview).toHaveBeenCalledTimes(2);
  });
});
