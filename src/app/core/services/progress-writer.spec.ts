import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { ProgressWriter } from './progress-writer';
import { StreamingApiService } from './streaming-api.service';
import { AuthStateService } from '../state/auth-state.service';

describe('Lesson progress writes', () => {
  it('serializes writes and coalesces pending updates to the latest position', () => {
    const first = new Subject(), second = new Subject();
    const api = { progress: vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second) };
    const auth = { currentUser: () => ({ id:'user' }), currentSessionId: () => 'session' };
    TestBed.configureTestingModule({ providers:[ProgressWriter,{ provide:StreamingApiService,useValue:api },{ provide:AuthStateService,useValue:auth }] });
    const writer = TestBed.inject(ProgressWriter);
    const value = (position: number) => ({ progressPercent:10,watchedSeconds:position,lastPositionSeconds:position });
    writer.enqueue('course','lesson',value(10)); writer.enqueue('course','lesson',value(20)); writer.enqueue('course','lesson',value(30));
    expect(api.progress).toHaveBeenCalledTimes(1); first.complete();
    expect(api.progress).toHaveBeenCalledTimes(2); expect(api.progress.mock.calls[1][2].lastPositionSeconds).toBe(30); second.complete();
  });
  it('does not write queued progress into a replacement login', () => {
    const first = new Subject(); const api = { progress:vi.fn(() => first) };
    let session = 'original';
    const auth = { currentUser: () => ({ id:'user' }), currentSessionId: () => session };
    TestBed.configureTestingModule({ providers:[ProgressWriter,{ provide:StreamingApiService,useValue:api },{ provide:AuthStateService,useValue:auth }] });
    const writer = TestBed.inject(ProgressWriter);
    writer.enqueue('course','lesson',{ progressPercent:0,watchedSeconds:1,lastPositionSeconds:1 });
    writer.enqueue('course','lesson',{ progressPercent:0,watchedSeconds:2,lastPositionSeconds:2 });
    session = 'replacement'; first.complete(); expect(api.progress).toHaveBeenCalledTimes(1);
  });
});
