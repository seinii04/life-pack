export const RARITIES = ['N', 'R', 'SR', 'SSR', 'UR', 'LR'] as const;
export type Rarity = (typeof RARITIES)[number];

/** Base draw rates (percent). Packs that lack a tier renormalise over the tiers they have,
 *  and the UI always shows the renormalised (= actual) numbers. */
export const BASE_RATES = [50, 30, 12, 6, 1.5, 0.5];

export const RARITY_INFO: {
  key: Rarity;
  name: string;
  color: string;
  glow: string;
  text: string;
}[] = [
  { key: 'N', name: 'ノーマル', color: '#8d9692', glow: 'rgba(200,210,205,.35)', text: '#e9ece9' },
  { key: 'R', name: 'レア', color: '#3d8fd9', glow: 'rgba(80,160,255,.55)', text: '#d8ecff' },
  { key: 'SR', name: 'スーパーレア', color: '#9b5de5', glow: 'rgba(170,100,255,.6)', text: '#f0e2ff' },
  { key: 'SSR', name: 'ダブルスーパーレア', color: '#e0b043', glow: 'rgba(255,200,80,.7)', text: '#fff3cf' },
  { key: 'UR', name: 'ウルトラレア', color: '#ff5fa2', glow: 'rgba(255,120,200,.75)', text: '#fff' },
  { key: 'LR', name: 'レジェンドレア', color: '#7af0d6', glow: 'rgba(160,255,240,.85)', text: '#fff' },
];

export const rarityKey = (r: number) => RARITIES[r];
