import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';

const root = process.cwd();
test('Docker production build uses the committed snapshot without fetching the backend', async () => {
  const dockerfile = await readFile(join(root, 'Dockerfile'), 'utf8');
  assert.match(dockerfile, /COPY \. \./);
  assert.match(dockerfile, /npm run build:prod/);
  assert.doesNotMatch(dockerfile, /npm run (?:content:fallback|build:release)|node scripts\/fetch-content-fallback/);
});

const run = (script, cwd, env) =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [join(root, 'scripts', script)], {
      cwd,
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', (data) => (output += data));
    child.stderr.on('data', (data) => (output += data));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, output }));
  });

test('production URL generation preserves flags and derives the backend media origin', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'sagheri-build-test-'));
  await mkdir(join(dir, 'src/environments'), { recursive: true });
  const file = join(dir, 'src/environments/environment.prod.ts');
  await writeFile(
    file,
    `export const environment = { production:true,apiBaseUrl:'https://old.example/api/v1',backendOrigin:'https://old.example',paymentReturnBaseUrl:'https://old.example',enableMockApi:false,enableContentFallbackJson:false,defaultLanguage:'ar',customProperty:42 };`,
  );
  const result = await run('generate-prod-env.mjs', dir, {
    API_BASE_URL: 'https://backend.example/api/v1',
    PAYMENT_RETURN_BASE_URL: 'https://frontend.example',
  });
  assert.equal(result.code, 0, result.output);
  const source = await readFile(file, 'utf8');
  assert.match(source, /https:\/\/backend.example\/api\/v1/);
  assert.match(source, /backendOrigin:\s*"https:\/\/backend.example"/);
  assert.match(source, /enableMockApi:\s*false/);
  assert.match(source, /customProperty:\s*42/);
});

test('production URL generation rejects localhost and does not touch the environment', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'sagheri-build-reject-'));
  await mkdir(join(dir, 'src/environments'), { recursive: true });
  const file = join(dir, 'src/environments/environment.prod.ts');
  await writeFile(file, 'unchanged');
  const result = await run('generate-prod-env.mjs', dir, {
    API_BASE_URL: 'http://localhost:8080/api/v1',
    PAYMENT_RETURN_BASE_URL: 'https://frontend.example',
  });
  assert.notEqual(result.code, 0);
  assert.equal(await readFile(file, 'utf8'), 'unchanged');
});

test('raw snapshot refresh accepts migrated content and refuses stale/enveloped data without overwriting backup', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'sagheri-fallback-test-'));
  const course = {
    id: 'course-id', slug: 'course', bundle: false,
    priceAmountUsd: 100, accessMonths: 6, agenda: [],
  };
  const bundle = {
    id: 'bundle-id', slug: 'bundle', bundle: true,
    priceAmountUsd: 380, accessMonths: 24, includedCourseIds: [course.id], agenda: null,
  };
  const valid = { schemaVersion: 1, courses: [course], bundles: [bundle], cmsPages: [] };
  let payload = valid;
  let requested = '';
  const server = createServer((request, response) => {
    requested = request.url;
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify(payload));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const env = { BE_BASE_URL: `http://127.0.0.1:${server.address().port}/api/v1` };
    const first = await run('fetch-content-fallback.mjs', dir, env);
    assert.equal(first.code, 0, first.output);
    assert.equal(requested, '/api/v1/cms/static-content-snapshot.json');
    const file = join(dir, 'src/assets/content-fallback.json');
    const original = await readFile(file, 'utf8');
    assert.equal(JSON.parse(original).bundles[0].agenda, null);
    for (const [name, changes] of [
      ['missing USD price', { courses: [{ ...course, priceAmountUsd: undefined }] }],
      ['invalid course agenda', { courses: [{ ...course, agenda: null }] }],
      ['invalid bundle agenda', { bundles: [{ ...bundle, agenda: 'not an array' }] }],
    ]) {
      payload = { ...valid, ...changes };
      const result = await run('fetch-content-fallback.mjs', dir, env);
      assert.notEqual(result.code, 0, name);
      assert.equal(await readFile(file, 'utf8'), original, name);
    }
    payload = valid;
    payload = { success: true, data: payload };
    const wrapped = await run('fetch-content-fallback.mjs', dir, env);
    assert.notEqual(wrapped.code, 0);
    assert.equal(await readFile(file, 'utf8'), original);
    payload = { schemaVersion: 1, courses: [], cmsPages: [] };
    const old = await run('fetch-content-fallback.mjs', dir, env);
    assert.notEqual(old.code, 0);
    assert.equal(await readFile(file, 'utf8'), original);
    payload = { ...valid, bundles: [{ ...bundle, agenda: undefined }] };
    const optionalAgenda = await run('fetch-content-fallback.mjs', dir, env);
    assert.equal(optionalAgenda.code, 0, optionalAgenda.output);
    assert.equal('agenda' in JSON.parse(await readFile(file, 'utf8')).bundles[0], false);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
