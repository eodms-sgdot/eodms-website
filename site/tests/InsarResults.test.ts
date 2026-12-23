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
  ({ default: InsarResults } = await server.ssrLoadModule('/src/components/InsarStacksResults.tsx'));
  ({ default: InsarResultsPanel } = await server.ssrLoadModule('/src/components/InsarStacksResultsPanel.tsx'));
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
  assert.match(insar, /Find candidate stacks/);
  assert.match(insar, /role="note"[^>]*>[\s\S]*Matches same satellite, orbit, beam, and polarization;/);
  const previous = {
    en: 'Each stack uses the same satellite, relative orbit, orbit direction, beam and polarizations. Every stack must meet the overlap threshold: each pair of images in it must meet the threshold and have different acquisition times. Images are assigned to at most one stack in chronological order, so other combinations may exist. Candidates do not guarantee interferometric compatibility. ScanSAR grid matching is not available.',
    fr: "Chaque pile utilise le même satellite, la même orbite relative, direction orbitale, configuration de faisceau et polarisation. Chaque pile doit respecter le seuil de chevauchement : chaque paire d'images doit respecter ce seuil et avoir des dates d'acquisition différentes. Les images sont attribuées à une seule pile au maximum, en ordre chronologique; d'autres combinaisons peuvent exister. Ces candidates ne garantissent pas la compatibilité interférométrique. La correspondance de grille ScanSAR n'est pas offerte.",
  };
  for (const language of ['en', 'fr']) {
    assert.ok(translations[language].insarDescription.length <= previous[language].length / 4);
  }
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
const result = pairs => ({
  pairs, examined: new Set(pairs.flatMap(entry => [entry.first.id, entry.second.id])).size, excluded: 0, incomplete: false,
  stacks: pairs.length ? [{
    items: [...new Map(pairs.flatMap(entry => [entry.first, entry.second]).map(entry => [entry.id, entry])).values()],
    pairs, satellite: pairs[0].satellite, orbit: pairs[0].orbit, beam: pairs[0].beam, polarizations: pairs[0].polarizations,
  }] : [],
});
const renderResults = (view, pairs, selected = new Set(), data = result(pairs), language = 'en') => renderToStaticMarkup(createElement(AppContext.Provider,
  { value: { language, t: key => translations[language][key] } },
  createElement(InsarResults, {
    results: data,
    view, expanded: false, busy: false, progress: 3, error: null, selected,
    activeThumbnails: {}, hoveredItem: null, focusedItem: null, compactMobileDrawer: false,
    onSelect: () => {}, onSelectPage: () => {}, onMetadata: () => {}, onCancel: () => {}, onCloseExpanded: () => {},
    onZoom: () => {}, onHoverItem: () => {}, onToggleThumbnail: () => {}, onRemovePageThumbnails: () => {},
    thumbnailUrl: entry => entry.assets.thumbnail.href, collectionName: id => id,
    onExport: () => {}, onExportStacks: () => {}, renderActions: () => createElement('button', null, 'Order'),
  })));

test('one compact alert contains the search and stack summary in both languages', () => {
  const candidate = pair('A', 'B');
  const data = { ...result([candidate]), examined: 103, excluded: 3 };
  for (const [language, parts] of [
    ['en', ['103 unique products', '3 excluded (metadata/footprint)', '1 candidate stacks', '98 unstacked']],
    ['fr', ['103 produits uniques', '3 exclus (métadonnées/empreinte)', '1 piles candidates', '98 non regroupés']],
  ]) {
    const html = renderResults('cards', [candidate], new Set(), data, language);
    const alertStart = html.indexOf('role="alert"');
    const exportStart = html.indexOf(translations[language].insarExportStacks, alertStart);
    assert.ok(alertStart >= 0 && exportStart > alertStart);
    const alert = html.slice(alertStart, exportStart);
    for (const part of parts) assert.ok(alert.includes(part), `Missing ${part}`);
    assert.doesNotMatch(alert, /Beam modes|Modes de faisceau|SC30/);
  }
  const incomplete = renderResults('cards', [candidate], new Set(), { ...data, incomplete: true });
  assert.match(incomplete, /Page limit reached; stacks incomplete/);
  const empty = renderResults('cards', [], new Set(), { ...result([]), examined: 5, excluded: 2 });
  assert.match(empty, /0 candidate stacks/);
  assert.match(empty, /3 unstacked/);
  assert.doesNotMatch(empty, /Beam modes:/);

  const summary = [
    translations.en.insarComplete.replace('{count}', '103'),
    translations.en.insarExcluded.replace('{count}', '0'),
    translations.en.insarStackCount.replace('{count}', '14'),
    translations.en.insarUnstacked.replace('{count}', '74'),
  ].join(' · ');
  const previous = 'Search completed. Unique products examined: 103. Excluded products: 0 (missing or unsupported metadata or footprints). 14 candidate stacks for this search area Stacks by reported beam mode: Medium Resolution 16m: 14 Eligible products not assigned to a stack: 74.';
  assert.ok(summary.length <= previous.length / 2);
});

test('stack overview displays reported mode, image count, dates and stack metadata', () => {
  const candidate = pair('A', 'B');
  candidate.first.properties.beam_mode_type = 'Spotlight';
  candidate.second.properties.beam_mode_type = 'Spotlight';
  candidate.second.properties.datetime = '2025-02-01T00:00:00Z';
  candidate.first.properties['sat:orbit_state'] = 'ascending';
  const html = renderResults('cards', [candidate]);
  assert.match(html, /Spotlight/);
  assert.match(html, /2 Images/);
  assert.match(html, /2025-01-01/);
  assert.match(html, /2025-02-01/);
  assert.match(html, /SC30/);
  assert.match(html, /HH/);
  assert.match(html, /20 \(ascending\)/);
  assert.match(html, /Export stack summary \(CSV\)/);
});

for (const view of ['cards', 'table']) {
  test(`${view} view groups unique images and reflects individual and stack selection`, () => {
    const html = renderResults(view, [pair('A', 'B'), pair('A', 'C')], new Set(['A', 'B']));
    const inputs = [...html.matchAll(/<input[^>]*aria-label="Select image ([ABC])"[^>]*>/g)];
    assert.deepEqual(inputs.map(match => match[1]), ['A', 'B', 'C']);
    assert.ok(inputs[0][0].includes('checked=""'));
    assert.ok(inputs[1][0].includes('checked=""'));
    assert.ok(!inputs[2][0].includes('checked=""'));
    assert.match(html, /<input[^>]*data-indeterminate="true"[^>]*aria-label="Select images in stack 1"/);
    assert.match(html, /minimum pair overlap 75\.0%/);
    assert.equal((html.match(/>Order<\/button>/g) ?? []).length, 3);
    assert.match(html, /aria-expanded="true"[^>]*>[\s\S]*Stack/);
    assert.match(html, /Select all on this page/i);
    if (view === 'cards') {
      assert.match(html, /thumb-A\.jpg/);
      assert.match(html, /candidate stacks/);
    } else {
      assert.match(html, /<table/);
      assert.match(html, /aria-label="Columns"/);
      assert.match(html, /Overlay thumbnail on Map/);
    }
    assert.equal((html.match(/id="result-(?:card|row)-A"/g) ?? []).length, 1);
  });
}

test('pagination keeps complete stack groups on the same page', () => {
  for (const view of ['cards', 'table']) {
    const pairs = Array.from({ length: 21 }, (_, index) => pair(`A${index}`, `B${index}`));
    const data = { ...result(pairs), stacks: pairs.flatMap(entry => result([entry]).stacks) };
    const html = renderResults(view, pairs, new Set(), data);
    assert.match(html, /Select images in stack 20/);
    assert.doesNotMatch(html, /Select images in stack 21/);
    assert.match(html, /Select image A0/);
    assert.doesNotMatch(html, /Select image A1/);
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
    pairResults: result([candidate]) });
  assert.match(complete, /minimum pair overlap 75\.0%/);
  assert.match(complete, /Select image A/);
  assert.match(complete, /Select image B/);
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
    pairResults: result([candidate]),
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
