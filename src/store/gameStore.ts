// Single game store. Mutations happen synchronously and are persisted immediately,
// so reloading in the middle of an opening animation never loses a card or points.
import { useSyncExternalStore } from 'react';
import type { Dataset, PackKey, Species } from '../data/types';
import { buildPool, drawFromPool, packCost, packPool, specialPool, type DrawKind, type Pool } from '../game/gacha';
import { COST, EARN, PICK_COST, SPECIAL_DRAWS } from '../game/economy';
import { buildAchievements, buildContext, type AchievementDef } from '../game/achievements';
import {
  HISTORY_LIMIT, SHOWCASE_LIMIT, exportSave, freshSave, loadSave, normalizeSave, writeSave, type SaveData, type Settings, type ShowcaseTheme,
} from './save';

export interface DrawnCard {
  species: Species;
  isNew: boolean;
  copies: number;
  pts: number;
}

export interface PullResult {
  /** unique per draw: remounts the opening overlay so every draw gets its own animation */
  id: number;
  pack: PackKey;
  kind: DrawKind;
  cards: DrawnCard[];
  points: number;
  achievements: AchievementDef[];
}

export interface Toast { id: number; title: string; body: string; pts?: number; tone: 'ach' | 'info' | 'error' }

type Listener = () => void;

class GameStore {
  save: SaveData = loadSave();
  ds: Dataset | null = null;
  achievements: AchievementDef[] = [];
  toasts: Toast[] = [];
  private setIndex = new Map<number, string[]>();
  private pools = new Map<PackKey, Pool>();
  private listeners = new Set<Listener>();
  private toastId = 0;
  private pullSeq = 0;
  version = 0;

  subscribe = (l: Listener) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  getVersion = () => this.version;

  private commit() {
    this.save = { ...this.save };
    writeSave(this.save);
    this.version++;
    this.listeners.forEach((l) => l());
  }

  setDataset(ds: Dataset) {
    // unlock prices are derived from each pack's actual odds (see packCost)
    ds = { ...ds, packs: ds.packs.map((p) => ({ ...p, cost: packCost(ds.species, p.key) })) };
    this.ds = ds;
    this.achievements = buildAchievements(ds);
    this.setIndex.clear();
    for (const set of ds.sets) for (const id of set.ids) {
      const arr = this.setIndex.get(id) ?? [];
      arr.push(set.key);
      this.setIndex.set(id, arr);
    }
    this.pools.clear();
    // drop save entries for species no longer in the dataset? keep them (dataset may grow back)
    this.checkAchievements(true);
    this.version++;
    this.listeners.forEach((l) => l());
  }

  pool(pack: PackKey): Pool {
    let p = this.pools.get(pack);
    if (!p && this.ds) {
      p = packPool(this.ds.species, pack);
      this.pools.set(pack, p);
    }
    return p ?? buildPool([]);
  }

  isUnlocked = (pack: PackKey) => this.save.unlocked.includes(pack);

  private record(species: Species, card: DrawnCard[]): number {
    const s = this.save;
    const prev = s.owned[species.id];
    const isNew = !prev;
    s.owned = { ...s.owned, [species.id]: { c: (prev?.c ?? 0) + 1, t: prev?.t ?? Date.now() } };
    s.stats.byRarity[species.r]++;
    const pts = isNew ? EARN.newSpecies : EARN.duplicate;
    card.push({ species, isNew, copies: s.owned[species.id].c, pts });
    return pts;
  }

  private finish(pack: PackKey, kind: DrawKind, cards: DrawnCard[], points: number): PullResult {
    const s = this.save;
    s.points += points;
    s.earned += points;
    s.history = [
      { t: Date.now(), pack, kind, ids: cards.map((c) => c.species.id), newIds: cards.filter((c) => c.isNew).map((c) => c.species.id), pts: points },
      ...s.history,
    ].slice(0, HISTORY_LIMIT);
    // achievements are announced by the opening overlay after the reveal (no spoilers)
    const achievements = this.checkAchievements(false, false);
    this.commit();
    return { id: ++this.pullSeq, pack, kind, cards, points, achievements };
  }

  /** Normal pull(s) — always free. Each card also awards the +1 pull point. */
  pull(pack: PackKey, count: 1 | 10): PullResult | null {
    if (!this.ds || !this.isUnlocked(pack)) return null;
    if (count === 10 && !this.save.multi10) return null;
    const pool = this.pool(pack);
    const cards: DrawnCard[] = [];
    let pts = 0;
    for (let i = 0; i < count; i++) {
      const sp = drawFromPool(pool);
      if (!sp) break;
      this.save.stats.pulls++;
      pts += EARN.pull + this.record(sp, cards);
      cards[cards.length - 1].pts += EARN.pull;
    }
    if (!cards.length) return null;
    return this.finish(pack, 'normal', cards, pts);
  }

  specialPoolFor(kind: DrawKind): Pool {
    if (!this.ds) return buildPool([]);
    return specialPool(this.ds.species, kind, this.save.owned);
  }

  /** Point draw. Returns an error string instead of charging when it cannot be fulfilled. */
  special(kind: DrawKind): PullResult | string {
    const def = SPECIAL_DRAWS.find((d) => d.kind === kind);
    if (!this.ds || !def) return 'データを読み込み中です';
    const pool = this.specialPoolFor(kind);
    if (pool.size === 0) return kind === 'unowned' ? '未所持の生き物がいません（コンプリート済み）' : '対象の生き物がいません';
    if (this.save.points < def.cost) return 'ポイントが足りません';
    const sp = drawFromPool(pool);
    if (!sp) return '抽選に失敗しました';
    this.save.points -= def.cost;
    this.save.spent += def.cost;
    this.save.stats.specialDraws++;
    const cards: DrawnCard[] = [];
    const pts = this.record(sp, cards);
    return this.finish('all', kind, cards, pts);
  }

  /** 指名交換 */
  pick(id: number): PullResult | string {
    const sp = this.ds?.species.find((s) => s.id === id);
    if (!sp) return '生き物が見つかりません';
    const cost = PICK_COST[sp.r];
    if (this.save.points < cost) return 'ポイントが足りません';
    this.save.points -= cost;
    this.save.spent += cost;
    this.save.stats.picks++;
    const cards: DrawnCard[] = [];
    const pts = this.record(sp, cards);
    return this.finish('all', 'pick', cards, pts);
  }

  unlockPack(pack: PackKey): string | null {
    if (this.isUnlocked(pack)) return null;
    const cost = this.ds?.packs.find((p) => p.key === pack)?.cost;
    if (cost === undefined) return 'パックが見つかりません';
    if (this.save.points < cost) return 'ポイントが足りません';
    this.save.points -= cost;
    this.save.spent += cost;
    this.save.unlocked = [...this.save.unlocked, pack];
    this.save.selectedPack = pack;
    this.checkAchievements(false);
    this.commit();
    return null;
  }

  unlockMulti10(): string | null {
    if (this.save.multi10) return null;
    if (this.save.points < COST.multi10) return 'ポイントが足りません';
    this.save.points -= COST.multi10;
    this.save.spent += COST.multi10;
    this.save.multi10 = true;
    this.commit();
    return null;
  }

  selectPack(pack: PackKey) {
    if (!this.isUnlocked(pack)) return;
    this.save.selectedPack = pack;
    this.commit();
  }

  toggleFavorite(id: number) {
    const f = this.save.favorites;
    this.save.favorites = f.includes(id) ? f.filter((x) => x !== id) : [...f, id];
    this.commit();
  }

  // ---- showcase (cards displayed in cases)
  inShowcase = (id: number) => this.save.showcase.includes(id);

  addToShowcase(id: number): string | null {
    if (!this.save.owned[id]) return 'まだ持っていないカードは飾れません';
    if (this.inShowcase(id)) return null;
    if (this.save.showcase.length >= SHOWCASE_LIMIT) return `飾れるのは${SHOWCASE_LIMIT}枚までです`;
    this.save.showcase = [...this.save.showcase, id];
    this.commit();
    return null;
  }

  removeFromShowcase(id: number) {
    if (!this.inShowcase(id)) return;
    this.save.showcase = this.save.showcase.filter((x) => x !== id);
    this.commit();
  }

  /** move a displayed card by delta positions (clamped to the shelf) */
  moveInShowcase(id: number, delta: number) {
    const arr = [...this.save.showcase];
    const i = arr.indexOf(id);
    const j = Math.max(0, Math.min(arr.length - 1, i + delta));
    if (i < 0 || i === j) return;
    arr.splice(i, 1);
    arr.splice(j, 0, id);
    this.save.showcase = arr;
    this.commit();
  }

  setShowcaseTheme(theme: ShowcaseTheme) {
    this.save.showcaseTheme = theme;
    this.commit();
  }

  updateSettings(patch: Partial<Settings>) {
    this.save.settings = { ...this.save.settings, ...patch };
    this.commit();
  }

  /** Grants every newly satisfied achievement exactly once (keyed by achievement id). */
  checkAchievements(silent: boolean, announce = true): AchievementDef[] {
    if (!this.ds) return [];
    const ctx = buildContext(this.ds, this.save, this.setIndex);
    const got: AchievementDef[] = [];
    for (const a of this.achievements) {
      if (this.save.achievements[a.key]) continue;
      if (a.progress(ctx) >= a.target) {
        this.save.achievements = { ...this.save.achievements, [a.key]: Date.now() };
        this.save.points += a.reward;
        this.save.earned += a.reward;
        got.push(a);
      }
    }
    if (got.length && silent) this.commit();
    if (announce) this.announce(got);
    return got;
  }

  announce(list: AchievementDef[]) {
    if (list.length > 2) {
      const pts = list.reduce((n, a) => n + a.reward, 0);
      this.toast({ title: `実績を${list.length}件達成`, body: `${list[0].title} ほか${list.length - 1}件`, pts, tone: 'ach' });
      return;
    }
    for (const a of list) this.toast({ title: '実績解除', body: a.title, pts: a.reward, tone: 'ach' });
  }

  context() {
    return this.ds ? buildContext(this.ds, this.save, this.setIndex) : null;
  }

  toast(t: Omit<Toast, 'id'>) {
    const id = ++this.toastId;
    this.toasts = [...this.toasts, { ...t, id }].slice(-2);
    this.version++;
    this.listeners.forEach((l) => l());
    setTimeout(() => this.dismissToast(id), t.tone === 'ach' ? 4200 : 3000);
  }
  clearToasts() {
    if (!this.toasts.length) return;
    this.toasts = [];
    this.version++;
    this.listeners.forEach((l) => l());
  }
  dismissToast(id: number) {
    this.toasts = this.toasts.filter((t) => t.id !== id);
    this.version++;
    this.listeners.forEach((l) => l());
  }

  exportData() {
    return exportSave(this.save);
  }
  importData(text: string): string | null {
    try {
      this.save = normalizeSave(JSON.parse(text));
      this.checkAchievements(false);
      this.commit();
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : '読み込みに失敗しました';
    }
  }
  reset() {
    const settings = this.save.settings;
    this.save = { ...freshSave(), settings };
    this.commit();
  }
}

export const store = new GameStore();

/** Re-render on any store change */
export function useGame() {
  useSyncExternalStore(store.subscribe, store.getVersion);
  return store;
}
