import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fields, getThumbnailOpacity } from '../src/session.ts';

test('thumbnail opacity defaults to 80 and restores valid saved percentages', () => {
  const storage = (value: string | null) => ({ getItem: (key: string) => key === fields.thumbnailOpacity ? value : null });
  assert.equal(getThumbnailOpacity(storage(null)), 80);
  assert.equal(getThumbnailOpacity(storage('0')), 0);
  assert.equal(getThumbnailOpacity(storage('55')), 55);
  assert.equal(getThumbnailOpacity(storage('100')), 100);
});

test('invalid saved thumbnail opacity is reported and reset to the default', () => {
  const warnings: unknown[][] = [];
  const originalWarn = console.warn;
  try {
    console.warn = (...args) => { warnings.push(args); };
    for (const value of ['', 'NaN', '-1', '101', '1.5']) {
      assert.equal(getThumbnailOpacity({ getItem: () => value }), 80);
    }
    assert.equal(warnings.length, 5);
  } finally {
    console.warn = originalWarn;
  }
});
