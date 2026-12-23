import type { STACItem } from '../types';

const ASSET_ROLE_ORDER = ['data', 'metadata', 'license'];
const RESERVED_ASSET_KEYS = new Set(['thumbnail', 'metafile']);

export function getDirectAssets(item: STACItem) {
  const assets = Object.entries(item.assets)
    .filter(([key, asset]) => /^https?:\/\//.test(asset.href) && !asset['auth:refs']?.length
      && (RESERVED_ASSET_KEYS.has(key) || asset.roles?.some(role => ASSET_ROLE_ORDER.includes(role))))
    .map(([key, asset]) => {
      const rank = ASSET_ROLE_ORDER.findIndex(role => asset.roles?.includes(role));
      return { key, title: asset.title || key, href: asset.href, rank: rank < 0 ? ASSET_ROLE_ORDER.length : rank };
    })
    .sort((a, b) => a.rank - b.rank);

  if (!assets.some(asset => !RESERVED_ASSET_KEYS.has(asset.key))) return [];
  return assets.map(({ key, title, href }) => ({ key, title, href }));
}
