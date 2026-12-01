import { useDeferredValue, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Species } from '../data/types';
import { store, useGame } from '../store/gameStore';
import { ui } from '../store/ui';
import { Slab } from '../components/Slab';
import { Modal } from '../components/Modal';
import { RARITY_INFO } from '../game/rarity';
import { photoUrl } from '../game/labels';
import { SHOWCASE_LIMIT, type ShowcaseTheme } from '../store/save';
import { CollectionTabs } from '../components/CollectionTabs';
import { play } from '../audio/sfx';

const THEMES: { key: ShowcaseTheme; label: string }[] = [
  { key: 'wood', label: '木の棚' },
  { key: 'velvet', label: 'ベルベット' },
  { key: 'museum', label: '博物館' },
];

export default function ShowcaseScreen() {
  const g = useGame();
  const ds = g.ds!;
  const byId = useMemo(() => new Map(ds.species.map((s) => [s.id, s])), [ds]);
  const items = g.save.showcase.map((id) => byId.get(id)).filter(Boolean) as Species[];
  const [picker, setPicker] = useState(false);
  const [focus, setFocus] = useState<number | null>(null);

  // responsive columns
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(360);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const cols = width < 420 ? 3 : width < 700 ? 4 : width < 980 ? 5 : 6;
  const rows: Species[][] = [];
  for (let i = 0; i < Math.max(items.length, 1); i += cols) rows.push(items.slice(i, i + cols));

  const focused = focus !== null ? byId.get(focus) : undefined;
  const fi = focus !== null ? g.save.showcase.indexOf(focus) : -1;

  return (
    <div className="px-4 pb-10 pt-5 md:px-8">
      <CollectionTabs active="showcase" />
      <section className="mt-4">
        <div className="font-display text-xs tracking-[.3em] text-gold">SHOWCASE</div>
        <h1 className="font-serif text-2xl font-extrabold">飾り棚</h1>
        <p className="text-sm text-mist">お気に入りのカードをケースに入れて飾れます（{items.length} / {SHOWCASE_LIMIT}枚）</p>
      </section>
      <section className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex overflow-hidden rounded-full border hairline text-xs">
          {THEMES.map((t) => (
            <button key={t.key} className={`px-3 py-1.5 ${g.save.showcaseTheme === t.key ? 'bg-gold font-bold text-[#1d1406]' : 'text-mist'}`} onClick={() => store.setShowcaseTheme(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
        <button className="btn-gold rounded-full px-5 py-2.5 text-sm" onClick={() => setPicker(true)}>＋ カードを選ぶ</button>
      </section>

      <div ref={ref} className={`shelf-${g.save.showcaseTheme} mt-4 overflow-hidden rounded-2xl p-4 shadow-[inset_0_0_40px_rgba(0,0,0,.35)] md:p-6`}>
        {items.length === 0 ? (
          <div className="grid min-h-[300px] place-items-center text-center">
            <div className={`max-w-xs rounded-2xl p-5 ${g.save.showcaseTheme === 'museum' ? 'bg-white/70 text-[#2a3a30]' : 'bg-black/25 text-parchment'}`}>
              <div className="text-3xl">🖼️</div>
              <p className="mt-2 font-serif text-lg font-bold">まだ何も飾っていません</p>
              <p className="mt-1 text-sm opacity-80">「カードを選ぶ」か、カード詳細の「ケースに入れて飾る」から、持っているカードを飾れます。</p>
              <button className="btn-gold mt-4 rounded-full px-5 py-2 text-sm" onClick={() => setPicker(true)}>カードを選ぶ</button>
            </div>
          </div>
        ) : (
          rows.map((row, ri) => (
            <div key={ri} className="mb-6 last:mb-0">
              <div className="grid items-end gap-3 px-1 md:gap-5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
                {row.map((s) => (
                  <motion.button
                    key={s.id}
                    layout
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={{ y: -6 }}
                    onClick={() => setFocus(s.id)}
                    className="block"
                    aria-label={`${s.ja}のケースを見る`}
                  >
                    <Slab s={s} obtainedAt={g.save.owned[s.id]?.t} />
                  </motion.button>
                ))}
              </div>
              <div className="shelf-ledge -mx-2 mt-2" />
            </div>
          ))
        )}
      </div>

      {/* enlarged case */}
      <AnimatePresence>
        {focused && (
          <motion.div className="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-5 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setFocus(null)} role="dialog" aria-modal="true" aria-label={`${focused.ja}のケース`}>
            <motion.div initial={{ scale: 0.8, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9 }} className="w-[min(78vw,380px,calc((100dvh-190px)*0.62))]" onClick={(e) => e.stopPropagation()}>
              <Slab s={focused} obtainedAt={g.save.owned[focused.id]?.t} tilt compact={false} />
              <div className="mt-4 grid grid-cols-4 gap-2">
                <button className="btn-dark rounded-full py-2.5 text-sm" disabled={fi <= 0} onClick={() => store.moveInShowcase(focused.id, -1)} aria-label="左へ移動">◀ 左へ</button>
                <button className="btn-dark rounded-full py-2.5 text-sm" disabled={fi >= g.save.showcase.length - 1} onClick={() => store.moveInShowcase(focused.id, 1)} aria-label="右へ移動">右へ ▶</button>
                <button className="btn-dark rounded-full py-2.5 text-sm" onClick={() => ui.openDetail(focused.id, g.save.showcase)}>詳細</button>
                <button className="rounded-full border border-red-300/50 py-2.5 text-sm text-red-200" onClick={() => { store.removeFromShowcase(focused.id); setFocus(null); }}>取り出す</button>
              </div>
              <button className="mt-3 w-full text-center text-sm text-mist" onClick={() => setFocus(null)}>閉じる</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {picker && <ShowcasePicker onClose={() => setPicker(false)} />}
    </div>
  );
}

/** Choose owned cards to put in cases. Tapping toggles a card on/off the shelf. */
export function ShowcasePicker({ onClose }: { onClose: () => void }) {
  const g = useGame();
  const [q, setQ] = useState('');
  const dq = useDeferredValue(q.trim().toLowerCase());
  const owned = useMemo(
    () => g.ds!.species
      .filter((s) => g.save.owned[s.id])
      .filter((s) => !dq || `${s.ja} ${s.en ?? ''} ${s.sci}`.toLowerCase().includes(dq))
      .sort((a, b) => b.r - a.r || a.no - b.no),
    [g.ds, g.save.owned, dq],
  );
  const full = g.save.showcase.length >= SHOWCASE_LIMIT;
  return (
    <Modal title={`カードを選ぶ（${g.save.showcase.length} / ${SHOWCASE_LIMIT}）`} onClose={onClose} wide>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="名前・学名で検索" className="w-full rounded-full border hairline bg-black/20 px-4 py-2.5 text-sm placeholder:text-mist/80 focus:border-gold/60 focus:outline-none" aria-label="飾るカードを検索" />
      <p className="mt-2 text-xs text-mist">タップでケースに入れる／もう一度タップで取り出す。{full && <b className="text-red-200">　飾れるのは{SHOWCASE_LIMIT}枚までです。</b>}</p>
      {owned.length === 0 ? (
        <p className="py-10 text-center text-sm text-mist">{dq ? '見つかりませんでした。' : 'まだカードを持っていません。パックを開けてみましょう。'}</p>
      ) : (
        <div className="mt-3 grid grid-cols-4 gap-2.5 sm:grid-cols-6">
          {owned.map((s) => {
            const on = g.save.showcase.includes(s.id);
            const r = RARITY_INFO[s.r];
            return (
              <button
                key={s.id}
                onClick={() => {
                  if (on) store.removeFromShowcase(s.id);
                  else {
                    const err = store.addToShowcase(s.id);
                    if (err) store.toast({ title: '飾れません', body: err, tone: 'error' });
                    else play('tap');
                  }
                }}
                className="group flex min-w-0 flex-col items-center gap-1"
                aria-pressed={on}
                aria-label={`${s.ja}${on ? '（飾っています）' : ''}`}
              >
                <span className="relative block aspect-square w-full overflow-hidden rounded-lg" style={{ boxShadow: `0 0 0 ${on ? 3 : 1.5}px ${on ? '#f3dc95' : r.color}` }}>
                  <img crossOrigin="anonymous" src={photoUrl(s.ph, s.px, 'square')} alt="" loading="lazy" className={`h-full w-full object-cover ${on ? 'opacity-60' : ''}`} />
                  <span className="absolute bottom-0 right-0 rounded-tl-md bg-black/70 px-1 font-display text-[11px] font-bold" style={{ color: r.color }}>{r.key}</span>
                  {on && <span className="absolute inset-0 grid place-items-center text-2xl font-black text-white drop-shadow">✓</span>}
                </span>
                <span className="w-full truncate text-center text-[12px] text-mist">{s.ja}</span>
              </button>
            );
          })}
        </div>
      )}
      <button className="btn-gold mt-5 w-full rounded-full py-3 text-sm" onClick={onClose}>完了</button>
    </Modal>
  );
}
