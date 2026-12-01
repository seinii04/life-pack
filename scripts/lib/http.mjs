// HTTP helper for the data pipeline:
//  - on-disk response cache (re-runs never hit the network for the same URL)
//  - per-host rate limiting (iNaturalist asks for <= ~1 req/s)
//  - retries with exponential backoff, honouring Retry-After on 429/503
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const UA = 'LifePackDataCollector/1.0 (open-source educational card game; non-commercial)';
const CACHE_DIR = path.resolve(process.env.LIFEPACK_CACHE ?? 'data-cache/http');

/** minimum milliseconds between requests per host */
const HOST_INTERVAL = {
  'api.inaturalist.org': 1100,
  'query.wikidata.org': 1500,
  'ja.wikipedia.org': 4000,
  'en.wikipedia.org': 4000,
};
const lastCall = new Map();
const hostQueues = new Map();

function cachePath(url, body) {
  const h = createHash('sha1').update(url + (body ?? '')).digest('hex');
  const host = new URL(url).host;
  return path.join(CACHE_DIR, host, h.slice(0, 2), `${h}.json`);
}

async function throttle(host) {
  // serialize per host so the interval is respected even with concurrent callers
  const prev = hostQueues.get(host) ?? Promise.resolve();
  let release;
  const next = new Promise((r) => (release = r));
  hostQueues.set(host, prev.then(() => next));
  await prev;
  const wait = (lastCall.get(host) ?? 0) + (HOST_INTERVAL[host] ?? 500) - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall.set(host, Date.now());
  release();
}

export const stats = { network: 0, cached: 0, retries: 0, failed: 0 };

/**
 * Fetch JSON with cache + retry. Returns null when the resource permanently fails
 * (4xx other than 429) so the caller can record the gap instead of inventing data.
 */
export async function getJson(url, { method = 'GET', body, headers = {}, maxRetries = 6, cache = true } = {}) {
  const file = cachePath(url, body);
  if (cache && existsSync(file)) {
    stats.cached++;
    return JSON.parse(await readFile(file, 'utf8'));
  }
  const host = new URL(url).host;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    await throttle(host);
    let res;
    try {
      stats.network++;
      res = await fetch(url, {
        method,
        body,
        headers: { 'User-Agent': UA, Accept: 'application/json', ...headers },
        signal: AbortSignal.timeout(60_000),
      });
    } catch (e) {
      stats.retries++;
      const delay = Math.min(60_000, 2000 * 2 ** attempt);
      console.warn(`  ! network error (${e.message}) ${url.slice(0, 120)} — retry in ${delay}ms`);
      await new Promise((r) => setTimeout(r, delay));
      continue;
    }
    if (res.ok) {
      const json = await res.json();
      if (cache) {
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(file, JSON.stringify(json));
      }
      return json;
    }
    if (res.status === 429 || res.status >= 500) {
      stats.retries++;
      const ra = Number(res.headers.get('retry-after'));
      const delay = ra > 0 ? ra * 1000 : Math.min(120_000, 3000 * 2 ** attempt);
      console.warn(`  ! HTTP ${res.status} ${url.slice(0, 120)} — retry in ${delay}ms`);
      await new Promise((r) => setTimeout(r, delay));
      continue;
    }
    stats.failed++;
    console.warn(`  ✗ HTTP ${res.status} ${url.slice(0, 160)}`);
    return null;
  }
  stats.failed++;
  console.warn(`  ✗ gave up ${url.slice(0, 160)}`);
  return null;
}

export function qs(params) {
  return Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `${k}=${encodeURIComponent(Array.isArray(v) ? v.join(',') : v)}`)
    .join('&');
}

export function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

/** run async fn over items with bounded concurrency */
export async function pool(items, concurrency, fn) {
  const results = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (i < items.length) {
        const idx = i++;
        results[idx] = await fn(items[idx], idx);
      }
    }),
  );
  return results;
}
