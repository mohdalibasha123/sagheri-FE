import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { browserFixture } from './browser-fixture.mjs';

// Source-derived public URLs; media requests are real, API metadata is isolated.
const seed = await readFile(
  'C:/Users/mohd0/Documents/GitHub/sagheri-BE/src/main/resources/db/changelog/seed-data/008-intros-and-faq-publication.sql',
  'utf8',
);
const courses = [
  ...seed.matchAll(/UPDATE courses SET video_preview_url='([^']+)'[^;]*WHERE slug='([^']+)'/g),
].map(([, videoPreviewUrl, slug]) => ({
  id: 'intro-fixture-' + slug,
  slug,
  titleAr: slug,
  titleEn: slug,
  descriptionAr: '',
  priceAmount: 0,
  priceAmountUsd: 0,
  currency: 'JOD',
  videoPreviewUrl,
  lessons: [],
}));
assert.equal(courses.length, 3);
const snapshot = {
  schemaVersion: 1,
  courses,
  bundles: [],
  specialists: [],
  faqs: [],
  reviews: [],
  cmsPages: [],
  siteSettings: [],
  consultationTypes: [],
};
const browser = await browserFixture(async (request) => {
  const path = new URL(request.url).pathname;
  const data = path.endsWith('/cms/static-content-snapshot')
    ? snapshot
    : path.endsWith('/catalog/preferences')
      ? { currency: 'USD', supportedCurrencies: ['USD', 'JOD'] }
      : path.endsWith('/review/status')
        ? { enabled: false, reviewer: false }
        : null;
  return { body: { success: true, data } };
}, 'tmp/intro-playback-screenshots');
try {
  for (const [width, language] of [
    [390, 'ar'],
    [1440, 'en'],
  ]) {
    await browser.send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: width < 768,
    });
    await browser.route('/courses');
    await browser.wait(`document.querySelectorAll('app-product-card').length===3`);
    await browser.evaluate(`localStorage.setItem('sagheri_language','${language}')`);
    for (const course of courses) {
      await browser.route('/courses/' + course.slug);
      await browser.wait(`!!document.querySelector('app-intro-video video')`);
      await browser.until(
        () =>
          browser.evaluate(
            `{const v=document.querySelector('video');v && v.readyState>=2 && v.videoWidth>0}`,
          ),
        course.slug + ' canplay',
      );
      assert.equal(
        await browser.evaluate(`document.querySelector('video').getAttribute('src')`),
        course.videoPreviewUrl,
      );
      assert.equal(await browser.evaluate(`document.querySelector('video').autoplay`), false);
      const result = await browser.send('Runtime.evaluate', {
        expression: `document.querySelector('video').play().then(()=>true)`,
        awaitPromise: true,
        returnByValue: true,
        userGesture: true,
      });
      assert.equal(result.exceptionDetails, undefined);
      await browser.until(
        () => browser.evaluate(`document.querySelector('video').currentTime>1`),
        course.slug + ' advancing time',
      );
      const details = await browser.evaluate(
        `{const v=document.querySelector('video');({width:v.videoWidth,height:v.videoHeight,time:v.currentTime,frames:v.getVideoPlaybackQuality().totalVideoFrames,audioBytes:v.webkitAudioDecodedByteCount??null,controls:v.controls,inline:v.playsInline})}`,
      );
      assert.ok(details.frames > 0);
      assert.equal(details.controls, true);
      assert.equal(details.inline, true);
      await browser.shot(`${width}-${language}-${course.slug}`);
      console.log(JSON.stringify({ viewport: width, language, slug: course.slug, ...details }));
    }
  }
  assert.deepEqual(browser.errors, []);
  console.log(
    'Actual public Cloudinary media decoded in Chromium using source-derived API metadata fixtures. No live BE catalog or paid lesson playback was verified.',
  );
} finally {
  browser.close();
}
