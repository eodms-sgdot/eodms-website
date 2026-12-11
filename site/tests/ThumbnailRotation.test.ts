import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rotatedThumbnailCorners } from '../src/utils/ThumbnailRotation.ts';

test('quarter turns rotate the image clockwise within the original projected footprint', () => {
  const tl = { x: 1, y: 2 };
  const bl = { x: 3, y: 7 };
  const tr = { x: 11, y: 4 };
  const br = { x: 13, y: 9 };
  assert.deepEqual(rotatedThumbnailCorners(tl, bl, tr, 0), [tl, bl, tr]);
  assert.deepEqual(rotatedThumbnailCorners(tl, bl, tr, 1), [tr, tl, br]);
  assert.deepEqual(rotatedThumbnailCorners(tl, bl, tr, 2), [br, tr, bl]);
  assert.deepEqual(rotatedThumbnailCorners(tl, bl, tr, 3), [bl, br, tl]);
  assert.deepEqual(rotatedThumbnailCorners(tl, bl, tr, 4), [tl, bl, tr]);
});

test('opposite footprint winding does not mirror the image at any rotation', () => {
  const tl = { x: 1, y: 7 };
  const bl = { x: 3, y: 2 };
  const tr = { x: 11, y: 9 };
  const br = { x: 13, y: 4 };

  assert.deepEqual(rotatedThumbnailCorners(tl, bl, tr, 0), [bl, tl, br]);
  assert.deepEqual(rotatedThumbnailCorners(tl, bl, tr, 1), [br, bl, tr]);
  assert.deepEqual(rotatedThumbnailCorners(tl, bl, tr, 2), [tr, br, tl]);
  assert.deepEqual(rotatedThumbnailCorners(tl, bl, tr, 3), [tl, tr, bl]);
});
