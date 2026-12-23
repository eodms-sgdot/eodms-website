import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getDirectAssets } from '../src/utils/DirectAssets.ts';

const reserved = {
  metafile: { href: 'https://example.test/metadata', title: 'Original metadata', roles: ['metadata'] },
  thumbnail: { href: 'https://example.test/thumbnail', roles: ['thumbnail'] },
};

test('reserved assets alone do not enable direct downloads', () => {
  assert.deepEqual(getDirectAssets({ assets: reserved }), []);
  assert.deepEqual(getDirectAssets({ assets: {
    ...reserved,
    privateData: { href: 'https://example.test/data', roles: ['data'], 'auth:refs': ['auth'] },
    relativeData: { href: '/data', roles: ['data'] },
  } }), []);
});

test('downloadable products include reserved assets alongside other files', () => {
  assert.deepEqual(getDirectAssets({ assets: {
    ...reserved,
    local_inc_angle: { href: 'https://example.test/angle.tif', title: 'Angle', roles: ['data'] },
  } }), [
    { key: 'local_inc_angle', title: 'Angle', href: 'https://example.test/angle.tif' },
    { key: 'metafile', title: 'Original metadata', href: 'https://example.test/metadata' },
    { key: 'thumbnail', title: 'thumbnail', href: 'https://example.test/thumbnail' },
  ]);
});

test('only accessible reserved assets are included and other metadata remains downloadable', () => {
  assert.deepEqual(getDirectAssets({ assets: {
    metafile: { href: 'https://example.test/metadata', 'auth:refs': ['auth'] },
    thumbnail: { href: '/thumbnail' },
    supplemental: { href: 'https://example.test/supplemental.xml', roles: ['metadata'] },
  } }), [
    { key: 'supplemental', title: 'supplemental', href: 'https://example.test/supplemental.xml' },
  ]);
});
