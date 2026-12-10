# Client Launch Frontend Results

Date: 2026-12-09. Scope: `sagheri-FE` only.

## Deployment Update: 2026-12-10

The production Railway raw snapshot now returns HTTP 200 with three courses and
one bundle. The FE validator incorrectly rejected the bundle's `agenda: null`;
null/missing bundle agendas are now accepted, while malformed agendas, missing
launch fields, wrapped responses, and retired refund pages remain rejected.
`src/assets/content-fallback.json` was regenerated from that live raw endpoint.
Docker no longer fetches content during image compilation: it uses the committed
backup. Refreshes are explicit pre-commit/CI operations. The HTTP 500 observations
below describe the December 9 local backend, not the current production snapshot.

## Review And Consultation UI Update: 2026-12-10

- Removed the general review disclosure component and its root container in both
  languages. Empty disclosures do not substitute local copy or leave spacing.
  Mock checkout retains its simulation heading; samples retain their own notices.
- Review status is initialized independently of the removed component. Requests
  remain `no-store`, are not persisted, and refresh on startup, session changes,
  focus, reconnect and page restoration. Backend flags still authorize review-only
  operations; payment/sample handlers and Mux security were not weakened.
- Home, directory and profile consultation buttons open one shared CDK dialog
  over the current page. Existing request/book URLs open it over the directory.
  Focus trapping/restoration, Escape/backdrop dismissal, scroll blocking and a
  viewport-constrained mobile form are supported. Pending submissions cannot be
  dismissed or submitted twice. API payload and bilingual receipts are unchanged.
- Both existing transparent specialist PNGs are now also used in profile and
  modal headers. Photos are contained without colored image frames or cropping.
  A new admin-supplied image URL remains authoritative.
- Browser verification: `node scripts/verify-consultation-modal.mjs`, headless
  Chrome, 390px/1440px, Arabic/English. Verified no general banner for enabled and
  disabled review, modal entry points, both portraits, email/WhatsApp validation,
  failure/retry, duplicate prevention, focus/scroll behavior, simulation controls,
  and sample notices. All private/action responses used isolated fixtures; no
  backend writes, real payments, or live protected Mux playback were performed.
- Verification commands: `npm test -- --watch=false` (89 tests),
  `npm run build:prod`, `node scripts/verify-consultation-modal.mjs`, and
  `node scripts/verify-client-launch-ui.mjs`. Production build passes with
  home/course-detail SCSS budget warnings. Both browser suites passed across all
  four language/viewport combinations. Screenshots are in
  `tmp/consultation-modal-screenshots/` (ignored, not deployment assets).

## Status

Launch UI and the subsequently supplied review supplement are implemented against
the backend `dynamic-v1` controllers and DTOs. Backend files, credentials, database
contents, Railway variables, and Mux settings were not modified. No real purchase
or consultation request was submitted during this work.

The running backend OpenAPI was inspected. It exposes the earlier Mux APIs but
does not advertise the new launch/review contract. Live calls to `/bundles`,
`/catalog/preferences`, and `/cms/static-content-snapshot` on localhost:8080
returned HTTP 500. Consequently this is NOT a claim that live launch checkout,
review settlement, new seeds, or fallback regeneration have been verified.

The latest backend reports describe additive migrations, not a database reset:
schema changesets 005/006 and content seed-009/seed-010. Have the BE operator back
up the database, deploy/restart the correct revision, and inspect Liquibase and
startup failures. Do not drop a database or clear checksums. The older November
Mux baseline warning is historical, not an instruction to rebuild for this launch.

## Catalog, Currency, And Public Content

- Snapshot schema 1 accepts bundles, independently configured USD prices, access
  months, active/order fields, membership IDs, bilingual subtitles, and agendas.
- Home/catalog show individual products and bundles using returned UUIDs/slugs.
  Details render every supplied agenda section/item as escaped text. Agenda items
  never become invented playable lessons. Bundle detail links its member courses.
- JOD/USD selection is beside language controls on every route. An explicit
  choice persists under `sagheri_catalog_currency`, independently of language.
  Residence/selected country comes from a known account country or checkout
  selection, never nationality, language, or a public IP-geolocation service.
- Preferences are requested from `/catalog/preferences`; explicit choice wins.
  As of 2026-12-10, unknown residence defaults to JOD. A known residence still
  uses backend country preferences. Amounts use `priceAmountUsd`
  or `priceAmount`; a missing USD price does not get a relabeled JOD amount.
- Minute formatting retains remainders, including 126 -> 2h 6m and 276 -> 4h 36m.
- CMS supplies Home `about` and About `about_platform`. The old fabricated
  statistics, default five-star ratings, certificate claims, and lifetime-access
  marketing were removed. Testimonials require a typed true display setting.
  JSON/boolean/numeric settings are parsed by `valueType`, not string truthiness.
- Specialist images resolve at `environment.backendOrigin`, not the FE origin or
  `/api/v1`. Images use contain fitting; names/bios remain backend content.
  Semantic biography HTML retains Angular sanitization; no trust bypass was added.
- Refund route/constant/footer link are removed. Runtime normalization excludes
  its retired CMS page. Terms clause 5 is not rewritten or removed.
- Footer contact details come from public site settings; placeholder phone values
  are not rendered as a real support number.
- FAQ visibility follows BE active records. No slicing, client randomization, or
  overlay list was added. The subsequent seed-010 selection resolves the earlier
  pending owner choice; the four IDs are not independently changed in FE.

## Checkout And Account Access

- Courses and bundles use authenticated `POST /courses/{productId}/purchase` with
  explicit selected currency. No client amount, membership, or access period is
  submitted. Sign-in/registration preserves the internal checkout return URL.
- Checkout loads live catalog metadata, not saved prices. Offline submission is
  an error, never a simulated success. Generic API mock implementations, including
  the fixed 150 JOD product/purchase/payment responses, were removed.
- Terms and Privacy are loaded through CMS and rendered with links/content before
  payment. No alternate legal clauses or consent-receipt claim was introduced.
- Purchase ID/product ID, total, currency, reference, status and payment URL come
  from the server. Payment result pages re-read status from the server; visiting
  a success URL alone cannot mark a purchase paid or create an entitlement.
- Ordinary active owners cannot submit another individual purchase through the
  UI. The server-authorized designated reviewer can exercise owned-course checkout.
  Bundle overlap and frozen membership/period rules remain backend decisions.
- Account history retains expired/revoked courses and progress. `accessExpired`,
  access status, and UTC expiry gate lesson entry. Expired courses offer purchase
  again; renewal does not reset progress in FE. Null-expiry legacy grants are not
  described as the marketing policy for newly configured products.
- `/admin/users/:id` loads the protected customer course/lesson progress and expiry
  view with `PROGRESS_READ`. Normal customers cannot issue these admin reads via
  the admin service. Session dates/expiry use UTC parsing before local display.

## Consultation Requests And Staff Work

- Existing specialist CTAs open `/consultations/request/:specialistId`; the old
  `/consultations/book/:specialistId` URL remains compatible with the new form.
  Old appointment-history/admin routes and backend data are untouched.
- Required name/problem, contact-method-specific email or international E.164
  WhatsApp, optional country/time, and documented length limits are implemented.
  Unused contact fields are omitted. There is no slot/type/payment step.
- Pending submissions disable controls and reject duplicate clicks. Failures
  restore controls; success displays the returned Arabic/English confirmation.
- `/admin/consultation-requests` uses `BOOKINGS_MANAGE` and the admin API.
  `/consultant/consultation-requests` uses `BOOKINGS_OWN_READ` and only the
  consultant API. Pagination/status/staff notes use the documented DTOs.
- `/user/consultation-requests` projects only id, specialistId, status, and
  createdAt. Even unexpected staff fields in a response are not rendered/stored
  in the customer view or public snapshot.
- Admin Users can create a CONSULTANT account. Specialist administration can link
  it using the existing `userId` DTO. Account selection requires `USERS_MANAGE`;
  editing/linking specialists requires `SPECIALISTS_MANAGE`.
- The BE specialist response does not expose current publication state; its update
  defaults a missing active value to true. The editor therefore requires an
  explicit publication choice rather than silently reactivating an unknown record.
- Requests require staff follow-up. No email/WhatsApp delivery or automatic SLA
  reminder was implemented or claimed. Private contact/health fields are not logged.

## Admin Publishing

- `/admin/courses` and `/admin/bundles`: permission-gated create/full-detail edit,
  immutable product type, independent prices, 1-120 access months, publication,
  order, metadata counts/durations, image/intro URLs, and bilingual agenda editor.
- Bundle checkboxes allow active individual courses only; empty membership,
  self-reference, inactive members and nesting are blocked. Aggregate totals
  reflect selected metadata, not fabricated media. Archival requires confirmation.
- Editing first fetches complete admin detail, including inactive products. Payload
  selection preserves agenda/membership and excludes lesson entities/private URLs.
- `/admin/faqs` and `/admin/reviews`: bilingual create/edit, explicit active flag,
  review rating validation, and hide/archive controls using `CMS_MANAGE`.
- `/admin/cms`: bilingual summary and structured JSON objects, section type/order,
  active status, and legacy serialized metadata. Structured input must be an
  object; summary headline/body/subtitle edits stay aligned. Legal clause arrays
  are not replaced by a new canned text.
- `/admin/settings`: typed display settings, including deliberate publication of
  testimonials. This does not certify that a submitted testimonial is authentic.
- Successful admin writes refresh public data through `AdminLaunchService`.
  The legacy admin shell was corrected to avoid shrinking editors into a narrow
  desktop column. New controls retain the existing palette and responsive RTL/LTR.

## Review Supplement And Media

- Public course intros use unchanged API `videoPreviewUrl` values in an HTML5
  player with controls, inline playback, metadata preload, and loading/error/retry.
  Cards do not load videos. Encoded Arabic URL paths and the BE codec transformation
  are preserved. Intro URL editing uses the normal admin DTO/snapshot refresh.
- `GET /review/status` is private/no-store state, refreshed on authentication/session
  changes, focus, and while signed in. Both enabled and reviewer must be true;
  no email/credential/local-storage marker grants review controls. The returned
  dedicated simulation labels and sample notices remain visible; the general
  disclosure banner was removed in the December 10 UI update above.
- `/payment/mock/:reference` is accessible only to an authenticated, server-approved
  reviewer in MOCK mode. It collects no card data and explicitly discloses zero
  real charges. SUCCESS/FAILURE/CANCEL call the review completion endpoint.
- Double submits and terminal-state changes are blocked in UI. Actual returned
  status decides navigation, not the selected button. Paid responses trigger
  fresh entitlement/payment reads; result/history pages read persisted APIs.
- Public intro samples are offered only for the documented unavailable/not-ready/
  protection-required errors and approved reviewer sample mode. Access, auth,
  expiry, network and takeover errors do not select a sample fallback.
- Samples use their own player/notice and never replace a protected lesson URL or
  automatically complete a real lesson. Logout, review disable, offline/backend
  loss, hidden tab, session replacement, or displacement clears the sample.
  Existing session polling/modal/session-management controls remain authoritative.
  While open, the sample endpoint is revalidated every 15 seconds to detect lost
  entitlement or ownership; a failed check clears the sample rather than replaying
  a cached response.
- Samples are public MP4s, not DRM-secured full lessons. Hiding controls cannot
  cryptographically revoke a copied public URL or prevent downloads/capture.
- No review credentials, status, sample responses or simulated settlement results
  are persisted in public snapshot storage or fallback assets. Mux lease renewal,
  token handling, explicit takeover and DRM transport are retained.

## Snapshot And Build Refresh

Runtime source: live `/cms/static-content-snapshot`. Successful public snapshots
are normalized and persisted under `sagheri_public_snapshot_v1`. Startup, reconnect,
and successful admin writes refresh live data. A failed live read can use that
last successful public snapshot; the existing `enableContentFallbackJson` flag
separately controls use of the generated asset. A stale indicator appears in the
catalog. Private APIs/writes never use these fallbacks.

The disk file is generated only by:

```powershell
$env:BE_BASE_URL = 'http://localhost:8080'
npm run content:fallback
```

The script fetches the RAW `.json` endpoint, supports an origin or `/api/v1` base,
requires the additive launch fields, and refuses envelope/old-schema/retired-refund
data before overwriting the file. `npm run build:release` explicitly refreshes the
snapshot before compiling production and needs a healthy migrated backend.
Docker uses the committed backup with `build:prod`, without a live snapshot fetch.
Docker public URLs are generated using TypeScript AST updates,
preserving other environment properties and deriving the backend media origin.

The December 9 local regeneration failed with HTTP 500. On December 10 the backup
was refreshed successfully from the production raw snapshot, including launch
prices and bundles and excluding the retired refund page. Asset fallback remains
disabled by the current environment flags. Never replace the backup with reference
tables or test fixtures; regenerate from BE and review the result.

A browser cannot rewrite repository files or deployed static assets after an admin
save. Between builds the runtime snapshot cache handles updates. Updating a GitHub
file/build on every save requires a separately authenticated CI/build webhook;
none was invented or configured here.

## Verification

| Command | Result |
| --- | --- |
| `npm test -- --watch=false` | 82 tests across 11 files pass |
| `node --test scripts/deployment-config.test.mjs` | 3 deployment/fallback tests pass |
| `npm run build:prod` | Pass; existing Home SCSS warning, 5.52 kB vs 4 kB |
| `node scripts/verify-client-launch-ui.mjs` | Contract-fixture browser tests pass at 390/1440px, Arabic and English |
| `node scripts/verify-streaming-ui.mjs` | Existing WAITING/takeover/session/admin-video fixtures pass |
| `node scripts/verify-intro-playback.mjs` | All three actual Cloudinary intros decode/advance in Chromium at mobile Arabic and desktop English |
| `npm run content:fallback` | Blocked: backend snapshot HTTP 500; file not overwritten |

Launch browser fixtures check independent currency/language state, bundle content,
escaped agendas, legal content, authenticated pending checkout, duplicate submit,
expired access, request validation/confirmation, receipt redaction, staff queues,
bundle create/edit/archive, FAQ visibility and cache refresh/offline behavior.
These are isolated fixtures, not successful real server transactions.

Actual intro playback used URLs extracted read-only from the backend seed, with
intercepted catalog metadata because the live snapshot is failing. Media requests
went to real Cloudinary. Each decoded at 720x1280 with increasing playback time,
rendered frames and decoded audio bytes; screenshots are under
`tmp/intro-playback-screenshots`. This is not a listening-quality test or proof of
live catalog mapping, Firefox/WebKit compatibility, DRM, or paid-lesson playback.
UI fixtures/screenshots are under `tmp/client-launch-screenshots` and
`tmp/mux-ui-screenshots`; generated artifacts contain synthetic test identities.

## Remaining Launch Gates

1. Start/deploy the updated BE against its intended database and resolve HTTP 500.
   Confirm the running OpenAPI advertises the launch and review endpoints.
2. Apply the append-only migrations/seeds, then regenerate the real backup and
   verify the live three-course/bundle prices, 79 agenda items, photos, introductions,
   final FAQ visibility and Terms clause 5. These seed assertions are not certified
   by FE fixtures. Admin edits may intentionally change later public counts.
3. Configure the managed reviewer on BE using `PAYMENT_PROVIDER=MOCK`,
   `REVIEW_ENABLED`, `REVIEW_CUSTOMER_EMAIL`, `REVIEW_CUSTOMER_PASSWORD`, and
   `REVIEW_ACCESS_DAYS`. Supply credentials privately; no real review credentials
   were available or embedded during this implementation.
4. Run real reviewer sign-in, owned checkout, success/failure/cancel in both
   currencies, foreign-reference denial, persisted expiry/progress, sample takeover,
   review disable/revocation, and consultant isolation against that running BE.
   Actual review settlement and notification delivery were not verified here.
5. Test live PostgreSQL concurrency, real Mux/DRM assets/renewals and the full browser
   matrix. Configure Mux only through BE secrets. Real paid lesson recordings still
   need uploading/configuration; no 43-recording fiction was introduced.
6. Configure a verified live payment provider before a real paid launch and disable
   review mode when review is complete. No Railway deployment or authority approval
   is claimed. Repository work has not been committed/pushed by this task.

## Main File Map

- Data/state: `core/services/public-content.service.ts`, `api.service.ts`,
  `catalog-preferences.service.ts`, `admin-launch.service.ts`,
  `consultation-requests.service.ts`, `review.service.ts`, `media-url.ts`;
  `core/models/course.model.ts`, `streaming.model.ts`, `consultation-request.model.ts`.
- Shared UI: `core/layout/catalog-controls`, `product-card`, `legal-content`,
  `intro-video`, `review-disclosure`, global layouts/account links; `app.ts`, routes,
  auth return navigation and all environment media origins.
- Public: Home/About, course list/detail, specialist cards/profile, consultation
  request form; biography sanitizer and actual Mux controller remain in use.
- Checkout/account: course checkout, mock payment, server-read payment result,
  course history/learning, profile, payment history, separate review sample.
- Staff: courses/bundles/agenda, CMS/editorial/settings, users/progress,
  specialists/consultant links, consultation request queues, shared workspace SCSS.
- Build/tests: `Dockerfile`, `package.json`, `scripts/fetch-content-fallback.mjs`,
  `generate-prod-env.mjs`, `deployment-config.test.mjs`, browser fixture verifiers,
  and targeted launch/review/sample tests plus existing Mux regression tests.
