#!/usr/bin/env node
// LIFE PACK data collector.
// Usage: NODE_USE_ENV_PROXY=1 node scripts/collect.mjs [stage...]
// Stages: resolve candidates details regions wikidata wikipedia   (default: all, in order)
// Every HTTP response is cached in data-cache/http, so the pipeline is resumable and
// re-running it costs no API calls. Intermediate results go to data-cache/stage-*.json.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { getJson, qs, chunk, pool, stats } from './lib/http.mjs';
import {
  GLOBAL_SOURCES, REGION_GROUPS, REGIONAL_SOURCES, DEEP_SEA_TAXA, SET_TAXA, RARE_PICKS, PLACES,
} from './config.mjs';

const INAT = 'https://api.inaturalist.org/v1';
const STAGE_DIR = 'data-cache';
const hasJa = (s) => !!s && /[぀-ヿ一-鿿]/.test(s);
const EXCLUDE = new Set(['Homo sapiens']);

async function save(name, data) {
  await mkdir(STAGE_DIR, { recursive: true });
  await writeFile(`${STAGE_DIR}/stage-${name}.json`, JSON.stringify(data, null, 0));
  console.log(`  → saved stage-${name}.json`);
}
async function load(name) {
  const f = `${STAGE_DIR}/stage-${name}.json`;
  if (!existsSync(f)) throw new Error(`missing ${f}; run stage "${name}" first`);
  return JSON.parse(await readFile(f, 'utf8'));
}

// ---------------------------------------------------------------- resolve
async function resolveTaxon(name, rank) {
  const d = await getJson(`${INAT}/taxa?${qs({ q: name, rank, is_active: true, per_page: 30 })}`);
  const hit = d?.results?.find((t) => t.name.toLowerCase() === name.toLowerCase() && (!rank || t.rank === rank))
    ?? d?.results?.find((t) => t.name.toLowerCase() === name.toLowerCase());
  return hit ? { id: hit.id, name: hit.name, rank: hit.rank } : null;
}

async function stageResolve() {
  console.log('[resolve] scientific names → iNaturalist taxon IDs');
  const out = { groups: {}, deep: {}, sets: {}, rare: {} };
  for (const g of GLOBAL_SOURCES) out.groups[g.name] = await resolveTaxon(g.name, g.rank);
  for (const [n, r] of DEEP_SEA_TAXA) out.deep[n] = await resolveTaxon(n, r);
  for (const s of SET_TAXA) out.sets[s.name] = await resolveTaxon(s.name, s.rank);
  for (const n of RARE_PICKS) out.rare[n] = await resolveTaxon(n, 'species');
  const miss = (o) => Object.entries(o).filter(([, v]) => !v).map(([k]) => k);
  console.log('  unresolved:', { groups: miss(out.groups), deep: miss(out.deep), sets: miss(out.sets), rare: miss(out.rare) });
  await save('resolve', out);
}

// ---------------------------------------------------------------- candidates
/** Species list from /observations/species_counts (wild, verifiable observations). */
async function speciesCounts(params, maxPages = 1) {
  const all = [];
  for (let page = 1; page <= maxPages; page++) {
    const d = await getJson(`${INAT}/observations/species_counts?${qs({
      verifiable: true, captive: false, per_page: 500, locale: 'ja', page, ...params,
    })}`);
    if (!d) break;
    all.push(...d.results);
    if (d.results.length < 500) break;
  }
  return all;
}

function slim(t) {
  return {
    id: t.id, name: t.name, ja: t.preferred_common_name ?? null, en: t.english_common_name ?? null,
    obs: t.observations_count, iconic: t.iconic_taxon_name, ancestry: t.ancestry, rank: t.rank,
    extinct: !!t.extinct,
  };
}

async function stageCandidates() {
  console.log('[candidates]');
  const R = await load('resolve');
  const cand = new Map(); // id -> {taxon, sources:Set}
  const add = (t, source) => {
    if (t.rank !== 'species' || t.extinct || EXCLUDE.has(t.name)) return false;
    if (!hasJa(t.preferred_common_name)) return false;
    const c = cand.get(t.id) ?? { taxon: slim(t), sources: [] };
    if (!c.sources.includes(source)) c.sources.push(source);
    cand.set(t.id, c);
    return true;
  };
  const takeTop = (rows, n, source) => {
    let k = 0;
    for (const r of rows) { if (k >= n) break; if (add(r.taxon, source)) k++; }
    return k;
  };

  for (const g of GLOBAL_SOURCES) {
    const t = R.groups[g.name]; if (!t) continue;
    const rows = await speciesCounts({ taxon_id: t.id }, 4);
    console.log(`  global ${g.name}: ${takeTop(rows, g.quota, 'global')}/${g.quota} (scanned ${rows.length})`);
  }
  for (const src of REGIONAL_SOURCES) {
    for (const [bucket, n] of Object.entries(src.take)) {
      const ids = REGION_GROUPS[bucket].map((nm) => R.groups[nm]?.id).filter(Boolean);
      const rows = await speciesCounts({ taxon_id: ids, place_id: src.places, endemic: src.endemic ? true : undefined }, 2);
      console.log(`  ${src.key}/${bucket}: ${takeTop(rows, n, src.key)}/${n}`);
    }
  }
  const deepIds = Object.values(R.deep).filter(Boolean).map((t) => t.id);
  for (const ids of chunk(deepIds, 30)) {
    const rows = await speciesCounts({ taxon_id: ids }, 2);
    console.log(`  deep-sea chunk: ${takeTop(rows, 400, 'deep')}`);
  }
  for (const s of SET_TAXA) {
    const t = R.sets[s.name]; if (!t) continue;
    const rows = await speciesCounts({ taxon_id: t.id }, 1);
    console.log(`  set ${s.name}: ${takeTop(rows, s.top ?? 999, 'set:' + s.name)}`);
  }
  // rare picks: fetch the taxon itself (they may have few observations)
  const rareIds = Object.values(R.rare).filter(Boolean).map((t) => t.id);
  for (const ids of chunk(rareIds, 30)) {
    const d = await getJson(`${INAT}/taxa/${ids.join(',')}?locale=ja`);
    for (const t of d?.results ?? []) add(t, 'rare');
  }
  const list = [...cand.values()];
  console.log(`  total candidates with Japanese names: ${list.length}`);
  await save('candidates', list);
}

// ---------------------------------------------------------------- details
async function stageDetails() {
  console.log('[details] /v1/taxa/{ids} (ancestry, photos, wikipedia, conservation)');
  const cand = await load('candidates');
  const ids = cand.map((c) => c.taxon.id);
  const details = {};
  const chunks = chunk(ids, 30);
  let n = 0;
  for (const ch of chunks) {
    const d = await getJson(`${INAT}/taxa/${ch.join(',')}?locale=ja`);
    for (const t of d?.results ?? []) {
      details[t.id] = {
        id: t.id,
        name: t.name,
        ja: t.preferred_common_name ?? null,
        en: t.english_common_name ?? null,
        obs: t.observations_count,
        wikipedia_url: t.wikipedia_url ?? null,
        wikipedia_summary: t.wikipedia_summary ?? null,
        conservation: t.conservation_status
          ? { status: t.conservation_status.status, authority: t.conservation_status.authority, iucn: t.conservation_status.iucn, url: t.conservation_status.url ?? null, place: t.conservation_status.place?.name ?? null }
          : null,
        conservation_statuses: (t.conservation_statuses ?? [])
          .filter((s) => !s.place && /IUCN/i.test(s.authority ?? ''))
          .map((s) => ({ status: s.status, authority: s.authority, iucn: s.iucn, url: s.url ?? null })),
        ancestors: (t.ancestors ?? []).map((a) => ({ id: a.id, rank: a.rank, name: a.name, ja: a.preferred_common_name ?? null })),
        photos: (t.taxon_photos ?? []).map((tp) => tp.photo).map((p) => ({
          id: p.id, license: p.license_code, attribution: p.attribution, attribution_name: p.attribution_name ?? null,
          url: p.url, w: p.original_dimensions?.width, h: p.original_dimensions?.height,
        })),
      };
    }
    if (++n % 10 === 0) console.log(`  ${n}/${chunks.length}`);
  }
  console.log(`  details fetched: ${Object.keys(details).length}/${ids.length}`);
  await save('details', details);
}

// ---------------------------------------------------------------- regions
async function countsFor(ids, placeIds) {
  const counts = {};
  for (const ch of chunk(ids, 100)) {
    const rows = await speciesCounts({ taxon_id: ch, place_id: placeIds }, 2);
    for (const r of rows) counts[r.taxon.id] = r.count;
  }
  return counts;
}
async function stageRegions() {
  console.log('[regions] wild verifiable observation counts per region');
  const cand = await load('candidates');
  const ids = cand.map((c) => c.taxon.id);
  const regions = {};
  regions.global = await countsFor(ids, undefined);
  for (const [k, pid] of Object.entries(PLACES.continents)) {
    regions[k] = await countsFor(ids, [pid]);
    console.log(`  ${k}: ${Object.keys(regions[k]).length} species observed`);
  }
  for (const k of ['japan', 'antarctic', 'arctic', 'rainforest']) {
    regions[k] = await countsFor(ids, PLACES[k]);
    console.log(`  ${k}: ${Object.keys(regions[k]).length} species observed`);
  }
  regions.japanEndemic = {};
  for (const ch of chunk(ids, 100)) {
    const rows = await speciesCounts({ taxon_id: ch, place_id: PLACES.japan, endemic: true }, 2);
    for (const r of rows) regions.japanEndemic[r.taxon.id] = r.count;
  }
  console.log(`  japan endemic: ${Object.keys(regions.japanEndemic).length}`);
  await save('regions', regions);
}

// ---------------------------------------------------------------- wikidata
const SPARQL = 'https://query.wikidata.org/sparql';
async function sparql(q) {
  const d = await getJson(SPARQL, {
    method: 'POST',
    body: new URLSearchParams({ query: q, format: 'json' }).toString(),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/sparql-results+json' },
  });
  return d?.results?.bindings ?? null;
}
const QUANTITY_PROPS = { length: 'P2043', mass: 'P2067', lifespan: 'P2250', height: 'P2048', maxLifespan: 'P4214' };
const ITEM_PROPS = { habitat: 'P2974', diet: 'P1034' };

async function stageWikidata() {
  console.log('[wikidata] quantities, habitat, sitelinks via SPARQL (P3151 = iNaturalist taxon ID)');
  const cand = await load('candidates');
  const ids = cand.map((c) => String(c.taxon.id));
  const wd = {};
  const get = (id) => (wd[id] ??= { item: null, jawiki: null, enwiki: null, labelJa: null });
  for (const ch of chunk(ids, 250)) {
    const values = ch.map((i) => `"${i}"`).join(' ');
    const base = await sparql(`SELECT ?inat ?item ?ja ?en ?labelJa WHERE { VALUES ?inat { ${values} } ?item wdt:P3151 ?inat .
      OPTIONAL { ?ja schema:about ?item ; schema:isPartOf <https://ja.wikipedia.org/> }
      OPTIONAL { ?en schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> }
      OPTIONAL { ?item rdfs:label ?labelJa FILTER(LANG(?labelJa)="ja") } }`);
    for (const b of base ?? []) {
      const r = get(b.inat.value);
      r.item = b.item.value.split('/').pop();
      if (b.ja) r.jawiki = decodeURIComponent(b.ja.value.split('/wiki/')[1]);
      if (b.en) r.enwiki = decodeURIComponent(b.en.value.split('/wiki/')[1]);
      if (b.labelJa) r.labelJa = b.labelJa.value;
    }
    for (const [key, p] of Object.entries(QUANTITY_PROPS)) {
      // ?roleEn = "object of statement has role" (P3831), e.g. adult / newborn. Only unqualified or
      // adult values are shown in the app (birth weight etc. would be misleading as a general value).
      const rows = await sparql(`SELECT ?inat ?st ?amount ?unit ?unitJa ?unitEn ?sexJa ?roleEn WHERE { VALUES ?inat { ${values} } ?item wdt:P3151 ?inat .
        ?item p:${p} ?st . ?st psv:${p} ?v . ?v wikibase:quantityAmount ?amount ; wikibase:quantityUnit ?unit .
        OPTIONAL { ?unit rdfs:label ?unitJa FILTER(LANG(?unitJa)="ja") } OPTIONAL { ?unit rdfs:label ?unitEn FILTER(LANG(?unitEn)="en") }
        OPTIONAL { ?st pq:P21 ?sex . ?sex rdfs:label ?sexJa FILTER(LANG(?sexJa)="ja") }
        OPTIONAL { ?st pq:P3831 ?role . ?role rdfs:label ?roleEn FILTER(LANG(?roleEn)="en") } }`);
      const seenSt = new Map();
      for (const b of rows ?? []) {
        const stId = b.st.value;
        const prev = seenSt.get(stId);
        if (prev) continue;
        const r = get(b.inat.value);
        const rec = {
          amount: Number(b.amount.value), unit: b.unit.value.split('/').pop(),
          unitLabel: b.unitJa?.value ?? b.unitEn?.value ?? null, sex: b.sexJa?.value ?? null,
          role: b.roleEn?.value ?? null,
        };
        seenSt.set(stId, rec);
        (r[key] ??= []).push(rec);
      }
    }
    for (const [key, p] of Object.entries(ITEM_PROPS)) {
      const rows = await sparql(`SELECT ?inat ?valJa ?valEn WHERE { VALUES ?inat { ${values} } ?item wdt:P3151 ?inat .
        ?item wdt:${p} ?val . OPTIONAL { ?val rdfs:label ?valJa FILTER(LANG(?valJa)="ja") } OPTIONAL { ?val rdfs:label ?valEn FILTER(LANG(?valEn)="en") } }`);
      for (const b of rows ?? []) {
        const r = get(b.inat.value);
        const v = b.valJa?.value ?? b.valEn?.value;
        if (v) (r[key] ??= []).includes(v) || r[key].push(v);
      }
    }
    console.log(`  batch done (${Object.keys(wd).length} matched so far)`);
  }
  await save('wikidata', wd);
}

// ---------------------------------------------------------------- wikipedia
// Wikimedia rate-limits per-page scraping hard, so everything is fetched in batches:
//   prop=revisions wikitext, 50 titles / request (25 for the longer en articles);
//   lead + sections are converted to plain text locally
function stripWikitext(t) {
  let s = t;
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/<ref[^>]*\/>/g, '').replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '');
  // nested templates {{...}}
  let prev;
  do { prev = s; s = s.replace(/\{\{[^{}]*\}\}/g, ''); } while (s !== prev);
  s = s.replace(/\{\|[\s\S]*?\|\}/g, ''); // tables
  s = s.replace(/\[\[(?:ファイル|画像|File|Image|Category|カテゴリ):[^\[\]]*(?:\[\[[^\]]*\]\][^\[\]]*)*\]\]/gi, '');
  s = s.replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1').replace(/\[\[([^\]]*)\]\]/g, '$1');
  s = s.replace(/\[https?:[^\s\]]+ ([^\]]*)\]/g, '$1').replace(/\[https?:[^\]]*\]/g, '');
  s = s.replace(/'{2,}/g, '').replace(/<[^>]+>/g, '');
  s = s.replace(/^[*#:;]+\s*/gm, '').replace(/^\s*\|.*$/gm, '');
  return s.replace(/\n{2,}/g, '\n').trim();
}
function wikitextSections(text) {
  const parts = text.split(/\n(={2,4})\s*(.+?)\s*\1\s*\n/);
  const out = [];
  for (let i = 1; i < parts.length; i += 3) {
    const body = stripWikitext(parts[i + 2] ?? '');
    out.push({ title: parts[i + 1].replace(/\[\[|\]\]/g, ''), level: parts[i].length, body });
  }
  return out;
}
function resolveTitles(q) {
  const map = new Map();
  for (const n of q?.normalized ?? []) map.set(n.from, n.to);
  const red = new Map((q?.redirects ?? []).map((r) => [r.from, r.to]));
  return (t) => { let x = map.get(t) ?? t; x = red.get(x) ?? x; return x; };
}
async function batchWikitext(host, titles, size = 50) {
  const out = new Map();
  let n = 0;
  for (const ch of chunk(titles, size)) {
    if (++n % 5 === 0) console.log(`  ${host} wikitext batch ${n}/${Math.ceil(titles.length / size)}`);
    const d = await getJson(`https://${host}/w/api.php?${qs({
      action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: 1,
      titles: ch.join('|'), format: 'json', formatversion: 2,
    })}`);
    const res = resolveTitles(d?.query);
    const pages = new Map((d?.query?.pages ?? []).filter((p) => !p.missing).map((p) => [p.title, p]));
    for (const t of ch) {
      const page = pages.get(res(t));
      const c = page?.revisions?.[0]?.slots?.main?.content;
      if (c && !/^#(REDIRECT|転送)/i.test(c)) {
        const lead = stripWikitext(c.split(/\n==[^=]/)[0]);
        out.set(t, { title: page.title, url: `https://${host}/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`, lead, sections: wikitextSections(c), raw: c });
      }
    }
  }
  return out;
}
async function stageWikipedia() {
  console.log('[wikipedia] batched ja intros + sections, en intro fallback');
  const cand = await load('candidates');
  const details = await load('details');
  const wd = await load('wikidata');
  const jobs = cand.map((c) => {
    const id = c.taxon.id;
    const fromInat = details[id]?.wikipedia_url?.match(/ja\.wikipedia\.org\/wiki\/(.+)$/)?.[1];
    const title = wd[id]?.jawiki ?? (fromInat ? decodeURIComponent(fromInat).replace(/_/g, ' ') : null);
    return { id, title, enTitle: wd[id]?.enwiki ?? null };
  });
  const jaTitles = [...new Set(jobs.map((j) => j.title).filter(Boolean))];
  console.log(`  ja titles: ${jaTitles.length}`);
  const ja = await batchWikitext('ja.wikipedia.org', jaTitles);
  console.log(`  ja articles: ${ja.size}`);
  const enNeeded = [...new Set(jobs.filter((j) => !(j.title && ja.has(j.title)) && j.enTitle).map((j) => j.enTitle))];
  console.log(`  en titles needed (fallback): ${enNeeded.length}`);
  const en = await batchWikitext('en.wikipedia.org', enNeeded, 50);
  console.log(`  en articles: ${en.size}`);
  const wiki = {};
  for (const j of jobs) {
    const a = j.title && ja.get(j.title);
    if (a && a.lead.length > 10) {
      wiki[j.id] = { lang: 'ja', title: a.title, url: a.url, sections: [{ title: '_intro', level: 1, body: a.lead }, ...a.sections] };
      continue;
    }
    const e = j.enTitle && en.get(j.enTitle);
    if (e && e.lead.length > 10) wiki[j.id] = { lang: 'en', title: e.title, url: e.url, sections: [{ title: '_intro', level: 1, body: e.lead }] };
  }
  const nJa = Object.values(wiki).filter((w) => w.lang === 'ja').length;
  console.log(`  articles: ja=${nJa}, en-only=${Object.keys(wiki).length - nJa}, none=${jobs.length - Object.keys(wiki).length}`);
  await save('wikipedia', wiki);
}

// ---------------------------------------------------------------- wikipedia (name search)
// Species whose Wikidata item has no ja.wikipedia sitelink often still have a Japanese article
// (taxonomic splits/renames break the link). Look them up by Japanese name and by scientific
// name, and accept an article ONLY if its wikitext contains the species' scientific name.
async function stageWikipediaJa() {
  console.log('[wikipedia-ja] title lookup by Japanese / scientific name, verified by scientific name');
  const cand = await load('candidates');
  const wiki = await load('wikipedia');
  const details = await load('details');
  const missing = cand.filter((c) => wiki[c.taxon.id]?.lang !== 'ja');
  const titleFor = new Map(); // title -> [ids]
  for (const c of missing) {
    const d = details[c.taxon.id];
    for (const t of [d?.ja ?? c.taxon.ja, d?.name ?? c.taxon.name]) {
      if (!t) continue;
      const arr = titleFor.get(t) ?? [];
      arr.push(c.taxon.id);
      titleFor.set(t, arr);
    }
  }
  console.log(`  species without ja article: ${missing.length}, titles to try: ${titleFor.size}`);
  const pages = await batchWikitext('ja.wikipedia.org', [...titleFor.keys()]);
  const found = {};
  for (const [title, page] of pages) {
    for (const id of titleFor.get(title) ?? []) {
      if (found[id]) continue;
      const sci = details[id]?.name ?? '';
      // verification: the raw wikitext must contain this exact binomial
      if (!sci || !page.raw.includes(sci)) continue;
      if (page.lead.length <= 10) continue;
      found[id] = { lang: 'ja', title: page.title, url: page.url, matchedBy: 'name-search', sections: [{ title: '_intro', level: 1, body: page.lead }, ...page.sections] };
    }
  }
  console.log(`  verified ja articles found: ${Object.keys(found).length}`);
  await save('wikipedia-ja', found);
}

const STAGES = { resolve: stageResolve, candidates: stageCandidates, details: stageDetails, regions: stageRegions, wikidata: stageWikidata, wikipedia: stageWikipedia, 'wikipedia-ja': stageWikipediaJa };
const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(STAGES);
for (const s of want) {
  if (!STAGES[s]) throw new Error(`unknown stage ${s}`);
  const t0 = Date.now();
  await STAGES[s]();
  console.log(`  (${s}: ${((Date.now() - t0) / 1000).toFixed(0)}s, http ${JSON.stringify(stats)})`);
}
