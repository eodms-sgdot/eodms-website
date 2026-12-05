import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getArcticMaximumResolution } from '../src/utils/ArcticView.ts';

test('keeps rounded viewport corners inside the Arctic projection inverse domain', () => {
  const gridHalfSize = 4889334.802955;
  const inverseRadius = 2 * 6371007.180918;
  for (const [width, height] of [[640, 669], [1280, 400], [320, 900]]) {
    const resolution = getArcticMaximumResolution(width, height, gridHalfSize, inverseRadius);
    const maxX = Math.max(gridHalfSize, resolution * (width / 2 + 1.5));
    const maxY = Math.max(gridHalfSize, resolution * (height / 2 + 1.5));
    assert.ok(Math.hypot(maxX, maxY) < inverseRadius, `${width}x${height}`);
  }
});
