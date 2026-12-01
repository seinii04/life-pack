import { useDeferredValue, useMemo, useState } from 'react';
import { useGame } from '../store/gameStore';
import { ui } from '../store/ui';
import { LICENSE_LABEL, pad } from '../game/labels';

const PAGE = 120;

export default function CreditsScreen() {
  const g = useGame();
  const ds = g.ds!;
  const [q, setQ] = useState('');
  const dq = useDeferredValue(q.trim().toLowerCase());
  const [limit, setLimit] = useState(PAGE);
  const list = useMemo(
    () => ds.species.filter((s) => !dq || `${s.ja} ${s.sci} ${s.cr}`.toLowerCase().includes(dq)),
    [ds, dq],
  );
  const licCount = useMemo(() => {
    const m: Record<string, number> = {};
    for (const s of ds.species) m[s.lic] = (m[s.lic] ?? 0) + 1;
    return m;
  }, [ds]);

  return (
    <div className="px-4 pb-10 pt-5 md:px-8">
      <button className="mb-3 text-sm text-gold" onClick={() => ui.navigate('settings')}>‹ 設定に戻る</button>
      <div className="font-display text-xs tracking-[.3em] text-gold">CREDITS</div>
      <h1 className="font-serif text-2xl font-extrabold">出典・ライセンス</h1>

      <section className="panel mt-4 space-y-3 rounded-2xl p-5 text-sm leading-relaxed">
        {ds.meta.sources.map((s) => (
          <div key={s.name}>
            <a href={s.url} target="_blank" rel="noopener noreferrer" className="font-bold text-gold-bright underline">{s.name}</a>
            <span className="text-mist"> — {s.license}</span>
            <div className="text-xs text-mist">用途：{s.usage}</div>
          </div>
        ))}
        <p className="text-xs text-mist">
          写真はすべて iNaturalist に Creative Commons ライセンスで公開されたものです（「改変禁止（ND）」と「全権利保有」の写真は使用していません）。
          カード表示のためにトリミング・縮小しています。NC（非営利）ライセンスの写真を含むため、本アプリは非営利で提供されます。
        </p>
        <div className="flex flex-wrap gap-2 text-xs">
          {Object.entries(licCount).map(([k, n]) => (
            <a key={k} href={LICENSE_LABEL[k]?.url} target="_blank" rel="noopener noreferrer" className="rounded-full border hairline px-2.5 py-1">
              {LICENSE_LABEL[k]?.label ?? k} <b className="text-parchment">{n}</b>点
            </a>
          ))}
        </div>
      </section>

      <section className="mt-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-serif text-lg font-bold">写真クレジット（{ds.species.length.toLocaleString()}点）</h2>
          <input value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} placeholder="名前・撮影者で検索" className="w-48 rounded-full border hairline bg-black/40 px-3 py-1.5 text-xs" aria-label="クレジットを検索" />
        </div>
        <p className="mt-1 text-xs text-mist">未発見の生き物の名前も含まれます。詳細な帰属表示は各カードの詳細画面にあります。</p>
        <ul className="mt-3 divide-y divide-white/5 text-xs">
          {list.slice(0, limit).map((s) => (
            <li key={s.id} className="grid grid-cols-[3.5em_1fr_auto] gap-2 py-1.5">
              <span className="font-display text-mist">{pad(s.no)}</span>
              <span className="min-w-0 truncate">
                {s.ja} <i className="text-mist">{s.sci}</i> — 📷 {s.cr}
              </span>
              <a href={`https://www.inaturalist.org/photos/${s.ph}`} target="_blank" rel="noopener noreferrer" className="text-gold underline">{LICENSE_LABEL[s.lic]?.label ?? s.lic}</a>
            </li>
          ))}
        </ul>
        {list.length > limit && (
          <button className="btn-dark mx-auto mt-4 block rounded-full px-6 py-2 text-sm" onClick={() => setLimit(limit + PAGE * 3)}>さらに表示（残り{list.length - limit}件）</button>
        )}
      </section>
    </div>
  );
}
