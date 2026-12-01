// Share images are drawn on a <canvas> (not DOM screenshots) for crisp, consistent output.
// Photos come from the iNaturalist open-data bucket which sends CORS headers, so the canvas
// stays exportable. Every image carries the photographer credit + licence.
import type { Species } from '../data/types';
import type { PullResult } from '../store/gameStore';
import { store } from '../store/gameStore';
import { RARITY_INFO } from '../game/rarity';
import { GROUP_LABEL, GROUP_ORDER, REGION_LABEL, licenseShort, pad, photoUrl } from '../game/labels';
import { useSyncExternalStore } from 'react';

export interface ShareState { url: string; blob: Blob; text: string; filename: string; title: string }
let shareState: ShareState | null = null;
const ls = new Set<() => void>();
export const shareStore = {
  get: () => shareState,
  set(v: ShareState | null) {
    if (shareState && shareState !== v) URL.revokeObjectURL(shareState.url);
    shareState = v;
    ls.forEach((l) => l());
  },
  subscribe(l: () => void) { ls.add(l); return () => ls.delete(l); },
};
export const useShare = () => useSyncExternalStore(shareStore.subscribe, shareStore.get);

export const appUrl = () => location.href.split('#')[0];

const SERIF = '"Shippori Mincho B1", "Hiragino Mincho ProN", serif';
const DISPLAY = 'Cinzel, serif';
const SANS = '"Zen Kaku Gothic New", "Hiragino Sans", sans-serif';
const LATIN = '"Cormorant Garamond", Georgia, serif';

async function ensureFonts() {
  try {
    await Promise.all([
      document.fonts.load(`800 40px ${SERIF}`), document.fonts.load(`900 40px ${DISPLAY}`),
      document.fonts.load(`700 20px ${SANS}`), document.fonts.load(`italic 600 30px ${LATIN}`),
    ]);
  } catch { /* fall back to system fonts */ }
}

function loadImage(src: string, timeout = 8000): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const t = setTimeout(() => res(null), timeout);
    img.onload = () => { clearTimeout(t); res(img); };
    img.onerror = () => { clearTimeout(t); res(null); };
    // every photo <img> in the app is also loaded with crossOrigin, so cached copies are CORS-clean
    img.src = src;
  });
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const iw = img.naturalWidth * s, ih = img.naturalHeight * s;
  ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number, font: (px: number) => string, start: number, min = 10) {
  let px = start;
  ctx.font = font(px);
  while (ctx.measureText(text).width > maxW && px > min) { px -= 2; ctx.font = font(px); }
  return px;
}

function frameGradient(ctx: CanvasRenderingContext2D, r: number, x: number, y: number, w: number, h: number) {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  const stops: string[][] = [
    ['#5c625f', '#d8ddd9', '#6c736f', '#c9cfcb'],
    ['#18406a', '#9fd0ff', '#1f5a92', '#6fb2ef'],
    ['#3b1a63', '#e0c8ff', '#5b2b98', '#b98af0'],
    ['#6e4d12', '#fff1bf', '#a87a24', '#f6dd8a'],
    ['#ff5f8f', '#ffc35f', '#6dffb0', '#8f7bff'],
    ['#a8f7e6', '#f0e1b0', '#f7c9ff', '#bde8ff'],
  ];
  stops[r].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
  return g;
}

function background(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0b2a1d');
  g.addColorStop(0.6, '#04110b');
  g.addColorStop(1, '#020604');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // contour lines
  ctx.save();
  ctx.strokeStyle = 'rgba(216,183,101,.09)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    ctx.beginPath();
    const y0 = (H / 16) * i + 20;
    ctx.moveTo(-20, y0);
    for (let x = 0; x <= W + 40; x += 40) ctx.lineTo(x, y0 + Math.sin((x + i * 70) / 140) * 26 + Math.cos((x * 1.7 + i * 30) / 210) * 14);
    ctx.stroke();
  }
  ctx.restore();
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,.6)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  // gold border
  ctx.strokeStyle = 'rgba(216,183,101,.55)';
  ctx.lineWidth = 3;
  rr(ctx, 24, 24, W - 48, H - 48, 28);
  ctx.stroke();
}

function brand(ctx: CanvasRenderingContext2D, W: number, y: number, scale = 1) {
  const g = ctx.createLinearGradient(0, y - 40 * scale, 0, y);
  g.addColorStop(0, '#fff3c4');
  g.addColorStop(0.5, '#e5c36f');
  g.addColorStop(1, '#a57c2c');
  ctx.fillStyle = g;
  ctx.textAlign = 'center';
  ctx.font = `900 ${46 * scale}px ${DISPLAY}`;
  ctx.letterSpacing = `${10 * scale}px`;
  ctx.fillText('LIFE PACK', W / 2 + 5 * scale, y);
  ctx.letterSpacing = `${8 * scale}px`;
  ctx.font = `600 ${20 * scale}px ${SERIF}`;
  ctx.fillStyle = 'rgba(216,183,101,.85)';
  ctx.fillText('生き物図鑑ガチャ', W / 2 + 4 * scale, y + 34 * scale);
  ctx.letterSpacing = '0px';
}

/** Draw a full card at (x,y) with width w. Returns height. */
async function drawCard(ctx: CanvasRenderingContext2D, s: Species, x: number, y: number, w: number, img: HTMLImageElement | null, compact = false) {
  const h = (w * 88) / 63;
  const u = w / 100; // 1cqw
  const info = RARITY_INFO[s.r];
  ctx.save();
  ctx.shadowColor = s.r >= 2 ? info.glow : 'rgba(0,0,0,.6)';
  ctx.shadowBlur = s.r >= 2 ? 12 * u : 5 * u;
  rr(ctx, x, y, w, h, 4.6 * u);
  ctx.fillStyle = frameGradient(ctx, s.r, x, y, w, h);
  ctx.fill();
  ctx.restore();
  // inner
  const p = 2.6 * u;
  const ix = x + p, iy = y + p, iw = w - 2 * p, ih = h - 2 * p;
  const ig = ctx.createLinearGradient(0, iy, 0, iy + ih);
  ig.addColorStop(0, '#0f2a1e');
  ig.addColorStop(1, '#040b07');
  rr(ctx, ix, iy, iw, ih, 2.6 * u);
  ctx.fillStyle = ig;
  ctx.fill();
  ctx.strokeStyle = info.color + '88';
  ctx.lineWidth = 0.7 * u;
  ctx.stroke();
  // header
  ctx.textBaseline = 'middle';
  const hy = iy + 6.5 * u;
  ctx.textAlign = 'left';
  ctx.font = `700 ${3.1 * u}px ${DISPLAY}`;
  ctx.fillStyle = '#d9d1b6';
  ctx.fillText(pad(s.no), ix + 3.2 * u, hy);
  // rarity badge
  ctx.font = `900 ${4.4 * u}px ${DISPLAY}`;
  const bw = ctx.measureText(info.key).width + 4 * u;
  rr(ctx, ix + iw - 3 * u - bw, hy - 3.4 * u, bw, 6.8 * u, 1.4 * u);
  ctx.fillStyle = info.color;
  ctx.fill();
  ctx.fillStyle = s.r === 5 ? '#0b1214' : '#fff';
  ctx.textAlign = 'center';
  ctx.fillText(info.key, ix + iw - 3 * u - bw / 2, hy + 0.3 * u);
  // name
  ctx.textAlign = 'left';
  ctx.font = `700 ${3.1 * u}px ${DISPLAY}`;
  const nameX = ix + 3.2 * u + ctx.measureText(pad(s.no)).width + 2 * u;
  const nameMax = ix + iw - 3 * u - bw - 2 * u - nameX;
  fitText(ctx, s.ja, nameMax, (px) => `800 ${px}px ${SERIF}`, (compact ? 8.4 : 7.2) * u, 3 * u);
  ctx.fillStyle = s.r === 3 ? '#f6dc8f' : '#fbf5e2';
  ctx.fillText(s.ja, nameX, hy + 0.3 * u);
  // photo
  const px = ix + 3.2 * u, py = iy + 12.5 * u, pw = iw - 6.4 * u, ph = (compact ? 0.62 : 0.5) * ih;
  ctx.save();
  rr(ctx, px, py, pw, ph, 1.6 * u);
  ctx.fillStyle = '#12261c';
  ctx.fill();
  ctx.clip();
  if (img) cover(ctx, img, px, py, pw, ph);
  else {
    ctx.fillStyle = 'rgba(239,230,207,.5)';
    ctx.textAlign = 'center';
    ctx.font = `italic 600 ${4.2 * u}px ${LATIN}`;
    ctx.fillText(s.sci, px + pw / 2, py + ph / 2);
  }
  ctx.restore();
  ctx.strokeStyle = info.color;
  ctx.lineWidth = 0.5 * u;
  rr(ctx, px, py, pw, ph, 1.6 * u);
  ctx.stroke();
  // foil sheen for SSR and above (gold for SSR, prismatic for UR/LR)
  if (s.r >= 3) {
    ctx.save();
    rr(ctx, x, y, w, h, 4.6 * u);
    ctx.clip();
    ctx.globalCompositeOperation = 'overlay';
    const sh = ctx.createLinearGradient(x, y, x + w, y + h);
    const cols = s.r === 3 ? ['rgba(255,236,170,0)', 'rgba(255,236,170,.55)', 'rgba(255,236,170,0)'] : ['rgba(255,120,170,0)', 'rgba(255,226,122,.45)', 'rgba(122,255,192,.45)', 'rgba(122,200,255,.45)', 'rgba(196,138,255,0)'];
    cols.forEach((c, i) => sh.addColorStop(0.25 + (0.4 * i) / (cols.length - 1), c));
    ctx.fillStyle = sh;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }
  let ty = py + ph + 5 * u;
  ctx.textAlign = 'center';
  if (!compact && s.en) {
    ctx.font = `700 ${3.4 * u}px ${DISPLAY}`;
    ctx.letterSpacing = `${0.4 * u}px`;
    ctx.fillStyle = '#e8d6a4';
    ctx.fillText(s.en.toUpperCase().slice(0, 34), ix + iw / 2, ty);
    ctx.letterSpacing = '0px';
    ty += 5 * u;
  }
  ctx.font = `italic 600 ${(compact ? 5 : 4) * u}px ${LATIN}`;
  ctx.fillStyle = '#cfd9d2';
  ctx.fillText(s.sci, ix + iw / 2, ty);
  if (!compact) {
    ty += 5.5 * u;
    ctx.font = `500 ${2.65 * u}px ${SANS}`;
    ctx.fillStyle = '#a9bbb0';
    const tax = [s.cls, s.ord, s.fam].filter(Boolean).join(' · ');
    ctx.fillText(tax, ix + iw / 2, ty);
    ctx.strokeStyle = 'rgba(216,183,101,.3)';
    ctx.lineWidth = 0.2 * u;
    ctx.beginPath(); ctx.moveTo(ix + 4 * u, ty - 2.4 * u); ctx.lineTo(ix + iw - 4 * u, ty - 2.4 * u); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ix + 4 * u, ty + 2.4 * u); ctx.lineTo(ix + iw - 4 * u, ty + 2.4 * u); ctx.stroke();
    // description (wrap 3 lines)
    if (s.d) {
      ctx.textAlign = 'left';
      ctx.font = `500 ${3.05 * u}px ${SANS}`;
      ctx.fillStyle = '#e5dcc4';
      const maxW = iw - 7.2 * u;
      let line = '';
      let ly = ty + 6 * u;
      let lines = 0;
      for (const ch of s.d) {
        if (ctx.measureText(line + ch).width > maxW) {
          lines++;
          if (lines === 3) { ctx.fillText(line.slice(0, -1) + '…', ix + 3.6 * u, ly); line = ''; break; }
          ctx.fillText(line, ix + 3.6 * u, ly);
          line = ch;
          ly += 4.7 * u;
        } else line += ch;
      }
      if (line) ctx.fillText(line, ix + 3.6 * u, ly);
    }
  }
  // footer
  ctx.textAlign = 'left';
  ctx.font = `500 ${2.2 * u}px ${SANS}`;
  ctx.fillStyle = 'rgba(214,222,216,.65)';
  ctx.fillText(`Photo © ${s.cr} · ${licenseShort(s.lic)}`.slice(0, 60), ix + 3.2 * u, iy + ih - 3 * u);
  ctx.textAlign = 'right';
  ctx.font = `700 ${2.2 * u}px ${DISPLAY}`;
  ctx.fillStyle = '#d8b765';
  ctx.fillText('LIFE PACK', ix + iw - 3.2 * u, iy + ih - 3 * u);
  ctx.textBaseline = 'alphabetic';
  return h;
}

function toBlob(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('画像の生成に失敗しました'))), 'image/png'));
}

async function present(canvas: HTMLCanvasElement, text: string, filename: string, title: string) {
  const blob = await toBlob(canvas);
  shareStore.set({ url: URL.createObjectURL(blob), blob, text, filename, title });
}

async function guarded(fn: () => Promise<void>) {
  store.toast({ title: '共有', body: '画像を作成しています…', tone: 'info' });
  try { await fn(); } catch (e) {
    console.warn(e);
    store.toast({ title: 'エラー', body: '共有画像を作成できませんでした', tone: 'error' });
  }
}

export function shareCard(s: Species) {
  return guarded(async () => {
    await ensureFonts();
    const W = 1080, H = 1350;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d')!;
    background(ctx, W, H);
    brand(ctx, W, 110);
    const img = await loadImage(photoUrl(s.ph, s.px, 'large')) ?? await loadImage(photoUrl(s.ph, s.px, 'medium'));
    const cw = 640;
    await drawCard(ctx, s, (W - cw) / 2, 190, cw, img);
    const info = RARITY_INFO[s.r];
    ctx.textAlign = 'center';
    ctx.font = `700 30px ${SERIF}`;
    ctx.fillStyle = '#efe6cf';
    ctx.fillText(`${info.key}「${s.ja}」を発見！`, W / 2, 1150);
    ctx.font = `500 21px ${SANS}`;
    ctx.fillStyle = '#a9bbb0';
    ctx.fillText(s.reg.length ? `生息地域（観察記録）: ${s.reg.map((r) => REGION_LABEL[r]).join('・')}` : '', W / 2, 1192);
    ctx.font = `500 18px ${SANS}`;
    ctx.fillStyle = 'rgba(214,222,216,.7)';
    ctx.fillText(`Photo: © ${s.cr} (${licenseShort(s.lic)}) via iNaturalist · Data: iNaturalist / Wikidata / Wikipedia`, W / 2, 1258);
    ctx.fillText(`レアリティはゲーム独自の評価です · ${appUrl().replace(/^https?:\/\//, '').slice(0, 60)}`, W / 2, 1288);
    const text = `【${info.key}】「${s.ja}」（${s.sci}）をゲット！\n#LIFEPACK #生き物図鑑ガチャ`;
    await present(c, text, `lifepack-${pad(s.no)}-${s.sci.replace(/\s+/g, '_')}.png`, `${s.ja}のカード`);
  });
}

export function shareTenPull(r: PullResult) {
  return guarded(async () => {
    await ensureFonts();
    const W = 1200, H = 1240;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d')!;
    background(ctx, W, H);
    brand(ctx, W, 100, 0.9);
    const imgs = await Promise.all(r.cards.map((cd) => loadImage(photoUrl(cd.species.ph, cd.species.px, 'small'))));
    const cw = 196, gap = 22;
    const x0 = (W - (cw * 5 + gap * 4)) / 2;
    for (let i = 0; i < r.cards.length; i++) {
      const col = i % 5, row = Math.floor(i / 5);
      const x = x0 + col * (cw + gap), y = 180 + row * (cw * 88 / 63 + 34);
      await drawCard(ctx, r.cards[i].species, x, y, cw, imgs[i], true);
      if (r.cards[i].isNew) {
        ctx.save();
        ctx.translate(x + 8, y + 8);
        ctx.rotate(-0.2);
        ctx.fillStyle = '#d91f3c';
        rr(ctx, -10, -14, 64, 26, 5);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = `900 17px ${DISPLAY}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('NEW', 22, 0);
        ctx.restore();
        ctx.textBaseline = 'alphabetic';
      }
    }
    const best = Math.max(...r.cards.map((x) => x.species.r));
    const nNew = r.cards.filter((x) => x.isNew).length;
    ctx.textAlign = 'center';
    ctx.font = `700 30px ${SERIF}`;
    ctx.fillStyle = '#efe6cf';
    ctx.fillText(`10連の結果 — NEW ${nNew}種 · 最高 ${RARITY_INFO[best].key}`, W / 2, 1000);
    ctx.font = `500 15px ${SANS}`;
    ctx.fillStyle = 'rgba(214,222,216,.65)';
    const credits = r.cards.map((x) => `${x.species.ja}: © ${x.species.cr} (${licenseShort(x.species.lic)})`);
    for (let i = 0; i < credits.length; i += 2) {
      ctx.fillText(credits.slice(i, i + 2).join('   /   '), W / 2, 1050 + (i / 2) * 24);
    }
    ctx.fillText('Photos via iNaturalist · レアリティはゲーム独自の評価です', W / 2, 1185);
    const names = r.cards.filter((x) => x.species.r >= 3).map((x) => `${RARITY_INFO[x.species.r].key}${x.species.ja}`);
    const text = `生き物図鑑ガチャで10連！NEW ${nNew}種${names.length ? `、${names.slice(0, 3).join('・')}が出た！` : ''}\n#LIFEPACK #生き物図鑑ガチャ`;
    await present(c, text, `lifepack-10pull-${Date.now()}.png`, '10連の結果');
  });
}

export function shareCompletion() {
  return guarded(async () => {
    await ensureFonts();
    const ds = store.ds!;
    const save = store.save;
    const owned = ds.species.filter((s) => save.owned[s.id]);
    const W = 1200, H = 1200;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d')!;
    background(ctx, W, H);
    brand(ctx, W, 100, 0.9);
    const pct = (owned.length / ds.species.length) * 100;
    // ring
    const cx = 300, cy = 420, R = 150;
    ctx.lineWidth = 26;
    ctx.strokeStyle = 'rgba(255,255,255,.08)';
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    const rg = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    rg.addColorStop(0, '#f3dc95'); rg.addColorStop(1, '#9a7a32');
    ctx.strokeStyle = rg;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * pct) / 100); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fbf5e2';
    ctx.font = `900 64px ${DISPLAY}`;
    ctx.fillText(`${pct.toFixed(1)}%`, cx, cy + 10);
    ctx.font = `500 22px ${SANS}`;
    ctx.fillStyle = '#a9bbb0';
    ctx.fillText(`${owned.length.toLocaleString()} / ${ds.species.length.toLocaleString()} 種`, cx, cy + 52);
    ctx.font = `700 28px ${SERIF}`;
    ctx.fillStyle = '#efe6cf';
    ctx.fillText('図鑑完成率', cx, cy - R - 40);
    // group bars
    ctx.textAlign = 'left';
    let y = 250;
    for (const gk of GROUP_ORDER) {
      const tot = ds.meta.groupCounts[gk] ?? 0;
      const have = owned.filter((s) => s.g === gk).length;
      ctx.font = `700 22px ${SANS}`;
      ctx.fillStyle = '#efe6cf';
      ctx.fillText(GROUP_LABEL[gk], 560, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#a9bbb0';
      ctx.font = `500 20px ${SANS}`;
      ctx.fillText(`${have} / ${tot}`, 1110, y);
      ctx.textAlign = 'left';
      rr(ctx, 560, y + 12, 550, 12, 6); ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fill();
      rr(ctx, 560, y + 12, Math.max(12, (550 * have) / Math.max(1, tot)), 12, 6); ctx.fillStyle = rg; ctx.fill();
      y += 58;
    }
    // rarity counts
    const rx0 = 90;
    RARITY_INFO.forEach((ri, i) => {
      const have = owned.filter((s) => s.r === i).length;
      const x = rx0 + i * 172;
      rr(ctx, x, 690, 156, 86, 14);
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fill();
      ctx.strokeStyle = ri.color; ctx.lineWidth = 2; ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = ri.color; ctx.font = `900 28px ${DISPLAY}`;
      ctx.fillText(ri.key, x + 78, 728);
      ctx.fillStyle = '#efe6cf'; ctx.font = `500 20px ${SANS}`;
      ctx.fillText(`${have} / ${ds.meta.rarityCounts[i]}`, x + 78, 760);
    });
    // rarest owned showcase
    const top = [...owned].sort((a, b) => b.r - a.r || a.no - b.no).slice(0, 6);
    const imgs = await Promise.all(top.map((s) => loadImage(photoUrl(s.ph, s.px, 'small'))));
    top.forEach((s, i) => {
      const x = 90 + i * 172, yy = 810;
      ctx.save();
      rr(ctx, x, yy, 156, 156, 16); ctx.clip();
      ctx.fillStyle = '#12261c'; ctx.fillRect(x, yy, 156, 156);
      if (imgs[i]) cover(ctx, imgs[i]!, x, yy, 156, 156);
      ctx.restore();
      ctx.strokeStyle = RARITY_INFO[s.r].color; ctx.lineWidth = 4;
      rr(ctx, x, yy, 156, 156, 16); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillStyle = '#efe6cf'; ctx.font = `700 18px ${SANS}`;
      ctx.fillText(s.ja.slice(0, 9), x + 78, yy + 186);
    });
    ctx.textAlign = 'center';
    ctx.font = `500 13px ${SANS}`;
    ctx.fillStyle = 'rgba(214,222,216,.6)';
    const cr = top.map((s) => `${s.ja}: © ${s.cr} (${licenseShort(s.lic)})`).join('  /  ');
    ctx.fillText(cr.slice(0, 150), W / 2, 1040);
    if (cr.length > 150) ctx.fillText(cr.slice(150, 300), W / 2, 1062);
    ctx.fillText('Photos via iNaturalist · Data: iNaturalist / Wikidata / Wikipedia', W / 2, 1150);
    const text = `生き物図鑑ガチャの図鑑完成率 ${pct.toFixed(1)}%（${owned.length}/${ds.species.length}種）\n#LIFEPACK #生き物図鑑ガチャ`;
    await present(c, text, `lifepack-dex-${Date.now()}.png`, '図鑑完成率');
  });
}

export async function nativeShare(st: ShareState): Promise<boolean> {
  const file = new File([st.blob], st.filename, { type: 'image/png' });
  const data: ShareData = { files: [file], text: `${st.text}\n${appUrl()}` };
  if (navigator.canShare?.(data)) {
    try { await navigator.share(data); return true; } catch { return false; }
  }
  return false;
}

export function download(st: ShareState) {
  const a = document.createElement('a');
  a.href = st.url;
  a.download = st.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function xIntent(text: string) {
  const u = `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(appUrl())}`;
  window.open(u, '_blank', 'noopener');
}
