import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupEodmsCollections } from '../src/utils/CollectionGroups.ts';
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
