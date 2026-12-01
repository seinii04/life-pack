// Pure draw logic: no React, no storage. Two-step draw:
//   1) choose a rarity tier using the pack's (renormalised) rates
//   2) choose uniformly among species of that tier in the pack's pool
import type { PackKey, Species } from '../data/types';
import { BASE_RATES } from './rarity';

export type Rng = () => number;

/** cryptographically strong uniform [0,1) */
export const cryptoRng: Rng = () => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 2 ** 32;
};

export interface Pool {
  /** species grouped by rarity tier */
  tiers: Species[][];
  /** actual probability for each tier (0..1), sums to 1 */
  rates: number[];
  size: number;
}

/** Build tier lists + renormalised rates for a set of eligible species.
 *  `allowed` restricts which tiers may be drawn (e.g. SR+ guaranteed). */
export function buildPool(species: Species[], allowed: (r: number) => boolean = () => true): Pool {
  const tiers: Species[][] = BASE_RATES.map(() => []);
  for (const s of species) if (allowed(s.r)) tiers[s.r].push(s);
  const weights = BASE_RATES.map((w, i) => (tiers[i].length > 0 ? w : 0));
  const total = weights.reduce((a, b) => a + b, 0);
  return {
    tiers,
    rates: weights.map((w) => (total > 0 ? w / total : 0)),
    size: tiers.reduce((a, t) => a + t.length, 0),
  };
}

export function drawTier(pool: Pool, rng: Rng = cryptoRng): number {
  let x = rng();
  for (let i = 0; i < pool.rates.length; i++) {
    if (pool.rates[i] <= 0) continue;
    x -= pool.rates[i];
    if (x < 0) return i;
  }
  // floating-point tail: highest non-empty tier
  for (let i = pool.rates.length - 1; i >= 0; i--) if (pool.rates[i] > 0) return i;
  return -1;
}

export function drawFromPool(pool: Pool, rng: Rng = cryptoRng): Species | null {
  if (pool.size === 0) return null;
  const t = drawTier(pool, rng);
  const tier = pool.tiers[t];
  return tier[Math.floor(rng() * tier.length)] ?? null;
}

export function packSpecies(all: Species[], pack: PackKey): Species[] {
  if (pack === 'all') return all;
  return all.filter((s) => s.packs.includes(pack));
}

export type DrawKind = 'normal' | 'unowned' | 'sr+' | 'ssr+' | 'ur+' | 'lr' | 'pick';

export const GUARANTEE_MIN_TIER: Partial<Record<DrawKind, number>> = { 'sr+': 2, 'ssr+': 3, 'ur+': 4, lr: 5 };

/** Pool for a special (point) draw. Returns null-size pool when nothing is eligible,
 *  in which case the caller must NOT charge points. */
export function specialPool(all: Species[], kind: DrawKind, owned: Record<number, unknown>): Pool {
  if (kind === 'unowned') return buildPool(all.filter((s) => !owned[s.id]));
  if (kind === 'lr') return buildPool(all, (r) => r === 5);
  const min = GUARANTEE_MIN_TIER[kind];
  if (min !== undefined) return buildPool(all, (r) => r >= min);
  return buildPool(all);
}
