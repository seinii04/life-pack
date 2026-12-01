import { useSyncExternalStore } from 'react';
import type { PullResult } from './gameStore';

export type Route = 'gacha' | 'dex' | 'showcase' | 'achievements' | 'shop' | 'stats' | 'settings' | 'credits';
const ROUTES: Route[] = ['gacha', 'dex', 'showcase', 'achievements', 'shop', 'stats', 'settings', 'credits'];

interface UiState {
  route: Route;
  opening: PullResult | null;
  /** opened from the result screen's "again" button: skip the tap-to-open wait */
  openingAuto: boolean;
  detailId: number | null;
  /** ordered ids for prev/next navigation in the detail view */
  detailList: number[] | null;
  historyOpen: boolean;
  ratesOpen: boolean;
}

function routeFromHash(): Route {
  const h = location.hash.replace(/^#\/?/, '').split('?')[0] as Route;
  return ROUTES.includes(h) ? h : 'gacha';
}

let state: UiState = { route: routeFromHash(), opening: null, openingAuto: false, detailId: null, detailList: null, historyOpen: false, ratesOpen: false };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const ui = {
  get: () => state,
  set(patch: Partial<UiState>) {
    state = { ...state, ...patch };
    emit();
  },
  navigate(route: Route) {
    if (location.hash !== `#/${route}`) location.hash = `/${route}`;
    state = { ...state, route };
    emit();
    window.scrollTo({ top: 0 });
  },
  openDetail(id: number, list?: number[]) {
    state = { ...state, detailId: id, detailList: list ?? state.detailList };
    emit();
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

window.addEventListener('hashchange', () => {
  const r = routeFromHash();
  if (r !== state.route) ui.set({ route: r });
});

export function useUi() {
  return useSyncExternalStore(ui.subscribe, ui.get);
}
