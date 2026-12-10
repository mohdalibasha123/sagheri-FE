# Railway Agent Prompt: Deploy Sagheri FE, BE, and PostgreSQL

Implement and verify the Railway deployment configuration for Sagheri. Work on
both repositories where deployment changes are required. Complete configuration,
deployment, and smoke tests using the connected Railway workspace. If repository
or Railway access is unavailable, finish the repository changes you can make and
report the exact remaining action; do not claim a deployment succeeded.

The owner has already connected the project to Railway through GitHub. Reuse the
existing Railway project, GitHub integration, service bindings, and deployment
branches. Inspect what is already configured before making changes. Do not create
a duplicate project or reconnect repositories unnecessarily. Confirm whether both
FE and BE repositories are linked; configure only missing services or bindings.

## Project Context

- Frontend repository: `sagheri-FE`, local path
  `C:\Users\mohd0\Documents\GitHub\sagheri-FE`.
- Backend repository: `sagheri-BE`, local path
  `C:\Users\mohd0\Documents\GitHub\sagheri-BE`.
- These are separate repositories, not a monorepo. Discover their connected
  GitHub repositories and branches rather than guessing remote URLs.
- FE: Angular 21.2, standalone components, Arabic/RTL and English/LTR, npm lockfile,
  production build `npm run build:prod`, output `dist/sagheri-fe/browser`.
- BE: Spring Boot 3.3.7, JDK 17, Maven, PostgreSQL, Liquibase, `/api/v1` APIs,
  production profile `prod`, packaged executable JAR.
- Preserve current UI, language behavior, business logic, and existing user work.
  Do not reset repositories, recreate existing databases, or overwrite applied
  Liquibase changesets.
- Inspect the current code and current Railway documentation before implementing.
  The facts below describe the repository state when this prompt was prepared.

## Target Architecture

Configure the existing Railway project/environment to contain the following
services. Reuse existing services and their names; create only missing ones:

1. `Postgres`: PostgreSQL with persistent storage and a private connection.
2. `sagheri-be`: build from the BE repository's Dockerfile; expose an HTTPS API domain.
3. `sagheri-fe`: build from the FE repository's Dockerfile; expose an HTTPS website domain.

Browser -> FE public HTTPS domain.
Browser -> BE public HTTPS domain `/api/v1`.
BE -> PostgreSQL over Railway private networking.

Use direct browser-to-BE HTTPS requests for this deployment, with an exact CORS
allowlist for the deployed FE origin. Railway internal DNS is for service-to-service
traffic and must never be included in a browser API URL. Do not use localhost,
the Angular development server, or `proxy.conf.json` as production infrastructure.
Assign FE and BE public domains before resolving domain-dependent variables/builds.
Default to Railway-generated domains unless custom domains are already configured.

## Required FE Changes

1. Update the Docker build stage to a supported Node release. The current Dockerfile
   uses Node 20; Angular CLI requires `^20.19.0 || ^22.12.0 || >=24.0.0`.
   A validated Node 24 build image is appropriate. Keep `npm ci` and the lockfile.
2. Build the production profile, not local/dev. Serve only the built browser output
   from Nginx. Do not run `npm start`/`ng serve` on Railway.
3. Implement deployment-specific public configuration. The existing
   `environment.prod.ts` hardcodes `https://api.sagheri.com/api/v1` and
   `https://sagheri.com`; these must resolve to the actual deployed domains.
4. For the recommended build-time implementation, declare Docker build arguments
   `API_BASE_URL` and `PAYMENT_RETURN_BASE_URL` in the build stage, validate them,
   and generate the production environment using a small Node script and JSON
   serialization. Preserve all other production properties. Railway variables
   do not automatically replace compiled Angular environment values.
5. Fail the production build when required URLs are missing or point to localhost.
   Document that changing these public values requires a rebuild/redeploy.
6. Keep `enableMockApi: false`, `enableContentFallbackJson: false`,
   `enableDebugLogs: false`, and the existing Arabic/RTL default.
7. Adapt Nginx to Railway's `PORT`, listening on all public interfaces. The current
   config is fixed to port 80. Use a startup template with a safe default and
   controlled environment substitution so Nginx variables such as `$uri` survive.
8. Preserve SPA deep links using `try_files $uri $uri/ /index.html`. Missing static
   assets must return 404 rather than `index.html`.
9. Add a real FE `/health` endpoint returning HTTP 200. Serve `index.html` without
   long-lived caching; apply long-lived caching only to fingerprinted assets.
   Prevent long-lived caching of mutable configuration or fallback JSON assets.
10. Review `.dockerignore` so ignored `tmp/` browser artifacts, local credentials,
    editor folders, test outputs, and unnecessary local files are excluded.

FE service variables, assuming the service names above:

```dotenv
API_BASE_URL=https://${{sagheri-be.RAILWAY_PUBLIC_DOMAIN}}/api/v1
PAYMENT_RETURN_BASE_URL=https://${{RAILWAY_PUBLIC_DOMAIN}}
```

Use actual assigned custom domains instead when applicable. These are public
values, not secrets. Verify Docker build argument delivery on Railway.

## Required BE Changes

1. Retain the existing JDK 17 multi-stage Dockerfile and non-root runtime user.
   Check that packaging selects the executable application JAR unambiguously.
2. Use `SPRING_PROFILES_ACTIVE=prod` and Railway PostgreSQL, never H2/local DB in
   the deployed service. Keep `spring.jpa.hibernate.ddl-auto=validate`.
3. Support `server.port: ${PORT:${SERVER_PORT:8080}}`. The current config only
   supports `SERVER_PORT`. Bind to all interfaces, with IPv6 support if the BE
   is also reached over Railway private networking. Keep forwarded-header support.
4. Construct a JDBC URL using PostgreSQL reference variables. Do not supply a raw
   `postgres://...` Railway connection string as `SPRING_DATASOURCE_URL`.
5. Configure the existing `FRONTEND_ORIGIN` to the exact FE HTTPS origin, without
   a path or trailing slash. Verify CORS preflight and Authorization headers for
   GET/POST/PUT/PATCH/DELETE. Add explicit origins if multiple frontend domains are
   intentionally supported; never solve this by disabling authentication.
6. Add a public readiness endpoint such as `/health` that returns 200 only when the
   app is initialized and the database is usable, and 503 otherwise. Keep responses
   free of connection strings and exception details. Existing code has no verified
   health endpoint; implement and test it rather than assuming Actuator exists.
7. Configure readiness startup timeouts for JVM startup and Liquibase migrations.
   Keep the app running in the foreground; verify clean restarts.
8. Use conservative PostgreSQL pool settings for the selected Railway resources.
   Do not copy the current maximum 20/minimum 5 blindly into a small instance.

BE service variables, assuming the database service is named `Postgres`:

```dotenv
SPRING_PROFILES_ACTIVE=prod
SPRING_DATASOURCE_URL=jdbc:postgresql://${{Postgres.PGHOST}}:${{Postgres.PGPORT}}/${{Postgres.PGDATABASE}}
SPRING_DATASOURCE_USERNAME=${{Postgres.PGUSER}}
SPRING_DATASOURCE_PASSWORD=${{Postgres.PGPASSWORD}}
SPRING_DATASOURCE_MAX_POOL_SIZE=5
SPRING_DATASOURCE_MIN_IDLE=1
FRONTEND_ORIGIN=https://${{sagheri-fe.RAILWAY_PUBLIC_DOMAIN}}
PAYMENT_PROVIDER=MOCK
APP_LOG_LEVEL=INFO
```

Verify that the referenced PGHOST/PGPORT use private networking. Adapt namespaces
to actual service names. Keep passwords in Railway secret variables, never in FE
configuration, Docker arguments, source control, logs, or the deployment report.

`PAYMENT_PROVIDER=MOCK` is for deployment verification only. The current factory
only implements MOCK and returns an unavailable provider for other values. Clearly
report that real payments are not enabled; do not claim live checkout is ready.

## Database Migrations And Content

Run the existing Liquibase master changelog during BE startup. Do not replace it
with Hibernate schema generation, manual table creation, or frontend seed scripts.

Ensure the deployed revision includes all migrations, especially:

- `005-specialist-document-profiles.sql`:
  `sagheri:seed-007-specialist-document-profiles`.
- `006-specialist-html-biographies.sql`:
  `sagheri:seed-008-specialist-html-biographies`.

These seed Bayan Al-Qadamani / بيان القضماني and Walaa Al-Maghrabi / ولاء المغربي
under their existing IDs. The records include Arabic/English names, titles,
biographies, expertise, and qualifications. `bioAr/bioEn` contain semantic HTML.
The FE sanitizes this HTML and styles question headings with the project palette.
Preserve the one-time migration behavior so later admin edits survive redeploys.

The website must load editable content from:

```text
GET /api/v1/cms/static-content-snapshot
GET /api/v1/cms/pages/terms
GET /api/v1/cms/pages/privacy
```

The snapshot and CMS pages normally return `{ success, message, data }` envelopes.
`GET /api/v1/cms/static-content-snapshot.json` returns raw JSON.
`GET /api/v1/specialists` also exposes both specialist records.
Do not add frontend hardcoded content to conceal backend/database failures.

Provision persistent PostgreSQL storage and configure available backup/restore
options. Record the retention policy and any plan-dependent limitations. Verify
that application redeployment does not recreate the database or duplicate seeds.
Do not attach unnecessary persistent volumes to stateless FE/BE containers.

## Authentication, Media, And Deployment Boundaries

- Inspect the seeded local admin account and replace or disable its known default
  credential before treating a public deployment as production-ready. Use a secure
  backend-only bootstrap/rotation mechanism; never publish credentials in the report.
- Keep bearer auth and ADMIN/CUSTOMER/CONSULTANT authorization intact. Smoke-test
  an admin action with the secured account and confirm unauthorized requests fail.
- Inspect existing Mux integration. It defaults to disabled and requires real
  credentials/signing keys when enabled. Leave disabled if credentials are absent
  and report protected video playback as pending rather than inventing working URLs.
- If Mux is enabled, configure credentials only on BE, set its upload origin to the
  FE origin, and configure/test the public webhook URL against the actual controller.
  Never expose token secrets or signing private keys in FE. Preserve signed/protected
  playback and ensure non-preview videos are absent from public snapshot URLs.
- Audit existing relative image/media URLs. Report missing placeholder assets and
  resolve deployment path issues without fabricating photos or public lesson URLs.
- Preserve UI colors, typography, RTL/LTR, global navigation, profile names, logout,
  specialist profiles, and Terms/Privacy rendering. Deployment is not a UI redesign.

## Railway Configuration And Verification

1. Add suitable `railway.toml` or `railway.json` per repository where useful,
   selecting Dockerfile builds, healthcheck paths/timeouts, and restart policy.
   Use current Railway schema; do not invent unsupported config keys or assume
   config-as-code alone provisions the database and all service variables.
2. Ensure the intended branch/revision contains the latest migrations and FE
   changes; local uncommitted work is not automatically available to GitHub deploys.
   Preserve unrelated changes and explain any source revision not yet deployable.
3. Verify the existing GitHub repository/branch bindings and automatic deployment
   settings. Preserve working connections. Configure missing services, domains,
   secret/reference variables, database storage, and health checks through the
   available Railway tools. Adapt example reference namespaces to existing names.
4. Run BE tests and FE tests/build. Baseline before deployment work: 22 BE tests,
   23 FE tests. Existing Home and Consultation Booking SCSS budget warnings are
   known; do not hide new errors or increase budgets just to pass the build.
5. Test the deployed FE root and direct navigation/refresh on `/specialists`,
   both specialist profiles, `/terms`, `/privacy`, `/auth/login`, and `/auth/register`.
6. In an actual browser, confirm requests reach the configured BE HTTPS domain,
   CORS succeeds, content renders from API responses, both languages work, and
   specialist question headings render as styled HTML rather than literal tags.
7. Smoke-test registration/login/logout with a designated test account, then verify
   protected routes and one authenticated read. Avoid real purchases or bookings.
8. Confirm local JSON fallback is not requested. Verify database persistence and
   that Liquibase reports no unexpected pending migrations after another startup.
9. Verify all health checks, HTTPS, ports, application logs, and database connectivity.
   Railway deployment health checks are startup gates; configure separate ongoing
   monitoring if available rather than presenting them as continuous monitoring.

## Deliverables

Implement the required changes and provide:

- Modified files and a concise explanation of each deployment change.
- Railway project/environment/service names, source branches, and deployed revisions.
- Working FE URL, BE URL, and health-check URLs.
- Exact variable names/reference expressions, with all secret values redacted.
- Migration result, persistence result, test results, and browser verification evidence.
- Clear status for mock payments, video credentials, missing media, and any blocked setup.
- A checked-in deployment guide covering first deployment, domain changes, secret
  rotation, redeployment, backups, and recovery without dropping the database.

Do not mark the task complete merely because containers build. The FE, BE, and DB
must communicate successfully and the seeded website content must render.

## Mux Handoff Addendum (2026-11-04)

- Read the BE `MUX_OPERATIONS.md` and `MUX_FRONTEND_HANDOFF.md`, plus FE
  `docs/MUX_STREAMING_FLOW.md`, before enabling video on Railway. The FE now has
  purchased lessons, previews, sessions, takeover handling, and admin uploads.
- The BE consolidated the streaming schema into its pre-production baseline.
  For any existing database, back up first and obtain a reviewed migration plan
  or explicit approval for a rebuild. Do not drop a database, erase customer/CMS
  data, or clear Liquibase checksums to force startup.
- Backend source and deployed process can differ. Verify the deployed OpenAPI
  advertises `/user/sessions`, purchased playback/heartbeat/release, public
  preview, and admin lesson video endpoints before testing FE playback.
- Keep `MUX_ENABLED=false` until actual credentials, signing key, DRM configuration,
  playback restriction, upload origin, and signed webhook are configured on BE.
  Inspect `.env.example`/operations for exact names; never expose secrets to FE.
- The BE webhook is `/api/v1/webhooks/mux`. Ensure clocks are UTC/synchronized and
  browser referrer policy allows the configured Mux domain restriction to work.
- Allow direct browser requests to Mux for resumable uploads, streaming, images,
  and DRM licenses in any CSP. Do not proxy large video bytes through Railway or
  cache private tokens/media in the FE server or a service worker.
- Takeover/lesson changes may require approximately 90 seconds of token drain.
  Do not change backend token history or claim immediate switching to mask this.
- Latest FE verification: 49 tests/build pass; Arabic/mobile and English/desktop
  browser contract fixtures pass. The BE handoff reports 42 tests. Real Mux/DRM
  browser playback and PostgreSQL concurrency still require acceptance tests;
  these numbers do not certify production playback or seamless token renewal.
- The development payment-status mutation is ADMIN-only, not a verified payment
  provider callback. Do not reopen it anonymously or have FE mark orders PAID.

## Official References

- [Railway Dockerfiles](https://docs.railway.com/builds/dockerfiles)
- [Railway variables and references](https://docs.railway.com/variables)
- [Railway PostgreSQL](https://docs.railway.com/databases/postgresql)
- [Railway private networking](https://docs.railway.com/networking/private-networking)
- [Railway health checks](https://docs.railway.com/deployments/healthchecks)
- [Railway configuration as code](https://docs.railway.com/config-as-code)
