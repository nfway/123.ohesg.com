import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const cwd = process.cwd();
const directorySource = readFileSync(resolve(cwd, 'src/data/directory.ts'), 'utf8');

const externalUrls = Array.from(
  new Set(Array.from(directorySource.matchAll(/url:\s*'(https?:\/\/[^']+)'/g), (m) => m[1]))
);
const internalPaths = Array.from(
  new Set(Array.from(directorySource.matchAll(/url:\s*'(\/123\/[^']*)'/g), (m) => m[1]))
);

const CONCURRENCY = 6;
const TIMEOUT_MS = 8000;

async function checkOne(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    let res = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': 'ohESG-123-LinkCheck/1.0 (+https://ohesg.com/123/)' },
    });
    if (res.status === 405 || res.status === 403 || res.status === 400) {
      res = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'User-Agent': 'ohESG-123-LinkCheck/1.0 (+https://ohesg.com/123/)' },
      });
    }
    return { url, status: res.status, ok: res.status >= 200 && res.status < 400 };
  } catch (err) {
    return { url, status: err?.name === 'AbortError' ? 'TIMEOUT' : 'ERROR', ok: false, err: String(err?.message || err) };
  } finally {
    clearTimeout(timer);
  }
}

function checkInternalPath(routePath) {
  const rel = routePath.replace(/^\/123\/?/, '');
  const candidates = [
    join(cwd, 'dist', rel, 'index.html'),
    join(cwd, 'dist', rel),
    join(cwd, 'public', rel, 'index.html'),
    join(cwd, 'public', rel),
  ];
  const hit = candidates.find((p) => existsSync(p));
  return { url: routePath, ok: Boolean(hit), status: hit ? 'LOCAL_OK' : 'MISSING' };
}

async function run() {
  console.log(`Checking ${internalPaths.length} internal paths and ${externalUrls.length} external URLs (concurrency=${CONCURRENCY}, timeout=${TIMEOUT_MS}ms)...`);

  const internalResults = internalPaths.map(checkInternalPath);
  for (const item of internalResults) {
    console.log(`[${item.ok ? 'OK' : 'FAIL'}] ${item.status} ${item.url}`);
  }

  const results = [];
  for (let i = 0; i < externalUrls.length; i += CONCURRENCY) {
    const batch = externalUrls.slice(i, i + CONCURRENCY);
    const settled = await Promise.all(batch.map(checkOne));
    for (const item of settled) {
      results.push(item);
      console.log(`[${item.ok ? 'OK' : 'WARN'}] ${item.status} ${item.url}`);
    }
  }

  const failedInternal = internalResults.filter((r) => !r.ok);
  const failedExternal = results.filter((r) => !r.ok);
  console.log(`\nInternal: ${internalResults.length - failedInternal.length} OK, ${failedInternal.length} MISSING out of ${internalResults.length}`);
  console.log(`External: ${results.length - failedExternal.length} OK, ${failedExternal.length} WARN/FAIL out of ${results.length}`);
  if (failedInternal.length > 0 || failedExternal.length > 0) process.exitCode = 1;
}

run();
