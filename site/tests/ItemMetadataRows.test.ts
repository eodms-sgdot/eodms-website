import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

let server;
let ItemMetadataRows;

before(async () => {
  server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    configFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  });
  ({ default: ItemMetadataRows } = await server.ssrLoadModule('/src/components/ItemMetadataRows.tsx'));
});

after(async () => {
  await server?.close();
});

test('displays nested item properties and raster bands without mechanical STAC fields', () => {
  const item = {
    id: 'item',
    type: 'Feature',
    properties: {
      datetime: null,
      nested: { enabled: false, count: 0, empty: {}, list: [] },
      schemas: { example: { description: 'schema-only description' } },
      schema_version: 'useful-version',
      'auth:schemes': { example: { description: 'authentication-only description' } },
    },
    assets: {
      image: {
        href: 'https://example.test/image.tif',
        type: 'image/tiff',
        roles: ['data'],
        'raster:bands': [
          { nodata: 0, statistics: { minimum: 1 } },
          { nodata: null, data_type: 'uint16' },
        ],
      },
      thumbnail: { href: 'https://example.test/thumbnail.jpg' },
    },
    geometry: { type: 'Point', coordinates: [-75, 45] },
    links: [{ rel: 'self', href: 'https://example.test/item' }],
    stac_version: '1.0.0',
  };
  const html = renderToStaticMarkup(createElement('table', null,
    createElement('tbody', null, createElement(ItemMetadataRows, {
      item, getLabel: key => key === 'datetime' ? 'Date' : key, originalMetadataLabel: 'Original metadata',
    }))));

  for (const text of [
    'Date', 'null', 'nested.enabled', 'false', 'nested.count', '>0<',
    'nested.empty', '{}', 'nested.list', '[]', 'schema_version', 'useful-version',
    'schemas.example.description', 'schema-only description',
    'assets.image.raster:bands[0].statistics.minimum',
    'assets.image.raster:bands[1].data_type', 'uint16',
  ]) assert.ok(html.includes(text), `Missing ${text}`);
  for (const text of [
    '[object Object]', 'assets.image.href', 'https://example.test/image.tif',
    'assets.image.type', 'assets.image.roles', 'assets.thumbnail',
    'geometry.coordinates', 'links[0].href', 'stac_version', 'auth:schemes', 'authentication-only description',
  ]) assert.ok(!html.includes(text), `Unexpected ${text}`);
});

test('links to original metadata only when the metafile asset has an href', () => {
  const render = assets => renderToStaticMarkup(createElement('table', null,
    createElement('tbody', null, createElement(ItemMetadataRows, {
      item: { properties: {}, assets }, getLabel: key => key, originalMetadataLabel: 'Original metadata',
    }))));
  const url = 'https://example.test/meta/product/123';
  const html = render({ metafile: { href: url, type: 'application/xml', roles: ['metadata'] } });
  assert.match(html, /<a\b[^>]*href="https:\/\/example\.test\/meta\/product\/123"[^>]*>/);
  assert.match(html, /target="_blank"/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.ok(html.includes('Original metadata'));
  assert.ok(!render({}).includes('Original metadata'));
  assert.ok(!render({ metafile: { href: '' } }).includes('Original metadata'));
});
