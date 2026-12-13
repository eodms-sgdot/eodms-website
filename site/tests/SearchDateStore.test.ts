import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSearchDateStore } from '../src/utils/SearchDateStore.ts';

test('date edits are immediately available and invalidate earlier snapshots', () => {
  const dates = createSearchDateStore();
  const original = dates.getSnapshot();
  assert.equal(dates.set('start', '2024'), true);
  const first = dates.getSnapshot();
  assert.equal(first.start, '2024');
  assert.notEqual(first.revision, original.revision);
  assert.equal(dates.set('end', '2025'), true);
  assert.deepEqual(dates.getSnapshot(), { start: '2024', end: '2025', revision: 2 });
  assert.equal(original.start, '');
});

test('unchanged dates do not invalidate a pending search URL', () => {
  const dates = createSearchDateStore();
  dates.set('start', '2024');
  const snapshot = dates.getSnapshot();
  assert.equal(dates.set('start', '2024'), false);
  assert.equal(dates.getSnapshot(), snapshot);
  assert.equal(dates.set('start', ''), true);
  assert.notEqual(dates.getSnapshot().revision, snapshot.revision);
});
