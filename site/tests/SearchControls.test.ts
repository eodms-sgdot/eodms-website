import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { getEodmsCollectionDisplayName } from '../src/utils/CollectionDisplayName.ts';

let server;
let cacheDir;
let SearchDateSection;
let SearchSortMenu;
let CollectionTimelinePicker;
let SearchPanel;
let EodmsWelcome;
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
  ({ default: EodmsWelcome } = await server.ssrLoadModule('/src/components/EodmsWelcome.tsx'));
  ({ AppContext } = await server.ssrLoadModule('/src/AppContext.tsx'));
  ({ translations } = await server.ssrLoadModule('/src/i18n.ts'));
});

after(async () => {
  await server?.close();
  if (cacheDir) await rm(cacheDir, { recursive: true, force: true });
});

const render = (component, props, language = 'en', filters = {}) => renderToStaticMarkup(
  createElement(AppContext.Provider, { value: { language, filters, t: key => translations[language][key] } },
    createElement(component, props)),
);

test('welcome branding uses the updated tagline in both languages', () => {
  assert.match(render(EodmsWelcome, {}), /<h1[^>]*>EODMS \| Canada’s EO Always On<\/h1>/);
  assert.match(render(EodmsWelcome, {}, 'fr'), /<h1[^>]*>SGDOT \| L’observation de la Terre au Canada, toujours en action<\/h1>/);
});

test('collapsed dates summarize relative, open and invalid criteria in both languages', () => {
  const props = { selectedCollections: [], setSearchTemporal: () => {}, setStartDate: () => {}, setEndDate: () => {} };
  assert.match(render(SearchDateSection, { ...props, searchTemporal: '30', startDate: '', endDate: '' }), /Last 30 days/);
  assert.match(render(SearchDateSection, { ...props, searchTemporal: '30', startDate: '', endDate: '' }, 'fr'), /30 derniers jours/);
  assert.match(render(SearchDateSection, { ...props, searchTemporal: 'custom', startDate: '..', endDate: '1985' }), /… – 1985/);
  assert.match(render(SearchDateSection, { ...props, searchTemporal: 'custom', startDate: '1985', endDate: '1970' }), /Invalid dates/);
  assert.match(render(SearchDateSection, { ...props, searchTemporal: 'custom', startDate: '..', endDate: '' }), /Anytime/);
});

test('sort accordion summarizes the selected option and offers all sort orders', () => {
  for (const [sortby, label] of [
    ['', 'No Sort'],
    ['-datetime', 'Newest First'],
    ['+datetime', 'Oldest First'],
  ]) {
    const markup = render(SearchSortMenu, { sortby, setSortby: () => {} });
    assert.ok(markup.includes(label));
    assert.ok(markup.includes('aria-label="Sort By"'));
    assert.ok(markup.includes('Oldest First'));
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

test('timeline uses the EODMS display name in its text and accessible label', () => {
  const markup = render(CollectionTimelinePicker, {
    collections: [{ id: 'Radarsat-1-Raw', title: 'Service name', description: '', links: [],
      extent: { temporal: { interval: [['1980-01-01', '2000-01-01']] } } }],
    startDate: '', endDate: '', setStartDate: () => {}, setEndDate: () => {},
    getCollectionDisplayName: getEodmsCollectionDisplayName,
  });
  assert.match(markup, />RADARSAT-1 Raw</);
  assert.match(markup, /aria-label="RADARSAT-1 Raw:/);
});

test('EODMS collections are expanded on initial render', () => {
  const markup = render(SearchPanel, {
    stacEndpoint: '/search', selectedCollections: [], setSelectedCollections: () => {},
    searchTemporal: 'anytime', setSearchTemporal: () => {}, startDate: '', setStartDate: () => {},
    endDate: '', setEndDate: () => {}, supportsSearch: true, supportsSorting: false,
    sortby: '', setSortby: () => {}, executeSearch: () => {},
  });
  assert.match(markup, /aria-expanded="true"[^>]*id="eodms-collections-header"|id="eodms-collections-header"[^>]*aria-expanded="true"/);
});

test('both mobile search panels show current summaries in order without the hero', () => {
  const collection = { id: 'NAPL', title: 'NAPL', links: [] };
  const props = {
    stacEndpoint: '/search', selectedCollections: [collection], setSelectedCollections: () => {},
    searchTemporal: 'anytime', setSearchTemporal: () => {}, startDate: '', setStartDate: () => {},
    endDate: '', setEndDate: () => {}, supportsSearch: true, supportsSorting: true,
    sortby: '-datetime', setSortby: () => {}, executeSearch: () => {},
    onMapControlHint: () => {},
    onClose: () => {}, naplOpenData: true, onNaplOpenDataChange: () => {},
  };
  const eodms = render(SearchPanel, { ...props, selectedCollections: [collection, { id: 'other', links: [] }] });
  const napl = render(SearchPanel, { ...props, fixedCollectionId: 'NAPL', showNaplCollectionToggle: true });
  for (const markup of [eodms, napl]) {
    assert.match(markup, />Search options<\/h6>/);
    assert.match(markup, /aria-label="Close Search Panel"/);
    assert.ok(markup.indexOf('>Time</') < markup.indexOf('>Filters</'));
    assert.ok(markup.indexOf('>Filters</') < markup.indexOf('>Sort By</'));
    assert.match(markup, />Anytime</);
    assert.match(markup, />0 active</);
    assert.doesNotMatch(markup, /ICAN3\.jpg|A28409_318\.png/);
  }
  assert.match(napl, />Newest First</);
  assert.match(eodms, />No Sort</);
  assert.match(eodms, /Search 2 collections/);
  assert.match(napl, /Search 1 collection/);
  assert.match(eodms, /To find data/);
  assert.match(eodms, /<button[^>]*>search for an address or place<\/button>/);
  assert.match(eodms, /<button[^>]*>draw an area<\/button>/);
  assert.match(eodms, /Choose collections/);
  assert.match(napl, /<button[^>]*>search for an address or place<\/button>/);
  assert.match(napl, /<button[^>]*>draw an area<\/button>/);
  assert.ok(napl.indexOf('data-tour="search-button"') < napl.indexOf('href="tel:+16139954560"'));
  const desktopEodms = render(SearchPanel, { ...props, onClose: undefined });
  assert.match(desktopEodms, /ICAN3\.jpg/);
  assert.match(desktopEodms, /<button[^>]*>search for an address or place<\/button>/);
  assert.match(desktopEodms, /<button[^>]*>draw an area<\/button>/);
  assert.match(desktopEodms, /<h1[^>]*>EODMS \| Canada’s EO Always On<\/h1>/);
  assert.match(render(SearchPanel, { ...props, onClose: undefined }, 'fr'), /<h1[^>]*>SGDOT \| L’observation de la Terre au Canada, toujours en action<\/h1>/);
  const desktopNapl = render(SearchPanel, { ...props, fixedCollectionId: 'NAPL', showNaplCollectionToggle: true, onClose: undefined });
  assert.match(desktopNapl, /A28409_318\.png/);
  assert.ok(desktopNapl.indexOf('data-tour="search-button"') < desktopNapl.indexOf('href="tel:+16139954560"'));
  assert.match(render(SearchPanel, { ...props }, 'fr'), /Rechercher dans 1 collection/);
  const frenchEodms = render(SearchPanel, props, 'fr');
  assert.match(frenchEodms, />Options de recherche<\/h6>/);
  assert.match(frenchEodms, /Pour trouver des données/);
  assert.match(frenchEodms, /<button[^>]*>recherchez une adresse ou un lieu<\/button>/);
  assert.match(frenchEodms, /<button[^>]*>dessinez une zone<\/button>/);
  assert.match(frenchEodms, /Choisissez des collections/);
  const active = { NAPL: [{ fieldKey: 'platform', operation: '=', value: 'test' }] };
  assert.match(render(SearchPanel, props, 'en', active), />1 active</);
  const naplActive = render(SearchPanel, { ...props, fixedCollectionId: 'NAPL', showNaplCollectionToggle: true }, 'fr', active);
  assert.match(naplActive, />Options de recherche<\/h6>/);
  assert.match(naplActive, />1 actif</);
  assert.match(naplActive, /<button[^>]*>recherchez une adresse ou un lieu<\/button>/);
  assert.match(naplActive, /<button[^>]*>dessinez une zone<\/button>/);
  assert.match(naplActive, />platform = test</);
  assert.match(naplActive, /MuiChip-label[^>]*>1<\/span>/);
});

