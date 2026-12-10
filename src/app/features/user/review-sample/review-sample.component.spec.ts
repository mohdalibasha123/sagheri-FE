import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Subject } from 'rxjs';
import { ReviewSampleComponent } from './review-sample.component';
import { ReviewService, ReviewSample } from '../../../core/services/review.service';
import { SessionMonitorService } from '../../../core/services/session-monitor.service';
import { AuthStateService } from '../../../core/state/auth-state.service';

describe('Review sample lifetime', () => {
  let component: ReviewSampleComponent,
    pending: Subject<ReviewSample>,
    displaced: Subject<void>,
    unavailable: Subject<void>,
    sessionEvents: Subject<void>,
    allowed: ReturnType<typeof signal<boolean>>,
    request: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    pending = new Subject();
    displaced = new Subject();
    unavailable = new Subject();
    sessionEvents = new Subject();
    allowed = signal(true);
    request = vi.fn(() => pending);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ReviewService,
          useValue: {
            allowed,
            status: () => ({
              enabled: true,
              reviewer: true,
              sampleVideoMode: 'PUBLIC_INTRO_SAMPLE',
            }),
            sample: request,
          },
        },
        {
          provide: SessionMonitorService,
          useValue: {
            displaced,
            unavailable,
            state: () => ({ streamingOwner: true }),
            refresh: vi.fn(),
            showTakeover: vi.fn(),
          },
        },
        { provide: AuthStateService, useValue: { sessionEvents } },
      ],
    });
    const fixture = TestBed.createComponent(ReviewSampleComponent);
    fixture.componentRef.setInput('courseId', 'course');
    fixture.componentRef.setInput('lessonId', 'lesson');
    fixture.componentRef.setInput('failureCode', 'VIDEO_UNAVAILABLE');
    component = fixture.componentInstance;
    TestBed.tick();
  });
  function open() {
    component.load();
    pending.next({
      courseId: 'course',
      lessonId: 'lesson',
      provider: 'CLOUDINARY_INTRO',
      sample: true,
      videoUrl: 'https://example.test/public-intro.mp4',
      noticeAr: 'عينة فقط',
      noticeEn: 'Sample only',
    });
    expect(component.sample()?.sample).toBe(true);
  }
  it('stops and clears the sample on account-wide displacement', () => {
    open();
    displaced.next();
    expect(component.sample()).toBeNull();
  });
  it('stops on offline and lost backend contact', () => {
    open();
    window.dispatchEvent(new Event('offline'));
    expect(component.sample()).toBeNull();
    component.load();
    unavailable.next();
    expect(component.sample()).toBeNull();
    expect(component.loading()).toBe(false);
  });
  it('clears the sample immediately on session replacement', () => {
    open();
    sessionEvents.next();
    expect(component.sample()).toBeNull();
  });
  it('hides sample controls when review is disabled', () => {
    open();
    allowed.set(false);
    TestBed.tick();
    expect(component.eligible()).toBe(false);
    expect(component.sample()).toBeNull();
    component.load();
    expect(request).toHaveBeenCalledOnce();
  });
  it('stops an open sample if the backend later rejects its entitlement', () => {
    open();
    pending.complete();
    const verification = new Subject<ReviewSample>();
    request.mockReturnValue(verification);
    component.verify();
    verification.error({ code: 'COURSE_ACCESS_DENIED' });
    expect(component.sample()).toBeNull();
  });
});
