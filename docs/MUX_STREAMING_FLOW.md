# Sagheri Mux Frontend Flow

Implementation and verification date: 2026-11-04 (Asia/Amman).

Current update (2026-12-09): See `CLIENT_LAUNCH_FE_RESULTS.md`. New purchases now
have backend-configured finite access and `expiresAt/accessExpired`; the lifetime
rule below is historical and only null-expiry legacy grants remain unlimited.
Current launch/review migrations are append-only and require no database reset.
The older baseline/rebuild note below must not be applied to these new migrations.
An explicitly disclosed, server-approved public review sample is separate from
protected Mux lessons and is never treated as their URL or completion source.

## Status And Boundaries

Implemented in the FE only. No backend files, credentials, Mux account settings,
or database contents were changed for this implementation.

Contracts were checked against `sagheri-BE/MUX_FRONTEND_HANDOFF.md`,
`sagheri-BE/MUX_OPERATIONS.md`, backend controllers/DTOs, and the running local
OpenAPI. The running backend at `http://localhost:8080` currently advertises no
session/playback/lesson-video endpoints in `/v3/api-docs`; it needs the updated
backend revision before live end-to-end verification. The source and the running
process are not currently the same contract.

The BE handoff reports 42 passing tests. Those BE tests were not rerun here.
Existing databases need a reviewed migration or deliberately approved rebuild for
the rewritten BE baseline. Back up content first. Do not delete a database,
clear Liquibase checksums, or start the new baseline against existing data blindly.

Mux remains disabled until BE credentials, signing keys, DRM, upload origin,
domain restrictions, and webhooks are configured. This FE does not supply secrets
or work around `VIDEO_UNAVAILABLE` / `VIDEO_PROTECTION_REQUIRED`.

## Routes And Entry Points

| Route | Purpose |
| --- | --- |
| `/user/my-courses` | Backend-owned courses, including completed lifetime access |
| `/user/courses/:courseId` | Continue the first incomplete lesson, or the first lesson |
| `/user/courses/:courseId/lessons/:lessonId` | Open a selected purchased lesson |
| `/user/sessions` | Review/revoke login sessions |
| `/courses/:courseId/lessons/:lessonId/preview` | Explicitly public preview only |
| `/admin/lesson-videos` | Admin upload and processing status; requires `LESSONS_MANAGE` |

The global account menu includes My courses and Sessions. Administrators with
`LESSONS_MANAGE` also see Lesson videos. Existing checkout requires sign-in.
The FE never posts a payment `PAID` mutation or grants an entitlement itself.
Real payment-provider confirmation is a separate pending backend integration.

## Customer Walkthrough

1. Sign in and open My courses from the profile menu.
2. Courses come from `GET /user/courses`, not the content snapshot. Both ACTIVE
   and COMPLETED entitlements remain available. Course completion does not
   introduce an access expiry.
3. Open a course. Its entitlement/progress comes from `GET /user/courses/{id}`;
   lesson titles come from `GET /courses/{id}/lessons`, including when the course
   is not in the public snapshot. A metadata failure does not manufacture access.
4. Select a lesson and press Play lesson. Each acquisition generates a new
   memory-only `crypto.randomUUID()` and sends `{ clientId, takeover: false }`.
5. WAITING displays a countdown to the backend's `availableAt`. No Mux player is
   mounted. Heartbeats continue on that same lease with `renew=true`.
6. The countdown reaching zero does not authorize playback. Only an ACTIVE
   response with valid tokens and lease can mount the player.
7. A normal active lease heartbeats approximately every 10 seconds and renews
   tokens approximately every 30 seconds, using the response intervals. There
   is one lifecycle timer and at most one heartbeat in flight per player.
8. Ordinary heartbeat null token fields preserve the existing full token set.
   Renewal replaces playback, thumbnail, storyboard, and optional DRM tokens
   together. The selected implementation rebuilds the player, seeks after
   metadata, and restores playing/paused state only while still authorized.
9. Progress updates are throttled to 15 seconds and flushed on pause/lesson
   change/teardown. Writes are serialized with pending updates coalesced. Resume
   uses backend `lastPositionSeconds`. Seeking alone does not add watched time;
   token expiry does not mark a lesson complete.
10. Navigation/unmount/logout pauses and removes the player, clears source/tokens,
    stops timers and requests, and attempts authenticated keepalive lease release.
    Page exit also attempts a keepalive progress save. Exit delivery is best-effort;
    server expiry and the last successful progress save remain authoritative.

The player is lazy-loaded from the official `@mux/mux-player` package. Renewal
reconstruction can cause a playback interruption. Seamless playback and DRM
license behavior must be tested with real assets, not inferred from unit tests.

## Takeover And Recovery

Most recent login owns streaming account-wide. Refresh preserves the same login
session and does not perform takeover. A new tab/player can replace the lease
even when sharing the same login session.

On `STREAMING_TAKEN_OVER`, the old player is destroyed before presenting the
localized dialog. Closing the dialog does not restart playback. The dialog uses
the exact Arabic/English title/body supplied in the backend handoff and offers:

- Review sessions: opens `/user/sessions`.
- Continue watching here: shown when a lesson player is mounted; explicitly
  acquires a new client ID with `takeover: true`.
- Close: dismisses the dialog while playback stays stopped.

Switching can wait approximately 90 seconds for previously issued Mux tokens to
expire. The same drain window can occur on lesson/tab changes and release followed
by reacquisition. The FE never repeatedly steals ownership automatically.

On lost backend contact, failed heartbeat, network timeout, token/lease expiry,
or session revocation, the player stops. Hidden tabs suspend media and heartbeat
activity. Becoming visible/pageshow checks authorization before restoring playback;
an expired lease requires explicit retry. Network ERROR does not silently retry
when connectivity returns. If the backend says WAITING again, it remains unplayable.

## Login Sessions

`SessionMonitorService` polls `GET /user/sessions` every 15 seconds on authenticated
`/user` routes while visible, and on focus/visibility regain. A takeover dialog is
shown on the ownership transition, not on every response. Initial non-owner state
is also surfaced. Polling failure stops a mounted paid player.

The sessions screen displays current/streaming-owner badges, IP, plain-text device
description, approximate country only from `TRUSTED_PROXY_COUNTRY`, login time,
and last activity. Unknown country stays Location unavailable. No city lookup or
external IP geolocation is used. Server LocalDateTime values are interpreted as
UTC before display in the browser timezone.

1. Sign out an individual session using its row action and confirm.
2. Sign out other sessions with the page action and confirm. Refresh the list;
   becoming owner does not bypass token drain or automatically start a player.
3. Signing out the current session clears credentials, stops playback, and opens
   sign-in. `SESSION_NOT_FOUND` refreshes the list instead of fabricating a row.

Authentication stores the returned `sessionId` alongside access/refresh credentials
using the project's existing browser storage approach. Same-origin storage events
stop displaced/logged-out players across tabs. Refresh is single-flight per tab;
Web Locks serialize it across same-origin tabs in supporting browsers. Without
Web Locks, separate tabs can still race refresh and may require signing in again.
An old response must not overwrite credentials or clear a newer login session.

Streaming/session calls fail closed on auth failure without refreshing playback
through the error. General authenticated requests can refresh once. Structured
403 errors stay on their screen instead of globally navigating away. Logout
clears local state immediately and best-effort revokes the captured server login.
Offline logout cannot guarantee immediate server revocation.

## Free Previews

Public lesson rows expose a preview link only when backend metadata marks the
lesson `preview`. The player obtains short-lived tokens from
`GET /courses/{courseId}/lessons/{lessonId}/preview`. It does not create a paid
lease or write customer progress. Preview renewals use the token-renew interval,
not paid-lease heartbeat frequency. Backend preview gating is authoritative even
if somebody manually enters the route.

There is no direct/static paid video URL fallback. Upload a separate preview
lesson for a trailer; do not mark the entire paid lesson as preview.

## Admin Walkthrough

1. Sign in as an administrator with `LESSONS_MANAGE`, then open Lesson videos.
2. Select an existing course and lesson. Administrators with `COURSES_MANAGE`
   load all courses from `GET /admin/courses`, including unpublished courses.
   With only `LESSONS_MANAGE`, the selector uses the public active course list
   because the BE protects the full course list with a separate permission.
3. Inspect the existing video state and DRM badge. Status polling uses
   `GET /admin/lessons/{lessonId}/video` every five seconds while visible.
4. Choose Upload video. Existing associations require explicit replacement
   confirmation warning that the old version becomes unavailable while the new
   video processes.
5. A single `POST /admin/lessons/{lessonId}/video/upload` creates the temporary
   upload URL. Creation is never automatically retried. The official
   `@mux/mux-uploader` uploads directly; no Sagheri Authorization header goes to
   its upload host. The URL stays in memory and is checked for HTTPS and expiry.
6. Select a file. Localized controls expose progress, pause/resume, cancellation,
   and an explicit retry by selecting a file again after failure. Route/session
   changes cancel the mounted upload. Completed transfer is not READY.
7. Wait for Mux processing/webhook confirmation. Use Reconcile video status
   (`POST /admin/lessons/{lessonId}/video/reconcile`) if a webhook was missed.
   Repeated reconcile clicks are disabled while a request is in flight.
8. Handle NOT_UPLOADED, UPLOADING, PREPARING, READY, ERRORED, DELETED, and BLOCKED.
   BLOCKED requires reviewing provider security; it never reveals a public URL.

The screen manages video associations for existing lessons. It does not implement
the separate course/lesson authoring CRUD screens or change backend permissions.

## Error States

| Backend code | Frontend behavior |
| --- | --- |
| SESSION_REVOKED / protected 401 | Stop, clear affected credentials, sign in |
| STREAMING_TAKEN_OVER | Destroy player; explicit-choice dialog |
| PLAYBACK_LEASE_EXPIRED | Stop; explicit retry, possibly WAITING |
| COURSE_ACCESS_DENIED | Access message; no fabricated entitlement |
| ACCESS_DENIED | Permission/action error; no global 403 redirect |
| VIDEO_NOT_READY | Processing message |
| VIDEO_UNAVAILABLE | Unavailable state; keep Mux disabled when unconfigured |
| VIDEO_PROTECTION_REQUIRED | Protection configuration required; no workaround |
| VIDEO_PROVIDER_ERROR | Stopped/retryable provider error |
| SESSION_NOT_FOUND | Refresh session list |

## Security And Design

- Private requests bypass content/mock APIs and use `cache: 'no-store'`. No
  playback/upload token is written to CMS, fallback assets, analytics, or logs.
- Bearer/language headers are attached only to the configured API origin/path,
  never to upload hosts or static assets. Keepalive uses headers, not token URLs.
- Mux tracking/cookies are disabled; no name, email, or health data is sent as
  player analytics metadata. No application service worker caches media.
- No download/offline features are enabled. Cast, AirPlay, and PiP controls are
  hidden/blocked; detected native remote/PiP transitions suspend the player.
  Browser-specific behavior remains part of the live acceptance matrix.
- Preserves the existing palette, Arabic-first language state, RTL/LTR, global
  navigation, and responsive spacing. New framed controls use 6-8px radii.
- Takeover uses a CDK focus trap, localized accessible names, Escape/close,
  scrollable small-screen dialog, and status announcements.
- These measures do not guarantee prevention of copying, screen capture, modified
  clients, or reuse of an already issued bearer token. DRM/domain restrictions
  strengthen protection; provider-side license/device concurrency is a separate
  requirement if strict malicious-client concurrency prevention is needed.

## Automated Verification

```powershell
npm test -- --watch=false
npm run build
node scripts/verify-streaming-ui.mjs
```

Verified: 49 tests pass across eight files; production build passes. Existing
Home (5.52 kB) and Consultation Booking (5.79 kB) component SCSS warnings remain.
Mux Player/uploader are lazy chunks; the player adds about 1.16 MB raw / 267 kB
estimated transfer when first used, not to the initial application payload.

The browser verifier requires Node with global WebSocket support, Chrome at
`C:/Program Files/Google/Chrome/Application/chrome.exe`, and the FE running on
`http://localhost:4200`. Start it with `npm start` if no server is running.
It intercepts API calls using isolated fixture accounts; it does not mutate the
real backend or upload media. It verifies both 390px Arabic/RTL and 1440px
English/LTR views, checks horizontal overflow, and captures local screenshots in
`tmp/mux-ui-screenshots` (generated, not checked-in business content).

Verified browser steps: completed entitlement in My courses; open lesson;
WAITING without a mounted player; heartbeat takeover dialog; closing keeps media
absent; explicit continue sends a new UUID/takeover flag; account menu opens
Sessions; untrusted device text is not HTML; sign out others/current; admin READY,
replacement confirmation, disabled-provider error, and BLOCKED state. This is
contract-fixture coverage, not proof of actual encrypted playback.

Unit coverage includes WAITING authorization, single timer/request, null-token
heartbeats, renewal interval, teardown callbacks, expiry during pending requests,
hidden-tab reauthorization, stale responses, preview isolation/renewal, serialized
progress, scoped auth headers, refresh rotation, cross-tab events, revoked login,
preserved error codes, stale 401 protection, and UTC parsing.

## Required Live Acceptance Before Launch

All steps below remain unverified with real Mux media and the updated running BE:

1. Back up data; have the BE owner review/apply the migration plan and start the
   updated backend. Confirm `/v3/api-docs` lists session/playback/upload endpoints.
2. Configure real Mux credentials/DRM/domain restriction/upload origin/webhook
   using `MUX_OPERATIONS.md`; only then enable Mux. Never put these values in FE.
3. Upload a real video as admin; verify direct transfer and READY after processing,
   replacement behavior, failed upload recovery, and reconcile/webhook idempotency.
4. Use a designated customer with an actual ACTIVE or COMPLETED entitlement. Watch,
   seek, pause, navigate lessons, and confirm saved progress/resume after sign-in.
5. Watch beyond two token lifetimes. Check full token replacement, reconstruction,
   seek/paused-state restore, DRM license behavior, and any visible interruption.
6. Sign into another browser/profile. The old player should stop on its next
   heartbeat (normally about 10 seconds when reachable); the new player must
   WAIT until authorized after drain. Test both same-course and different-course.
7. Explicitly resume in the old login. Verify no automatic takeover loop. Revoke
   the other login; verify its access/refresh fail and player stops.
8. Open two tabs in one login; verify distinct client IDs and lease replacement.
   Exercise simultaneous refresh, logout propagation, current-session revocation,
   and sign out all other sessions.
9. Simulate offline, timeout, hidden/suspended tabs, page restore, expired lease,
   revoked entitlement, and expired tokens. Confirm teardown and authorized retry.
10. Inspect real public CMS/snapshots for absence of paid playback IDs/URLs/tokens.
    Confirm temporary upload URLs and bearer tokens are absent from logs/assets.
11. Check Chrome, Edge, Firefox, Safari, iOS Safari, and Android Chrome with signed
    and DRM assets. Exercise fullscreen/native PiP/cast paths and note unsupported
    devices. Never fall back to an unprotected URL.
12. BE owner must validate PostgreSQL concurrency and multi-instance lease/session
    locking. FE mocks and provider-mocked backend tests do not certify that.

## Implementation Map

- `core/models/streaming.model.ts`: private DTOs and UTC date handling.
- `core/services/streaming-api.service.ts`: typed transport and keepalive calls.
- `core/services/playback-controller.ts`: per-player lease lifecycle.
- `core/services/progress-writer.ts`: ordered/coalesced progress persistence.
- `core/services/session-monitor.service.ts`: account ownership monitoring.
- `core/auth/token-session.service.ts`: serialized refresh and logout revocation.
- `core/layout/takeover-dialog`: bilingual global takeover modal.
- `features/user/lesson-player`, `learning`, `my-courses`, `sessions`: customer UX.
- `features/public/courses/lesson-preview`: public preview entry point.
- `features/admin/lesson-videos`: direct upload and status UX.
- `scripts/verify-streaming-ui.mjs`: isolated browser acceptance fixtures.

## Provider References

- [Mux Player integration](https://www.mux.com/docs/guides/player-integrate-in-your-webapp)
- [Direct uploads](https://www.mux.com/docs/guides/upload-files-directly)
- [Secure video playback](https://www.mux.com/docs/guides/secure-video-playback)
- [DRM](https://www.mux.com/docs/guides/protect-videos-with-drm)
