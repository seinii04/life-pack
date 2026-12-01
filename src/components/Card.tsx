import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import type { Species } from '../data/types';
import { RARITY_INFO } from '../game/rarity';
import { GROUP_LABEL, REGION_LABEL, licenseShort, pad, photoUrl } from '../game/labels';

interface Props {
  s: Species;
  compact?: boolean;
  tilt?: boolean;
  className?: string;
  imgSize?: 'small' | 'medium' | 'large';
  eager?: boolean;
}

function nameClass(name: string, compact: boolean) {
  const n = [...name].length;
  if (n > (compact ? 8 : 10)) return 'xlong';
  if (n > (compact ? 6 : 7)) return 'long';
  return '';
}

export const SPARKLES = Array.from({ length: 9 }, (_, i) => ({
  left: `${(i * 37) % 92 + 4}%`,
  top: `${(i * 53) % 88 + 6}%`,
  delay: `${(i * 0.37) % 2.4}s`,
}));

function CardImpl({ s, compact = false, tilt = false, className = '', imgSize = 'medium', eager = false }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [imgState, setImgState] = useState<'loading' | 'ok' | 'error'>('loading');
  // progressive: a "large" card first shows the (usually cached) medium photo, then swaps in the large one
  const progressive = imgSize === 'large';
  const [hiRes, setHiRes] = useState(false);
  useEffect(() => {
    if (!progressive || imgState !== 'ok' || hiRes) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setHiRes(true);
    img.src = photoUrl(s.ph, s.px, 'large');
  }, [progressive, imgState, hiRes, s.ph, s.px]);
  const src = photoUrl(s.ph, s.px, progressive ? (hiRes ? 'large' : 'medium') : imgSize);
  const info = RARITY_INFO[s.r];
  const regions = useMemo(() => s.reg.map((r) => REGION_LABEL[r]).join('・'), [s.reg]);
  const tax = [s.cls, s.ord, s.fam].filter(Boolean).join(' · ');

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!tilt || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    const el = ref.current;
    el.style.setProperty('--mx', `${x * 100}%`);
    el.style.setProperty('--my', `${y * 100}%`);
    el.style.transform = `perspective(900px) rotateY(${(x - 0.5) * 16}deg) rotateX(${(0.5 - y) * 16}deg)`;
  };
  const onLeave = () => {
    if (!tilt || !ref.current) return;
    ref.current.style.transform = '';
    ref.current.style.setProperty('--mx', '50%');
    ref.current.style.setProperty('--my', '50%');
  };

  return (
    <div
      ref={ref}
      className={`lp-card r-${s.r} ${compact ? 'compact' : ''} ${className}`}
      style={{ '--rc': info.color, transition: 'transform .25s ease-out' } as CSSProperties}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      role="img"
      aria-label={`${s.ja}（${info.key}）`}
    >
      <div className="lp-card__frame">
        <div className="lp-card__inner">
          <div className="lp-card__head">
            <span className="lp-card__no">{pad(s.no)}</span>
            <span className={`lp-card__name ${nameClass(s.ja, compact)}`}>{s.ja}</span>
            <span className="lp-card__rar">{info.key}</span>
          </div>
          <div className={`lp-card__photo ${imgState === 'loading' ? 'is-loading' : ''}`}>
            {imgState !== 'error' && (
              <img crossOrigin="anonymous"
                src={src}
                alt={s.ja}
                loading={eager ? 'eager' : 'lazy'}
                fetchPriority={eager ? 'high' : 'auto'}
                decoding="async"
                draggable={false}
                style={{ opacity: imgState === 'ok' ? 1 : 0 }}
                onLoad={() => setImgState('ok')}
                onError={() => setImgState('error')}
              />
            )}
            {imgState === 'error' && (
              <div className="lp-card__photo-fallback">
                <span>
                  {s.sci}
                  <br />
                  <small style={{ fontStyle: 'normal', fontFamily: 'var(--font-sans)' }}>写真を読み込めませんでした</small>
                </span>
              </div>
            )}
            {!compact && <span className="lp-card__tag">{GROUP_LABEL[s.g]}</span>}
            {!compact && regions && <span className="lp-card__region">{regions}</span>}
          </div>
          <div className="lp-card__names">
            {s.en && <div className="lp-card__en">{s.en}</div>}
            <div className="lp-card__sci">{s.sci}</div>
          </div>
          <div className="lp-card__tax">{tax}</div>
          <p className="lp-card__desc">{s.d ?? '解説文は準備中です。カードをタップすると詳細と出典を確認できます。'}</p>
          <div className="lp-card__foot">
            <span className="lp-card__credit">📷 {s.cr} · {licenseShort(s.lic)}</span>
            <span className="lp-card__mark">LIFE PACK</span>
          </div>
        </div>
        <div className="lp-card__foil" />
        <div className="lp-card__sheen" />
        {s.r >= 4 && (
          <div className="lp-card__sparkle">
            {SPARKLES.slice(0, compact ? 4 : 9).map((p, i) => (
              <i key={i} style={{ left: p.left, top: p.top, animationDelay: p.delay }} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export const Card = memo(CardImpl);

export function CardBack({ glow, className = '' }: { glow?: string; className?: string }) {
  return (
    <div className={`lp-back ${className}`}>
      <div
        className="lp-back__face"
        style={glow ? { boxShadow: `0 0 8cqw ${glow}, 0 1.5cqw 5cqw rgba(0,0,0,.6), inset 0 0 0 1.6cqw #164a35, inset 0 0 0 2cqw rgba(216,183,101,.75), inset 0 0 0 2.6cqw #164a35, inset 0 0 0 2.9cqw rgba(216,183,101,.35)` } : undefined}
      >
        <div className="lp-back__sub">生き物図鑑</div>
        <div className="lp-back__emblem">
          <Emblem size="52cqw" />
        </div>
        <div className="lp-back__title gold-text">LIFE PACK</div>
      </div>
    </div>
  );
}

/** Brand emblem: a leaf within a compass ring, engraved in gold */
export function Emblem({ size = 48, className = '' }: { size?: number | string; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} aria-hidden>
      <defs>
        <linearGradient id="emb-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff1bf" />
          <stop offset=".5" stopColor="#d8b765" />
          <stop offset="1" stopColor="#8f6a24" />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="46" fill="none" stroke="url(#emb-g)" strokeWidth="1.6" />
      <circle cx="50" cy="50" r="40" fill="none" stroke="url(#emb-g)" strokeWidth=".7" strokeDasharray="1.5 3" />
      {[0, 90, 180, 270].map((a) => (
        <path key={a} d="M50 2 L53 10 L50 8 L47 10 Z" fill="url(#emb-g)" transform={`rotate(${a} 50 50)`} />
      ))}
      <path d="M50 20 C 70 30, 74 56, 50 80 C 26 56, 30 30, 50 20 Z" fill="none" stroke="url(#emb-g)" strokeWidth="2.4" />
      <path d="M50 26 L50 78" stroke="url(#emb-g)" strokeWidth="1.6" />
      {[36, 46, 56, 66].map((y, i) => (
        <g key={y} stroke="url(#emb-g)" strokeWidth="1.2" fill="none">
          <path d={`M50 ${y} Q ${58 + i} ${y - 6} ${62 - i} ${y - 10}`} />
          <path d={`M50 ${y} Q ${42 - i} ${y - 6} ${38 + i} ${y - 10}`} />
        </g>
      ))}
    </svg>
  );
}
