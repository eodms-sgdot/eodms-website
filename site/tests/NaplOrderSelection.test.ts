import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

let server;
let normalizeNaplSelection;
let getNaplCartCounts;
let cacheDir;

before(async () => {
    cacheDir = await mkdtemp(join(tmpdir(), 'eodms-napl-test-'));
    server = await createServer({
        root: fileURLToPath(new URL('..', import.meta.url)),
        cacheDir, configFile: false, server: { middlewareMode: true }, appType: 'custom',
        optimizeDeps: { noDiscovery: true },
    });
    ({ normalizeNaplSelection } = await server.ssrLoadModule('/src/services/NaplOrderService.ts'));
    ({ getNaplCartCounts } = await server.ssrLoadModule('/src/utils/NaplCart.ts'));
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

test('defaults to TIFF where supported and retains explicit compatible options', () => {
    assert.deepEqual(normalizeNaplSelection({ media_type: 'Uncorrected' }, available),
        { media_type: 'Uncorrected', formats: 'Tiff', image_resolution: 800 });
    assert.deepEqual(normalizeNaplSelection({
        media_type: 'Uncorrected', formats: 'Jpeg', image_resolution: 1200, flight_line_index_map: true,
    }, available), {
        media_type: 'Uncorrected', formats: 'Jpeg', image_resolution: 1200, flight_line_index_map: true,
    });
});

test('uses available media-specific formats when TIFF is unavailable', () => {
    assert.deepEqual(normalizeNaplSelection({ media_type: 'PaperPrint' }, available),
        { media_type: 'PaperPrint', formats: 'ContactPrint' });
    assert.deepEqual(normalizeNaplSelection({ media_type: 'Mosaic' }, available), { media_type: 'Mosaic' });
    assert.deepEqual(normalizeNaplSelection({ media_type: 'ContactPrint' }, available),
        { media_type: 'PaperPrint', formats: 'ContactPrint' });
});
