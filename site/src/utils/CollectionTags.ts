import type { STACCollection } from '../types';

export type CollectionTag = 'sar' | 'aerial' | 'optical';

/** CEOS Analysis Ready Data collections are distributed as Cloud Optimized GeoTIFFs. */
export function isCogCollection(collection: STACCollection): boolean {
  return /\bceos[\s-]*ard\b|(?:^|[-_])ard$/i.test(`${collection.title ?? ''} ${collection.id}`);
}

export function getCollectionTags(collection: STACCollection): CollectionTag[] {
  const text = [collection.title, collection.description, ...(collection.keywords ?? [])].filter(Boolean).join(' ');
  const instruments = collection.summaries?.instruments;
  const instrumentText = Array.isArray(instruments) ? instruments.filter(value => typeof value === 'string').join(' ') : '';
  const platformText = ['platform', 'constellation'].flatMap(key => {
    const value = collection.summaries?.[key];
    return Array.isArray(value) ? value.filter(item => typeof item === 'string') : [];
  }).join(' ');
  const tags: CollectionTag[] = [];
  const isAerial = /\baerial\b|\bair\s*photos?\b|\bphotograph(?:ie|ies)\s+a[eé]rienne/i.test(text);
  if (/\bsar\b|\bsynthetic\s+aperture\s+radar\b/i.test(`${text} ${instrumentText}`)
    || Object.keys(collection.summaries ?? {}).some(key => key.startsWith('sar:'))
    || collection.stac_extensions?.some(extension => /\/sar\//i.test(extension))) tags.push('sar');
  if (isAerial) tags.push('aerial');
  if (!isAerial && (/\boptical\b|\bmultispectral\b|\bhyperspectral\b|\breflectance\b|\bpanchromatic\b/i.test(text)
    || /\b(?:MSI|OLCI|OLI|ETM\+?|AVHRR|MODIS|VIIRS|WV60|WV110)\b/i.test(instrumentText)
    || /\b(?:world\s*-?\s*view|geo\s*-?\s*eye|quick\s*-?\s*bird|ikonos|pl[eé]iades|spot\s*-?\s*\d|landsat)/i.test(`${collection.id} ${text} ${platformText}`))) tags.push('optical');
  return tags;
}