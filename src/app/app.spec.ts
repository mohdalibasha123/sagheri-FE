import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { ReviewService } from './core/services/review.service';
import { LanguageStateService } from './core/state/language-state.service';
import { Language } from './core/enums';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('renders one shared navigation outside the routed content', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelectorAll('app-public-navigation')).toHaveLength(1);
    expect(compiled.querySelector('.route-content app-public-navigation')).toBeNull();
    expect(compiled.querySelector('.side-nav .account-trigger')).toBeTruthy();
    expect(compiled.querySelector('.mobile-nav .account-trigger')).toBeTruthy();
  });
  for (const language of [Language.AR, Language.EN]) {
    for (const enabled of [true, false]) {
      it(`has no general review banner or container (${language}, enabled=${enabled})`, async () => {
        const fixture = TestBed.createComponent(App);
        TestBed.inject(LanguageStateService).setLanguage(language);
        TestBed.inject(ReviewService).status.set({
          enabled, reviewer: true, paymentMode: 'MOCK', notificationMode: 'SIMULATED',
          sampleVideoMode: 'PUBLIC_INTRO_SAMPLE', disclosureAr: '', disclosureEn: '',
        });
        await fixture.whenStable();
        const element = fixture.nativeElement as HTMLElement;
        expect(element.querySelector('app-review-disclosure')).toBeNull();
        expect(element.querySelector('.review-disclosure')).toBeNull();
        expect(element.querySelector('.route-content')?.firstElementChild?.tagName).toBe('APP-CATALOG-CONTROLS');
      });
    }
  }
});
