import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { PullResult, DrawnCard } from '../store/gameStore';
import { store, useGame } from '../store/gameStore';
import { ui } from '../store/ui';
import { Card, CardBack } from '../components/Card';
import { PackArt, PACK_THEME } from '../components/PackArt';
import { RARITY_INFO } from '../game/rarity';
import { play, vibrate } from '../audio/sfx';
import { shareCard, shareTenPull } from '../share/share';

type Phase = 'pack' | 'tear' | 'emerge' | 'charge' | 'back' | 'flip' | 'done';

const prefersReduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Burst of particles in the rarity colour */
function Burst({ color, count = 26, spread = 220, keyId }: { color: string; count?: number; spread?: number; keyId: string | number }) {
  const parts = useMemo(
    () => Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const d = spread * (0.45 + Math.random() * 0.55);
      return { x: Math.cos(a) * d, y: Math.sin(a) * d, s: 4 + Math.random() * 7, delay: Math.random() * 0.12 };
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
          style={{ width: p.s, height: p.s, background: `radial-gradient(circle, #fff, ${color})`, boxShadow: `0 0 12px ${color}` }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
          animate={{ x: p.x, y: p.y, opacity: 0, scale: 0.2 }}
          transition={{ duration: 1.1, delay: p.delay, ease: [0.1, 0.8, 0.3, 1] }}
        />
      ))}
    </div>
  );
}

/** Rotating light rays behind the card for SSR+ */
function Rays({ color, intense }: { color: string; intense: boolean }) {
  return (
    <motion.div
      className="pointer-events-none absolute left-1/2 top-1/2 h-[160vmax] w-[160vmax] -translate-x-1/2 -translate-y-1/2"
      initial={{ opacity: 0, rotate: 0, scale: 0.6 }}
      animate={{ opacity: intense ? 0.75 : 0.45, rotate: 360, scale: 1 }}
      exit={{ opacity: 0 }}
      transition={{ rotate: { repeat: Infinity, duration: 24, ease: 'linear' }, opacity: { duration: 0.6 }, scale: { duration: 0.8 } }}
      style={{
        background: intense
          ? 'repeating-conic-gradient(from 0deg, rgba(255,120,170,.35) 0 6deg, transparent 6deg 15deg, rgba(120,220,255,.35) 15deg 21deg, transparent 21deg 30deg, rgba(255,240,140,.35) 30deg 36deg, transparent 36deg 45deg)'
          : `repeating-conic-gradient(from 0deg, ${color}55 0 7deg, transparent 7deg 20deg)`,
        maskImage: 'radial-gradient(circle, #000 0%, transparent 55%)',
        WebkitMaskImage: 'radial-gradient(circle, #000 0%, transparent 55%)',
      }}
    />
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
          <CardBack glow={glow && card.species.r >= 2 ? info.glow : undefined} />
        </div>
        <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)]">
          <Card s={card.species} compact={compact} tilt={!compact} imgSize={compact ? 'small' : 'medium'} eager={eager} />
          {flipped && card.isNew && (
            <motion.span
              initial={{ scale: 2.4, opacity: 0, rotate: -18 }}
              animate={{ scale: 1, opacity: 1, rotate: -12 }}
              transition={{ delay: 0.35, type: 'spring', damping: 12 }}
              className={`absolute z-10 rounded-md border-2 border-white/90 bg-gradient-to-b from-[#ff5a5a] to-[#c3122d] font-display font-black text-white shadow-lg ${compact ? '-left-1 -top-1 px-1 text-[9px]' : '-left-3 -top-3 px-2.5 py-0.5 text-base'}`}
            >
              NEW
            </motion.span>
          )}
        </div>
      </motion.div>
    </button>
  );
}

export function OpeningOverlay({ result }: { result: PullResult }) {
  const g = useGame();
  const anim = g.save.settings.anim;
  const haptics = g.save.settings.haptics;
  const ten = result.cards.length > 1;
  const best = Math.max(...result.cards.map((c) => c.species.r));
  const pack = g.ds!.packs.find((p) => p.key === result.pack)!;
  const hero = g.ds!.species.find((s) => s.id === pack.hero);
  const theme = PACK_THEME[pack.key];
  const isPointDraw = result.kind !== 'normal';
  const reduced = prefersReduced();

  const initial: Phase = anim === 'off' || reduced ? 'done' : anim === 'short' || isPointDraw ? 'tear' : 'pack';
  const [phase, setPhase] = useState<Phase>(initial);
  const [flipped, setFlipped] = useState<boolean[]>(() => result.cards.map(() => initial === 'done'));
  const [focus, setFocus] = useState<number | null>(null);
  const [burstKey, setBurstKey] = useState(0);
  const announced = useRef(false);
  const timers = useRef<number[]>([]);
  const after = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const close = useCallback(() => ui.set({ opening: null }), []);

  // phase machine
  useEffect(() => {
    if (phase === 'tear') {
      play('tear');
      vibrate(30, haptics);
      after(anim === 'short' ? 380 : 650, () => setPhase('emerge'));
    } else if (phase === 'emerge') {
      play('whoosh');
      after(anim === 'short' ? 350 : 650, () => setPhase(!ten && best >= 3 ? 'charge' : ten ? 'back' : anim === 'short' ? 'flip' : 'back'));
    } else if (phase === 'charge') {
      play('charge');
      vibrate([20, 60, 20, 60, 40], haptics);
      after(best >= 4 ? 1500 : 900, () => setPhase(anim === 'short' ? 'flip' : 'back'));
    } else if (phase === 'flip' && !ten) {
      setFlipped([true]);
      play('flip');
      after(420, () => {
        play('reveal', best);
        setBurstKey((k) => k + 1);
        if (best >= 3) vibrate([40, 40, 80], haptics);
        setPhase('done');
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // short mode for ten: auto flip all in sequence
  useEffect(() => {
    if (ten && phase === 'back' && anim === 'short') flipAll();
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
    setFlipped((f) => f.map((v, j) => (j === i ? true : v)));
    play('flip');
    after(300, () => play('reveal', result.cards[i].species.r));
    if (result.cards[i].species.r >= 3) vibrate(40, haptics);
  };
  const flipAll = () => {
    const order = result.cards.map((_, i) => i).filter((i) => !flipped[i]);
    order.forEach((i, k) => after(k * 110, () => {
      setFlipped((f) => f.map((v, j) => (j === i ? true : v)));
      play('flip');
    }));
    after(order.length * 110 + 250, () => play('reveal', best));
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
    if (res) ui.set({ opening: res });
  };

  const info = RARITY_INFO[best];
  const dim = phase === 'charge' || (phase === 'done' && best >= 4);
  const single = result.cards[0];

  return (
    <div className="fixed inset-0 z-50 overflow-hidden" role="dialog" aria-modal="true" aria-label="パック開封">
      {/* backdrop */}
      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        style={{ background: `radial-gradient(ellipse at 50% 45%, ${dim ? '#000' : theme.a}cc 0%, rgba(1,5,3,.97) 70%)`, backdropFilter: 'blur(6px)' }}
      />
      <AnimatePresence>{(phase === 'charge' || (phase === 'done' && !ten)) && best >= 3 && <Rays color={info.color} intense={best >= 4} />}</AnimatePresence>

      {/* top bar */}
      <div className="absolute inset-x-0 top-0 z-40 flex items-center justify-between p-4">
        <div className="font-display text-xs tracking-[.3em] text-gold/80">{pack.sub} · {ten ? '10 PACKS' : result.kind === 'normal' ? '1 PACK' : 'SPECIAL'}</div>
        {phase !== 'done' ? (
          <button onClick={skip} className="rounded-full border border-white/20 bg-black/40 px-4 py-1.5 text-xs text-parchment">スキップ ▸▸</button>
        ) : (
          <button onClick={close} className="grid h-9 w-9 place-items-center rounded-full border border-white/20 bg-black/40" aria-label="閉じる">✕</button>
        )}
      </div>

      <div className="absolute inset-0 flex flex-col items-center justify-center px-4" onClick={onStageTap}>
        {/* ------------- pack ------------- */}
        <AnimatePresence>
          {(phase === 'pack' || phase === 'tear' || phase === 'emerge') && (
            <motion.div
              key="pack"
              className="absolute w-[min(64vw,300px)]"
              initial={{ y: 60, opacity: 0, scale: 0.9 }}
              animate={phase === 'emerge' ? { y: 260, opacity: 0, scale: 0.95 } : phase === 'tear' ? { y: 0, opacity: 1, scale: 1, x: [0, -6, 6, -4, 4, 0] } : { y: 0, opacity: 1, scale: 1, rotate: [0, -1.2, 1.2, 0] }}
              transition={phase === 'pack' ? { rotate: { repeat: Infinity, duration: 2.4 }, default: { type: 'spring', damping: 16 } } : { duration: phase === 'emerge' ? 0.6 : 0.35 }}
              exit={{ opacity: 0 }}
            >
              {/* body (below tear line) */}
              <div style={{ clipPath: 'inset(12.5% 0 0 0)' }}>
                <PackArt meta={pack} hero={hero} />
              </div>
              {/* top strip */}
              <motion.div
                className="absolute inset-0"
                style={{ clipPath: 'inset(0 0 87.5% 0)' }}
                animate={phase === 'tear' || phase === 'emerge' ? { x: 220, y: -160, rotate: 28, opacity: 0 } : { x: 0, y: 0, rotate: 0, opacity: 1 }}
                transition={{ duration: 0.55, ease: 'easeOut' }}
              >
                <PackArt meta={pack} hero={hero} />
              </motion.div>
              {/* light leaking out of the opening */}
              {(phase === 'tear' || phase === 'emerge') && (
                <motion.div
                  className="absolute left-[-10%] right-[-10%] top-[8%] h-[14%] rounded-full"
                  initial={{ opacity: 0, scaleX: 0.3 }}
                  animate={{ opacity: [0, 1, 0.8], scaleX: 1.1 }}
                  transition={{ duration: 0.5 }}
                  style={{ background: `radial-gradient(ellipse, #fff 0%, ${best >= 3 ? info.color : theme.accent} 35%, transparent 70%)`, filter: 'blur(6px)' }}
                />
              )}
              {phase === 'pack' && (
                <motion.div className="mt-8 text-center text-sm tracking-[.3em] text-gold-bright" animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1.6 }}>
                  タップして開封
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        {phase === 'tear' && <Burst color={best >= 3 ? info.color : theme.accent} keyId="tear" count={18} spread={160} />}

        {/* ------------- single card ------------- */}
        {!ten && phase !== 'pack' && phase !== 'tear' && (
          <motion.div
            className="relative w-[min(76vw,340px,calc((100dvh-230px)*0.716))]"
            initial={{ y: 200, opacity: 0, scale: 0.6 }}
            animate={
              phase === 'charge'
                ? { y: 0, opacity: 1, scale: 1.04, x: [0, -3, 3, -3, 3, 0] }
                : { y: 0, opacity: 1, scale: 1, x: 0 }
            }
            transition={phase === 'charge' ? { x: { repeat: Infinity, duration: 0.25 }, default: { duration: 0.4 } } : { type: 'spring', damping: 15, stiffness: 120 }}
            onClick={(e) => {
              if (phase === 'done') {
                e.stopPropagation();
                ui.openDetail(single.species.id);
              }
            }}
          >
            {phase === 'charge' && (
              <motion.div
                className="absolute -inset-8 rounded-[40px]"
                animate={{ opacity: [0.3, 1, 0.5, 1], scale: [0.95, 1.05, 1, 1.08] }}
                transition={{ duration: best >= 4 ? 1.5 : 0.9 }}
                style={{ background: best >= 4 ? 'conic-gradient(from 0deg, #ff5f8f, #ffc35f, #6dffb0, #5fd6ff, #b57bff, #ff5f8f)' : info.color, filter: 'blur(28px)' }}
              />
            )}
            {phase === 'done' && best >= 2 && (
              <motion.div className="absolute -inset-6 rounded-[40px]" initial={{ opacity: 0 }} animate={{ opacity: [0, 0.8, 0.45] }} transition={{ duration: 1.2 }} style={{ background: info.glow, filter: 'blur(30px)' }} />
            )}
            <FlipCard card={single} flipped={flipped[0]} glow eager />
            {phase === 'back' && (
              <motion.div className="mt-5 text-center text-sm tracking-[.3em] text-gold-bright" animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1.6 }}>
                タップしてめくる
              </motion.div>
            )}
          </motion.div>
        )}
        {!ten && phase === 'done' && <Burst color={info.color} keyId={burstKey} count={best >= 3 ? 44 : 22} spread={best >= 3 ? 320 : 200} />}
        {/* pre-reveal caption for SSR+ */}
        <AnimatePresence>
          {!ten && phase === 'charge' && (
            <motion.div
              key="cap"
              className="pointer-events-none absolute left-0 right-0 top-[12%] z-30 pl-[.18em] text-center font-display font-black"
              initial={{ opacity: 0, scale: 1.4, letterSpacing: '.5em' }}
              animate={{ opacity: [0, 1, 0.85, 1], scale: 1, letterSpacing: '.18em' }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.7 }}
              style={{
                fontSize: 'clamp(24px, 7.5vw, 50px)',
                color: best >= 4 ? undefined : info.color,
                background: best >= 4 ? 'linear-gradient(90deg,#ff7aa8,#ffe27a,#7affc0,#7ac8ff,#c48aff)' : undefined,
                WebkitBackgroundClip: best >= 4 ? 'text' : undefined,
                backgroundClip: best >= 4 ? 'text' : undefined,
                WebkitTextFillColor: best >= 4 ? 'transparent' : undefined,
                textShadow: best >= 4 ? undefined : `0 0 24px ${info.glow}`,
                filter: best >= 4 ? `drop-shadow(0 0 18px ${info.glow})` : undefined,
              }}
            >
              {best >= 5 ? 'LEGEND' : best >= 4 ? 'ULTRA' : 'GOLDEN'}
              <div className="mt-1 font-serif text-sm tracking-[.4em] text-parchment/80" style={{ WebkitTextFillColor: '#efe6cf' }}>
                {best >= 5 ? '伝説の出会い' : best >= 4 ? '奇跡の予感' : '輝きの予感'}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {/* white flash on high-rarity reveal */}
        {!ten && phase === 'done' && best >= 3 && burstKey > 0 && (
          <motion.div key={`flash-${burstKey}`} className="pointer-events-none absolute inset-0 z-30 bg-white" initial={{ opacity: 0.85 }} animate={{ opacity: 0 }} transition={{ duration: best >= 4 ? 0.9 : 0.5 }} />
        )}

        {/* ------------- ten cards ------------- */}
        {ten && phase !== 'pack' && phase !== 'tear' && (
          <div className="w-full max-w-[860px]" onClick={(e) => e.stopPropagation()}>
            <div className="grid grid-cols-5 gap-2 sm:gap-4">
              {result.cards.map((c, i) => (
                <motion.div
                  key={i}
                  initial={{ y: 240, opacity: 0, rotate: (i - 4.5) * 6, scale: 0.5 }}
                  animate={{ y: 0, opacity: 1, rotate: 0, scale: 1 }}
                  transition={{ delay: phase === 'done' && anim === 'off' ? 0 : i * 0.06, type: 'spring', damping: 16 }}
                  className="relative"
                  style={{ '--d': i } as CSSProperties}
                >
                  {flipped[i] && c.species.r >= 3 && (
                    <div className="absolute -inset-2 rounded-xl" style={{ background: RARITY_INFO[c.species.r].glow, filter: 'blur(12px)' }} />
                  )}
                  <FlipCard card={c} flipped={flipped[i]} onClick={() => flipOne(i)} compact glow />
                  <div className={`mt-1 truncate text-center text-[10px] sm:text-xs ${flipped[i] ? 'text-parchment' : 'text-transparent'}`}>{c.species.ja}</div>
                </motion.div>
              ))}
            </div>
            {!allFlipped && (
              <div className="mt-6 flex justify-center">
                <button onClick={flipAll} className="btn-gold rounded-full px-8 py-3 font-serif text-base">すべてめくる</button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ------------- result footer ------------- */}
      <AnimatePresence>
        {phase === 'done' && (ten ? allFlipped : true) && (
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: ten ? 0.2 : 0.55 }}
            className="absolute inset-x-0 bottom-0 z-40 bg-gradient-to-t from-black via-black/85 to-transparent px-4 pb-[calc(18px+var(--safe-b))] pt-10"
          >
            <div className="mx-auto max-w-md">
              <div className="mb-3 flex items-center justify-center gap-3 text-center">
                {!ten && (
                  <span className="text-sm text-mist">
                    {single.isNew ? <b className="text-gold-bright">新しい生き物を発見！</b> : <>所持 <b className="text-parchment">{single.copies}</b> 枚目</>}
                  </span>
                )}
                {ten && (
                  <span className="text-sm text-mist">
                    NEW <b className="text-gold-bright">{result.cards.filter((c) => c.isNew).length}</b> 種 · 最高 <b style={{ color: info.color }}>{info.key}</b>
                  </span>
                )}
                <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: ten ? 0.3 : 0.7, type: 'spring' }} className="rounded-full bg-gradient-to-b from-gold-bright to-gold-deep px-3 py-0.5 font-display text-sm font-black text-[#2a1c05]">
                  +{result.points}pt
                </motion.span>
              </div>
              <div className="grid grid-cols-[1fr_auto_auto] gap-2">
                <button onClick={again} className="btn-gold rounded-full py-3 font-serif text-base">
                  {isPointDraw ? '戻る' : ten ? 'もう一度10連' : 'もう1回引く'}
                </button>
                <button
                  onClick={() => (ten ? shareTenPull(result) : shareCard(single.species))}
                  className="btn-dark rounded-full px-4 text-sm"
                >
                  共有
                </button>
                {!ten ? (
                  <button onClick={() => ui.openDetail(single.species.id)} className="btn-dark rounded-full px-4 text-sm">詳細</button>
                ) : (
                  <button onClick={close} className="btn-dark rounded-full px-4 text-sm">閉じる</button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* focused card from ten-pull */}
      <AnimatePresence>
        {focus !== null && (
          <motion.div className="absolute inset-0 z-50 grid place-items-center bg-black/80 p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setFocus(null)}>
            <motion.div initial={{ scale: 0.7 }} animate={{ scale: 1 }} className="w-[min(76vw,340px,calc((100dvh-160px)*0.716))]" onClick={(e) => e.stopPropagation()}>
              <Card s={result.cards[focus].species} tilt eager />
              <div className="mt-4 grid grid-cols-3 gap-2">
                <button className="btn-dark rounded-full py-2 text-sm" onClick={() => setFocus(null)}>戻る</button>
                <button className="btn-dark rounded-full py-2 text-sm" onClick={() => shareCard(result.cards[focus].species)}>共有</button>
                <button className="btn-gold rounded-full py-2 text-sm" onClick={() => ui.openDetail(result.cards[focus].species.id)}>詳細</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
