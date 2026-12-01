import { memo, useRef, type CSSProperties, type PointerEvent } from 'react';
import type { Species } from '../data/types';
import { RARITY_INFO } from '../game/rarity';
import { pad } from '../game/labels';
import { Card, Emblem } from './Card';

/** A card sealed in a clear acrylic display case with a printed label (LIFE PACK's own design). */
function SlabImpl({ s, obtainedAt, tilt = false, compact = true }: { s: Species; obtainedAt?: number; tilt?: boolean; compact?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const info = RARITY_INFO[s.r];
  const year = obtainedAt ? new Date(obtainedAt).getFullYear() : '';
  // deterministic "serial" from the species id (purely decorative, not a real certificate)
  const serial = `LP-${pad(s.no)}-${String(s.id).padStart(7, '0').slice(-7)}`;

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!tilt || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    ref.current.style.setProperty('--gx', `${x * 100}%`);
    ref.current.style.setProperty('--gy', `${y * 100}%`);
    ref.current.style.transform = `perspective(1000px) rotateY(${(x - 0.5) * 14}deg) rotateX(${(0.5 - y) * 12}deg)`;
  };
  const onLeave = () => {
    if (!ref.current) return;
    ref.current.style.transform = '';
    ref.current.style.setProperty('--gx', '30%');
    ref.current.style.setProperty('--gy', '20%');
  };

  return (
    <div
      ref={ref}
      className="slab"
      style={{ '--rc': info.color, transition: 'transform .25s ease-out' } as CSSProperties}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      role="img"
      aria-label={`ケースに入った${s.ja}（${info.key}）`}
    >
      <div className="slab__shell">
        <div className="slab__label">
          <div className="slab__label-main">
            <div className="slab__brand">
              <Emblem size="5.4cqw" />
              <span>LIFE PACK</span>
            </div>
            <div className="slab__name">{s.ja}</div>
            <div className="slab__sci">{s.sci}</div>
            <div className="slab__meta">No.{pad(s.no)}{year ? ` · ${year}` : ''}</div>
          </div>
          <div className="slab__grade">
            <span className="slab__grade-name">{info.name.replace('ダブル', 'W')}</span>
            <span className="slab__grade-key">{info.key}</span>
          </div>
          <div className="slab__serial">
            <span className="slab__barcode" aria-hidden />
            {serial}
          </div>
        </div>
        <div className="slab__well">
          <div className="slab__card">
            <Card s={s} compact={compact} imgSize={compact ? 'small' : 'medium'} eager={!compact} />
          </div>
        </div>
      </div>
      <div className="slab__glare" />
    </div>
  );
}

export const Slab = memo(SlabImpl);
