// Point economy. Every value here is free to tune; the UI reads from these constants.
import type { DrawKind } from './gacha';

export const EARN = {
  pull: 1,
  newSpecies: 5,
  duplicate: 1,
};

export const COST = {
  classPack: 100,
  specialPack: 200,
  multi10: 150,
};

export interface SpecialDraw {
  kind: DrawKind;
  label: string;
  sub: string;
  cost: number;
}

export const SPECIAL_DRAWS: SpecialDraw[] = [
  { kind: 'unowned', label: '未所持確定', sub: 'まだ持っていない生き物が必ず出る', cost: 50 },
  { kind: 'sr+', label: 'SR以上確定', sub: 'SR・SSR・UR・LRのどれかが出る', cost: 100 },
  { kind: 'ssr+', label: 'SSR以上確定', sub: 'SSR・UR・LRのどれかが出る', cost: 300 },
  { kind: 'ur+', label: 'UR以上確定', sub: 'UR・LRのどちらかが出る', cost: 500 },
  { kind: 'lr', label: 'LR確定', sub: '最高レアリティ LR が必ず出る', cost: 1500 },
];

/** 指名交換: price by rarity tier (N..LR) */
export const PICK_COST = [30, 60, 150, 400, 1000, 2500];
