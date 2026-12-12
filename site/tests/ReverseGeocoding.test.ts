import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatLocationCaption, reverseGeocode } from '../src/services/ReverseGeocoding.ts';

test('reverse lookup sends coordinates, language and cancellation signal, and formats the caption', async (t) => {
  const controller = new AbortController();
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.origin, 'https://nominatim.openstreetmap.org');
    assert.equal(url.pathname, '/reverse');
    assert.equal(url.searchParams.get('lon'), '-75.6972');
    assert.equal(url.searchParams.get('lat'), '45.4215');
    assert.equal(url.searchParams.get('accept-language'), 'fr');
    assert.equal(options.signal, controller.signal);
    return Response.json({ display_name: 'Ottawa' });
  });
  const address = await reverseGeocode(-75.6972, 45.4215, 'fr', controller.signal);
  assert.equal(formatLocationCaption(address, -75.6972, 45.4215), 'Ottawa\n(45.4215, -75.6972)');
});

test('reverse lookup reports HTTP failures and missing or malformed addresses', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch');
  for (const response of [
    new Response('', { status: 503 }),
    Response.json({ error: 'Unable to geocode' }),
    Response.json({ display_name: ' ' }),
    Response.json(null),
  ]) {
    fetchMock.mock.mockImplementation(async () => response);
    await assert.rejects(reverseGeocode(0, 0, 'en', new AbortController().signal), /Reverse geocoding/);
  }
});
