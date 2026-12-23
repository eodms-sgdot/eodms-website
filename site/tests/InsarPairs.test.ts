import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { STACItem } from '../src/types.ts';
import { findInsarPairs } from '../src/utils/InsarPairs.ts';

function item(id: string, start: number, properties: Record<string, unknown> = {}, x = 0): STACItem {
  return {
    id, collection: 'RCMImageProducts', type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [[[x, 0], [x + 2, 0], [x + 2, 1], [x, 1], [x, 0]]] },
    bbox: [x, 0, x + 2, 1], assets: {}, links: [],
    properties: {
      datetime: new Date(Date.UTC(2025, 0, start)).toISOString(),
      satellite_id: 'RCM-1', 'sat:relative_orbit': 20, 'sat:orbit_state': 'ascending',
      beam_mnemonic: 'SC30', 'sar:polarizations': ['HH', 'HV'], 'product:type': 'SLC',
      orbit_data_source: 'Definitive', ...properties,
    } as STACItem['properties'],
  };
}

test('matches polarization sets and computes overlap against the larger footprint', () => {
  const first = item('first', 1);
  const second = item('second', 11, { 'sar:polarizations': ['HV', 'HH'] }, 1);
  const result = findInsarPairs([first, second, first], 49.9, false);
  assert.equal(result.examined, 2);
  assert.equal(result.pairs.length, 1);
  assert.ok(Math.abs(result.pairs[0].overlap - 50) < 0.01);
  assert.equal(result.pairs[0].days, 10);
  assert.equal(findInsarPairs([first, second], 50, false).pairs.length, 1);
  assert.equal(findInsarPairs([first, second], 50.000001, false).pairs.length, 0);
  assert.equal(findInsarPairs([first, second], 50.1, false).pairs.length, 0);
  assert.equal(findInsarPairs([first, item('far', 2, {}, 4)], 0, false).pairs.length, 0);
});

test('requires same satellite, orbit, direction, beam and polarization, and different acquisition times', () => {
  const first = item('first', 1);
  const variants = [
    item('satellite', 2, { satellite_id: 'RCM-2' }),
    item('orbit', 2, { 'sat:relative_orbit': 21 }),
    item('direction', 2, { 'sat:orbit_state': 'descending' }),
    item('beam', 2, { beam_mnemonic: 'SC50' }),
    item('polarization', 2, { 'sar:polarizations': ['HH'] }),
    item('same-time', 1),
  ];
  assert.equal(findInsarPairs([first, ...variants], 50, false).pairs.length, 0);
});

test('excludes missing metadata, unsupported geometry and non-definitive orbits when requested', () => {
  const first = item('first', 1);
  const predicted = item('predicted', 2, { orbit_data_source: 'Predicted' });
  const missing = item('missing', 3, { 'sat:relative_orbit': null });
  const nonSlc = item('non-slc', 4, { 'product:type': 'MLC' });
  const dateline = item('dateline', 5);
  dateline.geometry = { type: 'Polygon', coordinates: [[[179, 0], [-179, 0], [-179, 1], [179, 1], [179, 0]]] };
  const all = [first, predicted, missing, nonSlc, dateline];
  assert.equal(findInsarPairs(all, 50, false).pairs.length, 1);
  const definitive = findInsarPairs(all, 50, true);
  assert.equal(definitive.pairs.length, 0);
  assert.equal(definitive.excluded, 4);
  assert.throws(() => findInsarPairs(all, 101, false), /threshold/);
});
