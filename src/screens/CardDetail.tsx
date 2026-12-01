import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import type { SpeciesDetail } from '../data/types';
import { loadDetail } from '../data/load';
import { store, useGame } from '../store/gameStore';
import { ui, useUi } from '../store/ui';
import { Card } from '../components/Card';
import { RARITY_INFO } from '../game/rarity';
import { GROUP_LABEL, LICENSE_LABEL, REGION_LABEL, pad } from '../game/labels';
import { shareCard } from '../share/share';

const RANK_JA: Record<string, string> = { kingdom: '界', phylum: '門', class: '綱', order: '目', family: '科', genus: '属' };
const UNKNOWN = <span className="text-mist/80">不明</span>;

function Row({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5em_1fr] gap-3 border-b border-white/5 py-2 text-sm last:border-0">
      <dt className="text-mist">{k}</dt>
      <dd className="min-w-0 break-words text-parchment">{v ?? UNKNOWN}</dd>
    </div>
  );
}

function Section({ title, children, note }: { title: string; children: ReactNode; note?: ReactNode }) {
  return (
    <section className="rounded-2xl bg-black/15 p-4">
      <h3 className="mb-2 flex items-center gap-2 font-serif text-base font-bold text-gold-bright">
        <span className="h-px w-4 bg-gold/60" />
        {title}
      </h3>
      {children}
      {note && <p className="mt-2 text-[13px] leading-relaxed text-mist/90">{note}</p>}
    </section>
  );
}

function Prose({ text, fallback = '不明' }: { text: string | null; fallback?: string }) {
  return text ? <p className="text-sm leading-[1.85] text-parchment/95">{text}</p> : <p className="text-sm text-mist/80">{fallback}</p>;
}

export default function CardDetail({ id }: { id: number }) {
  const g = useGame();
  const u = useUi();
  const s = useMemo(() => g.ds!.species.find((x) => x.id === id)!, [g.ds, id]);
  const [detail, setDetail] = useState<SpeciesDetail | null | 'error'>(null);
  const owned = g.save.owned[id];
  const fav = g.save.favorites.includes(id);
  const info = RARITY_INFO[s.r];

  useEffect(() => {
    let alive = true;
    setDetail(null);
    loadDetail(s.sh, s.id).then((d) => alive && setDetail(d ?? 'error')).catch(() => alive && setDetail('error'));
    return () => { alive = false; };
  }, [s]);

  const close = () => ui.set({ detailId: null });
  const list = u.detailList;
  const idx = list ? list.indexOf(id) : -1;
  const go = (d: number) => {
    if (!list || idx < 0) return;
    const next = list[(idx + d + list.length) % list.length];
    ui.openDetail(next);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, list]);

  const d = detail && detail !== 'error' ? detail : null;
  const lic = d ? LICENSE_LABEL[d.photo.license] : LICENSE_LABEL[s.lic];

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-[rgba(20,70,50,.97)] backdrop-blur-md" role="dialog" aria-modal="true" aria-label={`${s.ja}の詳細`}>
      <div className="sticky top-0 z-10 flex items-center gap-2 border-b hairline bg-[rgba(20,70,50,.92)] px-4 py-2.5 backdrop-blur">
        <button onClick={close} className="grid h-9 w-9 place-items-center rounded-full bg-white/5" aria-label="閉じる">✕</button>
        <div className="min-w-0 flex-1">
          <div className="truncate font-serif text-base font-bold">{s.ja}</div>
          <div className="font-display text-[12px] tracking-widest text-mist">No.{pad(s.no)} · <span style={{ color: info.color }}>{info.key}</span></div>
        </div>
        {list && list.length > 1 && idx >= 0 && (
          <>
            <button onClick={() => go(-1)} className="grid h-9 w-9 place-items-center rounded-full bg-white/5" aria-label="前の生き物">‹</button>
            <button onClick={() => go(1)} className="grid h-9 w-9 place-items-center rounded-full bg-white/5" aria-label="次の生き物">›</button>
          </>
        )}
      </div>

      <div className="mx-auto grid max-w-5xl gap-6 px-4 pb-16 pt-6 md:grid-cols-[minmax(0,400px)_1fr] md:px-8">
        <div className="md:sticky md:top-20 md:self-start">
          <motion.div key={id} initial={{ opacity: 0, y: 16, rotateY: -12 }} animate={{ opacity: 1, y: 0, rotateY: 0 }} className="mx-auto w-[min(78vw,380px)]">
            <Card s={s} tilt eager imgSize="large" />
          </motion.div>
          <div className="mx-auto mt-4 grid w-[min(78vw,380px)] grid-cols-2 gap-2">
            <button className="btn-dark rounded-full py-2.5 text-sm" onClick={() => store.toggleFavorite(id)} disabled={!owned}>
              <span className={fav ? 'text-[#ff7a9a]' : ''}>♥</span> {fav ? 'お気に入り済み' : 'お気に入り'}
            </button>
            <button className="btn-gold rounded-full py-2.5 text-sm" onClick={() => shareCard(s)}>カードを共有</button>
            {owned && (
              <button
                className="btn-dark col-span-2 rounded-full py-2.5 text-sm"
                onClick={() => {
                  if (g.inShowcase(id)) {
                    store.removeFromShowcase(id);
                    store.toast({ title: '飾り棚', body: `${s.ja}をケースから取り出しました`, tone: 'info' });
                  } else {
                    const err = store.addToShowcase(id);
                    store.toast(err ? { title: '飾れません', body: err, tone: 'error' } : { title: '飾り棚', body: `${s.ja}をケースに入れて飾りました`, tone: 'info' });
                  }
                }}
              >
                {g.inShowcase(id) ? '🖼️ 飾り棚から外す' : '🖼️ ケースに入れて飾る'}
              </button>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <div className="font-display text-xs tracking-[.25em]" style={{ color: info.color }}>{info.key} · {info.name}</div>
            <h1 className="font-serif text-3xl font-extrabold leading-tight">{s.ja}</h1>
            <div className="mt-1 text-sm text-mist">{s.en ?? '英名 不明'} · <i className="font-latin text-base text-parchment">{s.sci}</i></div>
          </div>

          <Section title="コレクション">
            <dl>
              <Row k="所持枚数" v={owned ? `${owned.c} 枚` : '未所持'} />
              <Row k="初回入手" v={owned ? new Date(owned.t).toLocaleString('ja-JP') : '—'} />
              <Row k="図鑑番号" v={`No.${pad(s.no)}`} />
              <Row k="レアリティ" v={<span><b style={{ color: info.color }}>{info.key}</b>（ゲーム独自の評価）</span>} />
            </dl>
          </Section>

          {detail === null && <div className="animate-pulse rounded-2xl bg-black/15 p-6 text-sm text-mist">図鑑データを読み込んでいます…</div>}
          {detail === 'error' && <div className="rounded-2xl bg-red-950/40 p-4 text-sm text-red-200">詳細データを読み込めませんでした。通信状況を確認してください。</div>}

          {d && (
            <>
              <Section title="解説" note={d.wiki ? <>出典：<a className="underline" href={d.wiki.url} target="_blank" rel="noopener noreferrer">Wikipedia{d.wiki.lang === 'ja' ? '日本語版' : '英語版'}「{d.wiki.title}」</a>（CC BY-SA 4.0）より抜粋。{d.wiki.lang === 'en' && '英文は英語版の記事の冒頭です。'}</> : '解説文の出典となる記事が見つかりませんでした。'}>
                {d.dataText && (
                  <div className={d.summary ? 'mb-3' : ''}>
                    <Prose text={d.dataText} />
                    <p className="mt-1 text-[12px] text-mist/90">※学名で確認できる日本語版Wikipediaの記事が見つからなかったため、iNaturalistの分類・観察記録とIUCNの評価から作成しています。</p>
                  </div>
                )}
                {d.summary ? (
                  d.wiki?.lang === 'en' ? <p lang="en" className="font-latin text-[15px] italic leading-relaxed text-parchment/90">{d.summary}</p> : <Prose text={d.summary} />
                ) : !d.dataText && <Prose text={null} fallback="解説文は見つかりませんでした。" />}
              </Section>

              <Section title="基本データ" note="体長・体重・寿命・食性・生息環境は Wikidata（CC0）の登録値です。記事に該当節がある項目は Wikipedia から抜粋しています。登録がない項目は「不明」と表示します。">
                <dl>
                  <Row k="分類" v={GROUP_LABEL[s.g]} />
                  <Row k="体長" v={d.length} />
                  {d.height && <Row k="体高" v={d.height} />}
                  <Row k="体重" v={d.mass} />
                  <Row k="寿命" v={d.lifespan} />
                  <Row k="食性" v={d.diet} />
                  <Row k="生息環境" v={d.habitat} />
                  <Row
                    k="保全状況"
                    v={d.conservation ? (
                      <span>
                        {d.conservation.label}
                        {d.conservation.url && <> · <a className="text-gold underline" href={d.conservation.url} target="_blank" rel="noopener noreferrer">IUCN</a></>}
                      </span>
                    ) : null}
                  />
                </dl>
              </Section>

              <Section title="生息地域" note="iNaturalist の野生の観察記録（研究用・検証可能な記録）にもとづく地域です。実際の分布を網羅するものではありません。">
                <div className="flex flex-wrap gap-1.5">
                  {s.reg.length ? s.reg.map((r) => <span key={r} className="rounded-full border hairline px-2.5 py-1 text-xs">{REGION_LABEL[r]}</span>) : <span className="text-sm text-mist/80">不明</span>}
                  {s.je && <span className="rounded-full bg-[#d63a3a]/30 px-2.5 py-1 text-xs text-[#ffd9d9]">日本固有種</span>}
                </div>
                {d.obs.global !== null && <p className="mt-2 text-xs text-mist">世界の野生観察記録：<b className="text-parchment">{d.obs.global.toLocaleString()}</b> 件{d.obs.regions.japan ? ` · 日本：${d.obs.regions.japan.toLocaleString()} 件` : ''}</p>}
                {d.distribution && <div className="mt-3"><Prose text={d.distribution} /></div>}
              </Section>

              <Section title="生態">
                <Prose text={d.ecology} />
              </Section>
              <Section title="特徴">
                <Prose text={d.features} />
              </Section>

              <Section title="分類">
                <ol className="flex flex-wrap items-center gap-1 text-xs">
                  {d.taxonomy.map((t, i) => (
                    <li key={t.rank} className="flex items-center gap-1">
                      {i > 0 && <span className="text-gold/50">›</span>}
                      <span className="rounded-md bg-white/5 px-2 py-1">
                        <span className="text-mist">{RANK_JA[t.rank]} </span>
                        {t.ja ?? <i className="font-latin">{t.name}</i>}
                      </span>
                    </li>
                  ))}
                </ol>
              </Section>

              <Section title="出典・ライセンス">
                <ul className="space-y-2 text-sm">
                  <li>
                    📷 写真：{d.photo.attribution}
                    <br />
                    <a className="text-gold underline" href={d.photo.pageUrl} target="_blank" rel="noopener noreferrer">写真のページ（iNaturalist）</a>
                    {' · '}
                    <a className="text-gold underline" href={d.photo.licenseUrl} target="_blank" rel="noopener noreferrer">{lic?.label ?? d.photo.license}</a>
                    <span className="text-mist">（カード表示のためトリミング・縮小）</span>
                  </li>
                  <li>🔎 <a className="text-gold underline" href={d.inatUrl} target="_blank" rel="noopener noreferrer">iNaturalist の分類ページ</a>（和名・分類・観察記録・保全状況）</li>
                  {d.wikidata && <li>🗂 <a className="text-gold underline" href={`https://www.wikidata.org/wiki/${d.wikidata}`} target="_blank" rel="noopener noreferrer">Wikidata {d.wikidata}</a>（CC0）</li>}
                  {d.wiki && <li>📖 <a className="text-gold underline" href={d.wiki.url} target="_blank" rel="noopener noreferrer">Wikipedia「{d.wiki.title}」</a>（CC BY-SA 4.0）</li>}
                </ul>
              </Section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
