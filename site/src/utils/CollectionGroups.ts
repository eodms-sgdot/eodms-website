import type { STACCollection } from '../types';
import { getCollectionTags } from './CollectionTags.ts';

// Missions whose display names are "<mission> <product>" or "<mission>, <product>".
const MISSIONS = ['RADARSAT-1', 'RADARSAT-2', 'RCM'];

export interface CollectionGroupItem {
  collection: STACCollection;
  /** Product label shown under the mission heading, or the full display name for ungrouped rows. */
  label: string;
}

export interface CollectionGroup {
  mission: string;
  items: CollectionGroupItem[];
}

export function splitEodmsMission(displayName: string): { mission: string; product?: string } {
  for (const mission of MISSIONS) {
    const match = displayName.match(new RegExp(`^${mission.replace(/[-]/g, '\\-')}[,\\s]+(.+)$`, 'i'));
    if (match) return { mission, product: match[1].trim() };
  }
  return { mission: displayName };
}

/**
 * Groups collections by mission, preserving the order in which each mission first appears.
 * Missions with a single collection keep their full display name and render as a plain row.
 */
export function groupEodmsCollections(collections: STACCollection[], getDisplayName: (collection: STACCollection) => string): CollectionGroup[] {
  const groups = new Map<string, CollectionGroup>();
  for (const collection of collections) {
    const name = getDisplayName(collection);
    const { mission, product } = splitEodmsMission(name);
    const key = product ? mission : `\u0000${collection.id}`;
    const group = groups.get(key) ?? { mission, items: [] };
    group.items.push({ collection, label: product ?? name });
    groups.set(key, group);
  }
  return [...groups.values()].map(group => group.items.length === 1
    ? { ...group, items: [{ ...group.items[0], label: getDisplayName(group.items[0].collection) }] }
    : { ...group, items: [...group.items].sort((a, b) => productRank(a.label) - productRank(b.label)) });
}

export type CollectionCategory = 'sar' | 'optical' | 'aerial' | 'other';

export function groupCollectionsByCategory(
  collections: STACCollection[],
  getDisplayName: (collection: STACCollection) => string,
): Record<CollectionCategory, CollectionGroup[]> {
  const categories: Record<CollectionCategory, STACCollection[]> = { sar: [], optical: [], aerial: [], other: [] };
  for (const collection of collections) {
    const tags = getCollectionTags(collection);
    const name = getDisplayName(collection);
    const category: CollectionCategory = tags.includes('aerial') || /^NAPL$/i.test(collection.id)
      ? 'aerial'
      : tags.includes('sar') || /^(?:RADARSAT[-\s]*[12]|RCM)(?:[\s,]|$)/i.test(name)
        || /^(?:r[12]-ard|rcm(?:imageproducts|[-_]))/i.test(collection.id)
        ? 'sar'
        : tags.includes('optical') ? 'optical' : 'other';
    categories[category].push(collection);
  }
  return {
    sar: groupEodmsCollections(categories.sar, getDisplayName),
    optical: groupEodmsCollections(categories.optical, getDisplayName),
    aerial: groupEodmsCollections(categories.aerial, getDisplayName),
    other: groupEodmsCollections(categories.other, getDisplayName),
  };
}

// Processing-level order within a mission; other products follow in their original order.
const PRODUCT_ORDER = ['raw', 'fred', 'image products', 'ceos-ard'];

function productRank(label: string): number {
  const index = PRODUCT_ORDER.indexOf(label.toLowerCase().replace(/^ceos[\s-]ard$/, 'ceos-ard'));
  return index === -1 ? PRODUCT_ORDER.length : index;
}
