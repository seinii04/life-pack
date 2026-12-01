import { AnimatePresence, motion } from 'framer-motion';
import { store, useGame } from '../store/gameStore';

export function Toasts() {
  const g = useGame();
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[60px] z-[80] flex flex-col items-center gap-2 px-4" aria-live="polite">
      <AnimatePresence>
        {g.toasts.map((t) => (
          <motion.button
            key={t.id}
            layout
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10 }}
            onClick={() => store.dismissToast(t.id)}
            className={`pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl px-3.5 py-2 text-left shadow-2xl ${t.tone === 'error' ? 'border border-red-400/40 bg-[#2a0b0b]/95' : 'panel'}`}
          >
            <span className={`grid h-8 w-8 flex-none place-items-center rounded-full text-base ${t.tone === 'ach' ? 'bg-gradient-to-b from-gold-bright to-gold-deep text-[#2a1c05]' : 'bg-white/10'}`}>
              {t.tone === 'ach' ? '🏆' : t.tone === 'error' ? '!' : 'i'}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] tracking-widest text-gold">{t.title}</span>
              <span className="block truncate font-serif text-[15px] text-parchment">{t.body}</span>
            </span>
            {t.pts ? <span className="font-display text-sm font-bold text-gold-bright">+{t.pts}pt</span> : null}
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}
