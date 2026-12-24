import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const directorySource = readFileSync(
  resolve(process.cwd(), 'src/data/directory.ts'),
  'utf8'
);

const urls = Array.from(
  new Set(Array.from(directorySource.matchAll(/url:\s*'(https?:\/\/[^']+)'/g), (m) => m[1]))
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

async function run() {
  console.log(`Checking ${urls.length} directory URLs (concurrency=${CONCURRENCY}, timeout=${TIMEOUT_MS}ms)...`);
  const results = [];
  for (let i = 0; i < urls.length; i += CONCURRENCY) {
    const batch = urls.slice(i, i + CONCURRENCY);
    const settled = await Promise.all(batch.map(checkOne));
    for (const item of settled) {
      results.push(item);
      const mark = item.ok ? 'OK' : 'WARN';
      console.log(`[${mark}] ${item.status} ${item.url}`);
    }
  }
  const failed = results.filter((r) => !r.ok);
  console.log(`\nSummary: ${results.length - failed.length} OK, ${failed.length} WARN/FAIL out of ${results.length}`);
  if (failed.length > 0) process.exitCode = 1;
}

run();
