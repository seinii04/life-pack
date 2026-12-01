// Achievement definitions are generated from the dataset so thresholds never exceed
// what can actually be collected (e.g. "deep-sea ×50" becomes ×N if only N exist).
import type { Dataset, GroupKey, PackKey } from '../data/types';
import type { SaveData } from '../store/save';
import { GROUP_LABEL, PACK_LABEL } from './labels';

export type AchCategory = '発見' | '開封' | 'レアリティ' | '分類' | 'パック' | 'コレクション';

export interface AchievementDef {
  key: string;
  title: string;
  desc: string;
  cat: AchCategory;
  reward: number;
  target: number;
  progress: (c: AchContext) => number;
  /** for set achievements: member ids (lets the UI list what's missing) */
  ids?: number[];
}

export interface AchContext {
  owned: number;
  pulls: number;
  rarityOwned: number[];
  group: Record<string, number>;
  pack: Record<string, number>;
  set: Record<string, number>;
  rarityPulled: number[];
}

export function buildContext(ds: Dataset, save: SaveData, setIndex: Map<number, string[]>): AchContext {
  const c: AchContext = {
    owned: 0, pulls: save.stats.pulls, rarityOwned: [0, 0, 0, 0, 0, 0], group: {}, pack: {}, set: {},
    rarityPulled: save.stats.byRarity,
  };
  for (const s of ds.species) {
    if (!save.owned[s.id]) continue;
    c.owned++;
    c.rarityOwned[s.r]++;
    c.group[s.g] = (c.group[s.g] ?? 0) + 1;
    for (const p of s.packs) c.pack[p] = (c.pack[p] ?? 0) + 1;
    for (const k of setIndex.get(s.id) ?? []) c.set[k] = (c.set[k] ?? 0) + 1;
  }
  return c;
}

const clampTarget = (want: number, have: number) => Math.max(1, Math.min(want, have));

export function buildAchievements(ds: Dataset): AchievementDef[] {
  const total = ds.species.length;
  const defs: AchievementDef[] = [];
  const add = (d: AchievementDef) => defs.push(d);

  // 発見
  for (const [n, reward] of [[1, 5], [10, 10], [50, 30], [100, 50], [250, 100], [500, 200], [1000, 400]] as const) {
    if (n > total) continue;
    add({
      key: `dex-${n}`, title: n === 1 ? 'はじめての出会い' : `${n}種類の生き物を発見`,
      desc: n === 1 ? '最初の生き物を発見する' : `図鑑に${n}種類を登録する`, cat: '発見', reward, target: n,
      progress: (c) => c.owned,
    });
  }
  add({ key: 'dex-all', title: '生命の図鑑 完成', desc: `収録されている全${total}種を発見する`, cat: '発見', reward: 3000, target: total, progress: (c) => c.owned });

  // 開封
  for (const [n, reward] of [[10, 5], [100, 20], [500, 60], [1000, 120], [3000, 300], [10000, 800]] as const) {
    add({ key: `pull-${n}`, title: `${n.toLocaleString()}パック開封`, desc: `パックを合計${n.toLocaleString()}回開封する`, cat: '開封', reward, target: n, progress: (c) => c.pulls });
  }

  // レアリティ
  const rn = ['N', 'R', 'SR', 'SSR', 'UR', 'LR'];
  const firstReward = [0, 3, 10, 25, 60, 150];
  for (let r = 2; r <= 5; r++) {
    add({ key: `first-${rn[r]}`, title: `初めての${rn[r]}`, desc: `${rn[r]}カードを初めて手に入れる`, cat: 'レアリティ', reward: firstReward[r], target: 1, progress: (c) => c.rarityOwned[r] });
  }
  for (let r = 0; r <= 5; r++) {
    const have = ds.meta.rarityCounts[r];
    if (!have) continue;
    add({
      key: `complete-${rn[r]}`, title: `${rn[r]}コンプリート`, desc: `${rn[r]}の生き物${have}種をすべて発見する`, cat: 'レアリティ',
      reward: [300, 300, 300, 400, 500, 1000][r], target: have, progress: (c) => c.rarityOwned[r],
    });
  }

  // 分類
  const groupGoals: Record<GroupKey, number[]> = {
    mammals: [10, 50, 100], birds: [10, 50, 150], reptiles: [10, 50], amphibians: [10, 30],
    fish: [10, 50, 100], insects: [10, 50, 100], inverts: [10, 50],
  };
  for (const [g, goals] of Object.entries(groupGoals) as [GroupKey, number[]][]) {
    const have = ds.meta.groupCounts[g] ?? 0;
    const seen = new Set<number>();
    for (const want of goals) {
      const t = clampTarget(want, have);
      if (seen.has(t)) continue;
      seen.add(t);
      add({ key: `group-${g}-${t}`, title: `${GROUP_LABEL[g]}を${t}種類発見`, desc: `${GROUP_LABEL[g]}を${t}種類図鑑に登録する`, cat: '分類', reward: Math.round(10 + t * 0.6), target: t, progress: (c) => c.group[g] ?? 0 });
    }
  }

  // パック（特別パック）
  const packGoals: Partial<Record<PackKey, number>> = { deepsea: 50, japan: 100, africa: 50, rainforest: 50, polar: 25, rare: 30 };
  for (const [p, want] of Object.entries(packGoals) as [PackKey, number][]) {
    const have = ds.species.filter((s) => s.packs.includes(p)).length;
    if (!have) continue;
    const t = clampTarget(want, have);
    add({ key: `pack-${p}-${t}`, title: `${PACK_LABEL[p]}を${t}種類発見`, desc: `${PACK_LABEL[p]}パックの生き物を${t}種類発見する`, cat: 'パック', reward: Math.round(20 + t), target: t, progress: (c) => c.pack[p] ?? 0 });
  }

  // コレクション（セット）
  for (const set of ds.sets) {
    const n = set.ids.length;
    add({
      key: `set-${set.key}`, title: `${set.label}コレクション`,
      desc: `${set.label}に属する収録種${n}種をすべて集める`, cat: 'コレクション',
      reward: Math.round(Math.min(600, 15 + n * 6) * (set.kind === 'curated' ? 1.5 : 1)),
      target: n, progress: (c) => c.set[set.key] ?? 0, ids: set.ids,
    });
  }
  return defs;
}
