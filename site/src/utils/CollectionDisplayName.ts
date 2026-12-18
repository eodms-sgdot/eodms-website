import type { STACCollection } from '../types';

const overrides = new Map<string, string>([
  ['aafc-air-photos', 'Ontario Air Photos'],
  ['Radarsat-1-FRED', 'RADARSAT-1 FRED'],
  ['Radarsat-1-L1-COG', 'RADARSAT-1 Image Products'],
  ['Radarsat-1 L1 Products', 'RADARSAT-1 Image Products'],
  ['Radarsat-1-Raw', 'RADARSAT-1 Raw'],
  ['Radarsat-2_Tropical_Forest_Products', 'RADARSAT-2 Tropical Forest'],
  ['Radarsat2RawProducts', 'RADARSAT-2 Raw'],
  ['Radarsat2', 'RADARSAT-2 Image Products'],
  ['RADARSAT Constellation Mission, CEOS-ARD', 'RCM CEOS-ARD'],
  ['RCMImageProducts', 'RCM Image Products'],
  ['SGBAirPhotos', 'Canada Lands Air Photos'],
]);

export function getEodmsCollectionNameOverride(collection: Pick<STACCollection, 'id' | 'title'>): string | undefined {
  return overrides.get(collection.id) ?? (collection.title ? overrides.get(collection.title) : undefined);
}

export function getEodmsCollectionDisplayName(collection: Pick<STACCollection, 'id' | 'title'>): string {
  return getEodmsCollectionNameOverride(collection) ?? (collection.title || collection.id);
}
