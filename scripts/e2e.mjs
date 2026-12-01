#!/usr/bin/env node
// Browser end-to-end check with Playwright. Start a server first:
//   npm run build && npx vite preview --port 4173
//   npm run e2e            (BASE_URL=http://localhost:4173/ by default)
// Requires the `playwright` package (npm i -D playwright && npx playwright install chromium).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const BASE = process.env.BASE_URL ?? 'http://localhost:4173/';
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
const results = [];
const check = (name, ok, info = '') => {
  results.push({ name, ok });
  console.log(`${ok ? '✓' : '✗'} ${name}${info ? ` — ${info}` : ''}`);
};

// gesture-required autoplay = how mobile browsers behave
const browser = await chromium.launch({ proxy, args: ['--autoplay-policy=user-gesture-required'] });
const errors = [];
async function newPage(opts = {}) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return { ctx, page };
}
const points = async (p) => Number((await p.getByRole('button', { name: /所持ポイント/ }).getAttribute('aria-label')).match(/(\d+)pt/)[1]);
const setSave = (p, save) => p.evaluate((s) => localStorage.setItem('lifepack.save', JSON.stringify(s)), save);

try {
  // ---------- phone ----------
  const { ctx, page } = await newPage({ ...devices['iPhone 13'] });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  check('home renders pack', await page.getByRole('button', { name: /パックを開封する/ }).isVisible());
  const noHScroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  check('no horizontal scroll on phone', noHScroll);

  // single pull, full animation
  await page.getByRole('button', { name: /パックを開封する/ }).click({ force: true });
  await page.getByText('タップして開封').waitFor();
  check('sound is enabled after the first tap (mobile autoplay policy)', (await page.evaluate(() => window.__lifepackAudioState?.())) === 'running');
  await page.mouse.click(195, 420);
  await page.getByText('タップしてめくる').waitFor({ timeout: 6000 });
  await page.mouse.click(195, 420);
  await page.getByRole('button', { name: 'もう1回引く' }).waitFor({ timeout: 6000 });
  check('full opening sequence reaches result', true);
  await page.getByRole('button', { name: '閉じる' }).last().click({ force: true });
  const p1 = await points(page);
  check('points awarded for first pull (1 + 5 + achievements)', p1 >= 6, `${p1}pt`);

  // persistence
  await page.reload({ waitUntil: 'networkidle' });
  check('points survive reload', (await points(page)) === p1);

  // locked pack preview: tapping a locked tab shows it faded with a lock + unlock button, no draw
  const pulls0 = await page.evaluate(() => JSON.parse(localStorage.getItem('lifepack.save')).stats.pulls);
  await page.getByRole('button', { name: /^深海生物パック（\d+ptで解放）$/ }).click();
  await page.getByRole('button', { name: /^深海生物パック（未解放・\d+ptで解放）$/ }).waitFor();
  check('locked pack can be previewed with lock', await page.getByRole('button', { name: /ptで解放する$/ }).first().isVisible());
  await page.getByRole('button', { name: /^深海生物パック（未解放/ }).click({ force: true });
  await page.getByRole('button', { name: '解放する', exact: true }).waitFor();
  await page.getByRole('button', { name: 'やめる' }).click();
  const pulls1 = await page.evaluate(() => JSON.parse(localStorage.getItem('lifepack.save')).stats.pulls);
  check('tapping a locked pack does not draw', pulls1 === pulls0);
  await page.getByRole('button', { name: /^全生き物パック$/ }).click();
  await page.getByRole('button', { name: '全生き物パックを開封する' }).waitFor();

  // skip works
  await page.getByRole('button', { name: /パックを開封する/ }).click({ force: true });
  await page.getByRole('button', { name: /スキップ/ }).click();
  await page.getByRole('button', { name: 'もう1回引く' }).waitFor({ timeout: 3000 });
  check('skip jumps to result', true);
  await page.getByRole('button', { name: '閉じる' }).last().click({ force: true });

  // shop: unlock 10-pull + mammals pack
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('lifepack.save')));
  save.points = 1000;
  await setSave(page, save);
  await page.goto(`${BASE}#/shop`, { waitUntil: 'networkidle' });
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /^10連開封を150ptで解放$/ }).click();
  check('10-pull unlock deducts 150pt', (await points(page)) === 850);
  const mammals = page.getByRole('button', { name: /^哺乳類パックを\d+ptで解放$/ });
  const cost = Number((await mammals.getAttribute('aria-label')).match(/(\d+)pt/)[1]);
  await mammals.click();
  await page.getByRole('button', { name: '交換する' }).click();
  check(`pack unlock deducts its price (${cost}pt)`, (await points(page)) === 850 - cost);

  // 10-pull
  await page.goto(`${BASE}#/gacha`);
  await page.getByRole('button', { name: /パックを開封する/ }).waitFor();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: '10連で引く' }).click({ force: true });
  await page.getByRole('button', { name: /スキップ/ }).click();
  const cards = await page.locator('.lp-card').count();
  check('10-pull shows 10 cards', cards >= 10, `${cards} cards`);
  await page.getByRole('button', { name: '共有' }).click();
  await page.getByRole('img', { name: '共有用画像のプレビュー' }).waitFor({ timeout: 20000 });
  check('share image (canvas PNG with photos) generated', true);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '閉じる' }).last().click({ force: true });

  // dex search + detail
  await page.goto(`${BASE}#/dex`);
  await page.waitForTimeout(500);
  check('no horizontal scroll on dex (phone)', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await page.getByRole('textbox', { name: '生き物を検索' }).fill('Panthera');
  await page.waitForTimeout(400);
  const hits = await page.locator('main').getByText(/ライオン|トラ|ヒョウ|ジャガー|ユキヒョウ/).count();
  check('dex search finds Panthera species', hits > 0, `${hits}`);
  // showcase: put a card in a case from the detail view and see it on the shelf
  await page.getByRole('textbox', { name: '生き物を検索' }).fill('');
  await page.getByRole('button', { name: '所持', exact: true }).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: /の詳細$/ }).first().click({ force: true });
  await page.getByRole('button', { name: /ケースに入れて飾る/ }).click();
  await page.getByRole('button', { name: '閉じる', exact: true }).first().click();
  await page.getByRole('button', { name: /^飾り棚/ }).click();
  await page.locator('.slab').first().waitFor({ timeout: 5000 }).catch(() => {});
  check('card shown in a display case on the shelf', (await page.locator('.slab').count()) === 1);
  await ctx.close();

  // ---------- image failure ----------
  const { ctx: c2, page: p2 } = await newPage({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block' });
  await p2.route(/inaturalist-open-data/, (r) => r.abort());
  await p2.goto(BASE, { waitUntil: 'domcontentloaded' });
  await p2.getByRole('button', { name: /パックを開封する/ }).waitFor();
  await p2.getByRole('button', { name: /パックを開封する/ }).click({ force: true });
  await p2.getByRole('button', { name: /スキップ/ }).click();
  await p2.getByText('写真を読み込めませんでした').first().waitFor({ timeout: 5000 });
  check('card still renders when photos fail to load', true);
  await c2.close();
  // image errors are expected in that context; drop them
  for (let i = errors.length - 1; i >= 0; i--) if (/ERR_FAILED|net::/.test(errors[i])) errors.splice(i, 1);

  check('no console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
} catch (e) {
  check('unexpected failure', false, e.message);
  for (const ctx of browser.contexts()) for (const pg of ctx.pages()) await pg.screenshot({ path: process.env.E2E_FAIL_SHOT ?? 'e2e-failure.png' }).catch(() => {});
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
