import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupCollectionsByCategory, groupEodmsCollections } from '../src/utils/CollectionGroups.ts';
import { getEodmsCollectionDisplayName } from '../src/utils/CollectionDisplayName.ts';
import type { STACCollection } from '../src/types.ts';

const collection = (id: string, title: string) => ({ id, title }) as STACCollection;

test('groups collections by mission with product labels, keeping single-collection missions as plain rows', () => {
  const groups = groupEodmsCollections([
    collection('NAPL', 'NAPL'),
    collection('r1-ard', 'RADARSAT-1, CEOS-ARD'),
    collection('Radarsat-1-FRED', 'Radarsat-1-FRED'),
    collection('Radarsat-1-L1-COG', 'Radarsat-1-L1-COG'),
    collection('Radarsat-1-Raw', 'Radarsat-1-Raw'),
    collection('Radarsat2RawProducts', 'Radarsat2RawProducts'),
    collection('rcm-ard', 'RADARSAT Constellation Mission, CEOS-ARD'),
    collection('RCMImageProducts', 'RCMImageProducts'),
  ], getEodmsCollectionDisplayName);
  assert.deepEqual(groups.map(group => [group.mission, group.items.map(item => item.label)]), [
    ['NAPL', ['NAPL']],
    ['RADARSAT-1', ['Raw', 'FRED', 'Image Products', 'CEOS-ARD']],
    ['RADARSAT-2', ['RADARSAT-2 Raw']],
    ['RCM', ['Image Products', 'CEOS-ARD']],
  ]);
});

test('compact categories preserve every collection and group RADARSAT products', () => {
  const collections = [
    collection('Radarsat2RawProducts', 'Raw'),
    collection('Radarsat2', 'Image'),
    collection('Radarsat-2_Tropical_Forest_Products', 'Forest'),
    collection('NAPL', 'NAPL'),
    { ...collection('air', 'Air photos'), keywords: ['aerial'] },
    { ...collection('optical', 'Optical'), keywords: ['optical'] },
    { ...collection('radar', 'Mixed'), keywords: ['SAR', 'optical'] },
    collection('unknown', 'Unknown'),
  ];
  const groups = groupCollectionsByCategory(collections, getEodmsCollectionDisplayName);
  assert.deepEqual(groups.sar.map(group => [group.mission, group.items.map(item => item.label)]), [
    ['RADARSAT-2', ['Raw', 'Image Products', 'Tropical Forest']],
    ['Mixed', ['Mixed']],
  ]);
  assert.deepEqual(groups.optical.flatMap(group => group.items.map(item => item.collection.id)), ['optical']);
  assert.deepEqual(groups.aerial.flatMap(group => group.items.map(item => item.collection.id)), ['NAPL', 'air']);
  assert.deepEqual(groups.other.flatMap(group => group.items.map(item => item.collection.id)), ['unknown']);
  assert.equal(Object.values(groups).flatMap(category => category.flatMap(group => group.items)).length, collections.length);
});
