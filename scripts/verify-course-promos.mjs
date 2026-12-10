import assert from 'node:assert/strict';
import { browserFixture } from './browser-fixture.mjs';

// Forward public GETs to the running backend, without fixture catalog or media data.
const browser = await browserFixture(async ({ url, method }) => {
  assert.equal(method, 'GET');
  const path = new URL(url);
  const origin = path.pathname.endsWith('-card.png') ? 'http://localhost:4200' : 'http://localhost:8080';
  const response = await fetch(new URL(path.pathname + path.search, origin));
  return {
    status: response.status,
    type: response.headers.get('content-type') || 'application/octet-stream',
    bytes: Buffer.from(await response.arrayBuffer()),
  };
}, 'tmp/course-promo-screenshots');

const matchesSourceRatio = `(() => {
  const video = document.querySelector('app-intro-video video');
  if (!video?.videoWidth || !video.videoHeight) return false;
  const { width, height } = video.getBoundingClientRect();
  return Math.abs(width / height - video.videoWidth / video.videoHeight) < 0.01
    && getComputedStyle(video).objectFit === 'contain';
})()`;

try {
  for (const [width, language] of [[390, 'ar'], [1440, 'en']]) {
    await browser.send('Emulation.setDeviceMetricsOverride', {
      width, height: 900, deviceScaleFactor: 1, mobile: width < 768,
    });
    await browser.route('/courses');
    await browser.wait("document.querySelector('.promo-play')");
    await browser.evaluate(`localStorage.setItem('sagheri_language','${language}'); localStorage.removeItem('sagheri_catalog_currency');`);
    await browser.route('/');
    await browser.wait("document.querySelector('.promo-play')");
    assert.equal(await browser.evaluate("document.querySelector('.catalog-controls select').value"), 'JOD');
    await browser.evaluate("document.querySelector('.specialist-card').scrollIntoView({behavior:'instant'})");
    await browser.wait("[...document.querySelectorAll('.specialist-card img')].filter(img => img.src.endsWith('-card.png') && img.naturalWidth > 0).length === 2");
    await browser.shot(`${width}-${language}-specialists`);
    assert.equal(await browser.evaluate("document.querySelectorAll('app-product-card video[src]').length"), 0);
    await browser.evaluate("document.querySelector('.promo-play').scrollIntoView({behavior:'instant',block:'center'})");
    await browser.wait("document.querySelector('app-product-card .brand-placeholder')?.naturalWidth > 0");
    const cardHeight = await browser.evaluate("document.querySelector('app-product-card article').getBoundingClientRect().height");
    const play = await browser.send('Runtime.evaluate', {
      expression: "document.querySelector('.promo-play').click()",
      returnByValue: true, userGesture: true,
    });
    assert.equal(play.exceptionDetails, undefined);
    await browser.wait("document.querySelector('app-product-card video')?.currentTime > 0.5");
    assert.ok(await browser.evaluate("document.querySelector('.promo-caption')?.textContent.includes(" + JSON.stringify(language === 'ar' ? 'مقدمة الكورس' : 'Course introduction') + ")"));
    assert.equal(await browser.evaluate("getComputedStyle(document.querySelector('app-product-card video')).objectFit"), 'contain');
    assert.equal(await browser.evaluate("getComputedStyle(document.querySelector('app-product-card .course-media')).backgroundColor"), 'rgb(0, 0, 0)');
    assert.equal(await browser.evaluate("document.querySelector('app-product-card video').videoWidth / document.querySelector('app-product-card video').videoHeight"), 9 / 16);
    assert.equal(await browser.evaluate("document.querySelector('app-product-card article').getBoundingClientRect().height"), cardHeight);
    assert.equal(await browser.evaluate("!!document.querySelector('app-product-card .course-media video') && !document.querySelector('dialog[open]')"), true);
    assert.equal(await browser.evaluate("document.querySelector('app-product-card .course-media').getBoundingClientRect().height"), 180);
    await browser.shot(`${width}-${language}-promo`);
    await browser.evaluate("document.querySelector('.promo-close').click()");
    await browser.wait("!document.querySelector('app-product-card video[src]')");
    await browser.evaluate("document.querySelector('app-product-card a.action').click()");
    await browser.wait("location.pathname.startsWith('/courses/') && document.querySelector('app-intro-video video') && scrollY === 0");
    await browser.wait(matchesSourceRatio);
    assert.ok(await browser.evaluate("document.querySelector('.course-introduction figcaption')?.textContent.length > 0"));
    await browser.shot(`${width}-${language}-detail-top`);
    console.log(`${width}px ${language}: branded fallback, live promo playback, JOD default, and detail scroll passed`);
  }
  assert.deepEqual(browser.errors, []);
} finally {
  browser.close();
}
