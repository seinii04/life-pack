import { useState } from 'react';
import type { Species } from '../data/types';
import { RARITY_INFO } from '../game/rarity';
import { photoUrl } from '../game/labels';

/** Small square thumbnail with rarity rim (history, recent, achievement lists) */
export function MiniCard({ s, onClick, hidden = false }: { s: Species; onClick?: () => void; hidden?: boolean }) {
  const r = RARITY_INFO[s.r];
  const [err, setErr] = useState(false);
  return (
    <button onClick={onClick} className="group flex min-w-0 flex-col items-center gap-1" title={hidden ? '？？？' : s.ja}>
      <span
        className="relative block aspect-square w-full overflow-hidden rounded-lg bg-forest-900"
        style={{ boxShadow: `0 0 0 1.5px ${r.color}, 0 4px 10px rgba(0,0,0,.4)` }}
      >
        {hidden && <span className="absolute inset-0 grid place-items-center font-display text-lg text-white/15">?</span>}
        {!err && !hidden && <img crossOrigin="anonymous" src={photoUrl(s.ph, s.px, 'square')} alt="" loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" onError={() => setErr(true)} />}
        <span className="absolute bottom-0 right-0 rounded-tl-md bg-black/70 px-1 font-display text-[8px] font-bold" style={{ color: r.color }}>{hidden ? '' : r.key}</span>
      </span>
      <span className="w-full truncate text-center text-[10px] text-mist">{hidden ? '？？？' : s.ja}</span>
    </button>
  );
}
