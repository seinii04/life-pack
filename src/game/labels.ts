import type { GroupKey, PackKey, RegionKey } from '../data/types';

export const GROUP_LABEL: Record<GroupKey, string> = {
  mammals: '哺乳類',
  birds: '鳥類',
  reptiles: '爬虫類',
  amphibians: '両生類',
  fish: '魚類',
  insects: '昆虫',
  inverts: '無脊椎動物',
};

export const GROUP_ORDER: GroupKey[] = ['mammals', 'birds', 'reptiles', 'amphibians', 'fish', 'insects', 'inverts'];

export const PACK_LABEL: Record<PackKey, string> = {
  all: '全生き物',
  mammals: '哺乳類',
  birds: '鳥類',
  reptiles: '爬虫類',
  amphibians: '両生類',
  fish: '魚類',
  insects: '昆虫',
  inverts: 'その他の無脊椎動物',
  deepsea: '深海生物',
  rainforest: '熱帯雨林',
  africa: 'アフリカ',
  japan: '日本の生き物',
  polar: '極地生物',
  rare: '珍しい生き物',
};

export const REGION_LABEL: Record<RegionKey, string> = {
  africa: 'アフリカ',
  asia: 'アジア',
  europe: 'ヨーロッパ',
  northAmerica: '北アメリカ',
  southAmerica: '南アメリカ',
  oceania: 'オセアニア',
  antarctic: '南極・亜南極',
};

export const LICENSE_LABEL: Record<string, { label: string; url: string }> = {
  cc0: { label: 'CC0', url: 'https://creativecommons.org/publicdomain/zero/1.0/' },
  'cc-by': { label: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
  'cc-by-sa': { label: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' },
  'cc-by-nc': { label: 'CC BY-NC 4.0', url: 'https://creativecommons.org/licenses/by-nc/4.0/' },
  'cc-by-nc-sa': { label: 'CC BY-NC-SA 4.0', url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/' },
};

export const licenseShort = (code: string) => LICENSE_LABEL[code]?.label ?? code.toUpperCase();

export function photoUrl(id: number, ext: string, size: 'square' | 'small' | 'medium' | 'large' = 'medium') {
  return `https://inaturalist-open-data.s3.amazonaws.com/photos/${id}/${size}.${ext}`;
}

export const pad = (n: number, w = 4) => String(n).padStart(w, '0');
