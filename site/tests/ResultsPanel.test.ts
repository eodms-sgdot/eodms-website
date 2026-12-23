import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

let server;
let ResultsPanel;
let AppContext;
let AssetFolderDownloadContext;
let translations;
let previousStorage;

before(async () => {
  previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  });
  server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    configFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  });
  ({ default: ResultsPanel } = await server.ssrLoadModule('/src/components/ResultsPanel.tsx'));
  ({ AppContext } = await server.ssrLoadModule('/src/AppContext.tsx'));
  ({ AssetFolderDownloadContext } = await server.ssrLoadModule('/src/components/AssetFolderDownloadContext.ts'));
  ({ translations } = await server.ssrLoadModule('/src/i18n.ts'));
});

test('download actions reserve the thumbnail and original metadata assets in card and table views', () => {
  const reserved = {
    thumbnail: { href: 'https://example.test/thumbnail', roles: ['thumbnail', 'data'] },
    metafile: { href: 'https://example.test/metafile', roles: ['metadata'] },
  };
  const base = {
    results: [], loadedResults: [], collections: [], open: true, isSearching: false,
    selectedFootprints: new Set(), activeThumbnails: {}, experienceId: 'eodms',
    currentPage: 1, totalDiscoveredPages: 0, numberMatched: null,
  };
  const render = (view, assets) => {
    localStorage.getItem = key => key === 'eodms.resultsView' ? view : null;
    const item = { id: 'item', collection: 'collection', properties: {}, assets, links: [] };
    return renderToStaticMarkup(createElement(AppContext.Provider,
      { value: { language: 'en', t: key => translations.en[key], orders: [] } },
      createElement(AssetFolderDownloadContext.Provider, { value: { busy: false, start: () => {} } },
        createElement(ResultsPanel, { ...base, results: [item], loadedResults: [item] }))));
  };
  try {
    for (const view of ['cards', 'table']) {
      const raw = render(view, reserved);
      assert.doesNotMatch(raw, /aria-label="Download"/);

      const product = render(view, {
        ...reserved,
        image: { href: 'https://example.test/image.tif', roles: ['data'] },
      });
      assert.match(product, /aria-label="Download"/);
      assert.match(product, /aria-haspopup="menu"/);

      const metadata = render(view, {
        supplemental: { href: 'https://example.test/supplemental.xml', roles: ['metadata'] },
      });
      assert.match(metadata, /href="https:\/\/example\.test\/supplemental\.xml"/);
    }
  } finally {
    localStorage.getItem = () => null;
  }
});

after(async () => {
  await server?.close();
  if (previousStorage === undefined) delete globalThis.localStorage;
  else Object.defineProperty(globalThis, 'localStorage', previousStorage);
});

test('result header actions are disabled together when there are no results or a search is running', () => {
  const item = { id: 'item', collection: 'collection', properties: {}, assets: {}, links: [] };
  const base = {
    results: [], loadedResults: [], collections: [], open: true, isSearching: false,
    selectedFootprints: new Set(), activeThumbnails: {}, experienceId: 'eodms',
    currentPage: 1, totalDiscoveredPages: 0, numberMatched: null,
  };
  const render = props => renderToStaticMarkup(createElement(AppContext.Provider,
    { value: { language: 'en', t: key => translations.en[key], orders: [] } },
    createElement(ResultsPanel, { ...base, ...props })));
  const disabled = (html, label) => {
    const button = html.match(new RegExp(`<button\\b[^>]*aria-label="${label}"[^>]*>`));
    assert.ok(button, `Missing button: ${label}`);
    return /\bdisabled=""/.test(button[0]);
  };
  const labels = ['Card view', 'Table view', 'Expand results table', 'Clear the Results'];
  for (const [props, expected] of [
    [{}, true],
    [{ results: [item], loadedResults: [item] }, false],
    [{ results: [item], loadedResults: [item], isSearching: true }, true],
  ]) {
    const html = render(props);
    for (const label of labels) assert.equal(disabled(html, label), expected, label);
    assert.equal(disabled(html, 'Close'), false);
  }
});
