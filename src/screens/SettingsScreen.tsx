import { useRef, useState, type ReactNode } from 'react';
import { store, useGame } from '../store/gameStore';
import { ui } from '../store/ui';
import { Confirm } from '../components/Modal';
import { play } from '../audio/sfx';
import type { AnimMode } from '../store/save';

function Row({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-4 border-b border-white/5 py-4 last:border-0">
      <div className="flex-1">
        <div className="text-sm font-bold">{title}</div>
        {sub && <div className="text-xs text-mist">{sub}</div>}
      </div>
      {children}
    </div>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={`relative h-7 w-12 rounded-full transition ${on ? 'bg-gradient-to-r from-gold-deep to-gold' : 'bg-white/15'}`}>
      <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-6' : 'left-1'}`} />
    </button>
  );
}

export default function SettingsScreen() {
  const g = useGame();
  const s = g.save.settings;
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [importText, setImportText] = useState<string | null>(null);

  const exportFile = () => {
    const blob = new Blob([store.exportData()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `lifepack-save-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    store.toast({ title: 'エクスポート', body: 'セーブデータを保存しました', tone: 'info' });
  };

  return (
    <div className="px-4 pb-10 pt-5 md:px-8">
      <div className="font-display text-xs tracking-[.3em] text-gold">SETTINGS</div>
      <h1 className="font-serif text-2xl font-extrabold">設定</h1>

      <section className="panel mt-4 rounded-2xl px-5">
        <Row title="開封演出" sub="「短縮」は自動で進行、「なし」は結果だけを表示します。">
          <div className="flex overflow-hidden rounded-full border hairline text-xs">
            {(['full', 'short', 'off'] as AnimMode[]).map((m) => (
              <button key={m} className={`px-3 py-1.5 ${s.anim === m ? 'bg-gold text-[#1d1406] font-bold' : 'text-mist'}`} onClick={() => store.updateSettings({ anim: m })}>
                {{ full: '全部', short: '短縮', off: 'なし' }[m]}
              </button>
            ))}
          </div>
        </Row>
        <Row title="効果音" sub="Web Audio で合成した効果音です。">
          <Toggle label="効果音" on={s.sfx} onChange={(v) => { store.updateSettings({ sfx: v }); if (v) setTimeout(() => play('tap'), 30); }} />
        </Row>
        <Row title="音量" sub={`${Math.round(s.volume * 100)}%`}>
          <input type="range" min={0} max={1} step={0.05} value={s.volume} disabled={!s.sfx} onChange={(e) => store.updateSettings({ volume: Number(e.target.value) })} onPointerUp={() => play('coin')} className="w-36 accent-[#d8b765]" aria-label="音量" />
        </Row>
        <Row title="振動" sub="対応端末でレアカード出現時に振動します。">
          <Toggle label="振動" on={s.haptics} onChange={(v) => store.updateSettings({ haptics: v })} />
        </Row>
      </section>

      <h2 className="mt-8 font-serif text-lg font-bold">セーブデータ</h2>
      <p className="text-xs text-mist">プレイデータはこの端末のブラウザ（LocalStorage）にだけ保存されます。機種変更やブラウザの切り替え前にエクスポートしてください。</p>
      <section className="panel mt-3 rounded-2xl px-5">
        <Row title="エクスポート" sub="セーブデータをJSONファイルとして保存">
          <button className="btn-dark rounded-full px-4 py-2 text-sm" onClick={exportFile}>保存</button>
        </Row>
        <Row title="インポート" sub="保存したJSONファイルから復元（現在のデータは上書き）">
          <button className="btn-dark rounded-full px-4 py-2 text-sm" onClick={() => fileRef.current?.click()}>読み込む</button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) setImportText(await f.text());
            }}
          />
        </Row>
        <Row title="データを初期化" sub="図鑑・ポイント・実績・履歴をすべて削除（設定は保持）">
          <button className="rounded-full border border-red-400/40 px-4 py-2 text-sm text-red-300" onClick={() => setConfirmReset(true)}>初期化</button>
        </Row>
      </section>

      <h2 className="mt-8 font-serif text-lg font-bold">このアプリについて</h2>
      <section className="panel mt-3 space-y-3 rounded-2xl p-5 text-sm leading-relaxed text-mist">
        <p><b className="text-parchment">生き物図鑑ガチャ（LIFE PACK）</b>は、実在する生き物をカードとして集める無料のブラウザゲームです。ログイン・課金・広告はありません。</p>
        <p>収録 <b className="text-parchment">{g.ds?.meta.count.toLocaleString()}</b> 種（データ版 {g.ds?.meta.version}）。生き物の名前・分類・写真・観察記録は iNaturalist、数値データは Wikidata、解説文は Wikipedia から取得しています。情報がない項目は推測で埋めず「不明」と表示しています。</p>
        <p>レアリティはゲーム独自の評価で、絶滅の危険度や生き物の価値を表すものではありません。{g.ds?.meta.rarityMethod}</p>
        <button className="btn-dark rounded-full px-4 py-2 text-sm text-parchment" onClick={() => ui.navigate('credits')}>出典・ライセンス一覧</button>
      </section>

      {confirmReset && (
        <Confirm
          title="データを初期化しますか？"
          body={<p>集めたカード、ポイント、実績、履歴がすべて消えます。この操作は取り消せません。必要ならば先にエクスポートしてください。</p>}
          okLabel="初期化する"
          onClose={() => setConfirmReset(false)}
          onOk={() => { store.reset(); setConfirmReset(false); store.toast({ title: '初期化', body: 'データを初期化しました', tone: 'info' }); }}
        />
      )}
      {importText !== null && (
        <Confirm
          title="セーブデータを読み込みますか？"
          body={<p>現在のデータはファイルの内容で上書きされます。</p>}
          okLabel="読み込む"
          onClose={() => setImportText(null)}
          onOk={() => {
            const err = store.importData(importText);
            setImportText(null);
            if (err) store.toast({ title: 'インポート失敗', body: err, tone: 'error' });
            else store.toast({ title: 'インポート', body: 'セーブデータを復元しました', tone: 'info' });
          }}
        />
      )}
    </div>
  );
}
