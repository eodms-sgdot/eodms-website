import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

let server;
let normalizeNaplSelection;
let getNaplOrderOptions;
let submitNaplOrder;
let getNaplCartCounts;
let getNaplCartItemLabel;
let getNaplItemLabel;
let loadNaplCart;
let saveNaplCart;
let cacheDir;

before(async () => {
    cacheDir = await mkdtemp(join(tmpdir(), 'eodms-napl-test-'));
    server = await createServer({
        root: fileURLToPath(new URL('..', import.meta.url)),
        cacheDir, configFile: false, server: { middlewareMode: true }, appType: 'custom',
        optimizeDeps: { noDiscovery: true },
    });
    ({ getNaplOrderOptions, normalizeNaplSelection, submitNaplOrder } = await server.ssrLoadModule('/src/services/NaplOrderService.ts'));
    ({ getNaplCartCounts, getNaplCartItemLabel, getNaplItemLabel, loadNaplCart, saveNaplCart } = await server.ssrLoadModule('/src/utils/NaplCart.ts'));
});

after(async () => {
    await server?.close();
    if (cacheDir) await rm(cacheDir, { recursive: true, force: true });
});

const available = {
    media_types: ['Uncorrected', 'PaperPrint', 'Mosaic'],
    formats: ['Jpeg', 'Tiff'],
    image_resolutions: [800, 1200],
    flight_line_index_map: [true, false],
    calibration_report: [true, false],
    letter_of_certification: [true, false],
    rush_order: [true, false],
    media_type_options: {
        Uncorrected: { formats: ['Jpeg', 'Tiff'], image_resolutions: [800, 1200] },
        PaperPrint: { formats: ['ContactPrint', 'Enlargement'], image_resolutions: [] },
        Mosaic: { formats: [], image_resolutions: [] },
    },
};

test('cart counts distinguish order lines from copies', () => {
    assert.deepEqual(getNaplCartCounts([]), { entries: 0, copies: 0 });
    assert.deepEqual(getNaplCartCounts([{ quantity: 3 }, { quantity: 4 }]), { entries: 2, copies: 7 });
    assert.deepEqual(getNaplCartCounts([{ quantity: 1 }]), { entries: 1, copies: 1 });
});

test('cart labels use the results product label and acquisition date', () => {
    const item = { id: 'item-id', properties: {
        order_key: 'A31212_002', roll_number: 'A31212', photo_number: '2', start_datetime: '1978-07-19T12:00:00Z',
    } };
    assert.equal(getNaplCartItemLabel(item), `${getNaplItemLabel(item)} · 1978-07-19`);
    item.properties.order_key = null;
    assert.equal(getNaplCartItemLabel(item), 'A31212_2* · 1978-07-19');
    item.properties.start_datetime = 'invalid';
    assert.equal(getNaplCartItemLabel(item), 'A31212_2*');
    item.properties.roll_number = null;
    item.properties.photo_number = null;
    assert.equal(getNaplCartItemLabel(item), 'item-id');
});

test('cart retains thumbnail URLs and accepts older entries without one', () => {
    const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    let value = null;
    Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: {
            getItem: () => value,
            setItem: (_key, next) => { value = next; },
            removeItem: () => { value = null; },
        },
    });
    try {
        const entries = [
            { id: '1', itemId: 'photo-1', label: 'Photo 1', quantity: 1, options: { media_type: 'Uncorrected' }, thumbnailUrl: 'https://example.test/1.jpg' },
            { id: '2', itemId: 'photo-2', label: 'Photo 2', quantity: 1, options: { media_type: 'Uncorrected' } },
            { id: '3', itemId: 'photo-3', label: 'Photo 3', quantity: 1, options: { media_type: 'Uncorrected' }, thumbnailUrl: 42 },
        ];
        saveNaplCart(entries);
        const loaded = loadNaplCart();
        assert.equal(loaded.length, 3);
        assert.equal(loaded[0].thumbnailUrl, entries[0].thumbnailUrl);
        assert.equal(loaded[1].thumbnailUrl, undefined);
        assert.equal(loaded[2].thumbnailUrl, undefined);
    } finally {
        if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
        else delete globalThis.localStorage;
    }
});

test('defaults to TIFF where supported and retains explicit compatible options', () => {
    assert.deepEqual(normalizeNaplSelection({ media_type: 'Uncorrected' }, available),
        { media_type: 'Uncorrected', formats: 'Tiff', image_resolution: 800 });
    assert.deepEqual(normalizeNaplSelection({
        media_type: 'Uncorrected', formats: 'Jpeg', image_resolution: 1200, flight_line_index_map: true, rush_order: true,
    }, available), {
        media_type: 'Uncorrected', formats: 'Jpeg', image_resolution: 1200, flight_line_index_map: true, rush_order: true,
    });
});

test('uses available media-specific formats when TIFF is unavailable', () => {
    assert.deepEqual(normalizeNaplSelection({ media_type: 'PaperPrint' }, available),
        { media_type: 'PaperPrint', formats: 'ContactPrint' });
    assert.deepEqual(normalizeNaplSelection({ media_type: 'Mosaic' }, available), { media_type: 'Mosaic' });
    assert.deepEqual(normalizeNaplSelection({ media_type: 'ContactPrint' }, available),
        { media_type: 'PaperPrint', formats: 'ContactPrint' });
});

test('reads rush-order support from the NAPL order options', async () => {
    const previousFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response(JSON.stringify({
        media_types: ['Digital'],
        formats: ['Jpeg'],
        image_resolutions: [300],
        rush_order: [true, false],
        media_type_options: { Digital: { formats: ['Jpeg'], image_resolutions: [300] } },
    }), { status: 200 });
    try {
        const options = await getNaplOrderOptions();
        assert.deepEqual(options.rush_order, [true, false]);
    } finally {
        globalThis.fetch = previousFetch;
    }
});

test('submits rush-order selection in each NAPL item options object', async () => {
    const previousFetch = globalThis.fetch;
    let requestBody;
    globalThis.fetch = async (_url, init) => {
        requestBody = JSON.parse(init.body);
        return new Response('{}', { status: 200 });
    };
    try {
        await submitNaplOrder([{ unique_identifier: 'photo-1', options: { media_type: 'Uncorrected', rush_order: true } }], 'token');
        assert.equal(requestBody.items[0].options.rush_order, true);
        assert.equal(requestBody.items[0].unique_identifier, 'photo-1');
        await submitNaplOrder([{ unique_identifier: 'photo-1', options: { media_type: 'Uncorrected', rush_order: false } }], 'token');
        assert.equal(requestBody.items[0].options.rush_order, false);
        assert.equal(requestBody.rush_order, undefined);
    } finally {
        globalThis.fetch = previousFetch;
    }
});
