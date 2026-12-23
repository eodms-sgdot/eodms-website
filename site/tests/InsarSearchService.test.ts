import assert from 'node:assert/strict';
import { test } from 'node:test';
import axios from 'axios';
import { searchInsarCandidates } from '../src/services/InsarSearchService.ts';

function fakeService(pageSizes: number[], moreAfterLast = false) {
  let page = -1;
  const items = [];
  let received;
  const load = () => {
    page += 1;
    for (let i = 0; i < pageSizes[page]; i += 1) items.push({ id: `${page}-${i}` });
    return { hasNext: page < pageSizes.length - 1 || moreAfterLast };
  };
  return {
    service: {
      search: async (params, headers) => { received = { params, headers }; return load(); },
      nextPage: async getHeaders => { await getHeaders(); return load(); },
      getLoadedItems: () => items,
    },
    getReceived: () => received,
    getPageCount: () => page + 1,
  };
}

test('preserves search filters, requests SLC and definitive orbits, and follows pages', async () => {
  const fake = fakeService([2, 1]);
  const progress = [];
  const result = await searchInsarCandidates(fake.service,
    { collections: ['RCMImageProducts'], limit: 100, filter: 'beam_mode = 1 OR beam_mode = 2' },
    true, async () => ({ Authorization: 'Bearer test' }), () => true, count => progress.push(count));
  assert.equal(fake.getReceived().params.filter,
    "(beam_mode = 1 OR beam_mode = 2) AND \"product:type\" = 'SLC' AND orbit_data_source = 'Definitive'");
  assert.equal(fake.getReceived().params.limit, 50);
  assert.equal(fake.getReceived().headers.Authorization, 'Bearer test');
  assert.deepEqual(progress, [2, 3]);
  assert.equal(result.items.length, 3);
  assert.equal(result.incomplete, false);
});

test('reports incomplete results at the page and product limits', async () => {
  const paged = fakeService([1, 1, 1, 1, 1, 1]);
  const result = await searchInsarCandidates(paged.service, { collections: ['RCMImageProducts'], limit: 50 },
    false, async () => ({}), () => true, () => {});
  assert.equal(paged.getPageCount(), 5);
  assert.equal(result.incomplete, true);
  assert.equal(paged.getReceived().params.filter, "\"product:type\" = 'SLC'");
  const oversized = fakeService([251]);
  const capped = await searchInsarCandidates(oversized.service, { collections: ['RCMImageProducts'], limit: 50 },
    false, async () => ({}), () => true, () => {});
  assert.equal(capped.items.length, 250);
  assert.equal(capped.incomplete, true);
});

test('does not start a search after cancellation while obtaining headers', async () => {
  const fake = fakeService([1]);
  await assert.rejects(searchInsarCandidates(fake.service, { collections: ['RCMImageProducts'], limit: 50 },
    false, async () => ({}), () => false, () => {}), axios.isCancel);
  assert.equal(fake.getPageCount(), 0);
});
