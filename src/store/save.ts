// Versioned LocalStorage save. All reads/writes are wrapped so private-mode or
// quota errors never break the game (it then runs in memory only).
import type { PackKey } from '../data/types';

export const SAVE_KEY = 'lifepack.save';
export const SAVE_VERSION = 1;

export interface OwnedEntry {
  /** copies owned */
  c: number;
  /** first obtained (epoch ms) */
  t: number;
}

export interface HistoryEntry {
  t: number;
  pack: PackKey;
  kind: string;
  ids: number[];
  newIds: number[];
  pts: number;
}

export type AnimMode = 'full' | 'short' | 'off';
export type ShowcaseTheme = 'wood' | 'velvet' | 'museum';
export const SHOWCASE_LIMIT = 30;

export interface Settings {
  anim: AnimMode;
  sfx: boolean;
  volume: number;
  haptics: boolean;
}

export interface SaveData {
  v: number;
  createdAt: number;
  points: number;
  earned: number;
  spent: number;
  owned: Record<number, OwnedEntry>;
  favorites: number[];
  unlocked: PackKey[];
  multi10: boolean;
  achievements: Record<string, number>;
  history: HistoryEntry[];
  stats: { pulls: number; byRarity: number[]; specialDraws: number; picks: number };
  settings: Settings;
  selectedPack: PackKey;
  /** cards displayed in cases on the showcase shelf (ordered species ids) */
  showcase: number[];
  showcaseTheme: ShowcaseTheme;
}

export const HISTORY_LIMIT = 300;

export function freshSave(): SaveData {
  return {
    v: SAVE_VERSION,
    createdAt: Date.now(),
    points: 0,
    earned: 0,
    spent: 0,
    owned: {},
    favorites: [],
    unlocked: ['all'],
    multi10: false,
    achievements: {},
    history: [],
    stats: { pulls: 0, byRarity: [0, 0, 0, 0, 0, 0], specialDraws: 0, picks: 0 },
    settings: { anim: 'full', sfx: true, volume: 0.6, haptics: true },
    selectedPack: 'all',
    showcase: [],
    showcaseTheme: 'wood',
  };
}

/** Validate + fill defaults. Throws on clearly invalid input (used by import). */
export function normalizeSave(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') throw new Error('セーブデータの形式が正しくありません');
  const r = raw as Partial<SaveData>;
  if (typeof r.v !== 'number' || r.v > SAVE_VERSION) throw new Error('対応していないバージョンのセーブデータです');
  const base = freshSave();
  const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : d);
  const owned: Record<number, OwnedEntry> = {};
  if (r.owned && typeof r.owned === 'object') {
    for (const [k, e] of Object.entries(r.owned)) {
      const id = Number(k);
      if (Number.isInteger(id) && e && typeof e === 'object' && num((e as OwnedEntry).c, 0) > 0) {
        owned[id] = { c: Math.floor((e as OwnedEntry).c), t: num((e as OwnedEntry).t, Date.now()) };
      }
    }
  }
  const byRarity = Array.isArray(r.stats?.byRarity) && r.stats!.byRarity.length === 6
    ? r.stats!.byRarity.map((x) => num(x, 0))
    : base.stats.byRarity;
  const unlocked = Array.isArray(r.unlocked) ? [...new Set<PackKey>(['all', ...r.unlocked])] : base.unlocked;
  return {
    v: SAVE_VERSION,
    createdAt: num(r.createdAt, base.createdAt),
    points: num(r.points, 0),
    earned: num(r.earned, 0),
    spent: num(r.spent, 0),
    owned,
    favorites: Array.isArray(r.favorites) ? r.favorites.filter((x) => Number.isInteger(x)) : [],
    unlocked,
    multi10: !!r.multi10,
    achievements: r.achievements && typeof r.achievements === 'object' ? { ...r.achievements } : {},
    history: Array.isArray(r.history) ? r.history.slice(0, HISTORY_LIMIT) : [],
    stats: {
      pulls: num(r.stats?.pulls, 0),
      byRarity,
      specialDraws: num(r.stats?.specialDraws, 0),
      picks: num(r.stats?.picks, 0),
    },
    settings: {
      anim: r.settings?.anim === 'short' || r.settings?.anim === 'off' ? r.settings.anim : 'full',
      sfx: r.settings?.sfx ?? true,
      volume: Math.min(1, num(r.settings?.volume, 0.6)),
      haptics: r.settings?.haptics ?? true,
    },
    selectedPack: (typeof r.selectedPack === 'string' && unlocked.includes(r.selectedPack as PackKey) ? r.selectedPack : 'all') as PackKey,
    showcase: Array.isArray(r.showcase) ? [...new Set(r.showcase.filter((x) => Number.isInteger(x) && owned[x]))].slice(0, SHOWCASE_LIMIT) : [],
    showcaseTheme: r.showcaseTheme === 'velvet' || r.showcaseTheme === 'museum' ? r.showcaseTheme : 'wood',
  };
}

export function loadSave(): SaveData {
  try {
    const s = localStorage.getItem(SAVE_KEY);
    if (!s) return freshSave();
    return normalizeSave(JSON.parse(s));
  } catch {
    return freshSave();
  }
}

let warned = false;
export function writeSave(data: SaveData): boolean {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch (e) {
    if (!warned) console.warn('LocalStorage への保存に失敗しました', e);
    warned = true;
    return false;
  }
}

export function exportSave(data: SaveData): string {
  return JSON.stringify({ app: 'LIFE PACK', exportedAt: new Date().toISOString(), ...data });
}
