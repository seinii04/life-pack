import { useState } from 'react';
import { Modal } from '../components/Modal';
import { download, nativeShare, shareStore, useShare, xIntent } from './share';

export function ShareSheet() {
  const st = useShare();
  const [copied, setCopied] = useState(false);
  if (!st) return null;
  const canNative = typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [new File([st.blob], st.filename, { type: 'image/png' })] });
  return (
    <div className="relative z-[90]">
      <Modal title={`共有 — ${st.title}`} onClose={() => shareStore.set(null)}>
        <img src={st.url} alt="共有用画像のプレビュー" className="mx-auto max-h-[46vh] rounded-xl border hairline" />
        <p className="mt-3 whitespace-pre-line rounded-xl bg-black/20 p-3 text-xs text-mist">{st.text}</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {canNative && (
            <button className="btn-gold col-span-2 rounded-full py-3 text-sm" onClick={() => nativeShare(st)}>
              画像つきで共有（アプリを選択）
            </button>
          )}
          <button className="btn-dark rounded-full py-3 text-sm" onClick={() => download(st)}>画像を保存</button>
          <button
            className="rounded-full bg-black py-3 text-sm font-bold text-white ring-1 ring-white/30"
            onClick={() => xIntent(st.text)}
          >
            𝕏 でポスト
          </button>
          <button
            className="btn-dark col-span-2 rounded-full py-2.5 text-xs"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(`${st.text}\n${location.href.split('#')[0]}`);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              } catch { /* clipboard unavailable */ }
            }}
          >
            {copied ? 'コピーしました' : 'テキストをコピー'}
          </button>
        </div>
        <p className="mt-3 text-[13px] leading-relaxed text-mist/90">X の投稿画面には画像を自動で添付できないため、「画像を保存」してから投稿に添付してください。スマートフォンでは「画像つきで共有」から直接投稿できます。</p>
      </Modal>
    </div>
  );
}
