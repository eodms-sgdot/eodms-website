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

  const emptyPage = await service.nextPage(async () => ({}));
  assert.deepEqual(emptyPage.items, []);
  assert.equal(emptyPage.currentPage, 1);
  assert.equal(emptyPage.totalDiscoveredPages, 1);
  assert.equal(emptyPage.hasNext, false);
  assert.equal(emptyPage.hasPrevious, false);
  await assert.rejects(service.nextPage(async () => ({})), /No next page available/);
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
  let failNext = false;
  t.mock.method(axios, 'get', async (url, options) => {
    calls.push({ url, options });
    if (url === '/search') return { data: { conformsTo: ['item-search'] } };
    if (url.includes('page_token=')) {
      if (failNext) throw new Error('page failed');
      return { data: { features: [{ id: 'second' }], links: [] } };
    }
    return { data: { features: [{ id: 'first' }], links: [
      { rel: 'next', href: 'https://eodms.example/search/search?page_token=a%2Bb%2F%3D' },
    ] } };
  });
  const service = new StacSearchService('/search');
  const headers = { Authorization: 'Bearer token' };
  const first = await service.search({ collections: ['Sentinel-1'], limit: 100 }, headers);
  assert.equal(first.nextUrl, 'https://eodms.example/search/search?page_token=a%2Bb%2F%3D');
  const getHeaders = t.mock.fn(async () => headers);
  const second = await service.nextPage(getHeaders);
  assert.equal(second.items[0].id, 'second');
  assert.equal(calls[3].url, first.nextUrl);
  assert.equal(calls[3].options.headers.Authorization, 'Bearer token');
  assert.equal(calls[3].options.headers['X-EODMS-Client'], undefined);
  assert.equal((await service.previousPage()).items[0].id, 'first');
  assert.equal((await service.nextPage(getHeaders)).items[0].id, 'second');
  assert.equal((await service.goToPage(1)).totalDiscoveredPages, 2);
  assert.equal((await service.goToPage(2)).items[0].id, 'second');
  assert.equal(calls.length, 4);
  assert.equal(getHeaders.mock.callCount(), 1);
  assert.deepEqual(service.getLoadedItems().map(item => item.id), ['first', 'second']);

  await service.search({ collections: ['Sentinel-1'], limit: 50 }, headers);
  assert.equal(calls.length, 5);
  assert.deepEqual(service.getLoadedItems().map(item => item.id), ['first']);
  await assert.rejects(service.goToPage(2), /not available/);
  failNext = true;
  await assert.rejects(service.nextPage(getHeaders), /page failed/);
  assert.deepEqual(service.getLoadedItems().map(item => item.id), ['first']);
  failNext = false;
  assert.equal((await service.nextPage(getHeaders)).items[0].id, 'second');
  service.reset();
  assert.deepEqual(service.getLoadedItems(), []);
});

test('cached navigation cancels a pending page request without adding stale results', async t => {
  const server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    configFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => server.close());
  const { StacSearchService } = await server.ssrLoadModule('/src/services/StacSearchService.tsx');
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true, value: { location: new URL('http://localhost/') },
  });
  t.after(() => {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else delete globalThis.window;
  });
  let resolveThird;
  t.mock.method(axios, 'get', async url => {
    if (url === '/stac') return { data: { conformsTo: [] } };
    if (url === 'http://localhost/page-3') {
      return new Promise(resolve => { resolveThird = resolve; });
    }
    if (url === 'http://localhost/page-2') {
      return { data: { features: [{ id: 'second' }], links: [{ rel: 'next', href: 'http://localhost/page-3' }] } };
    }
    return { data: { features: [{ id: 'first' }], links: [{ rel: 'next', href: 'http://localhost/page-2' }] } };
  });
  const service = new StacSearchService('/stac');
  const getHeaders = async () => ({});
  await service.search({ collections: ['test'], limit: 10 }, {});
  await service.nextPage(getHeaders);
  const pending = service.nextPage(getHeaders);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal((await service.goToPage(1)).items[0].id, 'first');
  resolveThird({ data: { features: [{ id: 'stale' }], links: [] } });
  await assert.rejects(pending, axios.isCancel);
  assert.deepEqual(service.getLoadedItems().map(item => item.id), ['first', 'second']);
  const second = await service.nextPage(getHeaders);
  assert.equal(second.currentPage, 2);
  assert.equal(second.hasNext, true);
  const terminal = service.nextPage(getHeaders);
  await new Promise(resolve => setImmediate(resolve));
  resolveThird({ data: { features: [], links: [] } });
  assert.equal((await terminal).hasNext, false);
  await service.previousPage();
  assert.equal((await service.nextPage(getHeaders)).hasNext, false);
  await assert.rejects(service.nextPage(getHeaders), /No next page available/);
});

test('chunked search merges sorted pages, deduplicates items, and retries failed pages', async t => {
  const server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    configFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => server.close());
  const { StacSearchService } = await server.ssrLoadModule('/src/services/StacSearchService.tsx');
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true, value: { location: new URL('http://localhost/') },
  });
  t.after(() => {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else delete globalThis.window;
  });
  const entry = (id, day) => ({ id, collection: 'test', properties: { datetime: `2025-01-0${day}T00:00:00Z` } });
  const seenUrls = [];
  let failNext = true;
  t.mock.method(axios, 'get', async url => {
    if (url === '/stac') return { data: { conformsTo: ['item-search', 'sort'] } };
    seenUrls.push(url);
    if (url === 'http://localhost/next-0') {
      if (failNext) { failNext = false; throw new Error('chunk page failed'); }
      return { data: { features: [entry('Z', 1)], links: [] } };
    }
    const filter = new URL(url).searchParams.get('filter');
    const index = Number(filter.match(/POINT\((\d) 0\)/)[1]);
    const features = [
      [entry('A', 5), entry('X', 2)],
      [entry('B', 4), entry('X', 2)],
      [entry('C', 3)],
    ][index];
    return { data: { features, numberMatched: 2, links: index === 0 ? [{ rel: 'next', href: 'http://localhost/next-0' }] : [] } };
  });
  const service = new StacSearchService('/stac');
  const predicates = Array.from({ length: 3 }, (_, index) =>
    `S_INTERSECTS(geometry, POINT(${index} 0)) AND label = '${'x'.repeat(1800)}'`);
  const params = { collections: ['test'], limit: 2, sortby: '-datetime', spatialPredicates: predicates };
  const first = await service.search(params, {});
  assert.deepEqual(first.items.map(item => item.id), ['A', 'B']);
  assert.equal(first.hasNext, true);
  assert.equal(first.numberMatched, null);
  assert.equal(service.getNumberMatched(), null);
  const second = await service.nextPage(async () => ({}));
  assert.deepEqual(second.items.map(item => item.id), ['C', 'X']);
  await assert.rejects(service.nextPage(async () => ({})), /chunk page failed/);
  assert.deepEqual(service.getLoadedItems().map(item => item.id), ['A', 'B', 'C', 'X']);
  const third = await service.nextPage(async () => ({}));
  assert.deepEqual(third.items.map(item => item.id), ['Z']);
  assert.equal(third.hasNext, false);
  assert.deepEqual(service.getLoadedItems().map(item => item.id), ['A', 'B', 'C', 'X', 'Z']);
  assert.deepEqual((await service.previousPage()).items.map(item => item.id), ['C', 'X']);
  assert.deepEqual((await service.nextPage(async () => ({}))).items.map(item => item.id), ['Z']);
  assert.equal(seenUrls.filter(url => url.includes('/stac/search')).length, 3);
  assert.ok(seenUrls.filter(url => url.includes('/stac/search')).every(url => url.length <= 3500));
});

test('cancelling a chunked next page does not commit partial results', async t => {
  const server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    configFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => server.close());
  const { StacSearchService } = await server.ssrLoadModule('/src/services/StacSearchService.tsx');
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true, value: { location: new URL('http://localhost/') },
  });
  t.after(() => {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else delete globalThis.window;
  });
  let resolveNext;
  t.mock.method(axios, 'get', async url => {
    if (url === '/stac') return { data: { conformsTo: ['item-search'] } };
    if (url === 'http://localhost/next') return new Promise(resolve => { resolveNext = resolve; });
    const filter = new URL(url).searchParams.get('filter');
    const id = filter.includes('POINT(0 0)') ? 'A' : 'B';
    return { data: { features: [{ id, collection: 'test', properties: {} }],
      links: id === 'A' ? [{ rel: 'next', href: 'http://localhost/next' }] : [] } };
  });
  const service = new StacSearchService('/stac');
  const spatialPredicates = [0, 1].map(index =>
    `S_INTERSECTS(geometry, POINT(${index} 0)) AND label = '${'x'.repeat(1800)}'`);
  assert.deepEqual((await service.search({ collections: ['test'], limit: 1, spatialPredicates }, {})).items.map(item => item.id), ['A']);
  const pending = service.nextPage(async () => ({}));
  await new Promise(resolve => setImmediate(resolve));
  service.cancel();
  resolveNext({ data: { features: [{ id: 'C', collection: 'test', properties: {} }], links: [] } });
  await assert.rejects(pending, axios.isCancel);
  assert.deepEqual(service.getLoadedItems().map(item => item.id), ['A']);
  const retry = service.nextPage(async () => ({}));
  await new Promise(resolve => setImmediate(resolve));
  resolveNext({ data: { features: [{ id: 'C', collection: 'test', properties: {} }], links: [] } });
  assert.deepEqual((await retry).items.map(item => item.id), ['B']);
  assert.deepEqual((await service.nextPage(async () => ({}))).items.map(item => item.id), ['C']);
});
