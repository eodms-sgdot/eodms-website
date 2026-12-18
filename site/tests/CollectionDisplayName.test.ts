import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getEodmsCollectionDisplayName, getEodmsCollectionNameOverride } from '../src/utils/CollectionDisplayName.ts';

test('overrides the requested collection IDs and service title without changing their identity', () => {
  for (const [source, expected] of [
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
  ]) {
    const collection = { id: source, title: 'Service title' };
    assert.equal(getEodmsCollectionDisplayName(collection), expected);
    assert.equal(collection.id, source);
    assert.equal(getEodmsCollectionDisplayName({ id: 'service-id', title: source }), expected);
  }
});

test('preserves the service title or ID for collections without an override', () => {
  assert.equal(getEodmsCollectionDisplayName({ id: 'other', title: 'Other collection' }), 'Other collection');
  assert.equal(getEodmsCollectionDisplayName({ id: 'other', title: '' }), 'other');
  assert.equal(getEodmsCollectionNameOverride({ id: 'other' }), undefined);
});
