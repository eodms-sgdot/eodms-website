import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildItemUrl, readItemLink } from '../src/utils/ItemLink.ts';
import { refreshCollectionSelection } from '../src/utils/CollectionSelection.ts';

test('reads item links alongside other page parameters in both experiences', () => {
  assert.equal(readItemLink('?lang=fr'), null);
  assert.deepEqual(readItemLink('?lang=fr&collection=RADARSAT%2B1&uuid=a%2Fb'), {
    kind: 'item', collection: 'RADARSAT+1', uuid: 'a/b',
  });
  assert.deepEqual(readItemLink('?collection=NAPL&uuid=abc', 'NAPL'), {
    kind: 'item', collection: 'NAPL', uuid: 'abc',
  });
  assert.equal(buildItemUrl('/search', 'RADARSAT+1', 'a/b'),
    '/search/collections/RADARSAT%2B1/items/a%2Fb');
});

test('rejects incomplete, ambiguous, and incompatible links', () => {
  for (const [query, fixed] of [
    ['?collection=NAPL', undefined],
    ['?uuid=abc', undefined],
    ['?collection=NAPL&uuid=', undefined],
    ['?collection=NAPL&uuid=abc&uuid=def', undefined],
    ['?collection=NAPL&collection=other&uuid=abc', undefined],
    ['?collection=other&uuid=abc', 'NAPL'],
    ['?collection=..&uuid=abc', undefined],
    ['?collection=NAPL&uuid=.', undefined],
  ]) {
    assert.deepEqual(readItemLink(query, fixed), { kind: 'invalid' });
  }
});

test('catalog refresh retains a linked selection but does not restore a user-cleared selection', () => {
  const linked = { id: 'linked', description: '', links: [] };
  const refreshed = { ...linked, title: 'Updated' };
  const other = { id: 'other', description: '', links: [] };
  assert.deepEqual(refreshCollectionSelection([linked], [other], 'linked'), [linked]);
  assert.deepEqual(refreshCollectionSelection([linked], [refreshed], 'linked'), [refreshed]);
  assert.deepEqual(refreshCollectionSelection([], [refreshed], 'linked'), []);
  assert.deepEqual(refreshCollectionSelection([linked], [other]), []);
});
