import { lazy, Suspense, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { loadDataset } from './data/load';
import { store, useGame } from './store/gameStore';
import { ui, useUi, type Route } from './store/ui';
import { configureSfx, play } from './audio/sfx';
import { Emblem } from './components/Card';
import { GachaScreen } from './screens/GachaScreen';
import { OpeningOverlay } from './screens/OpeningOverlay';
import { Toasts } from './components/Toasts';
import { ShareSheet } from './share/ShareSheet';

const DexScreen = lazy(() => import('./screens/DexScreen'));
const AchievementsScreen = lazy(() => import('./screens/AchievementsScreen'));
const ShopScreen = lazy(() => import('./screens/ShopScreen'));
const StatsScreen = lazy(() => import('./screens/StatsScreen'));
const SettingsScreen = lazy(() => import('./screens/SettingsScreen'));
const CreditsScreen = lazy(() => import('./screens/CreditsScreen'));
const ShowcaseScreen = lazy(() => import('./screens/ShowcaseScreen'));
const CardDetail = lazy(() => import('./screens/CardDetail'));

const NAV: { route: Route; label: string; icon: string }[] = [
  { route: 'gacha', label: 'ガチャ', icon: 'M5 4h10l4 4v12H5z M9 4v5h6 M8 14h8' },
  { route: 'dex', label: '図鑑', icon: 'M4 5h7v14H4z M13 5h7v14h-7z M6.5 9h2 M15.5 9h2' },
  { route: 'achievements', label: '実績', icon: 'M8 4h8v5a4 4 0 0 1-8 0z M5 5h3v2a3 3 0 0 1-3-2z M19 5h-3v2a3 3 0 0 0 3-2z M12 13v4 M9 20h6' },
  { route: 'shop', label: '交換所', icon: 'M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.6 7.1 18.2l.9-5.5-4-3.9 5.5-.8z' },
  { route: 'stats', label: '統計', icon: 'M5 20V10 M10 20V5 M15 20v-7 M20 20v-11 M3 20h18' },
];

function Icon({ d, className = 'w-6 h-6' }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

function Header() {
  const g = useGame();
  const { route } = useUi();
  const total = g.ds?.species.length ?? 0;
  const owned = Object.keys(g.save.owned).length;
  const pct = total ? (owned / total) * 100 : 0;
  return (
    <header className="sticky top-0 z-30 border-b hairline bg-[rgba(18,66,47,.88)] backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
        <button className="flex items-center gap-2" onClick={() => ui.navigate('gacha')} aria-label="ホーム">
          <Emblem size={30} />
          <span className="leading-none">
            <span className="block font-display text-[15px] font-black tracking-[.22em] gold-text">LIFE PACK</span>
            <span className="block font-serif text-[12px] tracking-[.32em] text-mist">生き物図鑑ガチャ</span>
          </span>
        </button>
        <nav className="ml-6 hidden items-center gap-1 md:flex" aria-label="メイン">
          {NAV.map((n) => (
            <button
              key={n.route}
              onClick={() => ui.navigate(n.route)}
              className={`rounded-full px-3.5 py-1.5 text-sm transition ${(route === n.route || (n.route === 'dex' && route === 'showcase')) ? 'bg-gold/15 text-gold-bright' : 'text-mist hover:text-parchment'}`}
            >
              {n.label}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => ui.navigate('dex')}
            className="hidden items-center gap-2 rounded-full border hairline px-3 py-1 text-xs text-mist sm:flex"
            title="図鑑完成率"
          >
            <span>図鑑</span>
            <span className="h-1.5 w-16 overflow-hidden rounded-full bg-white/10">
              <span className="block h-full bg-gradient-to-r from-gold-deep to-gold-bright" style={{ width: `${pct}%` }} />
            </span>
            <span className="tabular-nums text-parchment">{pct.toFixed(1)}%</span>
          </button>
          <button
            onClick={() => ui.navigate('shop')}
            className="flex items-center gap-1.5 rounded-full border border-gold/40 bg-gradient-to-b from-forest-800 to-forest-950 py-1 pl-1.5 pr-3"
            aria-label={`所持ポイント ${g.save.points}pt`}
          >
            <span className="grid h-6 w-6 place-items-center rounded-full bg-gradient-to-b from-gold-bright to-gold-deep text-[13px] font-black text-[#2a1c05]">P</span>
            <motion.span key={g.save.points} initial={{ y: -6, opacity: 0.3 }} animate={{ y: 0, opacity: 1 }} className="font-display text-sm font-bold tabular-nums text-gold-bright">
              {g.save.points.toLocaleString()}
            </motion.span>
          </button>
          <button onClick={() => ui.navigate('settings')} className={`grid h-9 w-9 place-items-center rounded-full ${route === 'settings' ? 'text-gold-bright' : 'text-mist'}`} aria-label="設定">
            <Icon d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" className="h-5 w-5" />
          </button>
        </div>
      </div>
    </header>
  );
}

function BottomNav() {
  const { route } = useUi();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t hairline bg-[rgba(18,66,47,.95)] pb-[var(--safe-b)] backdrop-blur-md md:hidden" aria-label="メイン">
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {NAV.map((n) => {
          const active = route === n.route || (n.route === 'dex' && route === 'showcase');
          return (
            <button key={n.route} onClick={() => { play('tap'); ui.navigate(n.route); }} className={`relative flex h-14 flex-col items-center justify-center gap-0.5 text-[12.5px] ${active ? 'text-gold-bright' : 'text-mist'}`} aria-current={active ? 'page' : undefined}>
              {active && <motion.span layoutId="nav-dot" className="absolute top-0 h-0.5 w-8 rounded-full bg-gold-bright" />}
              <Icon d={n.icon} className="h-[22px] w-[22px]" />
              {n.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function Loading({ error }: { error?: string }) {
  return (
    <div className="grid min-h-[70vh] place-items-center px-6 text-center">
      <div>
        <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 8, ease: 'linear' }} className="mx-auto w-fit">
          <Emblem size={72} />
        </motion.div>
        <p className="mt-4 font-serif text-lg text-parchment">{error ? '読み込みに失敗しました' : '図鑑を準備しています…'}</p>
        {error && (
          <>
            <p className="mt-2 text-sm text-mist">{error}</p>
            <button className="btn-dark mt-5 rounded-full px-5 py-2 text-sm" onClick={() => location.reload()}>再読み込み</button>
          </>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const g = useGame();
  const u = useUi();
  const [error, setError] = useState<string>();

  useEffect(() => {
    loadDataset().then((ds) => store.setDataset(ds)).catch((e) => setError(String(e.message ?? e)));
  }, []);
  useEffect(() => configureSfx(g.save.settings.sfx, g.save.settings.volume), [g.save.settings.sfx, g.save.settings.volume]);

  const ready = !!g.ds;
  return (
    <div className="min-h-full pb-[calc(56px+var(--safe-b))] md:pb-0">
      <div className="world-bg" />
      <Header />
      <main className="mx-auto max-w-6xl overflow-x-clip">
        {!ready ? (
          <Loading error={error} />
        ) : (
          <Suspense fallback={<Loading />}>
            <AnimatePresence mode="wait">
              <motion.div key={u.route} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
                {u.route === 'gacha' && <GachaScreen />}
                {u.route === 'dex' && <DexScreen />}
                {u.route === 'achievements' && <AchievementsScreen />}
                {u.route === 'shop' && <ShopScreen />}
                {u.route === 'stats' && <StatsScreen />}
                {u.route === 'settings' && <SettingsScreen />}
                {u.route === 'credits' && <CreditsScreen />}
                {u.route === 'showcase' && <ShowcaseScreen />}
              </motion.div>
            </AnimatePresence>
          </Suspense>
        )}
      </main>
      {ready && u.opening && <OpeningOverlay key={u.opening.id} result={u.opening} auto={u.openingAuto} />}
      {ready && u.detailId !== null && (
        <div className="relative z-[70]">
          <Suspense fallback={null}>
            <CardDetail id={u.detailId} />
          </Suspense>
        </div>
      )}
      <BottomNav />
      <ShareSheet />
      <Toasts />
    </div>
  );
}
