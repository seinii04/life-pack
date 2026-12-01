// Data shapes produced by scripts/build-dataset.mjs (public/data/*.json)

export type GroupKey = 'mammals' | 'birds' | 'reptiles' | 'amphibians' | 'fish' | 'insects' | 'inverts';
export type RegionKey = 'africa' | 'asia' | 'europe' | 'northAmerica' | 'southAmerica' | 'oceania' | 'antarctic';
export type PackKey =
  | 'all' | GroupKey
  | 'deepsea' | 'rainforest' | 'africa' | 'japan' | 'polar' | 'rare';

/** Compact species record used for gacha + dex (kept small for fast load) */
export interface Species {
  /** iNaturalist taxon id — stable key used by save data */
  id: number;
  /** dex number (1-based, taxonomic order) */
  no: number;
  ja: string;
  en: string | null;
  sci: string;
  /** rarity index 0..5 = N R SR SSR UR LR */
  r: number;
  g: GroupKey;
  /** class / order / family (Japanese where available) */
  cls: string;
  ord: string | null;
  fam: string | null;
  famSci: string | null;
  reg: RegionKey[];
  packs: PackKey[];
  /** photo: open-data path id + extension */
  ph: number;
  px: string;
  /** photo credit name + license code */
  cr: string;
  lic: string;
  /** short description (Wikipedia, or composed from data when ds === 'data') */
  d: string | null;
  /** description source: absent = Wikipedia, 'data' = composed from classification/observation/IUCN records */
  ds?: 'data';
  /** detail shard index */
  sh: number;
  /** Japan endemic flag */
  je?: 1;
}

export interface DexSet {
  key: string;
  label: string;
  kind: 'family' | 'curated' | 'pack';
  ids: number[];
}

export interface PackMeta {
  key: PackKey;
  name: string;
  sub: string;
  kind: 'base' | 'class' | 'special';
  cost: number;
  hero: number; // species id used for the pack cover
  desc: string;
  basis: string; // how membership is determined (shown in UI for transparency)
}

export interface DatasetMeta {
  version: string;
  generatedAt: string;
  count: number;
  rarityCounts: number[];
  groupCounts: Record<GroupKey, number>;
  sources: { name: string; url: string; license: string; usage: string }[];
  rarityMethod: string;
}

export interface Dataset {
  meta: DatasetMeta;
  species: Species[];
  packs: PackMeta[];
  sets: DexSet[];
}

export interface Quantity { text: string; source: 'Wikidata' }

export interface SpeciesDetail {
  id: number;
  taxonomy: { rank: string; name: string; ja: string | null }[];
  length: string | null;
  height: string | null;
  mass: string | null;
  lifespan: string | null;
  diet: string | null;
  habitat: string | null;
  summary: string | null;
  /** Japanese text composed from verified records when no Japanese article exists */
  dataText?: string | null;
  ecology: string | null;
  features: string | null;
  distribution: string | null;
  conservation: { status: string; label: string; authority: string; url: string | null } | null;
  wiki: { lang: 'ja' | 'en'; title: string; url: string } | null;
  wikidata: string | null;
  inatUrl: string;
  photo: { id: number; attribution: string; license: string; licenseUrl: string; pageUrl: string };
  obs: { global: number | null; regions: Partial<Record<RegionKey | 'japan', number>> };
}
