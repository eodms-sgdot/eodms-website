import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rotatedThumbnailCorners } from '../src/utils/ThumbnailRotation.ts';
import { getMapActionPosition } from '../src/utils/MapActionPosition.ts';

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

test('places map actions against the rotated thumbnail edge beneath them', () => {
  const position = getMapActionPosition(
    { x: 500, y: 400 }, { x: 200, y: 150 }, { x: 80, y: 40 },
    [{ x: 100, y: 50 }, { x: 120, y: 180 }, { x: 280, y: 90 }],
  );
  assert.equal(position.x, 160);
  assert.ok(Math.abs(position.y - (180 + 40 * 120 / 180 + 2)) < 0.001);
});

test('keeps map actions reachable at the map edge and does not pin offscreen items', () => {
  const map = { x: 300, y: 200 };
  const size = { x: 80, y: 40 };
  assert.deepEqual(getMapActionPosition(map, { x: 280, y: 170 }, size,
    [{ x: 200, y: 100 }, { x: 210, y: 195 }, { x: 290, y: 110 }]), { x: 216, y: 156 });
  assert.deepEqual(getMapActionPosition(map, { x: -100, y: -50 }, size), { x: -92, y: -70 });
});
