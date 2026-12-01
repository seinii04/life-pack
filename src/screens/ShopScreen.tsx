import { useDeferredValue, useMemo, useState } from 'react';
import type { PackMeta, Species } from '../data/types';
import { store, useGame } from '../store/gameStore';
import { ui } from '../store/ui';
import { COST, EARN, PICK_COST, SPECIAL_DRAWS, type SpecialDraw } from '../game/economy';
import { RARITY_INFO } from '../game/rarity';
import { GROUP_LABEL, pad, photoUrl } from '../game/labels';
import { PackArt } from '../components/PackArt';
import { Confirm } from '../components/Modal';
import { play } from '../audio/sfx';

function Price({ cost, have }: { cost: number; have: number }) {
  return <span className={`font-display font-bold tabular-nums ${have >= cost ? 'text-gold-bright' : 'text-red-300/80'}`}>{cost.toLocaleString()}pt</span>;
}

function SectionTitle({ en, ja, sub }: { en: string; ja: string; sub?: string }) {
  return (
    <div className="mb-3 mt-8 first:mt-0">
      <div className="font-display text-[13px] tracking-[.3em] text-gold">{en}</div>
      <h2 className="font-serif text-xl font-extrabold">{ja}</h2>
      {sub && <p className="text-xs text-mist">{sub}</p>}
    </div>
  );
}

export default function ShopScreen() {
  const g = useGame();
  const ds = g.ds!;
  const pts = g.save.points;
  const byId = useMemo(() => new Map(ds.species.map((s) => [s.id, s])), [ds]);
  const [confirm, setConfirm] = useState<{ title: string; body: React.ReactNode; ok: () => void; disabled?: boolean } | null>(null);
  const [q, setQ] = useState('');
  const dq = useDeferredValue(q.trim().toLowerCase());
  const [onlyUnowned, setOnlyUnowned] = useState(true);

  const fail = (msg: string) => {
    play('error');
    store.toast({ title: '交換できません', body: msg, tone: 'error' });
  };

  const doSpecial = (d: SpecialDraw) => {
    const res = store.special(d.kind);
    if (typeof res === 'string') return fail(res);
    ui.set({ opening: res, openingAuto: false });
  };

  const unlockPack = (p: PackMeta) => {
    setConfirm({
      title: `${p.name}パックを解放`,
      body: <p>{p.cost}pt を使って {p.name}パック（{p.key === 'all' ? ds.species.length : ds.species.filter((s) => s.packs.includes(p.key)).length}種）を永久に解放します。</p>,
      disabled: pts < p.cost,
      ok: () => {
        const err = store.unlockPack(p.key);
        if (err) fail(err);
        else { play('unlock'); store.toast({ title: 'パック解放', body: `${p.name}パックを解放しました`, tone: 'info' }); }
      },
    });
  };

  const pickList = useMemo(() => {
    if (!dq) return [];
    return ds.species
      .filter((s) => (!onlyUnowned || !g.save.owned[s.id]) && `${s.ja} ${s.en ?? ''} ${s.sci}`.toLowerCase().includes(dq))
      .slice(0, 40);
  }, [dq, ds, onlyUnowned, g.save.owned]);

  const doPick = (s: Species) => {
    const cost = PICK_COST[s.r];
    setConfirm({
      title: '指名交換',
      body: (
        <div className="flex items-center gap-3">
          <img crossOrigin="anonymous" src={photoUrl(s.ph, s.px, 'square')} alt="" className="h-16 w-16 rounded-xl object-cover" style={{ boxShadow: `0 0 0 2px ${RARITY_INFO[s.r].color}` }} />
          <div>
            <div className="font-serif text-lg font-bold text-parchment">{s.ja}</div>
            <div className="text-xs">{RARITY_INFO[s.r].key} · {GROUP_LABEL[s.g]} · {g.save.owned[s.id] ? `所持 ${g.save.owned[s.id].c}枚` : '未所持'}</div>
            <div className="mt-1 text-sm">必要 <Price cost={cost} have={pts} /></div>
          </div>
        </div>
      ),
      disabled: pts < cost,
      ok: () => {
        const res = store.pick(s.id);
        if (typeof res === 'string') return fail(res);
        ui.set({ opening: res, openingAuto: false });
      },
    });
  };

  const locked = ds.packs.filter((p) => p.kind !== 'base').sort((a, b) => a.cost - b.cost);

  return (
    <div className="px-4 pb-10 pt-5 md:px-8">
      <section className="panel flex flex-wrap items-center gap-4 rounded-3xl p-5">
        <div className="grid h-16 w-16 place-items-center rounded-full bg-gradient-to-b from-gold-bright to-gold-deep font-display text-2xl font-black text-[#2a1c05] shadow-lg">P</div>
        <div className="flex-1">
          <div className="font-display text-xs tracking-[.3em] text-gold">EXCHANGE</div>
          <h1 className="font-serif text-2xl font-extrabold">ポイント交換所</h1>
          <p className="text-sm text-mist">所持 <b className="font-display text-xl text-gold-bright tabular-nums">{pts.toLocaleString()}</b> pt</p>
        </div>
        <div className="w-full rounded-xl bg-black/20 p-3 text-[13px] leading-relaxed text-mist md:w-auto">
          ポイントの貯め方：1回開封 <b className="text-parchment">+{EARN.pull}</b> ／ 新種発見 <b className="text-parchment">+{EARN.newSpecies}</b> ／ 重複 <b className="text-parchment">+{EARN.duplicate}</b> ／ 実績達成でボーナス
        </div>
      </section>

      <SectionTitle en="FEATURES" ja="機能の解放" />
      <div className="panel flex items-center gap-4 rounded-2xl p-4">
        <div className="grid h-14 w-14 place-items-center rounded-xl bg-white/5 font-serif text-lg font-bold">10連</div>
        <div className="flex-1">
          <div className="font-bold">10連開封を永久解放</div>
          <div className="text-xs text-mist">1タップで10パックをまとめて開封（開封は無料）。</div>
        </div>
        {g.save.multi10 ? (
          <span className="rounded-full bg-gold/15 px-3 py-1.5 text-xs text-gold-bright">解放済み</span>
        ) : (
          <button className="btn-gold rounded-full px-4 py-2 text-sm" aria-label={`10連開封を${COST.multi10}ptで解放`} disabled={pts < COST.multi10} onClick={() => {
            const err = store.unlockMulti10();
            if (err) fail(err);
            else { play('unlock'); store.toast({ title: '機能解放', body: '10連開封が使えるようになりました', tone: 'info' }); }
          }}>
            {COST.multi10}pt
          </button>
        )}
      </div>

      <SectionTitle en="PACKS" ja="パックの解放" sub="一度解放したパックはずっと無料で開封できます。レアな生き物が出やすいパックほど解放ポイントが高くなります。" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {locked.map((p) => {
          const un = g.isUnlocked(p.key);
          return (
            <div key={p.key} className="panel flex items-center gap-3 rounded-2xl p-3">
              <PackArt meta={p} hero={byId.get(p.hero)} locked={!un} className="w-12 flex-none" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-serif text-sm font-bold">{p.name}</div>
                <div className="text-[12.5px] text-mist">SSR以上 {(store.pool(p.key).rates.slice(3).reduce((a, b) => a + b, 0) * 100).toFixed(1)}%</div>
                {un ? (
                  <button className="mt-1 text-xs text-gold-bright" onClick={() => { store.selectPack(p.key); ui.navigate('gacha'); }}>開封する ›</button>
                ) : (
                  <button className="btn-gold mt-1 rounded-full px-3 py-1 text-xs" aria-label={`${p.name}パックを${p.cost}ptで解放`} disabled={pts < p.cost} onClick={() => unlockPack(p)}>{p.cost}pt</button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <SectionTitle en="GUARANTEED" ja="確定ガチャ" sub="全生き物パックから抽選します。対象がいない場合はポイントを消費しません。" />
      <div className="grid gap-3 md:grid-cols-2">
        {SPECIAL_DRAWS.map((d) => {
          const pool = store.specialPoolFor(d.kind);
          const empty = pool.size === 0;
          return (
            <div key={d.kind} className="panel rounded-2xl p-4">
              <div className="flex items-start gap-3">
                <div className="flex-1">
                  <div className="font-serif text-lg font-bold">{d.label}</div>
                  <div className="text-xs text-mist">{d.sub}</div>
                </div>
                <button className="btn-gold flex-none rounded-full px-4 py-2 text-sm" disabled={empty || pts < d.cost} onClick={() => doSpecial(d)}>
                  {d.cost.toLocaleString()}pt
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 text-[13px]">
                {empty ? (
                  <span className="text-mist">対象の生き物がいません（ポイントは消費されません）</span>
                ) : (
                  RARITY_INFO.map((r, i) => pool.rates[i] > 0 && (
                    <span key={r.key} className="rounded-full bg-black/20 px-2 py-0.5">
                      <b className="font-display" style={{ color: r.color }}>{r.key}</b> {(pool.rates[i] * 100).toFixed(2)}% <span className="text-mist">({pool.tiers[i].length}種)</span>
                    </span>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      <SectionTitle en="NOMINATE" ja="指名交換" sub={`好きな生き物を名前で探して交換できます。必要ポイント：${RARITY_INFO.map((r, i) => `${r.key} ${PICK_COST[i]}`).join(' / ')}`} />
      <div className="panel rounded-2xl p-4">
        <div className="flex gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="名前・学名で検索（例：ペンギン）" className="flex-1 rounded-full border hairline bg-black/25 px-4 py-2.5 text-sm placeholder:text-mist/80 focus:border-gold/60 focus:outline-none" aria-label="指名交換の検索" />
          <button className="chip rounded-full px-3 text-xs" aria-pressed={onlyUnowned} onClick={() => setOnlyUnowned(!onlyUnowned)}>未所持のみ</button>
        </div>
        {dq && pickList.length === 0 && <p className="py-6 text-center text-sm text-mist">見つかりませんでした。収録されていない可能性があります。</p>}
        <ul className="mt-3 divide-y divide-white/5">
          {pickList.map((s) => (
            <li key={s.id} className="flex items-center gap-3 py-2">
              <img crossOrigin="anonymous" src={photoUrl(s.ph, s.px, 'square')} alt="" loading="lazy" className="h-11 w-11 rounded-lg object-cover" style={{ boxShadow: `0 0 0 1.5px ${RARITY_INFO[s.r].color}` }} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold">{s.ja} <span className="font-display text-[13px]" style={{ color: RARITY_INFO[s.r].color }}>{RARITY_INFO[s.r].key}</span></div>
                <div className="truncate text-[13px] text-mist">No.{pad(s.no)} · <i>{s.sci}</i> · {g.save.owned[s.id] ? `所持${g.save.owned[s.id].c}` : '未所持'}</div>
              </div>
              <button className="btn-dark flex-none rounded-full px-3 py-1.5 text-xs" disabled={pts < PICK_COST[s.r]} onClick={() => doPick(s)}>
                {PICK_COST[s.r]}pt
              </button>
            </li>
          ))}
        </ul>
        {!dq && <p className="py-4 text-center text-xs text-mist">検索すると交換できる生き物が表示されます。</p>}
      </div>

      {confirm && (
        <Confirm
          title={confirm.title}
          body={confirm.body}
          okLabel="交換する"
          disabled={confirm.disabled}
          onClose={() => setConfirm(null)}
          onOk={() => { const c = confirm; setConfirm(null); c.ok(); }}
        />
      )}
    </div>
  );
}
