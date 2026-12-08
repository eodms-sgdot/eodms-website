import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import axios from 'axios';
import { createServer } from 'vite';

test('item lookup uses the STAC item endpoint, authentication, and cancellation', async t => {
  const server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    configFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => server.close());
  const { StacSearchService } = await server.ssrLoadModule('/src/services/StacSearchService.tsx');
  const calls = [];
  const get = t.mock.method(axios, 'get', async (url, options) => {
    calls.push({ url, options });
    if (url === '/stac') return { data: { conformsTo: [] } };
    return { data: { id: 'a/b', collection: 'A+B', geometry: null } };
  });
  const service = new StacSearchService('/stac');
  const result = await service.searchItem('A+B', 'a/b', { Authorization: 'Bearer token' });
  assert.equal(calls[2].url, '/stac/collections/A%2BB/items/a%2Fb');
  assert.equal(calls[2].options.headers.Authorization, 'Bearer token');
  assert.equal(calls[2].options.withCredentials, true);
  assert.equal(result.items[0].id, 'a/b');
  assert.equal(result.numberMatched, 1);
  assert.equal(result.hasNext, false);

  get.mock.mockImplementationOnce((_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener('abort', () => reject(new Error('aborted')));
  }));
  const pending = service.searchItem('A+B', 'a/b', {});
  service.cancel();
  await assert.rejects(pending, /aborted/);
});
