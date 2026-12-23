import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { createValueStore } from '../src/utils/ValueStore.ts';

let server;
let InsarResults;
let InsarResultsPanel;
let AppContext;
let translations;
let SearchPanel;

before(async () => {
  server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    configFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  });
  ({ default: InsarResults } = await server.ssrLoadModule('/src/components/InsarResults.tsx'));
  ({ default: InsarResultsPanel } = await server.ssrLoadModule('/src/components/InsarResultsPanel.tsx'));
  ({ default: SearchPanel } = await server.ssrLoadModule('/src/components/SearchPanel.tsx'));
  ({ AppContext } = await server.ssrLoadModule('/src/AppContext.tsx'));
  ({ translations } = await server.ssrLoadModule('/src/i18n.ts'));
});

test('dedicated search exposes pair options without adding an InSAR button to the main search', () => {
  const collection = { id: 'RCMImageProducts', description: '', links: [] };
  const base = {
    stacEndpoint: '/search', collectionStore: createValueStore([collection]), setSelectedCollections: () => {},
    filterStore: createValueStore({}), setFilters: () => {}, sortStore: createValueStore('-datetime'),
    searchTemporal: 'anytime', setSearchTemporal: () => {}, startDate: '', setStartDate: () => {},
    endDate: '', setEndDate: () => {}, supportsSearch: true, supportsSorting: false,
    setSortby: () => {}, executeSearch: () => {}, onMapControlHint: () => {},
  };
  const render = props => renderToStaticMarkup(createElement(AppContext.Provider,
    { value: { language: 'en', t: key => translations.en[key] } }, createElement(SearchPanel, { ...base, ...props })));
  const insar = render({
    fixedCollectionId: 'RCMImageProducts', insarMode: true, onSearchInsar: () => {},
    insarSettings: { overlap: '50', definitiveOnly: false, busy: false, onOverlapChange: () => {}, onDefinitiveChange: () => {} },
  });
  assert.match(insar, /Minimum footprint overlap/);
  assert.match(insar, /Definitive orbit only/);
  assert.match(insar, /Find candidate pairs/);
  assert.match(insar, /role="note"[^>]*>[\s\S]*Pairs are found using same satellite/);
  assert.match(insar, /href="\.\/index\.html\?lang=en"/);
  assert.doesNotMatch(insar, /National Air Photo Library/);
  assert.doesNotMatch(render({}), /href="\.\/insar\.html/);
});

after(async () => { await server?.close(); });

const item = id => ({
  id, collection: 'RCMImageProducts', assets: { thumbnail: { href: `/thumb-${id}.jpg` } },
  properties: { order_key: id, datetime: '2025-01-01T00:00:00Z', beam_mode: 'SC30' },
});
const pair = (first, second) => ({
  first: item(first), second: item(second), overlap: 75, days: 12,
  satellite: 'RCM-1', orbit: 20, beam: 'SC30', polarizations: ['HH'],
});
const renderResults = (view, pairs, selected = new Set()) => renderToStaticMarkup(createElement(AppContext.Provider,
  { value: { language: 'en', t: key => translations.en[key] } },
  createElement(InsarResults, {
    results: { pairs, examined: 3, excluded: 0, incomplete: false },
    view, expanded: false, busy: false, progress: 3, error: null, selected,
    activeThumbnails: {}, hoveredItem: null, focusedItem: null, compactMobileDrawer: false,
    onSelect: () => {}, onSelectPage: () => {}, onMetadata: () => {}, onCancel: () => {}, onCloseExpanded: () => {},
    onZoom: () => {}, onHoverItem: () => {}, onToggleThumbnail: () => {}, onRemovePageThumbnails: () => {},
    thumbnailUrl: entry => entry.assets.thumbnail.href, collectionName: id => id,
    onExport: () => {}, renderActions: () => createElement('button', null, 'Order'),
  })));

for (const view of ['cards', 'table']) {
  test(`${view} view groups siblings and synchronizes checked and partial pair selection`, () => {
    const html = renderResults(view, [pair('A', 'B'), pair('A', 'C')], new Set(['A', 'B']));
    const inputs = [...html.matchAll(/<input[^>]*aria-label="Select pair containing ([ABC])"[^>]*>/g)];
    assert.deepEqual(inputs.map(match => match[1]), ['A', 'B', 'A', 'C']);
    assert.ok(inputs[0][0].includes('checked=""'));
    assert.ok(inputs[1][0].includes('checked=""'));
    assert.ok(inputs[2][0].includes('data-indeterminate="true"'));
    assert.ok(inputs[3][0].includes('data-indeterminate="true"'));
    assert.equal((html.match(/75\.0% overlap/g) ?? []).length, 2);
    assert.equal((html.match(/>Order<\/button>/g) ?? []).length, 4);
    assert.match(html, /Select all on this page/i);
    if (view === 'cards') {
      assert.match(html, /thumb-A\.jpg/);
      assert.doesNotMatch(html, /<table/);
    } else {
      assert.match(html, /<table/);
      assert.match(html, /aria-label="Columns"/);
      assert.match(html, /Overlay thumbnail on Map/);
    }
    assert.equal((html.match(/id="result-(?:card|row)-A"/g) ?? []).length, 1);
  });
}

test('pagination keeps both siblings of each pair on the same page', () => {
  for (const view of ['cards', 'table']) {
    const html = renderResults(view, Array.from({ length: 21 }, (_, index) => pair(`A${index}`, `B${index}`)));
    assert.match(html, /Select pair containing B19/);
    assert.doesNotMatch(html, /Select pair containing A20/);
    assert.doesNotMatch(html, /Select pair containing B20/);
    assert.match(html, /Go to page 2/);
  }
});

test('independent InSAR panel shows pair results and search progress', () => {
  const candidate = pair('A', 'B');
  const props = {
    results: [candidate.first, candidate.second], collections: [], open: true, compactMobileDrawer: false,
    selected: new Set(), activeThumbnails: {}, focusedItem: null, hoveredItem: null,
    onClose: () => {}, onClear: () => {}, onCancel: () => {}, onSelect: () => {}, onSelectPage: () => {},
    onClearCart: () => {}, onZoom: () => {}, onHoverItem: () => {}, onToggleThumbnail: () => {},
    onRemovePageThumbnails: () => {},
  };
  const render = extra => renderToStaticMarkup(createElement(AppContext.Provider,
    { value: { language: 'en', t: key => translations.en[key], orders: [], stacEndpoint: '/search' } },
    createElement(InsarResultsPanel, { ...props, ...extra })));
  const complete = render({ busy: false, progress: 2, error: null,
    pairResults: { pairs: [candidate], examined: 2, excluded: 0, incomplete: false } });
  assert.match(complete, /75\.0% overlap/);
  assert.match(complete, /Select pair containing A/);
  assert.match(complete, /Select pair containing B/);
  assert.match(complete, /aria-label="Table view"/);
  const busy = render({ busy: true, progress: 42, error: null, pairResults: null });
  assert.match(busy, /Searching: 42 products loaded/);
  assert.match(busy, /<button[^>]*disabled=""[^>]*aria-label="Table view"/);
});

test('independent InSAR panel reflects sign-in and pending product orders', () => {
  const candidate = pair('A', 'B');
  candidate.first.assets.product = { href: '', 'auth:refs': ['bearer'] };
  const props = {
    results: [candidate.first, candidate.second], collections: [], open: true, compactMobileDrawer: false,
    pairResults: { pairs: [candidate], examined: 2, excluded: 0, incomplete: false },
    busy: false, progress: 2, error: null, selected: new Set(), activeThumbnails: {},
    focusedItem: null, hoveredItem: null,
    onClose: () => {}, onClear: () => {}, onCancel: () => {}, onSelect: () => {}, onSelectPage: () => {},
    onClearCart: () => {}, onZoom: () => {}, onHoverItem: () => {}, onToggleThumbnail: () => {},
    onRemovePageThumbnails: () => {},
  };
  const render = context => renderToStaticMarkup(createElement(AppContext.Provider,
    { value: { language: 'en', t: key => translations.en[key], stacEndpoint: '/search',
      isOrderingSupported: true, ...context } }, createElement(InsarResultsPanel, props)));
  const signedOut = render({ username: null, orders: [] });
  assert.match(signedOut, /<button[^>]*disabled=""[^>]*aria-label="Prepare download"/);
  const pending = render({ username: 'test', orders: [{ itemIds: ['A'], orderId: 'order', status: 'Pending' }] });
  assert.ok(pending.includes(`aria-label="${translations.en.preparing}"`));
  assert.ok(pending.includes(`aria-label="${translations.en.cancelPreparing}"`));
});
