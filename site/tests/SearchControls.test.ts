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
import { createValueStore } from '../src/utils/ValueStore.ts';

let server;
let cacheDir;
let SearchDateSection;
let SearchSortMenu;
let SearchSortControl;
let SearchFilterSection;
let CollectionTimelinePicker;
let SearchPanel;
let CollectionPicker;
let EodmsWelcome;
let SearchInstructions;
let SearchAreaSection;
let NaplSearchPanel;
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
  ({ default: SearchSortMenu, SearchSortControl } = await server.ssrLoadModule('/src/components/SearchSortMenu.tsx'));
  ({ default: SearchFilterSection } = await server.ssrLoadModule('/src/components/SearchFilterSection.tsx'));
  ({ default: CollectionTimelinePicker } = await server.ssrLoadModule('/src/components/datepicker/CollectionTimelinePicker.tsx'));
  ({ default: SearchPanel } = await server.ssrLoadModule('/src/components/SearchPanel.tsx'));
  ({ default: CollectionPicker } = await server.ssrLoadModule('/src/components/CollectionPicker.tsx'));
  ({ default: EodmsWelcome } = await server.ssrLoadModule('/src/components/EodmsWelcome.tsx'));
  ({ default: SearchInstructions } = await server.ssrLoadModule('/src/components/SearchInstructions.tsx'));
  ({ default: SearchAreaSection } = await server.ssrLoadModule('/src/components/SearchAreaSection.tsx'));
  ({ default: NaplSearchPanel } = await server.ssrLoadModule('/src/components/NaplSearchPanel.tsx'));
  ({ AppContext } = await server.ssrLoadModule('/src/AppContext.tsx'));
  ({ translations } = await server.ssrLoadModule('/src/i18n.ts'));
});

after(async () => {
  await server?.close();
  if (cacheDir) await rm(cacheDir, { recursive: true, force: true });
});

const render = (component, props, language = 'en', filters = {}) => {
  const componentProps = component === SearchPanel ? {
    ...props,
    collectionStore: createValueStore(props.selectedCollections ?? []),
    filterStore: createValueStore(filters),
    setFilters: () => {},
    sortStore: createValueStore(props.sortby ?? '-datetime'),
  } : props;
  return renderToStaticMarkup(
    createElement(AppContext.Provider, { value: { language, t: key => translations[language][key] } },
      createElement(component, componentProps)),
  );
};

test('welcome branding uses the updated tagline in both languages', () => {
  assert.match(render(EodmsWelcome, {}), /<h1[^>]*>EODMS \| Canada’s EO Always On<\/h1>/);
  assert.match(render(EodmsWelcome, {}, 'fr'), /<h1[^>]*>SGDOT \| L’observation de la Terre au Canada, toujours en action<\/h1>/);
});

test('collection picker summarizes selections and exposes their full names', () => {
  const collections = [
    { id: 'Radarsat2RawProducts', title: 'Raw', description: 'Raw radar data', links: [] },
    { id: 'Radarsat2', title: 'Image', links: [] },
    { id: 'rcm-ard', title: 'RCM CEOS-ARD', links: [] },
    { id: 'NAPL', title: 'NAPL', links: [] },
    { id: 'other', title: 'Unknown', links: [] },
  ];
  const props = { collections, selectedCollections: [collections[0], collections[1]], onToggle: () => {}, renderCollections: () => null };
  const markup = render(CollectionPicker, props);
  assert.match(markup, /aria-haspopup="dialog"/);
  assert.match(markup, /aria-expanded="false"/);
  assert.match(markup, /aria-label="Select collections \(2\)"/);
  assert.match(markup, /RADARSAT-2 Raw, RADARSAT-2 Image Products/);
  assert.doesNotMatch(markup, /napl-pna\.html/);
  assert.doesNotMatch(markup, /NAPL — National Air Photo Library/);
  assert.doesNotMatch(markup, />\+1</);
  assert.doesNotMatch(render(CollectionPicker, { ...props, selectedCollections: [] }), /aria-describedby=/);
  const frenchMarkup = render(CollectionPicker, props, 'fr');
  assert.match(frenchMarkup, /RADARSAT-2 Raw, RADARSAT-2 Image Products/);
  assert.doesNotMatch(frenchMarkup, /Photothèque nationale de/);
  assert.doesNotMatch(frenchMarkup, /PNA — Photothèque nationale de/);
  assert.doesNotMatch(frenchMarkup, /napl-pna\.html/);
});

test('collection picker hides NAPL and RADARSAT-1 FRED without hiding other products', () => {
  const collections = [
    { id: 'NAPL', title: 'NAPL', links: [] },
    { id: 'Radarsat-1-FRED', title: 'FRED', links: [] },
    { id: 'radarsat-1-fred', title: 'FRED', links: [] },
    { id: 'Radarsat-1-Raw', title: 'Raw', links: [] },
    { id: 'Radarsat-1-L1-COG', title: 'Image Products', links: [] },
    { id: 'Radarsat-1-FRED-other', title: 'Other', links: [] },
  ];
  const visible = [];
  render(CollectionPicker, {
    collections, selectedCollections: [], onToggle: () => {},
    renderCollections: items => { visible.push(...items.map(item => item.id)); return null; },
  });
  assert.deepEqual(new Set(visible), new Set(['Radarsat-1-Raw', 'Radarsat-1-L1-COG', 'Radarsat-1-FRED-other']));
});

test('collections use the picker without a view switcher', () => {
  const markup = render(SearchPanel, {
    stacEndpoint: '/search', selectedCollections: [], setSelectedCollections: () => {},
    searchTemporal: '', setSearchTemporal: () => {}, startDate: '', setStartDate: () => {},
    endDate: '', setEndDate: () => {}, supportsSearch: true, supportsSorting: false,
    setSortby: () => {}, executeSearch: () => {},
  });
  assert.match(markup, /aria-label="Select collections"[^>]*aria-haspopup="dialog"/);
  assert.doesNotMatch(markup, /Collection list view|Collection picker/);
});

test('area instructions and NAPL help link are available in both languages', () => {
  for (const [language, label, support] of [
    ['en', 'help videos', 'for support.'],
    ['fr', 'vidéos d’aide', 'pour obtenir de l’aide.'],
  ]) {
    const markup = render(NaplSearchPanel, {
      collectionId: 'NAPL', selectedCollections: [], loading: false, naplOpenData: false,
      filterStore: createValueStore({}), setFilters: () => {}, clearFilters: () => {},
      searchTemporal: '', setSearchTemporal: () => {}, startDate: '', setStartDate: () => {},
      endDate: '', setEndDate: () => {}, supportsSorting: false,
      sortStore: createValueStore('-datetime'), setSortby: () => {}, executeSearch: () => {},
      onMapControlHint: () => {}, aoiGeometry: null, aoiBbox: null, onClearAoi: () => {},
    }, language);
    assert.match(markup, /href="https:\/\/github\.com\/eodms-sgdot\/eodms-website\/wiki\/NAPL-Videos-%E2%80%90-Vid%C3%A9os-PNA"/);
    assert.ok(markup.includes(`>${label}</a>`));
    assert.ok(markup.includes(support));
    const areaMarkup = render(SearchInstructions, { onMapControlHint: () => {} }, language);
    assert.ok(areaMarkup.includes(translations[language].naplSearchLocationLink));
    assert.ok(areaMarkup.includes(translations[language].naplSearchDrawLink));
    assert.ok(!markup.includes('{videos}'));
  }
});

test('area section starts collapsed, counts geometry parts and hides guidance when populated', () => {
  const props = { bbox: null, onClear: () => {}, onMapControlHint: () => {} };
  const empty = render(SearchAreaSection, { ...props, geometry: null });
  assert.match(empty, /aria-expanded="false"/);
  assert.match(empty, /0 areas/);
  assert.match(empty, /draw an area/);
  const populated = render(SearchAreaSection, {
    ...props, geometry: { type: 'MultiPoint', coordinates: [[-75, 45], [-76, 46]] },
  });
  assert.match(populated, /2 areas/);
  assert.match(populated, /-75, 45, -75, 45/);
  assert.doesNotMatch(populated, /draw an area/);
  assert.match(render(SearchAreaSection, { ...props, geometry: null, bbox: '-75,45,-74,46' }, 'fr'), /1 zone/);
});

test('collapsed dates summarize relative, open and invalid criteria in both languages', () => {
  const props = { selectedCollections: [], setSearchTemporal: () => {}, onStartDateChange: () => {}, onEndDateChange: () => {} };
  assert.match(render(SearchDateSection, { ...props, searchTemporal: '30', initialStartDate: '', initialEndDate: '' }), /Last 30 days/);
  assert.match(render(SearchDateSection, { ...props, searchTemporal: '30', initialStartDate: '', initialEndDate: '' }, 'fr'), /30 derniers jours/);
  assert.match(render(SearchDateSection, { ...props, searchTemporal: 'custom', initialStartDate: '..', initialEndDate: '1985' }), /… – 1985/);
  assert.match(render(SearchDateSection, { ...props, searchTemporal: 'custom', initialStartDate: '1985', initialEndDate: '1970' }), /Invalid dates/);
  assert.match(render(SearchDateSection, { ...props, searchTemporal: 'custom', initialStartDate: '..', initialEndDate: '' }), /Anytime/);
});

test('date section initializes its local values from current search dates', () => {
  const markup = render(SearchDateSection, {
    selectedCollections: [], searchTemporal: 'custom', setSearchTemporal: () => {},
    initialStartDate: '2024', onStartDateChange: () => {},
    initialEndDate: '2025', onEndDateChange: () => {},
  });
  assert.match(markup, /Start Date: 2024, End Date: 2025/);
});

test('sort accordion summarizes the selected option and offers all sort orders', () => {
  for (const [sortby, label] of [
    ['', 'No Sort'],
    ['-datetime', 'Newest First'],
    ['+datetime', 'Oldest First'],
  ]) {
    const markup = render(SearchSortMenu, { sortby, setSortby: () => {} });
    assert.ok(markup.includes(label));
    assert.ok(markup.includes('aria-label="Sort"'));
    assert.ok(markup.includes('Oldest First'));
  }
  assert.match(render(SearchSortMenu, { sortby: '-datetime', setSortby: () => {}, disabled: true }), /disabled/);
});

test('shared filter and sort sections render the current store values', () => {
  const filterStore = createValueStore({ test: [{ id: 'name-0', fieldKey: 'name', type: 'string', operation: '=', value: 'first' }] });
  const sortStore = createValueStore('-datetime');
  const props = {
    selectedCollections: [{ id: 'test', links: [] }], loading: false,
    filterStore, setFilters: () => {}, clearFilters: () => {},
  };
  assert.match(render(SearchFilterSection, props), /name = first/);
  filterStore.set({ test: [{ id: 'name-0', fieldKey: 'name', type: 'string', operation: '=', value: 'second' }] });
  assert.match(render(SearchFilterSection, props), /name = second/);
  sortStore.set('+datetime');
  assert.match(render(SearchSortControl, { sortStore, setSortby: () => {} }), /Oldest First/);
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

