import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const baseUrl =
  process.env.BE_BASE_URL ??
  process.env.SAGHERI_BE_BASE_URL ??
  process.env.API_BASE_URL ??
  'http://localhost:8080';
const base = new URL(baseUrl);
const apiPath = base.pathname.replace(/\/$/, '').endsWith('/api/v1')
  ? base.pathname.replace(/\/$/, '')
  : `${base.pathname.replace(/\/$/, '')}/api/v1`;
const snapshotUrl = new URL(apiPath + '/cms/static-content-snapshot.json', base.origin).href;
const outputPath = resolve('src/assets/content-fallback.json');

const response = await fetch(snapshotUrl, {
  headers: { Accept: 'application/json', 'Accept-Language': 'ar' },
  signal: AbortSignal.timeout(20000),
  cache: 'no-store',
});

if (!response.ok) {
  throw new Error(`Failed to fetch content snapshot: ${response.status} ${response.statusText}`);
}

const snapshot = await response.json();
if (
  snapshot.success !== undefined ||
  snapshot.schemaVersion !== 1 ||
  !Array.isArray(snapshot.courses) ||
  !Array.isArray(snapshot.bundles) ||
  !Array.isArray(snapshot.cmsPages)
) {
  throw new Error(
    'Expected a raw migrated launch snapshot with courses, bundles, and CMS pages. Existing fallback was not overwritten.',
  );
}
for (const product of [...snapshot.courses, ...snapshot.bundles]) {
  if (
    !product.id ||
    typeof product.priceAmountUsd !== 'number' ||
    !Number.isInteger(product.accessMonths) ||
    !(Array.isArray(product.agenda) || (product.bundle === true && product.agenda == null))
  )
    throw new Error(
      `Invalid launch product fields for ${product.slug ?? product.id ?? 'unknown product'}. ` +
        'Expected an ID, numeric USD price, integer accessMonths, and an agenda array ' +
        '(optional for bundles). Existing fallback was not overwritten.',
    );
}
if (snapshot.cmsPages.some((page) => page.pageKey === 'refund-policy'))
  throw new Error(
    'Standalone refund page remains in backend snapshot; review migration before regenerating fallback.',
  );
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');

console.log(`Wrote ${outputPath} from ${snapshotUrl}`);
