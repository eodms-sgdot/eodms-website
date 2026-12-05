import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let cacheDir;
let SearchDateSection;
let SearchSortMenu;
let CollectionTimelinePicker;
let SearchPanel;
let AppContext;
let translations;

before(async () => {
  cacheDir = await mkdtemp(join(tmpdir(), 'eodms-search-controls-test-'));
  server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    cacheDir, configFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  });
  ({ default: SearchDateSection } = await server.ssrLoadModule('/src/components/datepicker/SearchDateSection.tsx'));
  ({ default: SearchSortMenu } = await server.ssrLoadModule('/src/components/SearchSortMenu.tsx'));
  ({ default: CollectionTimelinePicker } = await server.ssrLoadModule('/src/components/datepicker/CollectionTimelinePicker.tsx'));
  ({ default: SearchPanel } = await server.ssrLoadModule('/src/components/SearchPanel.tsx'));
  ({ AppContext } = await server.ssrLoadModule('/src/AppContext.tsx'));
  ({ translations } = await server.ssrLoadModule('/src/i18n.ts'));
});

after(async () => {
  await server?.close();
  if (cacheDir) await rm(cacheDir, { recursive: true, force: true });
});

const render = (component, props, language = 'en') => renderToStaticMarkup(
  createElement(AppContext.Provider, { value: { language, filters: {}, t: key => translations[language][key] } },
    createElement(component, props)),
);

test('collapsed dates summarize relative, open and invalid criteria in both languages', () => {
  const props = { selectedCollections: [], setSearchTemporal: () => {}, setStartDate: () => {}, setEndDate: () => {} };
  assert.match(render(SearchDateSection, { ...props, searchTemporal: '30', startDate: '', endDate: '' }), /Last 30 days/);
  assert.match(render(SearchDateSection, { ...props, searchTemporal: '30', startDate: '', endDate: '' }, 'fr'), /30 derniers jours/);
  assert.match(render(SearchDateSection, { ...props, searchTemporal: 'custom', startDate: '..', endDate: '1985' }), /… – 1985/);
  assert.match(render(SearchDateSection, { ...props, searchTemporal: 'custom', startDate: '1985', endDate: '1970' }), /Invalid dates/);
  assert.match(render(SearchDateSection, { ...props, searchTemporal: 'custom', startDate: '..', endDate: '' }), /Anytime/);
});

test('sort icon indicates the selected direction and retains its accessible label', () => {
  for (const [sortby, icon, label] of [
    ['', 'SortIcon', 'No Sort'],
    ['-datetime', 'ArrowDownwardIcon', 'Newest First'],
    ['+datetime', 'ArrowUpwardIcon', 'Oldest First'],
  ]) {
    const markup = render(SearchSortMenu, { sortby, setSortby: () => {} });
    assert.ok(markup.includes(`data-testid="${icon}"`));
    assert.ok(markup.includes(`aria-label="Sort By: ${label}"`));
  }
  assert.match(render(SearchSortMenu, { sortby: '-datetime', setSortby: () => {}, disabled: true }), /disabled/);
});

test('timeline exposes a localized reset action even for an invalid range', () => {
  const props = {
    collections: [{ id: 'one', description: '', links: [], extent: { temporal: { interval: [['1980-01-01', '2000-01-01']] } } }],
    startDate: '1990', endDate: '1980', setStartDate: () => {}, setEndDate: () => {},
  };
  assert.match(render(CollectionTimelinePicker, props), /Reset time range and remove both date limits/);
  assert.match(render(CollectionTimelinePicker, props, 'fr'), /Réinitialiser la période et supprimer les deux limites de dates/);
});

test('EODMS collections are expanded on initial render', () => {
  const markup = render(SearchPanel, {
    stacEndpoint: '/search', selectedCollections: [], setSelectedCollections: () => {},
    searchTemporal: 'anytime', setSearchTemporal: () => {}, startDate: '', setStartDate: () => {},
    endDate: '', setEndDate: () => {}, supportsSearch: true, supportsSorting: false,
    sortby: '', setSortby: () => {}, executeSearch: () => {}, getSearchUrl: async () => '',
  });
  assert.match(markup, /aria-expanded="true"[^>]*id="eodms-collections-header"|id="eodms-collections-header"[^>]*aria-expanded="true"/);
});
