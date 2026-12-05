import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

let server;
let isQueryableFilterSet;
let buildFilter;
let cacheDir;

before(async () => {
    cacheDir = await mkdtemp(join(tmpdir(), 'eodms-filter-test-'));
    server = await createServer({
        root: fileURLToPath(new URL('..', import.meta.url)),
        cacheDir, configFile: false, server: { middlewareMode: true }, appType: 'custom',
        optimizeDeps: { noDiscovery: true },
    });
    ({ isQueryableFilterSet, buildFilter } = await server.ssrLoadModule('/src/utils/FilterBuilder.tsx'));
});

after(async () => {
    await server?.close();
    if (cacheDir) await rm(cacheDir, { recursive: true, force: true });
});

test('marks false, zero and nullable enum selections, but not cleared or ignored filters', () => {
    const queryables = {
        flag: { type: 'boolean' },
        count: { type: 'integer' },
        choice: { type: 'string', enum: ['a', null] },
        geometry_valid: { type: 'boolean' },
    };
    const filter = (fieldKey, type, operation, value) => ({ id: fieldKey, fieldKey, type, operation, value });

    assert.equal(isQueryableFilterSet(filter('flag', 'boolean', '=', false), queryables), true);
    assert.equal(isQueryableFilterSet(filter('count', 'number', '=', 0), queryables), true);
    assert.equal(isQueryableFilterSet(filter('choice', 'string', 'IS NULL', null), queryables), true);
    assert.equal(isQueryableFilterSet(filter('flag', 'boolean', undefined, undefined), queryables), false);
    assert.equal(isQueryableFilterSet(filter('choice', 'string', '=', 'removed'), queryables), false);
    assert.equal(isQueryableFilterSet(filter('geometry_valid', 'boolean', '=', true), queryables), false);
    assert.equal(isQueryableFilterSet(filter('retired', 'string', '=', 'x'), queryables), false);
});

test('marks only usable date and duration filters', () => {
    const queryables = { acquired: { type: 'string', format: 'date-time' } };
    const filter = (type, value) => ({ id: 'acquired', fieldKey: 'acquired', type, operation: 'within', value });

    assert.equal(isQueryableFilterSet(filter('date-range', ['1985', null]), queryables), true);
    assert.equal(isQueryableFilterSet(filter('date-range', [null, null]), queryables), false);
    assert.equal(isQueryableFilterSet(filter('date-range', ['1985-00', null]), queryables), false);
    assert.equal(isQueryableFilterSet(filter('date-range', ['1986', '1985']), queryables), false);
    assert.equal(isQueryableFilterSet(filter('duration', 'anytime'), queryables), false);
    assert.equal(isQueryableFilterSet(filter('duration', 'not-a-duration'), queryables), false);
    assert.equal(isQueryableFilterSet(filter('duration', '999999999999'), queryables), false);
    assert.equal(isQueryableFilterSet(filter('duration', '7'), queryables), true);
});

test('quotes special property names in date filters', () => {
    const queryables = { 'photo:acquired': { type: 'string', format: 'date-time' } };
    const filter = { id: 'date', fieldKey: 'photo:acquired', type: 'date-range', operation: 'within', value: ['1985-01-01T00:00:00Z', null] };
    assert.equal(buildFilter([filter], queryables), '"photo:acquired" >= TIMESTAMP(\'1985-01-01T00:00:00Z\')');
});

test('marks numeric BETWEEN filters only when both bounds are valid', () => {
    const queryables = { scale: { type: 'integer' } };
    const filter = { id: 'scale', fieldKey: 'scale', type: 'number', operation: 'between', value: ['0', '10'] };
    assert.equal(isQueryableFilterSet(filter, queryables), true);
    assert.equal(isQueryableFilterSet({ ...filter, value: ['0', ''] }, queryables), false);
    assert.equal(isQueryableFilterSet({ ...filter, value: ['10', '0'] }, queryables), false);
});
