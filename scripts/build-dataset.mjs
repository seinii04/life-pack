#!/usr/bin/env node
// Builds public/data/* from the collected stage files. No network access.
// Every value in the output comes from a source record; missing values stay null
// (shown as 「不明」 in the app). Nothing is invented to fill gaps.
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { RARE_PICKS, SET_TAXA, DEEP_SEA_MIXED, ALLOWED_LICENSES, MIN_JAPAN_OBS } from './config.mjs';

const OUT = 'public/data';
const load = async (n) => JSON.parse(await readFile(`data-cache/stage-${n}.json`, 'utf8'));
const [resolve, candidates, details, regions] = await Promise.all(['resolve', 'candidates', 'details', 'regions'].map(load));
const wikidata = existsSync('data-cache/stage-wikidata.json') ? await load('wikidata') : {};
const wikipedia = existsSync('data-cache/stage-wikipedia.json') ? await load('wikipedia') : {};
// verified Japanese articles found by name search (collect.mjs stage "wikipedia-ja")
const wikipediaJa = existsSync('data-cache/stage-wikipedia-ja.json') ? await load('wikipedia-ja') : {};

const CONTINENTS = ['africa', 'asia', 'europe', 'northAmerica', 'southAmerica', 'oceania'];
const GROUP_ORDER = ['mammals', 'birds', 'reptiles', 'amphibians', 'fish', 'insects', 'inverts'];
const report = { dropped: { noDetail: 0, noPhoto: 0 }, notes: [] };

// ------------------------------------------------------------------ helpers
const anc = (d, rank) => d.ancestors.find((a) => a.rank === rank) ?? null;
function groupOf(d) {
  const cls = anc(d, 'class')?.name;
  if (cls === 'Mammalia') return 'mammals';
  if (cls === 'Aves') return 'birds';
  if (cls === 'Reptilia') return 'reptiles';
  if (cls === 'Amphibia') return 'amphibians';
  if (cls === 'Insecta') return 'insects';
  if (d.ancestors.some((a) => a.name === 'Vertebrata')) return 'fish';
  return 'inverts';
}
const label = (a) => (a ? a.ja ?? a.name : null);

function pickPhoto(d) {
  for (const p of d.photos) {
    if (!ALLOWED_LICENSES.includes(p.license)) continue;
    const m = p.url?.match(/inaturalist-open-data\.s3\.amazonaws\.com\/photos\/(\d+)\/\w+\.(\w+)/);
    if (!m) continue;
    return { id: Number(m[1]), ext: m[2], license: p.license, attribution: p.attribution, name: p.attribution_name ?? p.attribution.replace(/^\(c\)\s*/i, '').split(',')[0] };
  }
  return null;
}

// --- text cleanup for Wikipedia extracts
function stripParens(s) {
  let prev;
  do { prev = s; s = s.replace(/（[^（）]*）|\([^()]*\)/g, ''); } while (s !== prev);
  return s;
}
const decode = (s) => s.replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&[a-z]+;/g, '');
const clean = (s) => decode(s).replace(/={2,}[^=\n]*={2,}/g, ' ').replace(/\s+/g, ' ').replace(/ ?、 ?/g, '、').replace(/ ?。 ?/g, '。').trim();
function sentences(text) {
  return clean(stripParens(text)).split(/(?<=。)/).map((x) => x.trim()).filter((x) => x.length > 4);
}
function truncate(text, max) {
  if (!text) return null;
  const ss = sentences(text);
  let out = '';
  for (const s of ss) {
    if ((out + s).length > max) break;
    out += s;
  }
  if (!out && ss[0]) out = ss[0].slice(0, max - 1) + '…';
  return out || null;
}
function sectionText(wiki, re, max) {
  if (!wiki || wiki.lang !== 'ja') return null;
  const parts = wiki.sections.filter((s) => s.title !== '_intro' && re.test(s.title) && s.body.trim().length > 20);
  if (!parts.length) return null;
  return truncate(parts.map((p) => p.body).join('\n'), max);
}
// Card text: prefer a concrete, descriptive sentence over taxonomy boilerplate or meta remarks.
const META = /(解説する|記述する|について述べ|^以下|分類される|に属する|属を構成|唯一の種|唯一の現生|一属一種|の総称|この項|本項|本稿|本記事|別名|英名|学名|和名|亜種|シノニム|とも呼ばれ|^なお|^ただし|を参照|については)/;
function goodSentence(x) { return x.length >= 14 && x.length <= 80 && !META.test(x) && !/[「」]$/.test(x); }
function shortDesc(wiki) {
  if (!wiki || wiki.lang !== 'ja') return null; // card text must be Japanese; English-only stays in the detail view
  const intro = sentences(wiki.sections[0]?.body ?? '');
  const pick = intro.slice(1).find(goodSentence)
    ?? wiki.sections.filter((x) => /形態|特徴|生態|形質|外見/.test(x.title)).flatMap((x) => sentences(x.body)).find(goodSentence)
    ?? intro.find((x) => x.length <= 80)
    ?? intro[0];
  if (!pick) return null;
  return pick.length > 78 ? pick.slice(0, 76) + '…' : pick;
}

// --- quantities from Wikidata
const UNIT = { Q11573: 'm', Q174728: 'cm', Q174789: 'mm', Q11570: 'kg', Q41803: 'g', Q191118: 't', Q577: '年', Q573: '日', Q5151: 'か月', Q23387: '週', Q25235: '時間' };
function fmtQuantity(list) {
  if (!list?.length) return null;
  const seen = new Set();
  const out = [];
  for (const q of list) {
    if (q.role && !/^adult/i.test(q.role)) continue; // e.g. newborn / birth weight
    const u = UNIT[q.unit] ?? q.unitLabel ?? '';
    if (!u || q.unit === 'Q199') continue; // Q199 = "1" (unitless): ambiguous, skip
    const n = Number(q.amount.toPrecision(3));
    const s = `${n.toLocaleString('ja-JP')} ${u}${q.sex ? `（${q.sex}）` : ''}`;
    if (!seen.has(s)) { seen.add(s); out.push(s); }
    if (out.length >= 3) break;
  }
  return out.length ? out.join(' / ') : null;
}

const IUCN = {
  LC: '低懸念 (LC)', NT: '準絶滅危惧 (NT)', VU: '危急 / 絶滅危惧II類 (VU)', EN: '絶滅危惧IB類 (EN)', CR: '絶滅危惧IA類 (CR)',
  EW: '野生絶滅 (EW)', EX: '絶滅 (EX)', DD: '情報不足 (DD)', NE: '未評価 (NE)',
};
const IUCN_WORDS = { 'least concern': 'LC', 'near threatened': 'NT', vulnerable: 'VU', endangered: 'EN', 'critically endangered': 'CR', 'data deficient': 'DD', 'extinct in the wild': 'EW' };
function conservation(d) {
  const c = d.conservation_statuses?.[0] ?? (d.conservation && /IUCN/i.test(d.conservation.authority ?? '') && !d.conservation.place ? d.conservation : null);
  if (!c?.status) return null;
  let code = String(c.status).toUpperCase();
  if (!IUCN[code]) code = IUCN_WORDS[String(c.status).toLowerCase()] ?? code;
  if (!IUCN[code]) return null;
  return { status: code, label: IUCN[code], authority: 'IUCNレッドリスト', url: c.url ?? null };
}

// ------------------------------------------------------------------ assemble
const deepIdsEarly = new Map(Object.entries(resolve.deep).filter(([, v]) => v).map(([k, v]) => [v.id, k]));
const deepIds = new Map(Object.entries(resolve.deep).filter(([, v]) => v).map(([k, v]) => [v.id, k]));
const rareIds = new Set(Object.values(resolve.rare).filter(Boolean).map((t) => t.id));
// Deep-sea candidates come from whole families; keep variety by capping each family to
// its most-observed species, and drop "mixed" (partly shallow) families when deep-sea was
// the only reason the species was collected.
const DEEP_FAMILY_CAP = 6;
const deepOnly = new Map();
for (const c of candidates) {
  if (c.sources.length !== 1 || c.sources[0] !== 'deep') continue;
  const d = details[c.taxon.id];
  const fam = d?.ancestors.find((a) => a.rank === 'family')?.id ?? 0;
  const arr = deepOnly.get(fam) ?? [];
  arr.push({ id: c.taxon.id, obs: regions.global[c.taxon.id] ?? 0, d });
  deepOnly.set(fam, arr);
}
const skipDeep = new Set();
for (const arr of deepOnly.values()) {
  arr.sort((a, b) => b.obs - a.obs);
  arr.forEach((x, i) => {
    const deepAnc = x.d?.ancestors.map((a) => deepIdsEarly.get(a.id)).find(Boolean);
    if (i >= DEEP_FAMILY_CAP || (deepAnc && DEEP_SEA_MIXED.includes(deepAnc))) skipDeep.add(x.id);
  });
}
report.dropped.deepCap = skipDeep.size;

const species = [];
for (const c of candidates) {
  const d = details[c.taxon.id];
  if (!d) { report.dropped.noDetail++; continue; }
  if (skipDeep.has(c.taxon.id)) continue;
  const photo = pickPhoto(d);
  if (!photo) { report.dropped.noPhoto++; continue; }
  const ja = /[぀-ヿ一-鿿]/.test(d.ja ?? '') ? d.ja : c.taxon.ja;
  const id = d.id;
  const wild = regions.global[id] ?? null;
  const reg = CONTINENTS.filter((k) => {
    const n = regions[k][id] ?? 0;
    return n >= 3 && (!wild || n >= wild * 0.01);
  });
  if ((regions.antarctic[id] ?? 0) >= 3) reg.push('antarctic');

  const g = groupOf(d);
  const packs = [g];
  const share = (n) => (wild ? n / wild : 0);
  const jp = regions.japan[id] ?? 0;
  const endemic = (regions.japanEndemic[id] ?? 0) > 0;
  if (jp >= MIN_JAPAN_OBS || (endemic && jp > 0)) packs.push('japan');
  const af = regions.africa[id] ?? 0;
  if (af >= 20 && share(af) >= 0.25) packs.push('africa');
  const rf = regions.rainforest[id] ?? 0;
  if (rf >= 8 && share(rf) >= 0.04) packs.push('rainforest');
  const polar = (regions.arctic[id] ?? 0) + (regions.antarctic[id] ?? 0);
  if (polar >= 5 && share(polar) >= 0.08) packs.push('polar');
  const deepAnc = d.ancestors.map((a) => deepIds.get(a.id)).find(Boolean);
  if (deepAnc && !DEEP_SEA_MIXED.includes(deepAnc)) packs.push('deepsea');
  if (rareIds.has(id)) packs.push('rare');

  const wiki = (wikipedia[id]?.lang === 'ja' ? wikipedia[id] : wikipediaJa[id] ?? wikipedia[id]) ?? null;
  const wd = wikidata[id] ?? {};
  const fam = anc(d, 'family');
  species.push({
    _d: d, _wiki: wiki, _wd: wd, _photo: photo, _wild: wild, _anc: d.ancestors,
    id, ja, en: d.en ?? null, sci: d.name, g,
    cls: label(anc(d, 'class') ?? anc(d, 'phylum')),
    ord: label(anc(d, 'order')),
    fam: label(fam), famSci: fam?.name ?? null,
    reg, packs,
    ph: photo.id, px: photo.ext, cr: photo.name, lic: photo.license,
    d: shortDesc(wiki),
    je: endemic ? 1 : undefined,
  });
}

// ------------------------------------------------------------------ rarity (game-original score)
// score = 0.65 × observation scarcity (percentile of log wild observations on iNaturalist, inverted)
//       + 0.15 × range narrowness (number of continents with observations)
//       + 0.15 × editorial "unusual ecology / isolated lineage" flag (rare pack)
//       + 0.05 × IUCN CR/EN/EW flag (small weight on purpose: game rarity ≠ extinction risk)
const obsVals = species.map((s) => Math.log10((s._wild ?? s._d.obs ?? 1) + 1)).sort((a, b) => a - b);
const pct = (v) => {
  let lo = 0, hi = obsVals.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (obsVals[m] < v) lo = m + 1; else hi = m; }
  return lo / obsVals.length;
};
for (const s of species) {
  const v = Math.log10((s._wild ?? s._d.obs ?? 1) + 1);
  const scarcity = 1 - pct(v);
  const narrow = 1 - Math.min(Math.max(s.reg.length, 1), 4) / 4;
  const cons = conservation(s._d);
  s._cons = cons;
  s._score = 0.65 * scarcity + 0.15 * narrow + 0.15 * (s.packs.includes('rare') ? 1 : 0) + 0.05 * (cons && ['CR', 'EN', 'EW'].includes(cons.status) ? 1 : 0);
}
const CUTS = [0.4, 0.29, 0.17, 0.09, 0.035, 0.015]; // share of species per tier N..LR
const byScore = [...species].sort((a, b) => a._score - b._score);
let cursor = 0;
CUTS.forEach((share, r) => {
  const n = r === 5 ? byScore.length - cursor : Math.round(byScore.length * share);
  for (let i = cursor; i < cursor + n && i < byScore.length; i++) byScore[i].r = r;
  cursor += n;
});

// ------------------------------------------------------------------ data-derived descriptions
// For species with no Japanese Wikipedia article, card/summary text is composed ONLY from
// verified records we hold (iNaturalist classification & observation regions, Japan endemism,
// IUCN status). No facts are added beyond those records; such text is flagged ds: 'data'.
const NOUN = { mammals: '哺乳類', birds: '鳥類', reptiles: '爬虫類', amphibians: '両生類', fish: '魚類', insects: '昆虫', inverts: '' };
const REGION_JA = { africa: 'アフリカ', asia: 'アジア', europe: 'ヨーロッパ', northAmerica: '北アメリカ', southAmerica: '南アメリカ', oceania: 'オセアニア', antarctic: '南極・亜南極' };
const IUCN_SHORT = { CR: '絶滅危惧IA類（CR）', EN: '絶滅危惧IB類（EN）', VU: '絶滅危惧II類（VU）', NT: '準絶滅危惧（NT）', EW: '野生絶滅（EW）' };
const isJa = (x) => !!x && /[\u3040-\u30ff\u4e00-\u9fff]/.test(x);
function dataSentences(s) {
  const noun = NOUN[s.g] || (isJa(s.cls) ? s.cls.replace(/綱$/, '') + 'の仲間' : '無脊椎動物');
  const tax = [s.ord, s.fam].filter(isJa).join('');
  const out = [];
  out.push(tax ? `${tax}に分類される${noun}の一種。` : `${noun}の一種。`);
  if (s.je) out.push('日本の固有種。');
  if (s.reg.length >= 4) out.push('世界の広い地域で観察記録がある。');
  else if (s.reg.length) out.push(`観察記録は主に${s.reg.map((r) => REGION_JA[r]).join('・')}。`);
  if (s._cons && IUCN_SHORT[s._cons.status]) out.push(`IUCNレッドリストでは${IUCN_SHORT[s._cons.status]}。`);
  return out;
}
let dataDescCount = 0;
for (const s of species) {
  if (s.d) continue;
  const ss = dataSentences(s);
  let d = '';
  for (const x of ss) if ((d + x).length <= 78) d += x;
  s.d = d || ss[0];
  s.ds = 'data';
  dataDescCount++;
}
report.notes.push(`data-derived card text: ${dataDescCount}`);

// ------------------------------------------------------------------ dex numbers (taxonomic order)
const rankKey = (s) => [GROUP_ORDER.indexOf(s.g), ...['phylum', 'class', 'order', 'family', 'genus'].map((r) => anc(s._d, r)?.name ?? '~'), s.sci];
species.sort((a, b) => {
  const ka = rankKey(a), kb = rankKey(b);
  for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] < kb[i] ? -1 : 1;
  return 0;
});
species.forEach((s, i) => { s.no = i + 1; s.sh = Math.floor(i / 100); });

// ------------------------------------------------------------------ sets
const sets = [];
const inSet = (s, taxId) => s._anc.some((a) => a.id === taxId);
for (const st of SET_TAXA) {
  const t = resolve.sets[st.name];
  if (!t) continue;
  const ids = species.filter((s) => inSet(s, t.id)).map((s) => s.id);
  if (ids.length >= 3) sets.push({ key: `t${t.id}`, label: st.label, kind: 'curated', ids });
}
const endemicIds = species.filter((s) => s.je).map((s) => s.id);
if (endemicIds.length) sets.push({ key: 'japan-endemic', label: '日本の固有種', kind: 'curated', ids: endemicIds });
const rareSet = species.filter((s) => s.packs.includes('rare')).map((s) => s.id);
if (rareSet.length) sets.push({ key: 'rare-world', label: '世界の珍しい生き物', kind: 'curated', ids: rareSet });
const curatedTaxa = new Set(SET_TAXA.map((s) => resolve.sets[s.name]?.id));
const famGroups = new Map();
for (const s of species) {
  const f = anc(s._d, 'family');
  if (!f || curatedTaxa.has(f.id)) continue;
  const e = famGroups.get(f.id) ?? { f, ids: [] };
  e.ids.push(s.id);
  famGroups.set(f.id, e);
}
for (const { f, ids } of [...famGroups.values()].sort((a, b) => b.ids.length - a.ids.length)) {
  if (ids.length < 6) continue;
  sets.push({ key: `f${f.id}`, label: f.ja ?? f.name, kind: 'family', ids });
}

// ------------------------------------------------------------------ packs
const PACKS = [
  ['all', '全生き物', 'ALL LIFE', 'base', 0, 'Panthera tigris', '収録されているすべての生き物が出るパック。', '全収録種'],
  ['mammals', '哺乳類', 'MAMMALIA', 'class', 100, 'Panthera leo', '毛皮と体温をもつ哺乳類たち。', 'iNaturalist分類: 哺乳綱'],
  ['birds', '鳥類', 'AVES', 'class', 100, 'Haliaeetus leucocephalus', '空を舞う鳥たちの羽ばたき。', 'iNaturalist分類: 鳥綱'],
  ['reptiles', '爬虫類', 'REPTILIA', 'class', 100, 'Varanus komodoensis', 'うろこに覆われた爬虫類。', 'iNaturalist分類: 爬虫綱'],
  ['amphibians', '両生類', 'AMPHIBIA', 'class', 100, 'Agalychnis callidryas', '水と陸を行き来する両生類。', 'iNaturalist分類: 両生綱'],
  ['fish', '魚類', 'PISCES', 'class', 100, 'Amphiprion ocellaris', '川から外洋まで、魚たちの世界。', '哺乳・鳥・爬虫・両生類以外の脊椎動物'],
  ['insects', '昆虫', 'INSECTA', 'class', 100, 'Papilio xuthus', '地球で最も多様な生き物、昆虫。', 'iNaturalist分類: 昆虫綱'],
  ['inverts', 'その他の無脊椎動物', 'INVERTEBRATA', 'class', 100, 'Hapalochlaena lunulata', 'クモ、貝、カニ、クラゲ、ヒトデ…背骨のない仲間たち。', '昆虫以外の無脊椎動物'],
  ['deepsea', '深海生物', 'ABYSS', 'special', 200, 'Mitsukurina owstoni', '光の届かない深海にすむ生き物。', '主に水深200m以深にすむ科・属に属する種（科単位の選定）'],
  ['rainforest', '熱帯雨林', 'RAINFOREST', 'special', 200, 'Panthera onca', 'アマゾン、ボルネオ、コスタリカ…熱帯雨林の生き物。', 'アマゾン熱帯雨林・熱帯雨林の保護区で野生の観察記録が多い種'],
  ['africa', 'アフリカ', 'AFRICA', 'special', 200, 'Giraffa tippelskirchi', 'サバンナから熱帯林まで、アフリカ大陸の生き物。', '野生の観察記録の25%以上がアフリカの種'],
  ['japan', '日本の生き物', 'JAPAN', 'special', 200, 'Grus japonensis', '日本で出会える生き物と固有種。', `日本国内で野生の観察記録が${MIN_JAPAN_OBS}件以上、または日本の固有種`],
  ['polar', '極地生物', 'POLAR', 'special', 200, 'Aptenodytes forsteri', '北極圏と南極圏、氷の世界の生き物。', '北極圏・南極圏の地域での観察記録の割合が高い種'],
  ['rare', '珍しい生き物', 'ODDITIES', 'special', 200, 'Ornithorhynchus anatinus', '「生きた化石」や奇妙な姿の生き物たち。', '形態・生態・系統の独自性で編集部が選定した種'],
];
const packs = PACKS.map(([key, name, sub, kind, cost, heroSci, desc, basis]) => {
  const members = key === 'all' ? species : species.filter((s) => s.packs.includes(key));
  const hero = members.find((s) => s.sci === heroSci) ?? [...members].sort((a, b) => (b._wild ?? 0) - (a._wild ?? 0))[0];
  if (hero && hero.sci !== heroSci) report.notes.push(`pack ${key}: hero ${heroSci} not in pack, using ${hero.sci}`);
  return { key, name, sub, kind, cost, hero: hero?.id ?? 0, desc, basis, size: members.length };
});

// ------------------------------------------------------------------ write
const rarityCounts = [0, 0, 0, 0, 0, 0];
const groupCounts = {};
for (const s of species) { rarityCounts[s.r]++; groupCounts[s.g] = (groupCounts[s.g] ?? 0) + 1; }
const meta = {
  version: new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
  generatedAt: new Date().toISOString(),
  count: species.length,
  rarityCounts,
  groupCounts,
  sources: [
    { name: 'iNaturalist', url: 'https://www.inaturalist.org/', license: '写真: 各撮影者のCCライセンス / 観察統計: iNaturalist API', usage: '種の選定、和名・英名、分類、写真、観察記録数、地域、保全状況(IUCN)' },
    { name: 'Wikidata', url: 'https://www.wikidata.org/', license: 'CC0', usage: '体長・体重・寿命・生息環境・食性、Wikipedia記事の対応' },
    { name: 'Wikipedia（日本語版・英語版）', url: 'https://ja.wikipedia.org/', license: 'CC BY-SA 4.0', usage: '解説文・生態・特徴・分布（抜粋）' },
  ],
  rarityMethod: 'iNaturalistの野生観察記録数の少なさ(65%)、観察された大陸の数(15%)、生態・系統の独自性(15%)、IUCNのCR/EN/EW(5%)を組み合わせた独自スコアの順位で6段階に区分。保全状況・個体数とは一致しません。',
};

const strip = (s) => Object.fromEntries(Object.entries(s).filter(([k, v]) => !k.startsWith('_') && v !== undefined));
await rm(OUT, { recursive: true, force: true });
await mkdir(`${OUT}/details`, { recursive: true });
await writeFile(`${OUT}/dataset.json`, JSON.stringify({ meta, packs, sets, species: species.map(strip) }));

const shards = new Map();
for (const s of species) {
  const wiki = s._wiki;
  const wd = s._wd;
  const intro = wiki?.sections?.[0]?.body ?? null;
  const LIC = { cc0: 'publicdomain/zero/1.0', 'cc-by': 'licenses/by/4.0', 'cc-by-sa': 'licenses/by-sa/4.0', 'cc-by-nc': 'licenses/by-nc/4.0', 'cc-by-nc-sa': 'licenses/by-nc-sa/4.0' };
  const detail = {
    id: s.id,
    taxonomy: s._anc.filter((a) => ['kingdom', 'phylum', 'class', 'order', 'family', 'genus'].includes(a.rank)).map((a) => ({ rank: a.rank, name: a.name, ja: a.ja })),
    length: fmtQuantity(wd.length),
    height: fmtQuantity(wd.height),
    mass: fmtQuantity(wd.mass),
    lifespan: fmtQuantity(wd.lifespan) ?? (wd.maxLifespan ? `最長 ${fmtQuantity(wd.maxLifespan)}` : null),
    diet: wd.diet?.slice(0, 4).join('、') ?? sectionText(wiki, /食性|食物|餌/, 120),
    habitat: wd.habitat?.slice(0, 4).join('、') ?? sectionText(wiki, /生息環境|生息地/, 120),
    summary: intro ? (wiki.lang === 'ja' ? truncate(intro, 320) : decode(intro).replace(/\s+/g, ' ').slice(0, 600)) : null,
    dataText: wiki?.lang === 'ja' ? null : dataSentences(s).join(''),
    ecology: sectionText(wiki, /生態|習性|生活史|繁殖|行動/, 360),
    features: sectionText(wiki, /形態|特徴|形質|外見|身体/, 320),
    distribution: sectionText(wiki, /^分布|分布域|分布と生息/, 220),
    conservation: s._cons,
    wiki: wiki ? { lang: wiki.lang, title: wiki.title, url: wiki.url } : null,
    wikidata: wd.item ?? null,
    inatUrl: `https://www.inaturalist.org/taxa/${s.id}`,
    photo: {
      id: s._photo.id, attribution: s._photo.attribution, license: s._photo.license,
      licenseUrl: `https://creativecommons.org/${LIC[s._photo.license]}/`, pageUrl: `https://www.inaturalist.org/photos/${s._photo.id}`,
    },
    obs: {
      global: s._wild,
      regions: Object.fromEntries([...CONTINENTS, 'antarctic', 'japan'].map((k) => [k, regions[k]?.[s.id] ?? 0]).filter(([, v]) => v > 0)),
    },
  };
  const arr = shards.get(s.sh) ?? [];
  arr.push(detail);
  shards.set(s.sh, arr);
}
for (const [k, arr] of shards) await writeFile(`${OUT}/details/${k}.json`, JSON.stringify(arr));

// credits (also shown in-app)
const credits = species.map((s) => `| ${String(s.no).padStart(4, '0')} | ${s.ja} | *${s.sci}* | [${s._photo.attribution.replace(/\|/g, '/')}](https://www.inaturalist.org/photos/${s._photo.id}) | ${s.lic.toUpperCase()} |`);
await writeFile('CREDITS.md', `# 写真・データのクレジット\n\n生成日: ${meta.generatedAt}\n\n## データソース\n\n${meta.sources.map((s) => `- **${s.name}** (${s.url}) — ${s.license}: ${s.usage}`).join('\n')}\n\n## 写真（全${species.length}点、iNaturalist）\n\n| No. | 和名 | 学名 | 撮影者・出典 | ライセンス |\n|---|---|---|---|---|\n${credits.join('\n')}\n`);

// ------------------------------------------------------------------ report
const stat = (f) => species.filter(f).length;
const summary = {
  species: species.length,
  dropped: report.dropped,
  rarity: Object.fromEntries(['N', 'R', 'SR', 'SSR', 'UR', 'LR'].map((k, i) => [k, rarityCounts[i]])),
  groups: groupCounts,
  packs: Object.fromEntries(packs.map((p) => [p.key, p.size])),
  sets: sets.length,
  withJaWiki: stat((s) => s._wiki?.lang === 'ja'),
  withEnWikiOnly: stat((s) => s._wiki?.lang === 'en'),
  withShortDesc: stat((s) => s.d),
  withWikiDesc: stat((s) => s.d && s.ds !== 'data'),
  withDataDesc: stat((s) => s.ds === 'data'),
  jaArticlesByNameSearch: stat((s) => s._wiki?.matchedBy === 'name-search'),
  withLength: stat((s) => fmtQuantity(s._wd.length)),
  withMass: stat((s) => fmtQuantity(s._wd.mass)),
  withLifespan: stat((s) => fmtQuantity(s._wd.lifespan) || fmtQuantity(s._wd.maxLifespan)),
  withConservation: stat((s) => s._cons),
  withRegion: stat((s) => s.reg.length),
  japanEndemic: endemicIds.length,
  notes: report.notes,
};
await writeFile('data-cache/build-report.json', JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
