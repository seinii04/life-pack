import { memo, type CSSProperties } from 'react';
import type { PackKey, PackMeta, Species } from '../data/types';
import { photoUrl } from '../game/labels';
import { Emblem } from './Card';

export const PACK_THEME: Record<PackKey, { a: string; b: string; c: string; accent: string; motif: string }> = {
  all: { a: '#0e3b2a', b: '#06170f', c: '#1f6b4a', accent: '#e8c97a', motif: '✦' },
  mammals: { a: '#6b3b16', b: '#2a1407', c: '#b2702c', accent: '#f6d08b', motif: '🐾' },
  birds: { a: '#1d4f7a', b: '#0a1d33', c: '#4f9bd3', accent: '#dff1ff', motif: '🪶' },
  reptiles: { a: '#4b5b16', b: '#1a2207', c: '#8ea33a', accent: '#efe79a', motif: '◆' },
  amphibians: { a: '#11625b', b: '#05231f', c: '#3fb59b', accent: '#c9ffe9', motif: '●' },
  fish: { a: '#0d4a7c', b: '#04172c', c: '#1f8fc8', accent: '#bff0ff', motif: '≋' },
  insects: { a: '#7a4510', b: '#2b1503', c: '#e08a1f', accent: '#ffe2a6', motif: '✣' },
  inverts: { a: '#7a1f45', b: '#2b0716', c: '#d9577f', accent: '#ffd3e2', motif: '✺' },
  deepsea: { a: '#06163a', b: '#01040d', c: '#1d3e8a', accent: '#6ff7ff', motif: '·' },
  rainforest: { a: '#0b4a1d', b: '#021306', c: '#2f8f3b', accent: '#c6ff8a', motif: '❦' },
  africa: { a: '#8a3510', b: '#2d0d03', c: '#e0752a', accent: '#ffd28a', motif: '☀' },
  japan: { a: '#8a0f1f', b: '#2a0308', c: '#d63a3a', accent: '#fff2ea', motif: '◯' },
  polar: { a: '#5b8fb3', b: '#16324a', c: '#bde3f5', accent: '#ffffff', motif: '❄' },
  rare: { a: '#3c1466', b: '#0e0420', c: '#8b4fd1', accent: '#f1d38a', motif: '✧' },
};

/** zig-zag crimp along top and bottom edges */
const CRIMP = (() => {
  const teeth = 22;
  const d = 1.6;
  const top: string[] = [];
  const bot: string[] = [];
  for (let i = 0; i <= teeth; i++) {
    const x = (i / teeth) * 100;
    top.push(`${x}% ${i % 2 ? d : 0}%`);
    bot.unshift(`${x}% ${100 - (i % 2 ? d : 0)}%`);
  }
  return `polygon(${[...top, ...bot].join(',')})`;
})();

interface Props {
  meta: PackMeta;
  hero?: Species;
  locked?: boolean;
  className?: string;
  style?: CSSProperties;
}

function PackArtImpl({ meta, hero, locked, className = '', style }: Props) {
  const t = PACK_THEME[meta.key];
  return (
    <div
      className={`pack-art ${className}`}
      style={{
        containerType: 'inline-size',
        aspectRatio: '5 / 8',
        position: 'relative',
        filter: locked ? 'grayscale(.75) brightness(.55)' : undefined,
        ...style,
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          clipPath: CRIMP,
          background: `linear-gradient(160deg, ${t.c} 0%, ${t.a} 28%, ${t.b} 70%, ${t.a} 100%)`,
          overflow: 'hidden',
        }}
      >
        {/* foil stripes */}
        <div
          style={{
            position: 'absolute', inset: 0, opacity: 0.25, mixBlendMode: 'overlay',
            background: 'repeating-linear-gradient(115deg, rgba(255,255,255,.0) 0 7cqw, rgba(255,255,255,.55) 8cqw, rgba(255,255,255,0) 10cqw 16cqw)',
          }}
        />
        {/* crimp seal bands */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '7%', background: 'repeating-linear-gradient(90deg, rgba(0,0,0,.25) 0 1.2cqw, rgba(255,255,255,.12) 1.2cqw 2.4cqw)' }} />
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '6%', background: 'repeating-linear-gradient(90deg, rgba(0,0,0,.25) 0 1.2cqw, rgba(255,255,255,.12) 1.2cqw 2.4cqw)' }} />
        {/* tear line */}
        <div style={{ position: 'absolute', left: '6%', right: '6%', top: '12.5%', borderTop: `.5cqw dashed ${t.accent}`, opacity: 0.55 }} />
        <div style={{ position: 'absolute', right: '7%', top: '8.4%', fontFamily: 'var(--font-display)', fontSize: '2.6cqw', letterSpacing: '.2em', color: t.accent, opacity: 0.7 }}>
          TEAR ▸
        </div>
        {/* brand */}
        <div style={{ position: 'absolute', top: '14.5%', width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1cqw' }}>
          <Emblem size="13cqw" />
          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: '7.4cqw', letterSpacing: '.24em', paddingLeft: '.24em', lineHeight: 1 }} className="gold-text">
            LIFE PACK
          </div>
          <div style={{ fontFamily: 'var(--font-serif)', fontSize: '3.4cqw', letterSpacing: '.5em', paddingLeft: '.5em', color: t.accent, opacity: 0.85 }}>生き物図鑑ガチャ</div>
        </div>
        {/* hero window */}
        <div
          style={{
            position: 'absolute', left: '13%', right: '13%', top: '37%', height: '38%',
            borderRadius: '40cqw 40cqw 3cqw 3cqw', overflow: 'hidden',
            boxShadow: `0 0 0 1cqw ${t.b}, 0 0 0 1.6cqw ${t.accent}, 0 3cqw 6cqw rgba(0,0,0,.5)`,
            background: `radial-gradient(circle at 50% 30%, ${t.c}, ${t.b})`,
          }}
        >
          {hero && (
            <img crossOrigin="anonymous"
              src={photoUrl(hero.ph, hero.px, 'medium')}
              alt=""
              draggable={false}
              loading="eager"
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')}
            />
          )}
          <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(180deg, transparent 55%, ${t.b}cc)` }} />
        </div>
        {/* name plate */}
        <div style={{ position: 'absolute', top: '77.5%', width: '100%', textAlign: 'center' }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '3.6cqw', letterSpacing: '.36em', paddingLeft: '.36em', color: t.accent, opacity: 0.9 }}>{meta.sub}</div>
          <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 800, fontSize: meta.name.length > 6 ? '6.6cqw' : '8.6cqw', color: '#fff', textShadow: '0 .6cqw 1.6cqw rgba(0,0,0,.6)', lineHeight: 1.25 }}>
            {meta.name}パック
          </div>
        </div>
        <div style={{ position: 'absolute', bottom: '7.5%', width: '100%', textAlign: 'center', fontSize: '2.8cqw', letterSpacing: '.18em', color: t.accent, opacity: 0.75 }}>
          1 CARD · {meta.key === 'all' ? 'ALL SPECIES' : `${t.motif} SPECIAL EDITION`}
        </div>
        {/* gloss */}
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(100deg, rgba(255,255,255,.22) 0%, transparent 22%, transparent 70%, rgba(255,255,255,.1) 85%, transparent 100%)', pointerEvents: 'none' }} />
      </div>
      {locked && (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
          <span style={{ fontSize: '18cqw', filter: 'drop-shadow(0 1cqw 2cqw #000)' }}>🔒</span>
        </div>
      )}
    </div>
  );
}

export const PackArt = memo(PackArtImpl);
