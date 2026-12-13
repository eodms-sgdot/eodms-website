import type { NaplOrderSelection } from '../services/NaplOrderService';
import type { STACItem } from '../types';

export interface NaplCartEntry {
  id: string;
  itemId: string;
  label: string;
  quantity: number;
  options: NaplOrderSelection;
  startDateTime?: string;
  thumbnailUrl?: string;
}

const STORAGE_KEY = 'napl-order-cart-v1';

export function getNaplItemLabel(item: STACItem): string {
  const orderKey = item.properties?.order_key;
  if (orderKey) return String(orderKey);

  const roll = item.properties?.roll_number;
  const photo = item.properties?.photo_number;
  if (roll || photo) {
    const rollStr = roll ? String(roll) : '';
    const photoStr = photo ? String(photo) : '';
    return `${rollStr}${rollStr && photoStr ? '_' : ''}${photoStr}*`;
  }
  return item.id;
}

export function getNaplCartItemLabel(item: STACItem): string {
  let label = getNaplItemLabel(item);
  const dateStr = item.properties.start_datetime || item.properties.datetime;
  if (typeof dateStr === 'string') {
    const date = new Date(dateStr);
    if (!Number.isNaN(date.getTime())) {
      label += ` · ${date.toLocaleDateString('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' })}`;
    }
  }
  return label;
}

export function getNaplCartCounts(entries: ReadonlyArray<Pick<NaplCartEntry, 'quantity'>>) {
  return {
    entries: entries.length,
    copies: entries.reduce((total, entry) => total + entry.quantity, 0),
  };
}

export function loadNaplCart(): NaplCartEntry[] {
  try {
    const entries: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(entries)) return [];
    const ids = new Set<string>();
    return entries.filter((entry): entry is NaplCartEntry => {
      if (!entry || typeof entry !== 'object'
        || typeof entry.id !== 'string' || !entry.id || ids.has(entry.id)
        || typeof entry.itemId !== 'string' || !entry.itemId || typeof entry.label !== 'string'
        || !entry.options || typeof entry.options.media_type !== 'string'
        || (entry.options.formats !== undefined && typeof entry.options.formats !== 'string')
        || (entry.options.flight_line_index_map !== undefined && typeof entry.options.flight_line_index_map !== 'boolean')
        || (entry.options.calibration_report !== undefined && typeof entry.options.calibration_report !== 'boolean')
        || (entry.options.letter_of_certification !== undefined && typeof entry.options.letter_of_certification !== 'boolean')
        || (entry.options.comment !== undefined && typeof entry.options.comment !== 'string')
        || (entry.quantity !== undefined && (!Number.isInteger(entry.quantity) || entry.quantity < 1 || entry.quantity > 2147483647))
        || (entry.options.image_resolution !== undefined && !Number.isFinite(entry.options.image_resolution))
        || (entry.startDateTime !== undefined && typeof entry.startDateTime !== 'string')) return false;
      ids.add(entry.id);
      return true;
    }).slice(0, 100).map(entry => ({
      ...entry,
      quantity: entry.quantity ?? 1,
      thumbnailUrl: typeof entry.thumbnailUrl === 'string' ? entry.thumbnailUrl : undefined,
    }));
  } catch {
    return [];
  }
}

export function saveNaplCart(entries: NaplCartEntry[]): void {
  if (entries.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  else localStorage.removeItem(STORAGE_KEY);
}