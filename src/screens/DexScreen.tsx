import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useWindowVirtualizer } from '@tanstack/react-virtual';
import type { GroupKey, Species } from '../data/types';
import { store, useGame } from '../store/gameStore';
import { ui } from '../store/ui';
import { Card } from '../components/Card';
import { Modal } from '../components/Modal';
import { RARITY_INFO } from '../game/rarity';
import { GROUP_LABEL, GROUP_ORDER, pad } from '../game/labels';
import { PICK_COST } from '../game/economy';
import { shareCompletion } from '../share/share';
import { CollectionTabs } from '../components/CollectionTabs';

type OwnFilter = 'all' | 'owned' | 'unowned';
type Sort = 'no' | 'rarity' | 'recent' | 'count';
type Breakdown = 'group' | 'pack' | 'rarity';

const SORT_LABEL: Record<Sort, string> = { no: '図鑑番号順', rarity: 'レアリティ順', recent: '入手順（新しい順）', count: '所持枚数順' };

function Bar({ label, have, total, color }: { label: string; have: number; total: number; color?: string }) {
  const pct = total ? (have / total) * 100 : 0;
  return (
    <div className="grid grid-cols-[7.5em_1fr_auto] items-center gap-3 text-xs">
      <span className="truncate text-parchment">{label}</span>
      <span className="h-2 overflow-hidden rounded-full bg-white/8">
        <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: color ?? 'linear-gradient(90deg,#9a7a32,#f3dc95)' }} />
      </span>
      <span className="w-[7.5em] text-right tabular-nums text-mist">{have}/{total} <b className="text-parchment">{pct.toFixed(0)}%</b></span>
    </div>
  );
}

export default function DexScreen() {
  const g = useGame();
  const ds = g.ds!;
  const save = g.save;
  const [q, setQ] = useState('');
  const dq = useDeferredValue(q.trim().toLowerCase());
  const [own, setOwn] = useState<OwnFilter>('all');
  const [group, setGroup] = useState<GroupKey | 'all'>('all');
  const [rar, setRar] = useState<number[]>([]);
  const [fav, setFav] = useState(false);
  const [sort, setSort] = useState<Sort>('no');
  const [breakdown, setBreakdown] = useState<Breakdown>('group');
  const [locked, setLocked] = useState<Species | null>(null);

  const total = ds.species.length;
  const ownedCount = useMemo(() => ds.species.filter((s) => save.owned[s.id]).length, [ds, save.owned]);
  const pct = (ownedCount / total) * 100;

  const list = useMemo(() => {
    const favs = new Set(save.favorites);
    let arr = ds.species.filter((s) => {
      const o = !!save.owned[s.id];
      if (own === 'owned' && !o) return false;
      if (own === 'unowned' && o) return false;
      if (group !== 'all' && s.g !== group) return false;
      if (rar.length && !rar.includes(s.r)) return false;
      if (fav && !favs.has(s.id)) return false;
      if (dq) {
        const hay = `${s.ja} ${s.en ?? ''} ${s.sci} ${s.fam ?? ''} ${s.famSci ?? ''}`.toLowerCase();
        if (!hay.includes(dq) && String(s.no) !== dq) return false;
      }
      return true;
    });
    if (sort === 'rarity') arr = [...arr].sort((a, b) => b.r - a.r || a.no - b.no);
    else if (sort === 'recent') arr = [...arr].sort((a, b) => (save.owned[b.id]?.t ?? 0) - (save.owned[a.id]?.t ?? 0) || a.no - b.no);
    else if (sort === 'count') arr = [...arr].sort((a, b) => (save.owned[b.id]?.c ?? 0) - (save.owned[a.id]?.c ?? 0) || a.no - b.no);
    return arr;
  }, [ds, save.owned, save.favorites, own, group, rar, fav, dq, sort]);

  // responsive columns
  const gridRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(360);
  useLayoutEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const gap = width < 500 ? 8 : 14;
  const cols = Math.max(3, Math.min(7, Math.floor((width + gap) / (width < 500 ? 108 : 168))));
  const cellW = (width - gap * (cols - 1)) / cols;
  const rowH = (cellW * 88) / 63 + 26 + gap;
  const rows = Math.ceil(list.length / cols);
  const [offset, setOffset] = useState(0);
  useLayoutEffect(() => {
    if (gridRef.current) setOffset(gridRef.current.getBoundingClientRect().top + window.scrollY);
  }, [width]);
  const virt = useWindowVirtualizer({ count: rows, estimateSize: () => rowH, overscan: 6, scrollMargin: offset });
  useEffect(() => virt.measure(), [rowH, virt]);

  const ids = useMemo(() => list.filter((s) => save.owned[s.id]).map((s) => s.id), [list, save.owned]);

  const breakdownRows = useMemo(() => {
    const ownedSet = (f: (s: Species) => boolean) => {
      const all = ds.species.filter(f);
      return [all.filter((s) => save.owned[s.id]).length, all.length] as const;
    };
    if (breakdown === 'group') return GROUP_ORDER.map((k) => ({ label: GROUP_LABEL[k], v: ownedSet((s) => s.g === k) }));
    if (breakdown === 'rarity') return RARITY_INFO.map((r, i) => ({ label: `${r.key} ${r.name}`, v: ownedSet((s) => s.r === i), color: r.color }));
    return ds.packs.filter((p) => p.key !== 'all').map((p) => ({ label: p.name, v: ownedSet((s) => s.packs.includes(p.key)) }));
  }, [breakdown, ds, save.owned]);

  return (
    <div className="px-4 pb-10 pt-5 md:px-8">
      <CollectionTabs active="dex" />
      <div className="h-4" />
      {/* completion header */}
      <section className="panel relative overflow-hidden rounded-3xl p-5 md:p-7">
        <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-gold/10 blur-3xl" />
        <div className="flex flex-col gap-5 md:flex-row md:items-center">
          <div className="flex items-center gap-5">
            <div className="relative h-28 w-28 flex-none">
              <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="8" />
                <circle cx="50" cy="50" r="44" fill="none" stroke="url(#dexg)" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(pct / 100) * 276.5} 276.5`} />
                <defs><linearGradient id="dexg"><stop offset="0" stopColor="#9a7a32" /><stop offset="1" stopColor="#f3dc95" /></linearGradient></defs>
              </svg>
              <div className="absolute inset-0 grid place-items-center text-center">
                <div>
                  <div className="font-display text-2xl font-black text-gold-bright">{pct.toFixed(1)}<small className="text-sm">%</small></div>
                  <div className="text-[12px] text-mist">完成率</div>
                </div>
              </div>
            </div>
            <div>
              <div className="font-display text-xs tracking-[.3em] text-gold">FIELD GUIDE</div>
              <h1 className="font-serif text-2xl font-extrabold">生き物図鑑</h1>
              <p className="mt-1 text-sm text-mist">
                発見 <b className="text-lg text-parchment tabular-nums">{ownedCount.toLocaleString()}</b> / 収録 <b className="text-parchment tabular-nums">{total.toLocaleString()}</b> 種
              </p>
              <button className="mt-2 rounded-full border hairline px-3 py-1 text-xs text-gold" onClick={() => shareCompletion()}>完成率を共有</button>
            </div>
          </div>
          <div className="flex-1 md:pl-6">
            <div className="mb-3 flex gap-1.5">
              {(['group', 'pack', 'rarity'] as Breakdown[]).map((b) => (
                <button key={b} className="chip rounded-full px-3 py-1 text-xs" aria-pressed={breakdown === b} onClick={() => setBreakdown(b)}>
                  {{ group: '分類別', pack: 'パック別', rarity: 'レアリティ別' }[b]}
                </button>
              ))}
            </div>
            <div className="space-y-1.5">
              {breakdownRows.map((r) => <Bar key={r.label} label={r.label} have={r.v[0]} total={r.v[1]} color={(r as { color?: string }).color} />)}
            </div>
          </div>
        </div>
      </section>

      {/* toolbar */}
      <section className="sticky top-14 z-20 -mx-4 mt-4 space-y-2 bg-[rgba(18,66,47,.92)] px-4 py-3 backdrop-blur-md md:-mx-8 md:px-8">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="名前・学名・科名で検索（例：ネコ科、Panthera）"
              className="w-full rounded-full border hairline bg-black/25 py-2.5 pl-10 pr-9 text-sm text-parchment placeholder:text-mist/80 focus:border-gold/60 focus:outline-none"
              aria-label="生き物を検索"
            />
            <svg viewBox="0 0 24 24" className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mist" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
            {q && <button className="absolute right-3 top-1/2 -translate-y-1/2 text-mist" onClick={() => setQ('')} aria-label="検索をクリア">✕</button>}
          </div>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="w-[8.5em] flex-none rounded-full border hairline bg-black/25 px-3 text-xs text-parchment" aria-label="並べ替え">
            {(Object.keys(SORT_LABEL) as Sort[]).map((k) => <option key={k} value={k}>{SORT_LABEL[k]}</option>)}
          </select>
        </div>
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
          {(['all', 'owned', 'unowned'] as OwnFilter[]).map((o) => (
            <button key={o} className="chip flex-none rounded-full px-3 py-1 text-xs" aria-pressed={own === o} onClick={() => setOwn(o)}>
              {{ all: 'すべて', owned: '所持', unowned: '未所持' }[o]}
            </button>
          ))}
          <button className="chip flex-none rounded-full px-3 py-1 text-xs" aria-pressed={fav} onClick={() => setFav(!fav)}>♥ お気に入り</button>
          <span className="mx-1 w-px flex-none bg-white/10" />
          {RARITY_INFO.map((r, i) => (
            <button key={r.key} className="chip flex-none rounded-full px-2.5 py-1 font-display text-[13px] font-bold" style={rar.includes(i) ? undefined : { color: r.color }} aria-pressed={rar.includes(i)} onClick={() => setRar(rar.includes(i) ? rar.filter((x) => x !== i) : [...rar, i])}>
              {r.key}
            </button>
          ))}
        </div>
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
          <button className="chip flex-none rounded-full px-3 py-1 text-xs" aria-pressed={group === 'all'} onClick={() => setGroup('all')}>全分類</button>
          {GROUP_ORDER.map((k) => (
            <button key={k} className="chip flex-none rounded-full px-3 py-1 text-xs" aria-pressed={group === k} onClick={() => setGroup(k)}>{GROUP_LABEL[k]}</button>
          ))}
        </div>
        <div className="text-[13px] text-mist">{list.length.toLocaleString()} 件</div>
      </section>

      {/* virtualised grid */}
      <div ref={gridRef} className="relative mt-3" style={{ height: virt.getTotalSize() }}>
        {list.length === 0 && <p className="py-16 text-center text-sm text-mist">条件に合う生き物はいません。</p>}
        {virt.getVirtualItems().map((row) => (
          <div
            key={row.key}
            className="absolute left-0 right-0 grid"
            style={{ top: row.start - virt.options.scrollMargin, gridTemplateColumns: `repeat(${cols}, 1fr)`, gap, height: rowH - gap }}
          >
            {list.slice(row.index * cols, row.index * cols + cols).map((s) => {
              const o = save.owned[s.id];
              const isFav = save.favorites.includes(s.id);
              return (
                <div key={s.id} className="relative">
                  {o ? (
                    <button className="block w-full transition hover:-translate-y-1" onClick={() => ui.openDetail(s.id, ids)} aria-label={`${s.ja}の詳細`}>
                      <Card s={s} compact imgSize="small" eager />
                    </button>
                  ) : (
                    <button className="block w-full" onClick={() => setLocked(s)} aria-label={`未発見 No.${s.no}`}>
                      <div className="lp-back">
                        <div className="absolute inset-0 flex flex-col items-center justify-center rounded-[4.6cqw]" style={{ background: 'linear-gradient(160deg,#235a43,#143f2d)', boxShadow: 'inset 0 0 0 1.5px rgba(216,183,101,.18)' }}>
                          <span className="font-display text-[11cqw] font-black text-white/10">?</span>
                          <span className="font-display text-[6cqw] text-mist/75">{pad(s.no)}</span>
                          <span className="mt-1 text-[6cqw] text-mist/70">{GROUP_LABEL[s.g]}</span>
                        </div>
                      </div>
                    </button>
                  )}
                  <div className="mt-1 flex items-center justify-between gap-1 px-0.5 text-[12.5px]">
                    <span className={`truncate ${o ? 'text-parchment' : 'text-mist/75'}`}>{o || dq ? s.ja : '？？？'}</span>
                    {o && (
                      <span className="flex flex-none items-center gap-1">
                        {o.c > 1 && <span className="rounded bg-white/10 px-1 tabular-nums text-mist">×{o.c}</span>}
                        <button onClick={() => store.toggleFavorite(s.id)} className={isFav ? 'text-[#ff7a9a]' : 'text-mist/70 hover:text-mist'} aria-label={isFav ? 'お気に入り解除' : 'お気に入り登録'}>♥</button>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {locked && (
        <Modal title={`No.${pad(locked.no)} ？？？`} onClose={() => setLocked(null)}>
          <p className="text-sm text-mist">
            まだ出会っていない<b className="text-parchment">{GROUP_LABEL[locked.g]}</b>です。パックを開けて見つけましょう。
          </p>
          <p className="mt-3 text-xs text-mist">
            どうしても欲しい生き物は、交換所の「指名交換」で入手できます（{PICK_COST[0]}〜{PICK_COST[5]}pt）。
          </p>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <button className="btn-dark rounded-full py-2.5 text-sm" onClick={() => setLocked(null)}>閉じる</button>
            <button className="btn-gold rounded-full py-2.5 text-sm" onClick={() => { setLocked(null); ui.navigate('gacha'); }}>パックを開ける</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
