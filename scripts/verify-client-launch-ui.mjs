import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { browserFixture } from './browser-fixture.mjs';

// Isolated DTO-contract fixtures, never sent to or written into the real backend.
const fallback = JSON.parse(await readFile('src/assets/content-fallback.json', 'utf8'));
const ids = [
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003',
  '10000000-0000-0000-0000-000000000004',
];
const courses = [
  ['pre-pregnancy-preparation', 70, 100, 6, 11, 50],
  ['pregnancy-journey', 100, 140, 9, 17, 100],
  ['postpartum-breastfeeding-baby-care', 150, 211, 7, 15, 126],
].map(([slug, priceAmount, priceAmountUsd, accessMonths, lessonsCount, durationMinutes], i) => ({
  id: ids[i],
  slug,
  titleAr: ['التحضير للحمل', 'الحمل', 'ما بعد الولادة'][i],
  titleEn: ['Preparation', 'Pregnancy', 'Postpartum'][i],
  descriptionAr: 'وصف اختباري من استجابة CMS',
  descriptionEn: 'CMS response fixture',
  priceAmount,
  priceAmountUsd,
  accessMonths,
  lessonsCount,
  durationMinutes,
  currency: 'JOD',
  bundle: false,
  active: true,
  displayOrder: i,
  agenda: [
    {
      titleAr: 'التغذية',
      titleEn: 'Nutrition',
      items: [
        {
          textAr: '<img src=x onerror="window.agendaExecuted=true">',
          textEn: '<img src=x onerror="window.agendaExecuted=true">',
        },
      ],
    },
  ],
  lessons: [],
}));
let extraBundles = [];
let bundle = {
  ...courses[0],
  id: ids[3],
  slug: 'complete-motherhood-bundle',
  titleAr: 'باقة الأمومة الكاملة',
  titleEn: 'Complete motherhood bundle',
  bundle: true,
  priceAmount: 270,
  priceAmountUsd: 380,
  accessMonths: 24,
  lessonsCount: 43,
  durationMinutes: 276,
  includedCourseIds: ids.slice(0, 3),
};
const specialists = [
  {
    id: '20000000-0000-0000-0000-000000000001',
    nameAr: 'بيان القضماني',
    nameEn: 'Bayan',
    titleAr: 'أخصائية',
    titleEn: 'Specialist',
    bioAr: '<h2>لماذا تحجزين استشارة معي؟</h2><p>نبذة اختباريّة</p>',
    bioEn: '<h2>Why book a consultation?</h2><p>Fixture biography</p>',
    imageUrl: '/images/specialists/bayan.jpeg',
  },
  {
    id: '20000000-0000-0000-0000-000000000002',
    nameAr: 'ولاء المغربي',
    nameEn: 'Walaa',
    titleAr: 'أخصائية',
    titleEn: 'Specialist',
    bioAr: '<h2>دعم فردي</h2><p>نبذة اختباريّة</p>',
    bioEn: '<h2>Individual support</h2><p>Fixture biography</p>',
    imageUrl: '/images/specialists/walaa.jpeg',
  },
];
let faqs = [
  {
    id: 'faq-fixture',
    questionAr: 'سؤال اختباري',
    questionEn: 'Fixture question',
    answerAr: 'إجابة اختباريّة',
    answerEn: 'Fixture answer',
    active: true,
    displayOrder: 0,
  },
];
const publicSnapshot = () => ({
  ...fallback,
  courses,
  bundles: [bundle, ...extraBundles].filter((item) => item.active),
  specialists,
  faqs: faqs.filter((item) => item.active),
  reviews: [],
  siteSettings: [
    { settingKey: 'show_testimonials', settingValue: 'false', valueType: 'BOOLEAN' },
    { settingKey: 'show_platform_statistics', settingValue: 'false', valueType: 'BOOLEAN' },
  ],
});
const calls = [],
  purchases = [],
  submissions = [],
  saves = [];
let snapshotCalls = 0,
  offline = false;
const auth = (role, language) =>
  `localStorage.setItem('sagheri_language',${JSON.stringify(language)});${role ? `localStorage.setItem('sagheri_current_user',${JSON.stringify(JSON.stringify({ id: 'fixture-customer', fullName: 'Fixture Customer', email: 'fixture@example.com', roles: [role], permissions: role === 'ADMIN' ? ['COURSES_MANAGE', 'CMS_MANAGE', 'BOOKINGS_MANAGE', 'PROGRESS_READ', 'USERS_MANAGE', 'SETTINGS_MANAGE'] : role === 'CONSULTANT' ? ['BOOKINGS_OWN_READ'] : [], createdAt: '' }))});localStorage.setItem('sagheri_access_token','fixture-token');localStorage.setItem('sagheri_refresh_token','fixture-refresh');localStorage.setItem('sagheri_session_id','fixture-session');` : `localStorage.removeItem('sagheri_current_user');localStorage.removeItem('sagheri_access_token');localStorage.removeItem('sagheri_refresh_token');localStorage.removeItem('sagheri_session_id');`}`;
const owned = (course, expired) => ({
  courseId: course.id,
  slug: course.slug,
  titleAr: course.titleAr,
  titleEn: course.titleEn,
  progressPercent: 75,
  accessStatus: 'ACTIVE',
  grantedAt: '2026-11-01T12:00:00',
  completedAt: null,
  expiresAt: expired ? '2000-01-01T00:00:00' : '2099-01-01T00:00:00',
  accessExpired: expired,
  lessons: [],
});
const staffItem = {
  id: 'request-fixture',
  specialistId: specialists[0].id,
  specialistNameAr: specialists[0].nameAr,
  specialistNameEn: 'Bayan',
  fullName: 'Fixture Customer',
  contactMethod: 'EMAIL',
  email: 'fixture@example.com',
  country: 'JO',
  problemDescription: 'Requested support fixture',
  preferredContactTime: 'Evening',
  status: 'NEW',
  staffNotes: 'Private staff note',
  createdAt: '2026-12-09T12:00:00',
  updatedAt: '2026-12-09T12:00:00',
};
const browser = await browserFixture(async (request) => {
  const url = new URL(request.url);
  if (url.pathname.includes('/images/specialists/'))
    return {
      type: url.pathname.endsWith('.png') ? 'image/png' : 'image/jpeg',
      bytes: await readFile(
        (url.pathname.endsWith('-card.png') ? 'public' : 'C:/Users/mohd0/Documents/GitHub/sagheri-BE/src/main/resources/static') + url.pathname,
      ),
    };
  const path = url.pathname.replace('/api/v1', '');
  calls.push({ method: request.method, path });
  let data,
    status = 200;
  if (offline && path === '/cms/static-content-snapshot')
    return {
      status: 503,
      body: { success: false, code: 'UNAVAILABLE', message: 'Fixture offline' },
    };
  if (path === '/catalog/preferences')
    data = {
      supportedCurrencies: ['JOD', 'USD'],
      currency:
        url.searchParams.get('currency') ||
        (url.searchParams.get('country') === 'JO' ? 'JOD' : 'USD'),
    };
  else if (path === '/cms/static-content-snapshot') {
    snapshotCalls++;
    data = publicSnapshot();
  } else if (path.startsWith('/cms/pages/'))
    data = fallback.cmsPages.find((page) => page.pageKey === path.split('/').pop());
  else if (path === '/courses') data = courses;
  else if (path === '/bundles') data = [bundle];
  else if (path.endsWith('/purchase')) {
    purchases.push(JSON.parse(request.postData));
    await browser.delay(200);
    status = 201;
    const product = path.includes(ids[3]) ? bundle : courses.find((item) => path.includes(item.id));
    const currency = purchases.at(-1).currency;
    data = {
      id: 'purchase-fixture',
      courseId: product.id,
      totalAmount: currency === 'USD' ? product.priceAmountUsd : product.priceAmount,
      currency,
      paymentReference: 'payment-fixture',
      paymentStatus: 'PENDING',
      paymentUrl: '/payment/pending',
    };
  } else if (path === '/user/sessions')
    data = {
      currentSessionId: 'fixture-session',
      streamingOwner: true,
      code: 'STREAMING_ALLOWED',
      sessions: [],
    };
  else if (path === '/user/courses') data = [owned(courses[0], true), owned(courses[1], false)];
  else if (path.startsWith('/user/courses/')) data = owned(courses[0], true);
  else if (path.endsWith('/lessons')) data = [];
  else if (path.startsWith('/courses/'))
    data = [...courses, bundle].find((item) => item.slug === path.split('/').pop());
  else if (path === '/consultation-requests') {
    submissions.push(JSON.parse(request.postData));
    status = 201;
    data = {
      id: 'receipt-fixture',
      status: 'NEW',
      confirmationAr: 'تم استلام طلبك. سيتم التواصل معك خلال ٢٤ ساعة.',
      confirmationEn: 'We received your request. We will contact you within 24 hours.',
    };
  } else if (path.endsWith('/consultation-requests')) {
    const page = Number(url.searchParams.get('page') || 0);
    data = {
      items: [{ ...staffItem, id: 'request-' + page }],
      page,
      size: 20,
      totalElements: 21,
      totalPages: 2,
    };
  } else if (path.includes('/consultation-requests/') && request.method === 'PATCH') {
    saves.push(JSON.parse(request.postData));
    data = { ...staffItem, ...saves.at(-1) };
  } else if (path === '/admin/courses') data = [...courses, bundle, ...extraBundles];
  else if (path.startsWith('/admin/bundles/') && request.method === 'DELETE') {
    const id = path.split('/').pop();
    if (id === bundle.id) bundle = { ...bundle, active: false };
    else
      extraBundles = extraBundles.map((item) =>
        item.id === id ? { ...item, active: false } : item,
      );
    data = null;
  } else if (
    (path === '/admin/bundles' || path.startsWith('/admin/bundles/')) &&
    ['POST', 'PUT'].includes(request.method)
  ) {
    const body = JSON.parse(request.postData);
    saves.push(body);
    if (request.method === 'POST') {
      const members = courses.filter((course) => body.includedCourseIds.includes(course.id));
      data = {
        ...body,
        id: '90000000-0000-0000-0000-000000000001',
        lessonsCount: members.reduce((sum, item) => sum + item.lessonsCount, 0),
        durationMinutes: members.reduce((sum, item) => sum + item.durationMinutes, 0),
      };
      extraBundles.push(data);
    } else {
      bundle = { ...bundle, ...body };
      data = bundle;
    }
  } else if (path.startsWith('/admin/bundles/')) data = bundle;
  else if (path.startsWith('/admin/courses/'))
    data = courses.find((item) => item.id === path.split('/').pop());
  else if (path === '/admin/faqs') data = faqs;
  else if (path.startsWith('/admin/faqs/') && request.method === 'PUT') {
    const body = JSON.parse(request.postData);
    faqs = [{ ...faqs[0], ...body }];
    data = faqs[0];
  } else if (path === '/auth/logout') data = null;
  else {
    status = 404;
    data = { code: 'NOT_FOUND', message: 'No fixture for route' };
  }
  return { status, body: status >= 400 ? { success: false, ...data } : { success: true, data } };
});
try {
  await browser.route('/courses');
  await browser.wait(`document.querySelectorAll('app-product-card').length===4`);
  for (const [width, language] of [
    [390, 'ar'],
    [390, 'en'],
    [1440, 'ar'],
    [1440, 'en'],
  ]) {
    bundle.active = true;
    extraBundles = [];
    faqs[0].active = true;
    offline = false;
    await browser.send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: width < 768,
    });
    await browser.evaluate(
      auth(null, language) + `localStorage.removeItem('sagheri_catalog_currency');`,
    );
    await browser.route('/courses');
    await browser.wait(
      `document.documentElement.lang==='${language}'&&document.querySelectorAll('app-product-card').length===4`,
    );
    assert.equal(
      await browser.evaluate(`document.querySelector('.catalog-controls select').value`),
      'JOD',
    );
    await browser.evaluate(
      `{const s=document.querySelector('.catalog-controls select');s.value='JOD';s.dispatchEvent(new Event('change',{bubbles:true}));}`,
    );
    await browser.wait(`localStorage.getItem('sagheri_catalog_currency')==='JOD'`);
    await browser.evaluate(`document.querySelector('.language-toggle').click()`);
    await browser.delay(200);
    assert.equal(
      await browser.evaluate(`document.querySelector('.catalog-controls select').value`),
      'JOD',
    );
    await browser.evaluate(`document.querySelector('.language-toggle').click()`);
    await browser.shot(`${width}-${language}-catalog`);
    await browser.route('/bundles/complete-motherhood-bundle');
    await browser.wait(`document.querySelector('.course-title')?.textContent.length>0`);
    assert.equal(
      await browser.evaluate(`document.querySelectorAll('.outcomes-section img').length`),
      0,
    );
    assert.equal(await browser.evaluate(`window.agendaExecuted===true`), false);
    await browser.shot(`${width}-${language}-bundle`);
    await browser.evaluate(`document.querySelector('.btn-buy').click()`);
    await browser.wait(`location.pathname==='/auth/login'`);
    await browser.evaluate(auth('CUSTOMER', language));
    await browser.route('/checkout/course/' + ids[3]);
    await browser.wait(`!!document.querySelector('form fieldset')`);
    for (const [name, value] of Object.entries({
      firstName: 'Fixture',
      lastName: 'Customer',
      email: 'fixture@example.com',
      phoneCountryCode: '+962',
      phoneNumber: '790000000',
      country: 'JO',
    }))
      await browser.field(name, value);
    await browser.evaluate(
      `{const s=document.querySelector('.catalog-controls select');s.value='USD';s.dispatchEvent(new Event('change',{bubbles:true}));}`,
    );
    await browser.delay(150);
    assert.equal(
      await browser.evaluate(
        `document.querySelectorAll('a[href="/terms"],a[href="/privacy"]').length>=2`,
      ),
      true,
    );
    await browser.evaluate(`document.querySelector('details').open=true`);
    await browser.shot(`${width}-${language}-checkout-legal`);
    const count = purchases.length;
    await browser.evaluate(
      `{const f=document.querySelector('form');f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));}`,
    );
    await browser.wait(`!!document.querySelector('[role=status] h2')`);
    assert.equal(purchases.length, count + 1);
    assert.equal(purchases.at(-1).currency, 'USD');
    assert.equal(await browser.evaluate(`!!document.querySelector('app-lesson-player')`), false);
    await browser.route('/user/my-courses');
    await browser.wait(`document.querySelectorAll('.course-list article').length===2`);
    assert.equal(
      await browser.evaluate(
        `document.querySelector('.course-list article a').getAttribute('href')`,
      ),
      '/courses/' + courses[0].slug,
    );
    await browser.shot(`${width}-${language}-expiry`);
    await browser.route('/user/courses/' + ids[0]);
    await browser.wait(`!!document.querySelector('.learning-page [role=alert]')`);
    assert.equal(
      await browser.evaluate(`document.querySelectorAll('app-lesson-player').length`),
      0,
    );
    await browser.route('/consultations/request/' + specialists[0].id);
    await browser.wait(`!!document.querySelector('[name=fullName]')`);
    await browser.field('fullName', 'Fixture Customer');
    await browser.field('problemDescription', 'Requested support fixture');
    await browser.field('whatsappNumber', '0790000000');
    const before = submissions.length;
    await browser.evaluate(
      `document.querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))`,
    );
    await browser.delay(200);
    assert.equal(submissions.length, before);
    await browser.field('contactMethod', 'EMAIL');
    await browser.field('email', 'fixture@example.com');
    await browser.shot(`${width}-${language}-request`);
    await browser.evaluate(
      `document.querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))`,
    );
    await browser.wait(`!!document.querySelector('.request [role=status]')`);
    assert.equal(submissions.at(-1).specialistId, specialists[0].id);
    assert.equal('whatsappNumber' in submissions.at(-1), false);
    await browser.evaluate(auth('CUSTOMER', language));
    await browser.route('/user/consultation-requests');
    await browser.wait(`document.querySelectorAll('.list article').length===1`);
    assert.equal(
      await browser.evaluate(`document.body.textContent.includes('Private staff note')`),
      false,
    );
    assert.equal(await browser.evaluate(`!!document.querySelector('[name=staffNotes]')`), false);
    await browser.evaluate(auth('ADMIN', language));
    await browser.route('/admin/consultation-requests');
    await browser.wait(`!!document.querySelector('[name=staffNotes]')`);
    await browser.field('status', 'CONTACTED');
    await browser.field('staffNotes', 'Updated fixture note');
    await browser.evaluate(
      `document.querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))`,
    );
    await browser.wait(`document.querySelector('button[type=submit]')?.disabled===false`);
    await browser.shot(`${width}-${language}-admin-queue`);
    await browser.route('/admin/courses');
    await browser.wait(`document.querySelectorAll('.list-row').length===4`);
    await browser.evaluate(
      `document.querySelectorAll('.list-row')[3].querySelector('button').click()`,
    );
    await browser.wait(`!!document.querySelector('[name=accessMonths]')`);
    assert.equal(
      await browser.evaluate(`document.querySelector('[name=accessMonths]').value`),
      '24',
    );
    await browser.shot(`${width}-${language}-bundle-editor`);
    const prior = snapshotCalls;
    await browser.evaluate(
      `document.querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))`,
    );
    await browser.wait(`document.querySelectorAll('.list-row').length===4`);
    assert.ok(snapshotCalls > prior);
    assert.ok(Array.isArray(saves.at(-1).agenda));
    assert.deepEqual(saves.at(-1).includedCourseIds, ids.slice(0, 3));
    await browser.evaluate(`document.querySelectorAll('.toolbar button')[1].click()`);
    await browser.wait(`!!document.querySelector('[name=titleAr]')`);
    for (const [name, value] of Object.entries({
      titleAr: 'باقة اختباريّة',
      titleEn: 'Fixture bundle',
      slug: 'fixture-bundle',
      descriptionAr: 'وصف',
      descriptionEn: 'Description',
      priceJod: '120',
      priceUsd: '170',
      accessMonths: '12',
    }))
      await browser.field(name, value);
    await browser.evaluate(
      `{const boxes=[...document.querySelectorAll('fieldset fieldset input[type=checkbox]')];boxes[0].click();boxes[1].click();}`,
    );
    await browser.evaluate(`document.querySelector('[name=active]').click()`);
    await browser.evaluate(
      `document.querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))`,
    );
    await browser.wait(`document.querySelectorAll('.list-row').length===5`);
    assert.equal(extraBundles[0].lessonsCount, 28);
    assert.equal(extraBundles[0].durationMinutes, 150);
    assert.deepEqual(saves.at(-1).includedCourseIds, ids.slice(0, 2));
    await browser.evaluate(
      `document.querySelectorAll('.list-row')[4].querySelectorAll('button')[1].click()`,
    );
    await browser.wait(`!!document.querySelector('.workspace > div > button')`);
    await browser.evaluate(
      `document.querySelector('.workspace > div:not(.toolbar) button').click()`,
    );
    await browser.until(() => extraBundles[0].active === false, 'bundle archival');
    await browser.route('/admin/faqs');
    await browser.wait(`!!document.querySelector('article input[type=checkbox]')`);
    const refreshBefore = snapshotCalls;
    await browser.evaluate(`document.querySelector('article input[type=checkbox]').click()`);
    await browser.until(() => snapshotCalls > refreshBefore, 'FAQ refresh');
    await browser.evaluate(auth('CUSTOMER', language));
    await browser.route('/courses');
    await browser.wait(`document.querySelectorAll('app-product-card').length===4`);
    offline = true;
    await browser.evaluate(`window.dispatchEvent(new Event('online'))`);
    await browser.wait(`document.querySelector('[role=status]')?.textContent.length>0`);
    await browser.shot(`${width}-${language}-fallback`);
    offline = false;
    await browser.evaluate(`window.dispatchEvent(new Event('online'))`);
    console.log(
      JSON.stringify({
        width,
        language,
        currency: true,
        bundle: true,
        checkout: true,
        expiredAccess: true,
        consultation: true,
        receiptsRedacted: true,
        staffQueue: true,
        agendaEditor: true,
        bundleCreateArchive: true,
        faqToggle: true,
        fallback: true,
      }),
    );
  }
  assert.deepEqual(browser.errors, []);
  console.log(
    'Launch browser contract fixtures passed. No real purchase, request, media playback, or backend mutation was performed.',
  );
} finally {
  browser.close();
}
