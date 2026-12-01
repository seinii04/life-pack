import type { Dataset, SpeciesDetail } from './types';

const base = import.meta.env.BASE_URL;

export async function loadDataset(): Promise<Dataset> {
  const res = await fetch(`${base}data/dataset.json`);
  if (!res.ok) throw new Error(`データの読み込みに失敗しました (${res.status})`);
  return res.json();
}

const shardCache = new Map<number, Promise<Map<number, SpeciesDetail>>>();

/** Details are sharded (100 species per file) and fetched lazily when a card is opened. */
export function loadDetail(shard: number, id: number): Promise<SpeciesDetail | null> {
  let p = shardCache.get(shard);
  if (!p) {
    p = fetch(`${base}data/details/${shard}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json() as Promise<SpeciesDetail[]>;
      })
      .then((arr) => new Map(arr.map((d) => [d.id, d])));
    p.catch(() => shardCache.delete(shard));
    shardCache.set(shard, p);
  }
  return p.then((m) => m.get(id) ?? null);
}
