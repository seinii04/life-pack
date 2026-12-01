// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Dataset, PackKey } from '../data/types';
import { buildPool, drawFromPool, drawTier, expectedValue, packCost, packPool, packSpecies, specialPool, tierCounts } from '../game/gacha';
import { BASE_RATES } from '../game/rarity';
import { COST, EARN, PICK_COST, SPECIAL_DRAWS } from '../game/economy';
import { store } from '../store/gameStore';
import { loadSave, normalizeSave, SAVE_KEY, SHOWCASE_LIMIT } from '../store/save';

const ds: Dataset = JSON.parse(readFileSync('public/data/dataset.json', 'utf8'));

/** deterministic RNG for statistical tests */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PACKS = ds.packs.map((p) => p.key);

describe('dataset integrity', () => {
  it('has 1,000+ species with unique ids, numbers and required fields', () => {
    expect(ds.species.length).toBeGreaterThanOrEqual(1000);
    expect(new Set(ds.species.map((s) => s.id)).size).toBe(ds.species.length);
    expect(new Set(ds.species.map((s) => s.sci)).size).toBe(ds.species.length);
    ds.species.forEach((s, i) => {
      expect(s.no).toBe(i + 1);
      expect(s.ja).toMatch(/[぀-ヿ一-鿿]/);
      expect(s.r).toBeGreaterThanOrEqual(0);
      expect(s.r).toBeLessThanOrEqual(5);
      expect(['cc0', 'cc-by', 'cc-by-sa', 'cc-by-nc', 'cc-by-nc-sa']).toContain(s.lic);
      expect(s.cr.length).toBeGreaterThan(0);
    });
  });
  it('meta counts match the species list', () => {
    const rc = [0, 0, 0, 0, 0, 0];
    ds.species.forEach((s) => rc[s.r]++);
    expect(ds.meta.rarityCounts).toEqual(rc);
    expect(ds.meta.count).toBe(ds.species.length);
  });
  it('every pack has species and its hero belongs to it', () => {
    for (const p of ds.packs) {
      const members = packSpecies(ds.species, p.key);
      expect(members.length, p.key).toBeGreaterThan(0);
      expect(members.some((s) => s.id === p.hero), `hero of ${p.key}`).toBe(true);
    }
  });
  it('set achievements reference existing species', () => {
    const ids = new Set(ds.species.map((s) => s.id));
    for (const set of ds.sets) set.ids.forEach((id) => expect(ids.has(id)).toBe(true));
  });
});

describe('draw logic', () => {
  it('pack rates sum to 1 and follow the documented composition formula', () => {
    const ref = tierCounts(ds.species);
    const G = ds.species.length;
    for (const key of PACKS) {
      const pool = packPool(ds.species, key);
      expect(pool.rates.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
      const n = pool.size;
      const w = BASE_RATES.map((b, i) => (pool.tiers[i].length ? b * Math.sqrt(pool.tiers[i].length / n / (ref[i] / G)) : 0));
      const tot = w.reduce((a, b) => a + b, 0);
      pool.rates.forEach((r, i) => expect(r, `${key} tier ${i}`).toBeCloseTo(w[i] / tot, 12));
      pool.rates.forEach((r, i) => { if (!pool.tiers[i].length) expect(r).toBe(0); });
    }
  });
  it('the all-species pack uses exactly the advertised base rates', () => {
    expect(packPool(ds.species, 'all').rates.map((r) => +(r * 100).toFixed(4))).toEqual(BASE_RATES);
    expect(buildPool(ds.species).rates.map((r) => +(r * 100).toFixed(4))).toEqual(BASE_RATES);
  });
  it('packs with rarer yields cost more (price follows expected rarity)', () => {
    const keys = PACKS.filter((k) => k !== 'all');
    const ev = (k: PackKey) => expectedValue(packPool(ds.species, k));
    for (const a of keys) for (const b of keys) if (ev(a) > ev(b)) expect(packCost(ds.species, a), `${a} vs ${b}`).toBeGreaterThanOrEqual(packCost(ds.species, b));
    expect(packCost(ds.species, 'rare')).toBeGreaterThan(packCost(ds.species, 'japan'));
    expect(packCost(ds.species, 'all')).toBe(0);
    const ssr = (k: PackKey) => packPool(ds.species, k).rates.slice(3).reduce((x, y) => x + y, 0);
    expect(ssr('rare')).toBeGreaterThan(ssr('all'));
    expect(ssr('deepsea')).toBeGreaterThan(ssr('all'));
  });
  it('observed tier frequencies match the displayed rates (200k draws, 5σ)', () => {
    const rng = mulberry32(42);
    for (const key of ['all', 'deepsea', 'polar', 'rare'] as PackKey[]) {
      const pool = packPool(ds.species, key);
      const N = 200_000;
      const counts = [0, 0, 0, 0, 0, 0];
      for (let i = 0; i < N; i++) counts[drawTier(pool, rng)]++;
      pool.rates.forEach((p, i) => {
        const sigma = Math.sqrt(N * p * (1 - p));
        expect(Math.abs(counts[i] - N * p), `${key} tier ${i}`).toBeLessThanOrEqual(5 * sigma + 1);
      });
    }
  });
  it('a pack only ever yields its own species', () => {
    const rng = mulberry32(7);
    for (const key of PACKS) {
      const pool = packPool(ds.species, key);
      for (let i = 0; i < 3000; i++) {
        const s = drawFromPool(pool, rng)!;
        if (key !== 'all') expect(s.packs).toContain(key);
      }
    }
  });
  it('guaranteed draws respect their minimum tier; unowned pool excludes owned', () => {
    const rng = mulberry32(9);
    const owned: Record<number, unknown> = {};
    ds.species.slice(0, 2000).forEach((s) => (owned[s.id] = 1));
    const p = specialPool(ds.species, 'unowned', owned);
    for (let i = 0; i < 2000; i++) expect(owned[drawFromPool(p, rng)!.id]).toBeUndefined();
    for (const [kind, min] of [['sr+', 2], ['ssr+', 3], ['ur+', 4], ['lr', 5]] as const) {
      const pool = specialPool(ds.species, kind, {});
      for (let i = 0; i < 2000; i++) expect(drawFromPool(pool, rng)!.r).toBeGreaterThanOrEqual(min);
    }
  });
});

describe('game store', () => {
  beforeEach(() => {
    localStorage.clear();
    store.setDataset(ds);
    store.reset();
  });

  it('awards pull + new-species points, then pull + duplicate points', () => {
    const r1 = store.pull('all', 1)!;
    const s = r1.cards[0].species;
    expect(r1.cards[0].isNew).toBe(true);
    const ach1 = r1.achievements.reduce((n, a) => n + a.reward, 0);
    expect(store.save.points).toBe(EARN.pull + EARN.newSpecies + ach1);
    // force a duplicate by picking the same species with enough points
    store.save.points += PICK_COST[s.r];
    const before = store.save.points;
    const r2 = store.pick(s.id);
    expect(typeof r2).not.toBe('string');
    const pr = r2 as Exclude<typeof r2, string>;
    expect(pr.cards[0].isNew).toBe(false);
    expect(pr.cards[0].copies).toBe(2);
    expect(store.save.owned[s.id].c).toBe(2);
    expect(store.save.points).toBe(before - PICK_COST[s.r] + EARN.duplicate + pr.achievements.reduce((n, a) => n + a.reward, 0));
  });

  it('10-pull requires the unlock and yields 10 cards', () => {
    expect(store.pull('all', 10)).toBeNull();
    store.save.points = COST.multi10;
    expect(store.unlockMulti10()).toBeNull();
    expect(store.save.points).toBe(0);
    const r = store.pull('all', 10)!;
    expect(r.cards).toHaveLength(10);
    expect(store.save.stats.pulls).toBe(10);
    expect(store.save.history[0].ids).toHaveLength(10);
  });

  it('locked packs cannot be pulled; unlocking costs exactly the price', () => {
    expect(store.pull('mammals', 1)).toBeNull();
    const cost = store.ds!.packs.find((p) => p.key === 'mammals')!.cost;
    expect(cost).toBe(packCost(ds.species, 'mammals'));
    store.save.points = cost - 1;
    expect(store.unlockPack('mammals')).toBe('ポイントが足りません');
    expect(store.save.unlocked).not.toContain('mammals');
    store.save.points = cost + 20;
    expect(store.unlockPack('mammals')).toBeNull();
    expect(store.save.points).toBe(20);
    const r = store.pull('mammals', 1)!;
    expect(r.cards[0].species.g).toBe('mammals');
  });

  it('point draws never charge when nothing is eligible or points are short', () => {
    for (const s of ds.species) store.save.owned[s.id] = { c: 1, t: 1 };
    store.save.points = 10_000;
    expect(store.special('unowned')).toMatch(/未所持/);
    expect(store.save.points).toBe(10_000);
    store.save.owned = {};
    store.save.points = 10;
    expect(store.special('lr')).toBe('ポイントが足りません');
    expect(store.save.points).toBe(10);
    store.save.points = SPECIAL_DRAWS.find((d) => d.kind === 'lr')!.cost;
    const r = store.special('lr');
    expect(typeof r).not.toBe('string');
    expect((r as Exclude<typeof r, string>).cards[0].species.r).toBe(5);
  });

  it('achievements are granted once only', () => {
    store.pull('all', 1);
    const keys = Object.keys(store.save.achievements);
    expect(keys).toContain('dex-1');
    const pts = store.save.points;
    expect(store.checkAchievements(false)).toHaveLength(0);
    expect(store.checkAchievements(true)).toHaveLength(0);
    expect(store.save.points).toBe(pts);
    store.save.points = 0;
    store.importData(JSON.stringify(store.save));
    expect(store.save.points).toBe(0); // re-import does not re-award
  });

  it('completion counts and copies are consistent after many pulls', () => {
    store.save.points = COST.multi10;
    store.unlockMulti10();
    for (let i = 0; i < 30; i++) store.pull('all', 10);
    const copies = Object.values(store.save.owned).reduce((n, o) => n + o.c, 0);
    expect(copies).toBe(300);
    expect(store.save.stats.byRarity.reduce((a, b) => a + b, 0)).toBe(300);
    const ctx = store.context()!;
    expect(ctx.owned).toBe(Object.keys(store.save.owned).length);
  });

  it('persists to LocalStorage and survives a reload', () => {
    store.pull('all', 1);
    const raw = localStorage.getItem(SAVE_KEY)!;
    const reloaded = loadSave();
    expect(reloaded.points).toBe(store.save.points);
    expect(Object.keys(reloaded.owned)).toEqual(Object.keys(store.save.owned));
    expect(JSON.parse(raw).v).toBe(1);
  });

  it('showcase: only owned cards, no duplicates, limit, reorder, persists', () => {
    const [a, b, c] = ds.species;
    expect(store.addToShowcase(a.id)).toMatch(/持っていない/);
    for (const s of ds.species.slice(0, SHOWCASE_LIMIT + 1)) store.save.owned[s.id] = { c: 1, t: 1 };
    expect(store.addToShowcase(a.id)).toBeNull();
    expect(store.addToShowcase(a.id)).toBeNull(); // no duplicate
    store.addToShowcase(b.id);
    store.addToShowcase(c.id);
    expect(store.save.showcase).toEqual([a.id, b.id, c.id]);
    store.moveInShowcase(c.id, -1);
    expect(store.save.showcase).toEqual([a.id, c.id, b.id]);
    store.moveInShowcase(a.id, -5); // clamped, no change
    expect(store.save.showcase[0]).toBe(a.id);
    store.removeFromShowcase(c.id);
    expect(store.save.showcase).toEqual([a.id, b.id]);
    for (const s of ds.species.slice(0, SHOWCASE_LIMIT + 1)) store.addToShowcase(s.id);
    expect(store.save.showcase).toHaveLength(SHOWCASE_LIMIT);
    expect(store.addToShowcase(ds.species[SHOWCASE_LIMIT].id)).toMatch(/まで/);
    expect(loadSave().showcase).toEqual(store.save.showcase); // persisted
    // imports drop unowned / invalid entries
    const n = normalizeSave({ v: 1, owned: { [a.id]: { c: 1, t: 1 } }, showcase: [a.id, a.id, 999999999, 'x'] });
    expect(n.showcase).toEqual([a.id]);
  });

  it('rejects malformed imports without touching current data', () => {
    store.pull('all', 1);
    const pts = store.save.points;
    expect(store.importData('not json')).toBeTruthy();
    expect(store.importData('{"v":99}')).toMatch(/バージョン/);
    expect(store.save.points).toBe(pts);
    expect(() => normalizeSave(null)).toThrow();
  });
});
