import { useMemo } from 'react';
import { useGame } from '../store/gameStore';
import { ui } from '../store/ui';
import { RARITY_INFO } from '../game/rarity';
import { GROUP_LABEL, GROUP_ORDER, PACK_LABEL } from '../game/labels';
import { MiniCard } from '../components/MiniCard';

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="panel rounded-2xl p-4">
      <div className="text-[11px] tracking-wider text-mist">{label}</div>
      <div className="mt-1 font-display text-2xl font-black tabular-nums text-parchment">{value}</div>
      {sub && <div className="text-[11px] text-mist">{sub}</div>}
    </div>
  );
}

export default function StatsScreen() {
  const g = useGame();
  const ds = g.ds!;
  const save = g.save;
  const owned = useMemo(() => ds.species.filter((s) => save.owned[s.id]), [ds, save.owned]);
  const copies = owned.reduce((n, s) => n + save.owned[s.id].c, 0);
  const most = useMemo(() => [...owned].sort((a, b) => save.owned[b.id].c - save.owned[a.id].c).slice(0, 10), [owned, save.owned]);
  const rarest = useMemo(() => [...owned].sort((a, b) => b.r - a.r || save.owned[a.id].t - save.owned[b.id].t).slice(0, 10), [owned, save.owned]);
  const pulledTotal = save.stats.byRarity.reduce((a, b) => a + b, 0);
  const packCounts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const h of save.history) m[h.pack] = (m[h.pack] ?? 0) + h.ids.length;
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [save.history]);
  const days = Math.max(1, Math.ceil((Date.now() - save.createdAt) / 86400000));

  return (
    <div className="space-y-6 px-4 pb-10 pt-5 md:px-8">
      <div>
        <div className="font-display text-xs tracking-[.3em] text-gold">STATISTICS</div>
        <h1 className="font-serif text-2xl font-extrabold">統計</h1>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="総開封数" value={save.stats.pulls.toLocaleString()} sub={`ポイント交換 ${save.stats.specialDraws + save.stats.picks}回`} />
        <Stat label="発見した種類" value={owned.length.toLocaleString()} sub={`全${ds.species.length.toLocaleString()}種中 ${((owned.length / ds.species.length) * 100).toFixed(1)}%`} />
        <Stat label="所持カード総数" value={copies.toLocaleString()} sub={`重複 ${(copies - owned.length).toLocaleString()}枚`} />
        <Stat label="累計獲得ポイント" value={save.earned.toLocaleString()} sub={`使用 ${save.spent.toLocaleString()}pt · ${days}日目`} />
      </div>

      <section className="panel rounded-2xl p-5">
        <h2 className="mb-3 font-serif text-lg font-bold">レアリティ別の入手数</h2>
        <div className="space-y-2">
          {RARITY_INFO.map((r, i) => {
            const n = save.stats.byRarity[i];
            const ownedR = owned.filter((s) => s.r === i).length;
            return (
              <div key={r.key} className="grid grid-cols-[3em_1fr_auto] items-center gap-3 text-sm">
                <b className="font-display" style={{ color: r.color }}>{r.key}</b>
                <span className="h-2.5 overflow-hidden rounded-full bg-white/8">
                  <span className="block h-full rounded-full" style={{ width: `${pulledTotal ? (n / pulledTotal) * 100 : 0}%`, background: r.color }} />
                </span>
                <span className="w-[13em] text-right text-xs tabular-nums text-mist">
                  {n.toLocaleString()}枚（{pulledTotal ? ((n / pulledTotal) * 100).toFixed(1) : '0.0'}%）· 図鑑 {ownedR}/{ds.meta.rarityCounts[i]}
                </span>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-[11px] text-mist">入手数には確定ガチャ・指名交換も含みます。</p>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="panel rounded-2xl p-5">
          <h2 className="mb-3 font-serif text-lg font-bold">分類別の発見数</h2>
          <div className="space-y-2 text-sm">
            {GROUP_ORDER.map((k) => {
              const have = owned.filter((s) => s.g === k).length;
              const tot = ds.meta.groupCounts[k] ?? 0;
              return (
                <div key={k} className="grid grid-cols-[6em_1fr_auto] items-center gap-3">
                  <span>{GROUP_LABEL[k]}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-white/8"><span className="block h-full rounded-full bg-gradient-to-r from-gold-deep to-gold-bright" style={{ width: `${(have / Math.max(1, tot)) * 100}%` }} /></span>
                  <span className="text-xs tabular-nums text-mist">{have}/{tot}</span>
                </div>
              );
            })}
          </div>
        </section>
        <section className="panel rounded-2xl p-5">
          <h2 className="mb-3 font-serif text-lg font-bold">よく開けたパック</h2>
          {packCounts.length === 0 ? <p className="text-sm text-mist">まだ記録がありません。</p> : (
            <ul className="space-y-1.5 text-sm">
              {packCounts.map(([k, n]) => (
                <li key={k} className="flex justify-between"><span>{PACK_LABEL[k as keyof typeof PACK_LABEL] ?? k}</span><span className="tabular-nums text-mist">{n.toLocaleString()}枚</span></li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[11px] text-mist">直近{save.history.length}件の履歴から集計</p>
        </section>
      </div>

      <section className="panel rounded-2xl p-5">
        <h2 className="mb-3 font-serif text-lg font-bold">最も多く入手した生き物</h2>
        {most.length === 0 ? <p className="text-sm text-mist">まだカードがありません。</p> : (
          <div className="grid grid-cols-5 gap-3 md:grid-cols-10">
            {most.map((s) => (
              <div key={s.id} className="text-center">
                <MiniCard s={s} onClick={() => ui.openDetail(s.id, most.map((x) => x.id))} />
                <div className="text-[11px] font-bold tabular-nums text-gold-bright">×{save.owned[s.id].c}</div>
              </div>
            ))}
          </div>
        )}
      </section>
      <section className="panel rounded-2xl p-5">
        <h2 className="mb-3 font-serif text-lg font-bold">コレクションの至宝</h2>
        {rarest.length === 0 ? <p className="text-sm text-mist">まだカードがありません。</p> : (
          <div className="grid grid-cols-5 gap-3 md:grid-cols-10">
            {rarest.map((s) => <MiniCard key={s.id} s={s} onClick={() => ui.openDetail(s.id, rarest.map((x) => x.id))} />)}
          </div>
        )}
      </section>
    </div>
  );
}
