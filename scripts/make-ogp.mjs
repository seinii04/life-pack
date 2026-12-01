#!/usr/bin/env node
// Generates public/ogp.png (1200×630) — the social preview image — using the app's real
// card styles (built CSS from dist/) and real species data/photos, so it always matches the game.
//   npm run build && node scripts/make-ogp.mjs && npm run build
import { readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const SHOWCASE = ['トラ', 'ホッキョクグマ', 'ジャイアントパンダ', 'ユキヒョウ', 'ハシビロコウ']; // centre card = middle entry
const RC = ['#8d9692', '#3d8fd9', '#9b5de5', '#e0b043', '#ff5fa2', '#7af0d6'];
const RK = ['N', 'R', 'SR', 'SSR', 'UR', 'LR'];
const GROUP = { mammals: '哺乳類', birds: '鳥類', reptiles: '爬虫類', amphibians: '両生類', fish: '魚類', insects: '昆虫', inverts: '無脊椎動物' };
const REGION = { africa: 'アフリカ', asia: 'アジア', europe: 'ヨーロッパ', northAmerica: '北アメリカ', southAmerica: '南アメリカ', oceania: 'オセアニア', antarctic: '南極・亜南極' };
const LIC = { cc0: 'CC0', 'cc-by': 'CC BY 4.0', 'cc-by-sa': 'CC BY-SA 4.0', 'cc-by-nc': 'CC BY-NC 4.0', 'cc-by-nc-sa': 'CC BY-NC-SA 4.0' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const ds = JSON.parse(await readFile('public/data/dataset.json', 'utf8'));
const cssFile = (await readdir('dist/assets')).find((f) => f.endsWith('.css'));
if (!cssFile) throw new Error('dist/ がありません。先に npm run build を実行してください');
const css = await readFile(`dist/assets/${cssFile}`, 'utf8');
const picks = SHOWCASE.map((n) => {
  const s = ds.species.find((x) => x.ja === n);
  if (!s) throw new Error(`${n} がデータセットにありません`);
  return s;
});

const card = (s) => {
  const nameCls = [...s.ja].length > 7 ? 'long' : '';
  const sparkle = s.r >= 4 ? `<div class="lp-card__sparkle">${[[12, 20], [70, 14], [40, 60], [82, 72], [20, 84]].map(([l, t], i) => `<i style="left:${l}%;top:${t}%;opacity:1;transform:scale(${0.6 + (i % 3) * 0.2})"></i>`).join('')}</div>` : '';
  return `<div class="lp-card r-${s.r}" style="--rc:${RC[s.r]}"><div class="lp-card__frame"><div class="lp-card__inner">
    <div class="lp-card__head"><span class="lp-card__no">${String(s.no).padStart(4, '0')}</span><span class="lp-card__name ${nameCls}">${esc(s.ja)}</span><span class="lp-card__rar">${RK[s.r]}</span></div>
    <div class="lp-card__photo"><img src="https://inaturalist-open-data.s3.amazonaws.com/photos/${s.ph}/medium.${s.px}"><span class="lp-card__tag">${GROUP[s.g]}</span>${s.reg.length ? `<span class="lp-card__region">${s.reg.map((r) => REGION[r]).join('・')}</span>` : ''}</div>
    <div class="lp-card__names">${s.en ? `<div class="lp-card__en">${esc(s.en)}</div>` : ''}<div class="lp-card__sci">${esc(s.sci)}</div></div>
    <div class="lp-card__tax">${esc([s.cls, s.ord, s.fam].filter(Boolean).join(' · '))}</div>
    <p class="lp-card__desc">${esc(s.d)}</p>
    <div class="lp-card__foot"><span class="lp-card__credit">📷 ${esc(s.cr)} · ${LIC[s.lic]}</span><span class="lp-card__mark">LIFE PACK</span></div>
  </div><div class="lp-card__foil"></div><div class="lp-card__sheen"></div>${sparkle}</div></div>`;
};

const fan = [
  { x: 752, y: 196, w: 172, rot: -15 },
  { x: 834, y: 148, w: 190, rot: -7.5 },
  { x: 930, y: 108, w: 222, rot: 0 },
  { x: 1026, y: 148, w: 190, rot: 7.5 },
  { x: 1104, y: 196, w: 172, rot: 15 },
];
const order = [0, 4, 1, 3, 2]; // draw outer cards first so the centre card sits on top
const credits = picks.map((s) => `${s.ja}: © ${s.cr} (${LIC[s.lic]})`).join(' / ');

const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>${css}
  html,body{margin:0;width:1200px;height:630px;overflow:hidden;font-size:16px}
  *,*::before,*::after{animation:none!important;transition:none!important}
  .lp-card__sheen{display:none}
  .stage{position:relative;width:1200px;height:630px;overflow:hidden;
    background:radial-gradient(60% 90% at 80% 40%, rgba(255,226,150,.28), transparent 60%),
      radial-gradient(60% 70% at 10% 0%, rgba(140,210,160,.45), transparent 60%),
      linear-gradient(160deg,#2c7556 0%,#1b5a41 55%,#134832 100%)}
  .contour{position:absolute;inset:0;opacity:.22;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='600'%3E%3Cg fill='none' stroke='%23f3dc95' stroke-width='1.2'%3E%3Cpath d='M-20 120c80-40 160 40 250 0s170-60 260-10 120 40 140 30'/%3E%3Cpath d='M-20 170c90-30 150 50 250 10s180-50 260 0 120 30 140 20'/%3E%3Cpath d='M-20 230c70-20 170 60 260 20s170-40 250 10 110 20 130 10'/%3E%3Cpath d='M-20 380c100-50 180 30 260-10s160-70 250-20 110 50 130 40'/%3E%3Cpath d='M-20 430c110-40 170 40 260 0s170-60 250-10 110 40 130 30'/%3E%3Cpath d='M-20 490c100-30 180 50 260 10s170-50 250 0 110 30 130 20'/%3E%3C/g%3E%3C/svg%3E");background-size:600px 600px}
  .rays{position:absolute;left:930px;top:330px;width:1100px;height:1100px;transform:translate(-50%,-50%);
    background:repeating-conic-gradient(from 0deg, rgba(255,236,170,.22) 0 6deg, transparent 6deg 18deg);
    -webkit-mask-image:radial-gradient(circle,#000 0%,transparent 55%);mask-image:radial-gradient(circle,#000 0%,transparent 55%)}
  .frame{position:absolute;inset:18px;border:2px solid rgba(243,220,149,.55);border-radius:22px;pointer-events:none}
  .brand{position:absolute;left:62px;top:132px;width:600px;color:#fffaf0;white-space:nowrap}
  .logo{display:flex;align-items:center;gap:18px}
  .wordmark{font-family:'Cinzel',serif;font-weight:900;font-size:50px;letter-spacing:.14em;line-height:1;
    background:linear-gradient(180deg,#fff3c4,#e5c36f 50%,#a57c2c);-webkit-background-clip:text;background-clip:text;color:transparent}
  .sub{font-family:'Shippori Mincho B1',serif;font-weight:800;font-size:23px;letter-spacing:.38em;color:#f3dc95;margin-top:10px}
  .tag{font-family:'Shippori Mincho B1',serif;font-weight:800;font-size:33px;line-height:1.5;margin-top:46px;text-shadow:0 3px 12px rgba(0,0,0,.35)}
  .pills{display:flex;gap:10px;margin-top:30px}
  .pill{font-family:'Zen Kaku Gothic New',sans-serif;font-weight:700;font-size:20px;padding:8px 18px;border-radius:999px;background:rgba(10,40,28,.45);border:1.5px solid rgba(243,220,149,.6);color:#fff6e0}
  .credit{position:absolute;left:40px;right:40px;bottom:30px;font-family:'Zen Kaku Gothic New',sans-serif;font-size:12.5px;color:rgba(255,250,240,.78);text-align:center}
  .c{position:absolute;filter:drop-shadow(0 18px 24px rgba(0,0,0,.45))}
</style></head><body><div class="stage"><div class="contour"></div><div class="rays"></div>
  <div class="brand">
    <div class="logo">
      <svg viewBox="0 0 100 100" width="78" height="78"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff1bf"/><stop offset=".5" stop-color="#d8b765"/><stop offset="1" stop-color="#8f6a24"/></linearGradient></defs>
        <circle cx="50" cy="50" r="46" fill="none" stroke="url(#g)" stroke-width="2"/><circle cx="50" cy="50" r="40" fill="none" stroke="url(#g)" stroke-width=".8" stroke-dasharray="1.5 3"/>
        <path d="M50 20 C 70 30, 74 56, 50 80 C 26 56, 30 30, 50 20 Z" fill="none" stroke="url(#g)" stroke-width="3"/><path d="M50 26 L50 78" stroke="url(#g)" stroke-width="2"/>
        <g stroke="url(#g)" stroke-width="1.6" fill="none"><path d="M50 36 Q 58 30 62 26"/><path d="M50 36 Q 42 30 38 26"/><path d="M50 46 Q 59 40 61 36"/><path d="M50 46 Q 41 40 39 36"/><path d="M50 56 Q 60 50 60 46"/><path d="M50 56 Q 40 50 40 46"/><path d="M50 66 Q 61 60 59 56"/><path d="M50 66 Q 39 60 41 56"/></g></svg>
      <div><div class="wordmark">LIFE PACK</div><div class="sub">生き物図鑑ガチャ</div></div>
    </div>
    <div class="tag">パックを開くたびに、<br>知らなかった生き物に出会える。</div>
    <div class="pills"><span class="pill">実在する${ds.species.length.toLocaleString()}種</span><span class="pill">無料</span><span class="pill">ログイン不要</span></div>
  </div>
  ${order.map((i) => `<div class="c" style="left:${fan[i].x - fan[i].w / 2}px;top:${fan[i].y}px;width:${fan[i].w}px;transform:rotate(${fan[i].rot}deg);transform-origin:50% 120%">${card(picks[i])}</div>`).join('')}
  <div class="frame"></div>
  <div class="credit">Photos via iNaturalist — ${esc(credits)}</div>
</div></body></html>`;

const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined;
const browser = await chromium.launch({ proxy });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'networkidle' });
await page.evaluate(async () => {
  await document.fonts.ready;
  await Promise.all([...document.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; }))));
});
const broken = await page.evaluate(() => [...document.images].filter((i) => !i.naturalWidth).length);
if (broken) throw new Error(`${broken} 枚の写真を読み込めませんでした`);
await page.screenshot({ path: 'public/ogp.png', type: 'png' });
await browser.close();
console.log('public/ogp.png を生成しました（1200×630）');
