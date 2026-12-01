import { useEffect, type ReactNode } from 'react';
import { motion } from 'framer-motion';

/** Bottom sheet on phones, centred dialog on larger screens. */
export function Modal({ title, onClose, children, wide = false }: { title?: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <motion.div className="absolute inset-0 bg-black/70 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose} />
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', damping: 26, stiffness: 300 }}
        className={`panel relative max-h-[88vh] w-full overflow-y-auto rounded-t-3xl px-5 pb-[calc(20px+var(--safe-b))] pt-5 sm:rounded-3xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}`}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden" />
        {title && (
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="font-serif text-xl font-extrabold text-parchment">{title}</h2>
            <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-white/5 text-mist hover:text-parchment" aria-label="閉じる">✕</button>
          </div>
        )}
        {children}
      </motion.div>
    </div>
  );
}

export function Confirm({ title, body, okLabel, onOk, onClose, disabled }: { title: string; body: ReactNode; okLabel: string; onOk: () => void; onClose: () => void; disabled?: boolean }) {
  return (
    <Modal title={title} onClose={onClose}>
      <div className="text-sm leading-relaxed text-mist">{body}</div>
      <div className="mt-6 grid grid-cols-2 gap-3">
        <button className="btn-dark rounded-full py-3 text-sm" onClick={onClose}>やめる</button>
        <button className="btn-gold rounded-full py-3 text-sm" onClick={onOk} disabled={disabled}>{okLabel}</button>
      </div>
    </Modal>
  );
}
