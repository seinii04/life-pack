import { ui } from '../store/ui';
import { useGame } from '../store/gameStore';

/** 図鑑 / 飾り棚 switch shown at the top of both collection screens */
export function CollectionTabs({ active }: { active: 'dex' | 'showcase' }) {
  const g = useGame();
  const tab = (key: 'dex' | 'showcase', label: string, extra?: string) => (
    <button
      onClick={() => ui.navigate(key)}
      className={`flex-1 rounded-full py-2 text-sm font-bold transition ${active === key ? 'bg-gradient-to-b from-gold-bright to-gold-deep text-[#1d1406] shadow' : 'text-mist hover:text-parchment'}`}
      aria-current={active === key ? 'page' : undefined}
    >
      {label}
      {extra && <span className="ml-1 text-xs font-normal opacity-80">{extra}</span>}
    </button>
  );
  return (
    <div className="mx-auto flex max-w-sm gap-1 rounded-full border hairline bg-black/15 p-1">
      {tab('dex', '図鑑')}
      {tab('showcase', '飾り棚', `${g.save.showcase.length}`)}
    </div>
  );
}
