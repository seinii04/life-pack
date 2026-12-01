import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useAnimationControls } from 'framer-motion';
import type { PullResult, DrawnCard } from '../store/gameStore';
import { store, useGame } from '../store/gameStore';
import { ui } from '../store/ui';
import { Card, CardBack } from '../components/Card';
import { PackArt, PACK_THEME } from '../components/PackArt';
import { RARITY_INFO } from '../game/rarity';
import { photoUrl } from '../game/labels';
import { play, vibrate } from '../audio/sfx';
import { shareCard, shareTenPull } from '../share/share';

type Phase = 'pack' | 'tear' | 'emerge' | 'charge' | 'back' | 'flip' | 'done';

const prefersReduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const RAINBOW = ['#ff6f9f', '#ffc36a', '#f4ff7a', '#6dffb0', '#5fd6ff', '#9b84ff', '#ff7ae6'];

/** Everything that differs by rarity lives in this table (N → LR). */
const TIER = [
  { charge: 0, caption: null, sub: '', rays: 0, rings: 0, burst: 16, spread: 180, confetti: 0, flash: 0, shake: 0 },
  { charge: 0, caption: null, sub: '', rays: 0, rings: 1, burst: 24, spread: 210, confetti: 0, flash: 0, shake: 0 },
  { charge: 650, caption: 'SUPER', sub: 'きらめきの予感', rays: 1, rings: 2, burst: 34, spread: 250, confetti: 0, flash: 0.35, shake: 0 },
  { charge: 1000, caption: 'GOLDEN', sub: '輝きの予感', rays: 2, rings: 2, burst: 48, spread: 320, confetti: 36, flash: 0.75, shake: 0 },
  { charge: 1500, caption: 'ULTRA', sub: '奇跡の予感', rays: 3, rings: 3, burst: 64, spread: 380, confetti: 60, flash: 0.9, shake: 10 },
  { charge: 2100, caption: 'LEGEND', sub: '伝説の出会い', rays: 4, rings: 4, burst: 84, spread: 440, confetti: 90, flash: 1, shake: 16 },
] as const;

const colorsFor = (r: number) => (r >= 4 ? RAINBOW : [RARITY_INFO[r].color, '#ffffff']);

/** Burst of particles from the centre */
function Burst({ r, keyId, scale = 1 }: { r: number; keyId: string | number; scale?: number }) {
  const t = TIER[r];
  const cols = colorsFor(r);
  const parts = useMemo(
    () => Array.from({ length: Math.round(t.burst * scale) }, (_, i) => {
      const a = (i / Math.round(t.burst * scale)) * Math.PI * 2 + Math.random() * 0.4;
      const d = t.spread * scale * (0.45 + Math.random() * 0.55);
      return { x: Math.cos(a) * d, y: Math.sin(a) * d, s: 4 + Math.random() * (6 + r * 1.5), delay: Math.random() * 0.12, c: cols[i % cols.length] };
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [keyId],
  );
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2 z-30">
      {parts.map((p, i) => (
        <motion.span
          key={`${keyId}-${i}`}
          className="absolute rounded-full"
          style={{ width: p.s, height: p.s, background: `radial-gradient(circle, #fff, ${p.c})`, boxShadow: `0 0 12px ${p.c}` }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
          animate={{ x: p.x, y: p.y, opacity: 0, scale: 0.2 }}
          transition={{ duration: 1.1, delay: p.delay, ease: [0.1, 0.8, 0.3, 1] }}
        />
      ))}
    </div>
  );
}

/** Expanding shockwave rings */
function Rings({ r, keyId }: { r: number; keyId: string | number }) {
  const n = TIER[r].rings;
  const cols = colorsFor(r);
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2 z-20">
      {Array.from({ length: n }, (_, i) => (
        <motion.span
          key={`${keyId}-${i}`}
          className="absolute rounded-full"
          style={{ left: -60, top: -60, width: 120, height: 120, border: `${r >= 4 ? 5 : 3}px solid ${cols[(i * 2) % cols.length]}`, boxShadow: `0 0 24px ${cols[(i * 2) % cols.length]}` }}
          initial={{ scale: 0.4, opacity: 0.95 }}
          animate={{ scale: 4.5 + i * 1.6, opacity: 0 }}
          transition={{ duration: 0.9 + i * 0.15, delay: i * 0.14, ease: 'easeOut' }}
        />
      ))}
    </div>
  );
}

/** Falling confetti / glitter for SSR and above */
function Confetti({ r, keyId }: { r: number; keyId: string | number }) {
  const cols = r >= 4 ? RAINBOW : ['#fff3c4', '#f3dc95', '#d8b765', '#ffffff'];
  const parts = useMemo(
    () => Array.from({ length: TIER[r].confetti }, (_, i) => ({
      x: Math.random() * 100,
      w: 5 + Math.random() * 7,
      h: r >= 4 ? 8 + Math.random() * 8 : 5 + Math.random() * 5,
      rot: Math.random() * 720 - 360,
      dur: 2.2 + Math.random() * 1.8,
      delay: Math.random() * 1.2,
      drift: (Math.random() - 0.5) * 120,
      c: cols[i % cols.length],
      round: r === 3 && i % 2 === 0,
    })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [keyId],
  );
  return (
    <div className="pointer-events-none absolute inset-0 z-[35] overflow-hidden">
      {parts.map((p, i) => (
        <motion.span
          key={`${keyId}-${i}`}
          className="absolute top-0"
          style={{ left: `${p.x}%`, width: p.w, height: p.h, background: p.c, borderRadius: p.round ? '50%' : 2, boxShadow: `0 0 8px ${p.c}` }}
          initial={{ y: -30, x: 0, rotate: 0, opacity: 0 }}
          animate={{ y: '105vh', x: p.drift, rotate: p.rot, opacity: [0, 1, 1, 0] }}
          transition={{ duration: p.dur, delay: p.delay, ease: 'easeIn' }}
        />
      ))}
    </div>
  );
}

/** Rotating light rays; layers increase with rarity */
function Rays({ r }: { r: number }) {
  const t = TIER[r];
  const c = RARITY_INFO[r].color;
  const bg = r >= 4
    ? 'repeating-conic-gradient(from 0deg, rgba(255,120,170,.4) 0 6deg, transparent 6deg 15deg, rgba(120,220,255,.4) 15deg 21deg, transparent 21deg 30deg, rgba(255,240,140,.4) 30deg 36deg, transparent 36deg 45deg)'
    : `repeating-conic-gradient(from 0deg, ${c}66 0 7deg, transparent 7deg ${r >= 3 ? 16 : 24}deg)`;
  const mask = { maskImage: 'radial-gradient(circle, #000 0%, transparent 55%)', WebkitMaskImage: 'radial-gradient(circle, #000 0%, transparent 55%)' };
  return (
    <>
      <motion.div
        className="pointer-events-none absolute left-1/2 top-1/2 h-[160vmax] w-[160vmax] -translate-x-1/2 -translate-y-1/2"
        initial={{ opacity: 0, rotate: 0, scale: 0.6 }}
        animate={{ opacity: Math.min(0.9, 0.3 + t.rays * 0.15), rotate: 360, scale: 1 }}
        exit={{ opacity: 0 }}
        transition={{ rotate: { repeat: Infinity, duration: r >= 4 ? 14 : 24, ease: 'linear' }, opacity: { duration: 0.6 }, scale: { duration: 0.8 } }}
        style={{ background: bg, ...mask }}
      />
      {r >= 5 && (
        <motion.div
          className="pointer-events-none absolute left-1/2 top-1/2 h-[160vmax] w-[160vmax] -translate-x-1/2 -translate-y-1/2"
          initial={{ opacity: 0, rotate: 0 }}
          animate={{ opacity: 0.55, rotate: -360 }}
          exit={{ opacity: 0 }}
          transition={{ rotate: { repeat: Infinity, duration: 9, ease: 'linear' }, opacity: { duration: 0.6 } }}
          style={{ background: 'repeating-conic-gradient(from 10deg, rgba(160,255,240,.45) 0 3deg, transparent 3deg 24deg)', ...mask }}
        />
      )}
    </>
  );
}

/** LR only: star streaks rushing outward while charging */
function Warp() {
  const streaks = useMemo(() => Array.from({ length: 40 }, () => ({ a: Math.random() * 360, d: Math.random() * 0.8, len: 60 + Math.random() * 140 })), []);
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2 z-10">
      {streaks.map((s, i) => (
        <motion.span
          key={i}
          className="absolute left-0 top-0 h-[2px] origin-left rounded-full"
          style={{ width: s.len, rotate: `${s.a}deg`, background: 'linear-gradient(90deg, transparent, #c9fff4, #fff)' }}
          initial={{ x: 0, opacity: 0 }}
          animate={{ x: [20, 520], opacity: [0, 1, 0] }}
          transition={{ duration: 0.9, delay: s.d, repeat: Infinity, ease: 'easeIn' }}
        />
      ))}
    </div>
  );
}

function FlipCard({ card, flipped, onClick, compact, glow, eager }: { card: DrawnCard; flipped: boolean; onClick?: () => void; compact?: boolean; glow?: boolean; eager?: boolean }) {
  const info = RARITY_INFO[card.species.r];
  return (
    <button onClick={onClick} className="relative block w-full [perspective:1200px]" aria-label={flipped ? `${card.species.ja}の詳細` : 'カードをめくる'}>
      <motion.div
        className="relative w-full [transform-style:preserve-3d]"
        initial={false}
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={{ duration: 0.55, ease: [0.3, 0.7, 0.2, 1] }}
      >
        <div className="[backface-visibility:hidden]">
          <CardBack glow={glow && card.species.r >= 1 ? info.glow : undefined} />
        </div>
        <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)]">
          <Card s={card.species} compact={compact} tilt={!compact} imgSize={compact ? 'small' : 'medium'} eager={eager} />
          {flipped && card.isNew && (
            <motion.span
              initial={{ scale: 2.4, opacity: 0, rotate: -18 }}
              animate={{ scale: 1, opacity: 1, rotate: -12 }}
              transition={{ delay: 0.35, type: 'spring', damping: 12 }}
              className={`absolute z-10 rounded-md border-2 border-white/90 bg-gradient-to-b from-[#ff5a5a] to-[#c3122d] font-display font-black text-white shadow-lg ${compact ? '-left-1 -top-1 px-1 text-[12px]' : '-left-3 -top-3 px-2.5 py-0.5 text-lg'}`}
            >
              NEW
            </motion.span>
          )}
        </div>
      </motion.div>
    </button>
  );
}

/** Start downloading card photos immediately so they are ready at the reveal. */
function preload(result: PullResult) {
  const size = result.cards.length > 1 ? 'small' : 'medium';
  for (const c of result.cards) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = 'high';
    img.src = photoUrl(c.species.ph, c.species.px, size);
  }
}

export function OpeningOverlay({ result, auto = false }: { result: PullResult; auto?: boolean }) {
  const g = useGame();
  const anim = g.save.settings.anim;
  const haptics = g.save.settings.haptics;
  const ten = result.cards.length > 1;
  const best = Math.max(...result.cards.map((c) => c.species.r));
  const tier = TIER[best];
  const pack = g.ds!.packs.find((p) => p.key === result.pack)!;
  const hero = g.ds!.species.find((s) => s.id === pack.hero);
  const theme = PACK_THEME[pack.key];
  const isPointDraw = result.kind !== 'normal';
  const reduced = prefersReduced();
  const shake = useAnimationControls();

  const initial: Phase = anim === 'off' || reduced ? 'done' : anim === 'short' || isPointDraw ? 'tear' : 'pack';
  const [phase, setPhase] = useState<Phase>(initial);
  const [flipped, setFlipped] = useState<boolean[]>(() => result.cards.map(() => initial === 'done'));
  const [focus, setFocus] = useState<number | null>(null);
  const [burstKey, setBurstKey] = useState(0);
  const [cardFx, setCardFx] = useState<{ i: number; k: number } | null>(null);
  const announced = useRef(false);
  const timers = useRef<number[]>([]);
  const after = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
  useEffect(() => {
    preload(result);
    store.clearToasts(); // don't let the previous draw's notices cover this reveal
    // "もう1回引く": show the pack briefly, then open it automatically
    if (auto && initial === 'pack') after(450, () => setPhase('tear'));
    return () => timers.current.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = useCallback(() => ui.set({ opening: null }), []);
  const short = anim === 'short';

  const reveal = () => {
    play('reveal', best);
    setBurstKey((k) => k + 1);
    if (best >= 3) vibrate(best >= 5 ? [60, 40, 60, 40, 160] : [40, 40, 80], haptics);
    if (tier.shake) {
      const s = tier.shake;
      void shake.start({ x: [0, -s, s, -s * 0.7, s * 0.7, -s * 0.3, 0], y: [0, s * 0.5, -s * 0.5, s * 0.3, -s * 0.3, 0], transition: { duration: 0.55 } });
    }
  };

  // phase machine
  useEffect(() => {
    if (phase === 'tear') {
      play('tear');
      vibrate(30, haptics);
      after(short ? 380 : 650, () => setPhase('emerge'));
    } else if (phase === 'emerge') {
      play('whoosh');
      after(short ? 350 : 650, () => setPhase(ten ? 'back' : tier.charge ? 'charge' : short ? 'flip' : 'back'));
    } else if (phase === 'charge') {
      play('charge');
      vibrate(best >= 4 ? [20, 60, 20, 60, 20, 60, 60] : [20, 60, 40], haptics);
      after(short ? Math.min(tier.charge, 900) : tier.charge, () => setPhase(short ? 'flip' : 'back'));
    } else if (phase === 'flip' && !ten) {
      setFlipped([true]);
      play('flip');
      after(420, () => {
        reveal();
        setPhase('done');
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // short mode for ten: auto flip all in sequence
  useEffect(() => {
    if (ten && phase === 'back' && short) flipAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const allFlipped = flipped.every(Boolean);
  useEffect(() => {
    if ((phase === 'done' || (ten && allFlipped && phase !== 'pack' && phase !== 'tear')) && !announced.current) {
      announced.current = true;
      if (ten) setPhase('done');
      after(ten ? 200 : 650, () => {
        play('coin');
        result.cards.some((c) => c.isNew) && play('new');
        store.announce(result.achievements);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, allFlipped]);

  const flipOne = (i: number) => {
    if (flipped[i]) {
      setFocus(i);
      return;
    }
    const r = result.cards[i].species.r;
    setFlipped((f) => f.map((v, j) => (j === i ? true : v)));
    play('flip');
    after(300, () => {
      play('reveal', r);
      if (r >= 1) setCardFx({ i, k: Date.now() });
      if (r >= 4 && TIER[r].shake) void shake.start({ x: [0, -8, 8, -5, 5, 0], transition: { duration: 0.4 } });
    });
    if (r >= 3) vibrate(40, haptics);
  };
  const flipAll = () => {
    const order = result.cards.map((_, i) => i).filter((i) => !flipped[i]);
    order.forEach((i, k) => after(k * 110, () => {
      setFlipped((f) => f.map((v, j) => (j === i ? true : v)));
      play('flip');
    }));
    after(order.length * 110 + 250, () => {
      play('reveal', best);
      const top = result.cards.findIndex((c) => c.species.r === best);
      if (best >= 1) setCardFx({ i: top, k: Date.now() });
    });
  };

  const skip = () => {
    timers.current.forEach(clearTimeout);
    setFlipped(result.cards.map(() => true));
    setPhase('done');
  };

  const onStageTap = () => {
    if (phase === 'pack') setPhase('tear');
    else if (phase === 'back' && !ten) setPhase('flip');
  };

  const again = () => {
    if (isPointDraw) {
      close();
      return;
    }
    const res = store.pull(result.pack, ten ? 10 : 1);
    if (res) ui.set({ opening: res, openingAuto: true });
  };

  const info = RARITY_INFO[best];
  const charging = phase === 'charge';
  const darkness = charging ? (best >= 5 ? 1 : best >= 3 ? 0.85 : 0.6) : phase === 'done' && !ten && best >= 4 ? 0.7 : 0;
  const single = result.cards[0];
  const showFx = !ten && phase === 'done' && burstKey > 0;
  const tenHasConfetti = ten && allFlipped && best >= 3 && cardFx;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden" role="dialog" aria-modal="true" aria-label="パック開封">
      {/* backdrop: bright pack-tinted stage that darkens for high-rarity charge-ups */}
      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        style={{ background: `radial-gradient(ellipse at 50% 42%, ${theme.c}ee 0%, ${theme.a}f2 45%, #0b2a1ef5 100%)`, backdropFilter: 'blur(6px)' }}
      />
      <motion.div className="pointer-events-none absolute inset-0 bg-black" animate={{ opacity: darkness }} transition={{ duration: 0.5 }} />
      <AnimatePresence>{(charging || (phase === 'done' && !ten)) && tier.rays > 0 && <Rays r={best} />}</AnimatePresence>
      {charging && best >= 5 && <Warp />}

      {/* top bar */}
      <div className="absolute inset-x-0 top-0 z-40 flex items-center justify-between p-4">
        <div className="font-display text-sm tracking-[.3em] text-gold-bright">{pack.sub} · {ten ? '10 PACKS' : result.kind === 'normal' ? '1 PACK' : 'SPECIAL'}</div>
        {phase !== 'done' ? (
          <button onClick={skip} className="rounded-full border border-white/30 bg-black/20 px-4 py-2 text-sm text-parchment">スキップ ▸▸</button>
        ) : (
          <button onClick={close} className="grid h-10 w-10 place-items-center rounded-full border border-white/30 bg-black/20 text-lg" aria-label="閉じる">✕</button>
        )}
      </div>

      <motion.div animate={shake} className="absolute inset-0 flex flex-col items-center justify-center px-4" onClick={onStageTap}>
        {/* ------------- pack ------------- */}
        <AnimatePresence>
          {(phase === 'pack' || phase === 'tear' || phase === 'emerge') && (
            <motion.div
              key="pack"
              className="absolute w-[min(64vw,300px)]"
              initial={{ y: 60, opacity: 0, scale: 0.9 }}
              animate={phase === 'emerge' ? { y: 260, opacity: 0, scale: 0.95 } : phase === 'tear' ? { y: 0, opacity: 1, scale: 1, x: best >= 3 ? [0, -10, 10, -8, 8, -4, 4, 0] : [0, -6, 6, -4, 4, 0] } : { y: 0, opacity: 1, scale: 1, rotate: [0, -1.2, 1.2, 0] }}
              transition={phase === 'pack' ? { rotate: { repeat: Infinity, duration: 2.4 }, default: { type: 'spring', damping: 16 } } : { duration: phase === 'emerge' ? 0.6 : 0.35 }}
              exit={{ opacity: 0 }}
            >
              <div style={{ clipPath: 'inset(12.5% 0 0 0)' }}>
                <PackArt meta={pack} hero={hero} />
              </div>
              <motion.div
                className="absolute inset-0"
                style={{ clipPath: 'inset(0 0 87.5% 0)' }}
                animate={phase === 'tear' || phase === 'emerge' ? { x: 220, y: -160, rotate: 28, opacity: 0 } : { x: 0, y: 0, rotate: 0, opacity: 1 }}
                transition={{ duration: 0.55, ease: 'easeOut' }}
              >
                <PackArt meta={pack} hero={hero} />
              </motion.div>
              {/* light leaking from the opening hints at the best rarity */}
              {(phase === 'tear' || phase === 'emerge') && (
                <motion.div
                  className="absolute left-[-10%] right-[-10%] top-[8%] h-[14%] rounded-full"
                  initial={{ opacity: 0, scaleX: 0.3 }}
                  animate={{ opacity: [0, 1, 0.8], scaleX: 1.1 + best * 0.08 }}
                  transition={{ duration: 0.5 }}
                  style={{
                    background: best >= 4
                      ? 'radial-gradient(ellipse, #fff 0%, #ffd1ec 25%, #b7f6ff 45%, transparent 70%)'
                      : `radial-gradient(ellipse, #fff 0%, ${best >= 1 ? info.color : theme.accent} 35%, transparent 70%)`,
                    filter: 'blur(6px)',
                  }}
                />
              )}
              {phase === 'pack' && (
                <motion.div className="mt-8 text-center text-base font-bold tracking-[.3em] text-gold-bright" animate={{ opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1.6 }}>
                  タップして開封
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        {phase === 'tear' && <Burst r={Math.min(best, 3)} keyId="tear" scale={0.6} />}

        {/* ------------- single card ------------- */}
        {!ten && phase !== 'pack' && phase !== 'tear' && (
          <motion.div
            className="relative w-[min(78vw,350px,calc((100dvh-240px)*0.716))]"
            initial={{ y: 200, opacity: 0, scale: 0.6 }}
            animate={
              charging
                ? best >= 4
                  ? { y: -10, opacity: 1, scale: 1.06, rotateY: [0, 360], x: 0 }
                  : { y: 0, opacity: 1, scale: 1.04, x: [0, -3, 3, -3, 3, 0] }
                : { y: 0, opacity: 1, scale: 1, x: 0, rotateY: 0 }
            }
            transition={
              charging
                ? best >= 4
                  ? { rotateY: { duration: tier.charge / 1000, ease: [0.5, 0, 0.3, 1] }, default: { duration: 0.4 } }
                  : { x: { repeat: Infinity, duration: 0.25 }, default: { duration: 0.4 } }
                : { type: 'spring', damping: 15, stiffness: 120 }
            }
            style={{ transformPerspective: 1200 }}
            onClick={(e) => {
              if (phase === 'done') {
                e.stopPropagation();
                ui.openDetail(single.species.id);
              }
            }}
          >
            {(charging || phase === 'back') && best >= 1 && (
              <motion.div
                className="absolute -inset-8 rounded-[40px]"
                animate={charging ? { opacity: [0.3, 1, 0.5, 1], scale: [0.95, 1.05, 1, 1.1] } : { opacity: [0.25, 0.6, 0.25] }}
                transition={charging ? { duration: tier.charge / 1000 } : { repeat: Infinity, duration: 1.4 }}
                style={{ background: best >= 4 ? `conic-gradient(from 0deg, ${RAINBOW.join(',')}, ${RAINBOW[0]})` : info.color, filter: 'blur(28px)' }}
              />
            )}
            {phase === 'done' && best >= 1 && (
              <motion.div className="absolute -inset-6 rounded-[40px]" initial={{ opacity: 0 }} animate={{ opacity: [0, 0.9, 0.5] }} transition={{ duration: 1.2 }} style={{ background: best >= 4 ? `conic-gradient(from 0deg, ${RAINBOW.join(',')}, ${RAINBOW[0]})` : info.glow, filter: 'blur(30px)' }} />
            )}
            <FlipCard card={single} flipped={flipped[0]} glow eager />
            {phase === 'back' && (
              <motion.div className="mt-5 text-center text-base font-bold tracking-[.3em] text-gold-bright" animate={{ opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1.6 }}>
                タップしてめくる
              </motion.div>
            )}
          </motion.div>
        )}
        {showFx && <Rings r={best} keyId={burstKey} />}
        {showFx && <Burst r={best} keyId={burstKey} />}
        {showFx && tier.confetti > 0 && <Confetti r={best} keyId={burstKey} />}

        {/* pre-reveal caption for SR+ */}
        <AnimatePresence>
          {!ten && charging && tier.caption && (
            <motion.div
              key="cap"
              className="pointer-events-none absolute left-0 right-0 top-[11%] z-30 pl-[.18em] text-center font-display font-black"
              initial={{ opacity: 0, scale: 1.4, letterSpacing: '.5em' }}
              animate={{ opacity: [0, 1, 0.85, 1], scale: 1, letterSpacing: '.18em' }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.7 }}
              style={{
                fontSize: best >= 5 ? 'clamp(30px, 9vw, 60px)' : 'clamp(26px, 7.5vw, 50px)',
                color: best >= 4 ? undefined : info.color,
                background: best >= 5 ? 'linear-gradient(100deg,#e8fff9,#fff0c4 30%,#ffd9fb 60%,#c9f6ff)' : best >= 4 ? `linear-gradient(90deg,${RAINBOW.join(',')})` : undefined,
                WebkitBackgroundClip: best >= 4 ? 'text' : undefined,
                backgroundClip: best >= 4 ? 'text' : undefined,
                WebkitTextFillColor: best >= 4 ? 'transparent' : undefined,
                textShadow: best >= 4 ? undefined : `0 0 24px ${info.glow}`,
                filter: best >= 4 ? `drop-shadow(0 0 18px ${info.glow})` : undefined,
              }}
            >
              {tier.caption}
              <div className="mt-1 font-serif text-base tracking-[.4em]" style={{ WebkitTextFillColor: '#fff7e0', color: '#fff7e0' }}>
                {tier.sub}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {/* flash on reveal (SR purple tint, SSR+ white) */}
        {showFx && tier.flash > 0 && (
          <motion.div
            key={`flash-${burstKey}`}
            className="pointer-events-none absolute inset-0 z-30"
            style={{ background: best === 2 ? info.color : '#fff' }}
            initial={{ opacity: tier.flash }}
            animate={{ opacity: 0 }}
            transition={{ duration: best >= 4 ? 1 : 0.55 }}
          />
        )}

        {/* ------------- ten cards ------------- */}
        {ten && phase !== 'pack' && phase !== 'tear' && (
          <div className="relative w-full max-w-[860px]" onClick={(e) => e.stopPropagation()}>
            <div className="grid grid-cols-5 gap-2 sm:gap-4">
              {result.cards.map((c, i) => {
                const r = c.species.r;
                const fxHere = cardFx?.i === i;
                return (
                  <motion.div
                    key={i}
                    initial={{ y: 240, opacity: 0, rotate: (i - 4.5) * 6, scale: 0.5 }}
                    animate={!flipped[i] && r >= 3 && phase !== 'done' ? { y: 0, opacity: 1, rotate: 0, scale: [1, 1.05, 1] } : { y: 0, opacity: 1, rotate: 0, scale: 1 }}
                    transition={{ delay: phase === 'done' && anim === 'off' ? 0 : i * 0.06, type: 'spring', damping: 16, scale: !flipped[i] && r >= 3 ? { repeat: Infinity, duration: 1.2 } : undefined }}
                    className="relative"
                  >
                    {flipped[i] && r >= 2 && (
                      <div className="absolute -inset-2 rounded-xl" style={{ background: r >= 4 ? `conic-gradient(${RAINBOW.join(',')}, ${RAINBOW[0]})` : RARITY_INFO[r].glow, filter: 'blur(12px)', opacity: r >= 4 ? 0.8 : 1 }} />
                    )}
                    <FlipCard card={c} flipped={flipped[i]} onClick={() => flipOne(i)} compact glow />
                    {fxHere && <Burst r={r} keyId={`c${cardFx!.k}`} scale={0.45} />}
                    {fxHere && r >= 1 && <Rings r={r} keyId={`c${cardFx!.k}`} />}
                    <div className={`mt-1 truncate text-center text-[13px] font-bold sm:text-sm ${flipped[i] ? 'text-parchment' : 'text-transparent'}`}>{c.species.ja}</div>
                  </motion.div>
                );
              })}
            </div>
            {!allFlipped && (
              <div className="mt-6 flex justify-center">
                <button onClick={flipAll} className="btn-gold rounded-full px-8 py-3.5 font-serif text-lg">すべてめくる</button>
              </div>
            )}
          </div>
        )}
        {tenHasConfetti && <Confetti r={best} keyId={`t${cardFx!.k}`} />}
      </motion.div>

      {/* ------------- result footer ------------- */}
      <AnimatePresence>
        {phase === 'done' && (ten ? allFlipped : true) && (
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: ten ? 0.2 : 0.55 }}
            className="absolute inset-x-0 bottom-0 z-40 bg-gradient-to-t from-[#0b2a1e] via-[#0b2a1e]/85 to-transparent px-4 pb-[calc(18px+var(--safe-b))] pt-10"
          >
            <div className="mx-auto max-w-md">
              <div className="mb-3 flex items-center justify-center gap-3 text-center">
                {!ten && (
                  <span className="text-base text-parchment">
                    {single.isNew ? <b className="text-gold-bright">新しい生き物を発見！</b> : <>所持 <b>{single.copies}</b> 枚目</>}
                  </span>
                )}
                {ten && (
                  <span className="text-base text-parchment">
                    NEW <b className="text-gold-bright">{result.cards.filter((c) => c.isNew).length}</b> 種 · 最高 <b style={{ color: info.color }}>{info.key}</b>
                  </span>
                )}
                <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: ten ? 0.3 : 0.7, type: 'spring' }} className="rounded-full bg-gradient-to-b from-gold-bright to-gold-deep px-3 py-0.5 font-display text-base font-black text-[#2a1c05]">
                  +{result.points}pt
                </motion.span>
              </div>
              <div className="grid grid-cols-[1fr_auto_auto] gap-2">
                <button onClick={again} className="btn-gold rounded-full py-3.5 font-serif text-lg">
                  {isPointDraw ? '戻る' : ten ? 'もう一度10連' : 'もう1回引く'}
                </button>
                <button onClick={() => (ten ? shareTenPull(result) : shareCard(single.species))} className="btn-dark rounded-full px-5 text-base">
                  共有
                </button>
                {!ten ? (
                  <button onClick={() => ui.openDetail(single.species.id)} className="btn-dark rounded-full px-5 text-base">詳細</button>
                ) : (
                  <button onClick={close} className="btn-dark rounded-full px-5 text-base">閉じる</button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* focused card from ten-pull */}
      <AnimatePresence>
        {focus !== null && (
          <motion.div className="absolute inset-0 z-50 grid place-items-center bg-black/70 p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setFocus(null)}>
            <motion.div initial={{ scale: 0.7 }} animate={{ scale: 1 }} className="w-[min(78vw,350px,calc((100dvh-160px)*0.716))]" onClick={(e) => e.stopPropagation()}>
              <Card s={result.cards[focus].species} tilt eager />
              <div className="mt-4 grid grid-cols-3 gap-2">
                <button className="btn-dark rounded-full py-2.5 text-base" onClick={() => setFocus(null)}>戻る</button>
                <button className="btn-dark rounded-full py-2.5 text-base" onClick={() => shareCard(result.cards[focus].species)}>共有</button>
                <button className="btn-gold rounded-full py-2.5 text-base" onClick={() => ui.openDetail(result.cards[focus].species.id)}>詳細</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
