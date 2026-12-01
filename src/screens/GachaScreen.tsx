import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { PackKey, PackMeta } from '../data/types';
import { store, useGame } from '../store/gameStore';
import { ui, useUi } from '../store/ui';
import { PackArt, PACK_THEME } from '../components/PackArt';
import { Confirm, Modal } from '../components/Modal';
import { MiniCard } from '../components/MiniCard';
import { RARITY_INFO } from '../game/rarity';
import { COST } from '../game/economy';
import { PACK_LABEL } from '../game/labels';
import { play } from '../audio/sfx';
import type { AnimMode } from '../store/save';

const ANIM_LABEL: Record<AnimMode, string> = { full: '全部見る', short: '短縮', off: 'なし' };

export function GachaScreen() {
  const g = useGame();
  const u = useUi();
  const ds = g.ds!;
  const [unlockTarget, setUnlockTarget] = useState<PackMeta | null>(null);
  const [pressed, setPressed] = useState(false);
  const busy = useRef(false);
  const tabsRef = useRef<HTMLDivElement>(null);
  // a locked pack can be previewed (faded, with a lock) without being selectable for draws
  const [viewKey, setViewKey] = useState<PackKey | null>(null);
  const pack = ds.packs.find((p) => p.key === (viewKey ?? g.save.selectedPack)) ?? ds.packs[0];
  const locked = !g.isUnlocked(pack.key);
  const byId = useMemo(() => new Map(ds.species.map((s) => [s.id, s])), [ds]);
  const hero = byId.get(pack.hero);
  const pool = g.pool(pack.key);
  const ownedInPack = useMemo(
    () => (pack.key === 'all' ? ds.species : ds.species.filter((s) => s.packs.includes(pack.key))).filter((s) => g.save.owned[s.id]).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pack.key, g.version],
  );

  useEffect(() => {
    tabsRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [pack.key]);

  const doPull = (count: 1 | 10) => {
    if (busy.current || u.opening) return;
    if (locked) {
      setUnlockTarget(pack);
      return;
    }
    if (count === 10 && !g.save.multi10) {
      ui.navigate('shop');
      return;
    }
    const res = store.pull(pack.key, count);
    if (!res) return;
    busy.current = true;
    setTimeout(() => (busy.current = false), 300);
    ui.set({ opening: res, openingAuto: false });
  };

  const cycleAnim = () => {
    const order: AnimMode[] = ['full', 'short', 'off'];
    const next = order[(order.indexOf(g.save.settings.anim) + 1) % order.length];
    store.updateSettings({ anim: next });
    play('tap');
  };

  const recent = g.save.history.slice(0, 3).flatMap((h) => h.ids).slice(0, 12).map((id) => byId.get(id)).filter(Boolean);

  return (
    <div className="pb-28 md:pb-10">
      {/* pack selector */}
      <div ref={tabsRef} className="no-scrollbar -mb-2 flex snap-x gap-2 overflow-x-auto px-4 pb-2 pt-3">
        {ds.packs.map((p) => {
          const unlocked = g.isUnlocked(p.key);
          const active = p.key === pack.key;
          return (
            <button
              key={p.key}
              onClick={() => {
                play('tap');
                if (unlocked) {
                  store.selectPack(p.key);
                  setViewKey(null);
                } else setViewKey(p.key);
              }}
              className={`group relative flex w-[64px] flex-none snap-start flex-col items-center gap-1 rounded-xl p-1.5 transition ${active ? 'bg-gold/15 ring-1 ring-gold/60' : 'hover:bg-white/5'}`}
              aria-pressed={active}
              aria-label={`${p.name}パック${unlocked ? '' : `（${p.cost}ptで解放）`}`}
            >
              <PackArt meta={p} hero={byId.get(p.hero)} locked={!unlocked} className="w-[42px] drop-shadow-lg" />
              <span className={`w-full truncate text-center text-[12.5px] leading-tight ${active ? 'text-gold-bright' : 'text-mist'}`}>{p.name}</span>
              {!unlocked && <span className="text-[12px] font-bold text-gold">{p.cost}pt</span>}
            </button>
          );
        })}
      </div>

      <div className="grid items-center gap-6 px-4 md:grid-cols-[1fr_380px] md:px-8 md:pt-6">
        {/* the pack */}
        <div className="relative flex flex-col items-center">
          <div
            className="pointer-events-none absolute left-1/2 top-[45%] h-[min(420px,100vw)] w-[min(420px,100vw)] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-60 blur-3xl"
            style={{ background: `radial-gradient(circle, ${PACK_THEME[pack.key].c}88, transparent 65%)` }}
          />
          <p className="relative mb-3 mt-1 text-center text-[14px] leading-relaxed text-mist">
            パックを開けると<b className="font-bold text-parchment">実在する生き物</b>のカードが出てくる。
            <br className="sm:hidden" />
            何回引いても<b className="font-bold text-gold-bright">無料</b>。
          </p>
          <motion.button
            key={pack.key}
            initial={{ opacity: 0, scale: 0.92, rotate: -2 }}
            animate={{ opacity: 1, scale: pressed ? 0.97 : 1, rotate: 0, y: [0, -8, 0] }}
            transition={{ y: { repeat: Infinity, duration: 4, ease: 'easeInOut' }, default: { type: 'spring', damping: 18 } }}
            whileHover={{ rotate: -1.5, scale: 1.02 }}
            onPointerDown={() => setPressed(true)}
            onPointerUp={() => setPressed(false)}
            onPointerLeave={() => setPressed(false)}
            onClick={() => (locked ? setUnlockTarget(pack) : doPull(1))}
            className="relative w-[clamp(140px,calc((100dvh-530px)*0.625),250px)] drop-shadow-[0_30px_40px_rgba(0,0,0,.6)] md:w-[290px]"
            aria-label={locked ? `${pack.name}パック（未解放・${pack.cost}ptで解放）` : `${pack.name}パックを開封する`}
          >
            <PackArt meta={pack} hero={hero} style={locked ? { opacity: 0.5, filter: 'grayscale(.45) brightness(.9)' } : undefined} />
            {locked && (
              <span className="pointer-events-none absolute inset-0 grid place-items-center">
                <span className="grid aspect-square w-[40%] max-w-[120px] place-items-center rounded-full border-2 border-gold/70 bg-[rgba(10,40,28,.5)] shadow-[0_8px_30px_rgba(0,0,0,.35)]">
                  <span className="flex flex-col items-center leading-tight">
                    <svg viewBox="0 0 24 24" className="h-8 w-8 text-gold-bright md:h-10 md:w-10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /><circle cx="12" cy="16" r="1.4" fill="currentColor" /></svg>
                    <span className="mt-1 font-display text-base font-bold text-gold-bright md:text-lg">{pack.cost}pt</span>
                  </span>
                </span>
              </span>
            )}
            <span className="pointer-events-none absolute -bottom-7 left-1/2 -translate-x-1/2 whitespace-nowrap text-[13px] tracking-[.3em] text-gold/80">{locked ? 'TAP TO UNLOCK' : 'TAP TO OPEN'}</span>
          </motion.button>
          <div className="relative mt-11 flex w-full max-w-sm items-center gap-3 rounded-full border hairline bg-black/20 px-4 py-2 text-xs">
            <span className="whitespace-nowrap text-mist">{pack.name}パック</span>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
              <span className="block h-full rounded-full bg-gradient-to-r from-gold-deep to-gold-bright" style={{ width: `${(ownedInPack / Math.max(1, pool.size)) * 100}%` }} />
            </span>
            <span className="tabular-nums text-parchment">{ownedInPack} / {pool.size}種</span>
          </div>
          <div className="relative mt-3 flex overflow-hidden rounded-full border hairline bg-black/20 text-xs text-mist">
            <button className="px-4 py-2 hover:text-parchment" onClick={() => ui.set({ ratesOpen: true })}>排出率</button>
            <span className="w-px bg-white/10" />
            <button className="px-4 py-2 hover:text-parchment" onClick={() => ui.set({ historyOpen: true })}>履歴</button>
            <span className="w-px bg-white/10" />
            <button className="px-4 py-2 hover:text-parchment" onClick={cycleAnim}>
              演出：<b className="text-parchment">{ANIM_LABEL[g.save.settings.anim]}</b> ▸
            </button>
          </div>
        </div>

        {/* side panel (desktop) / info (mobile) */}
        <div className="space-y-4">
          <div className="panel rounded-2xl p-5">
            <div className="font-display text-xs tracking-[.3em] text-gold">{pack.sub}</div>
            <h1 className="flex items-center gap-2 font-serif text-2xl font-extrabold">
              {pack.name}パック
              {locked && <span className="rounded-full border border-gold/50 bg-black/20 px-2.5 py-0.5 font-sans text-xs font-bold text-gold-bright">🔒 未解放</span>}
            </h1>
            <p className="mt-1 text-sm text-mist">{pack.desc}</p>
            <div className="mt-4 grid grid-cols-6 gap-1.5">
              {RARITY_INFO.map((r, i) => (
                <div key={r.key} className="rounded-lg bg-black/20 px-1 py-1.5 text-center">
                  <div className="font-display text-[13px] font-bold" style={{ color: r.color }}>{r.key}</div>
                  <div className="text-[13px] tabular-nums text-parchment">{(pool.rates[i] * 100).toFixed(pool.rates[i] * 100 < 1 && pool.rates[i] > 0 ? 2 : 1)}%</div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-mist/90">収録条件：{pack.basis}</p>
          </div>
          {/* desktop draw buttons */}
          <div className="hidden md:block">
            {locked ? <UnlockButton cost={pack.cost} onClick={() => setUnlockTarget(pack)} /> : <DrawButtons onPull={doPull} />}
          </div>
          {recent.length > 0 && (
            <div className="panel rounded-2xl p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-serif text-sm font-bold text-parchment">最近の出会い</h2>
                <button className="text-xs text-gold" onClick={() => ui.set({ historyOpen: true })}>履歴 ›</button>
              </div>
              <div className="grid grid-cols-6 gap-2">
                {recent.slice(0, 6).map((s, i) => (
                  <MiniCard key={`${s!.id}-${i}`} s={s!} onClick={() => ui.openDetail(s!.id)} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* mobile dock */}
      <div className="fixed inset-x-0 bottom-[calc(56px+var(--safe-b))] z-20 bg-gradient-to-t from-[rgba(18,66,47,.97)] via-[rgba(18,66,47,.82)] to-transparent px-4 pb-3 pt-6 md:hidden">
        {locked ? <UnlockButton cost={pack.cost} onClick={() => setUnlockTarget(pack)} /> : <DrawButtons onPull={doPull} />}
      </div>

      {unlockTarget && (
        <Confirm
          title={`${unlockTarget.name}パックを解放`}
          body={
            <>
              <p>{unlockTarget.desc}</p>
              <p className="mt-2">収録 <b className="text-parchment">{unlockTarget.key === 'all' ? ds.species.length : ds.species.filter((s) => s.packs.includes(unlockTarget.key)).length}種</b>。一度解放すると、ずっと無料で開封できます。</p>
              <p className="mt-3 text-base text-parchment">
                必要：<b className="text-gold-bright">{unlockTarget.cost}pt</b>（所持 {g.save.points}pt）
              </p>
              {g.save.points < unlockTarget.cost && <p className="mt-1 text-xs text-red-300">あと{unlockTarget.cost - g.save.points}pt。通常パックを開けるとポイントが貯まります。</p>}
            </>
          }
          okLabel="解放する"
          disabled={g.save.points < unlockTarget.cost}
          onClose={() => setUnlockTarget(null)}
          onOk={() => {
            const err = store.unlockPack(unlockTarget.key as PackKey);
            if (err) store.toast({ title: 'エラー', body: err, tone: 'error' });
            else {
              setViewKey(null);
              play('unlock');
              store.toast({ title: 'パック解放', body: `${unlockTarget.name}パックを解放しました`, tone: 'info' });
            }
            setUnlockTarget(null);
          }}
        />
      )}
      {u.ratesOpen && <RatesModal packKey={pack.key} />}
      {u.historyOpen && <HistoryModal />}
    </div>
  );
}

function UnlockButton({ cost, onClick }: { cost: number; onClick: () => void }) {
  const g = useGame();
  const short = cost - g.save.points;
  return (
    <div className="mx-auto flex max-w-lg flex-col items-stretch gap-1">
      <button onClick={onClick} className={`${short > 0 ? 'btn-dark' : 'btn-gold'} rounded-full py-3.5 font-serif text-lg tracking-wider`}>
        🔒 {cost}ptで解放する
      </button>
      <p className="text-center text-xs text-mist">{short > 0 ? `あと${short}pt（パックを開けると貯まります）` : '解放すると、ずっと無料で開封できます'}</p>
    </div>
  );
}

function DrawButtons({ onPull }: { onPull: (n: 1 | 10) => void }) {
  const g = useGame();
  return (
    <div className="mx-auto flex max-w-lg items-stretch gap-2">
      <button onClick={() => onPull(1)} className="btn-gold flex-1 rounded-full py-3.5 font-serif text-lg tracking-wider">
        1回引く <span className="ml-1 align-middle text-[13px] font-sans font-bold opacity-70">無料</span>
      </button>
      <button
        onClick={() => onPull(10)}
        className={`${g.save.multi10 ? 'btn-gold' : 'btn-dark'} w-[92px] rounded-full py-2 leading-tight`}
        aria-label={g.save.multi10 ? '10連で引く' : `10連は${COST.multi10}ptで解放`}
      >
        <span className="block font-serif text-base font-bold">{g.save.multi10 ? '10連' : '🔒10連'}</span>
        <span className="block text-[12px] opacity-80">{g.save.multi10 ? '無料' : `${COST.multi10}pt`}</span>
      </button>
      <button onClick={() => ui.navigate('shop')} className="btn-dark w-[78px] rounded-full text-[13px] leading-tight">
        ポイント<br />で引く
      </button>
    </div>
  );
}

function RatesModal({ packKey }: { packKey: PackKey }) {
  const g = useGame();
  const pool = g.pool(packKey);
  return (
    <Modal title={`排出率 — ${PACK_LABEL[packKey]}パック`} onClose={() => ui.set({ ratesOpen: false })}>
      <p className="text-xs leading-relaxed text-mist">
        はじめにレアリティを下の確率で決め、そのレアリティの生き物から1種類を等確率で選びます。各パックの確率は、全生き物パックの基本確率（N50%・R30%・SR12%・SSR6%・UR1.5%・LR0.5%）を、そのパックに含まれるレアリティの割合に応じて調整したもので、表示しているのが実際の抽選確率です。レアな生き物が多いパックほど高レアリティが出やすく、解放ポイントも高くなります。
      </p>
      <table className="mt-4 w-full text-sm">
        <thead className="text-left text-[13px] text-mist">
          <tr><th className="py-1">レアリティ</th><th className="text-right">確率</th><th className="text-right">収録数</th><th className="text-right">1種あたり</th></tr>
        </thead>
        <tbody>
          {RARITY_INFO.map((r, i) => (
            <tr key={r.key} className="border-t border-white/5">
              <td className="py-2"><b className="font-display" style={{ color: r.color }}>{r.key}</b> <span className="text-xs text-mist">{r.name}</span></td>
              <td className="text-right tabular-nums">{(pool.rates[i] * 100).toFixed(2)}%</td>
              <td className="text-right tabular-nums">{pool.tiers[i].length}</td>
              <td className="text-right tabular-nums text-mist">{pool.tiers[i].length ? `${((pool.rates[i] / pool.tiers[i].length) * 100).toFixed(4)}%` : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 rounded-xl bg-black/20 p-3 text-[13px] leading-relaxed text-mist">
        <b className="text-parchment">レアリティについて：</b>{g.ds!.meta.rarityMethod}
        <br />レアリティはゲーム独自の評価で、生き物の価値や絶滅の危険度を表すものではありません。
      </div>
    </Modal>
  );
}

const KIND_LABEL: Record<string, string> = { normal: '通常', unowned: '未所持確定', 'sr+': 'SR以上確定', 'ssr+': 'SSR以上確定', 'ur+': 'UR以上確定', lr: 'LR確定', pick: '指名交換' };

function HistoryModal() {
  const g = useGame();
  const byId = useMemo(() => new Map(g.ds!.species.map((s) => [s.id, s])), [g.ds]);
  return (
    <Modal title="開封履歴" onClose={() => ui.set({ historyOpen: false })} wide>
      {g.save.history.length === 0 && <p className="py-8 text-center text-sm text-mist">まだ履歴はありません。</p>}
      <ul className="space-y-3">
        {g.save.history.map((h, i) => (
          <li key={i} className="rounded-xl bg-black/15 p-3">
            <div className="mb-2 flex items-center gap-2 text-[13px] text-mist">
              <span>{new Date(h.t).toLocaleString('ja-JP')}</span>
              <span className="rounded-full bg-white/5 px-2">{PACK_LABEL[h.pack]}</span>
              <span className="rounded-full bg-white/5 px-2">{KIND_LABEL[h.kind] ?? h.kind}</span>
              <span className="ml-auto font-bold text-gold-bright">+{h.pts}pt</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {h.ids.map((id, j) => {
                const s = byId.get(id);
                if (!s) return null;
                const r = RARITY_INFO[s.r];
                return (
                  <button key={j} onClick={() => ui.openDetail(id)} className="flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs" style={{ borderColor: `${r.color}88` }}>
                    <b className="font-display text-[12px]" style={{ color: r.color }}>{r.key}</b>
                    {s.ja}
                    {h.newIds.includes(id) && <span className="text-[11px] font-black text-gold-bright">NEW</span>}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
