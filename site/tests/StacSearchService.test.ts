import assert from 'node:assert/strict';
import { test } from 'node:test';
import axios from 'axios';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

test('a terminal empty next page does not advance the results page', async t => {
  const server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    configFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => server.close());
  const { StacSearchService } = await server.ssrLoadModule('/src/services/StacSearchService.tsx');
  const originalWindow = globalThis.window;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { location: { href: 'http://localhost/' } },
  });
  t.after(() => {
    if (originalWindow === undefined) delete globalThis.window;
    else Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
  });

  const get = t.mock.method(axios, 'get', async url => {
    if (url === '/stac') return { data: { conformsTo: [] } };
    if (url === 'http://localhost/stac/collections/test/items?limit=10') {
      return { data: { features: [{ id: 'item' }], links: [{ rel: 'next', href: 'http://localhost/page-2' }] } };
    }
    return { data: { features: [], links: [] } };
  });
  const service = new StacSearchService('/stac');

  const firstPage = await service.search({ collections: ['test'], limit: 10 }, {});
  assert.equal(firstPage.currentPage, 1);
  assert.equal(firstPage.hasNext, true);

  const emptyPage = await service.nextPage({});
  assert.deepEqual(emptyPage.items, []);
  assert.equal(emptyPage.currentPage, 1);
  assert.equal(emptyPage.totalDiscoveredPages, 1);
  assert.equal(emptyPage.hasNext, false);
  assert.equal(emptyPage.hasPrevious, false);
  await assert.rejects(service.nextPage({}), /No next page available/);
  assert.equal(get.mock.calls.length, 4);
});

test('pagination follows the next link without the custom client header', async t => {
  const server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    configFile: false,
    server: { middlewareMode: true, hmr: false }, appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => server.close());
  const { StacSearchService } = await server.ssrLoadModule('/src/services/StacSearchService.tsx');
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true, value: { location: new URL('http://localhost:5173/site/') },
  });
  t.after(() => {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else delete globalThis.window;
  });
  const calls = [];
  t.mock.method(axios, 'get', async (url, options) => {
    calls.push({ url, options });
    if (url === '/search') return { data: { conformsTo: ['item-search'] } };
    if (url.includes('page_token=')) return { data: { features: [{ id: 'second' }], links: [] } };
    return { data: { features: [{ id: 'first' }], links: [
      { rel: 'next', href: 'https://eodms.example/search/search?page_token=a%2Bb%2F%3D' },
    ] } };
  });
  const service = new StacSearchService('/search');
  const headers = { Authorization: 'Bearer token' };
  const first = await service.search({ collections: ['Sentinel-1'], limit: 100 }, headers);
  assert.equal(first.nextUrl, 'https://eodms.example/search/search?page_token=a%2Bb%2F%3D');
  const second = await service.nextPage(headers);
  assert.equal(second.items[0].id, 'second');
  assert.equal(calls[3].url, first.nextUrl);
  assert.equal(calls[3].options.headers.Authorization, 'Bearer token');
  assert.equal(calls[3].options.headers['X-EODMS-Client'], undefined);
  assert.equal((await service.previousPage(headers)).items[0].id, 'first');
  assert.equal((await service.nextPage(headers)).items[0].id, 'second');
});
