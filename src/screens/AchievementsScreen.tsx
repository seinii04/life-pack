import { useMemo, useState } from 'react';
import { useGame } from '../store/gameStore';
import { ui } from '../store/ui';
import type { AchCategory, AchievementDef } from '../game/achievements';
import { MiniCard } from '../components/MiniCard';

const CATS: (AchCategory | 'すべて')[] = ['すべて', '発見', '開封', 'レアリティ', '分類', 'パック', 'コレクション'];

export default function AchievementsScreen() {
  const g = useGame();
  const [cat, setCat] = useState<(typeof CATS)[number]>('すべて');
  const [state, setState] = useState<'all' | 'open' | 'done'>('all');
  const [open, setOpen] = useState<string | null>(null);
  const ctx = useMemo(() => g.context(), [g, g.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const byId = useMemo(() => new Map(g.ds!.species.map((s) => [s.id, s])), [g.ds]);
  const done = g.save.achievements;
  const all = g.achievements;
  const doneCount = all.filter((a) => done[a.key]).length;
  const earned = all.filter((a) => done[a.key]).reduce((n, a) => n + a.reward, 0);

  const list = useMemo(() => {
    const arr = all.filter((a) => (cat === 'すべて' || a.cat === cat) && (state === 'all' || (state === 'done') === !!done[a.key]));
    // nearly complete first among open ones, achieved last
    return arr
      .map((a) => ({ a, p: ctx ? Math.min(1, a.progress(ctx) / a.target) : 0 }))
      .sort((x, y) => Number(!!done[x.a.key]) - Number(!!done[y.a.key]) || y.p - x.p);
  }, [all, cat, state, done, ctx]);

  return (
    <div className="px-4 pb-10 pt-5 md:px-8">
      <section className="panel flex flex-wrap items-center gap-5 rounded-3xl p-5">
        <div className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-b from-gold-bright to-gold-deep text-3xl shadow-lg">🏆</div>
        <div className="flex-1">
          <div className="font-display text-xs tracking-[.3em] text-gold">ACHIEVEMENTS</div>
          <h1 className="font-serif text-2xl font-extrabold">実績</h1>
          <p className="text-sm text-mist">
            達成 <b className="text-parchment tabular-nums">{doneCount}</b> / {all.length} · 獲得 <b className="text-gold-bright tabular-nums">{earned.toLocaleString()}pt</b>
          </p>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/10 md:w-64">
          <div className="h-full bg-gradient-to-r from-gold-deep to-gold-bright" style={{ width: `${(doneCount / all.length) * 100}%` }} />
        </div>
      </section>

      <div className="sticky top-14 z-10 -mx-4 mt-4 space-y-2 bg-[rgba(18,66,47,.92)] px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
          {CATS.map((c) => (
            <button key={c} className="chip flex-none rounded-full px-3 py-1 text-xs" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>
          ))}
        </div>
        <div className="flex gap-1.5">
          {(['all', 'open', 'done'] as const).map((s) => (
            <button key={s} className="chip rounded-full px-3 py-1 text-xs" aria-pressed={state === s} onClick={() => setState(s)}>
              {{ all: 'すべて', open: '未達成', done: '達成済み' }[s]}
            </button>
          ))}
        </div>
      </div>

      <ul className="mt-3 grid gap-3 md:grid-cols-2">
        {list.map(({ a, p }) => (
          <AchievementItem key={a.key} a={a} p={p} value={ctx ? a.progress(ctx) : 0} at={done[a.key]} open={open === a.key} onToggle={() => setOpen(open === a.key ? null : a.key)} byId={byId} owned={g.save.owned} />
        ))}
      </ul>
    </div>
  );
}

function AchievementItem({ a, p, value, at, open, onToggle, byId, owned }: {
  a: AchievementDef; p: number; value: number; at?: number; open: boolean; onToggle: () => void;
  byId: Map<number, import('../data/types').Species>; owned: Record<number, unknown>;
}) {
  const achieved = !!at;
  return (
    <li className={`rounded-2xl border p-4 transition ${achieved ? 'border-gold/50 bg-gradient-to-br from-[#2c2410]/80 to-[#0b160f]/90' : 'hairline bg-black/15'}`}>
      <div className="flex items-start gap-3">
        <div className={`grid h-11 w-11 flex-none place-items-center rounded-xl text-xl ${achieved ? 'bg-gradient-to-b from-gold-bright to-gold-deep' : 'bg-white/5 grayscale'}`}>
          {{ 発見: '🔭', 開封: '📦', レアリティ: '💎', 分類: '🧬', パック: '🗺', コレクション: '📚' }[a.cat]}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className={`font-serif text-[15px] font-bold leading-snug ${achieved ? 'text-gold-bright' : 'text-parchment'}`}>{a.title}</h3>
            <span className={`flex-none rounded-full px-2 py-0.5 text-[13px] font-bold ${achieved ? 'bg-gold/20 text-gold-bright' : 'bg-white/5 text-mist'}`}>+{a.reward}pt</span>
          </div>
          <p className="mt-0.5 text-xs text-mist">{a.desc}</p>
          <div className="mt-2 flex items-center gap-2">
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
              <span className="block h-full rounded-full bg-gradient-to-r from-gold-deep to-gold-bright" style={{ width: `${p * 100}%` }} />
            </span>
            <span className="text-[13px] tabular-nums text-mist">{Math.min(value, a.target).toLocaleString()}/{a.target.toLocaleString()}</span>
          </div>
          {achieved && <p className="mt-1 text-[12.5px] text-gold/80">達成：{new Date(at!).toLocaleString('ja-JP')}</p>}
          {a.ids && (
            <button className="mt-2 text-[13px] text-gold underline-offset-2 hover:underline" onClick={onToggle}>
              {open ? '対象を閉じる ▴' : `対象の生き物を見る（${a.ids.length}種）▾`}
            </button>
          )}
        </div>
      </div>
      {open && a.ids && (
        <div className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-6">
          {a.ids.map((id) => {
            const s = byId.get(id);
            if (!s) return null;
            const has = !!owned[id];
            return <MiniCard key={id} s={s} hidden={!has} onClick={has ? () => ui.openDetail(id, a.ids!.filter((x) => owned[x])) : undefined} />;
          })}
        </div>
      )}
    </li>
  );
}
