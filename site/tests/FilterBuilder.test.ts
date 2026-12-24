import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildGeometryValidityFilter, buildNaplGeometryValidityFilter, buildNaplOpenDataFilter, buildNaplThumbnailAvailableFilter, buildQueryableFilterClauses, DEFAULT_NAPL_GEOMETRY_VALID_FILTER, NAPL_THUMBNAIL_FILTER_FIELD, NumericRangeError } from '../src/utils/QueryableFilterUtils.ts';
import { getSearchResultItems, hasUsableItemGeometry } from '../src/utils/STACItemUtils.ts';
import type { STACItem } from '../src/types.ts';

test('uses current queryables and supports array enums without adding geometry constraints', () => {
    const queryables = {
        geometry_valid: { type: 'boolean' },
        'sar:polarizations': { type: 'array', enum: ['HH', 'HH HV'] },
        'nested:choices': { type: 'array', items: { type: 'string', enum: ['VV'] } },
        retired_field: undefined,
    };
    const filters = [
        { id: 'validity', fieldKey: 'geometry_valid', type: 'boolean', operation: '=', value: false },
        { id: 'polarization', fieldKey: 'sar:polarizations', type: 'string', operation: '=', value: 'HH HV' },
        { id: 'nested', fieldKey: 'nested:choices', type: 'string', operation: '=', value: 'VV' },
        { id: 'retired', fieldKey: 'retired_field', type: 'string', operation: '=', value: 'old' },
    ];

    assert.equal(buildQueryableFilterClauses(filters, queryables).join(' AND '), "\"sar:polarizations\" = 'HH HV' AND \"nested:choices\" = 'VV'");
});

test('quotes and escapes queryable property names when required by CQL2', () => {
    const queryables = {
        'aerial-photo:scale': { type: 'number' },
        'camera"name': { type: 'string' },
    };
    const filters = [
        { id: 'scale', fieldKey: 'aerial-photo:scale', type: 'number', operation: '=', value: 7000 },
        { id: 'camera', fieldKey: 'camera"name', type: 'string', operation: '=', value: 'sample' },
    ];
    assert.equal(buildQueryableFilterClauses(filters, queryables).join(' AND '),
        '"aerial-photo:scale" = 7000 AND "camera""name" = \'sample\'');
});

test('LIKE string filters match anywhere without duplicating boundary wildcards', () => {
    const filter = { id: 'name', fieldKey: 'name', type: 'string', operation: 'LIKE', value: 'sample' };
    const queryables = { name: { type: 'string' } };
    for (const value of ['sample', '%sample', 'sample%', '%sample%']) {
        assert.deepEqual(buildQueryableFilterClauses([{ ...filter, value }], queryables), ["name LIKE '%sample%'"]);
    }
    assert.deepEqual(buildQueryableFilterClauses([{ ...filter, value: "O'Brien" }], queryables), ["name LIKE '%O''Brien%'"]);
    assert.deepEqual(buildQueryableFilterClauses([{ ...filter, value: '' }], queryables), []);
    assert.deepEqual(buildQueryableFilterClauses([{ ...filter, operation: '=', value: 'sample' }], queryables), ["name = 'sample'"]);
});

test('preserves false and numeric zero when building CQL2', () => {
    const queryables = {
        is_active: { type: 'boolean' },
        count: { type: 'integer', minimum: 0 },
    };
    const filters = [
        { id: 'active', fieldKey: 'is_active', type: 'boolean', operation: '=', value: false },
        { id: 'count', fieldKey: 'count', type: 'number', operation: '=', value: 0 },
    ];

    assert.equal(buildQueryableFilterClauses(filters, queryables).join(' AND '), 'is_active = FALSE AND count = 0');
});

test('builds inclusive numeric BETWEEN clauses with quoted field names', () => {
    const queryables = { 'aerial-photo:scale': { type: 'integer', minimum: 0, maximum: 10000 } };
    const filter = { id: 'scale', fieldKey: 'aerial-photo:scale', type: 'number', operation: 'between', value: ['0', '7000'] };
    assert.deepEqual(buildQueryableFilterClauses([filter], queryables), ['"aerial-photo:scale" BETWEEN 0 AND 7000']);
    assert.deepEqual(buildQueryableFilterClauses([{ ...filter, value: ['7', '7'] }], queryables), ['"aerial-photo:scale" BETWEEN 7 AND 7']);
    assert.deepEqual(buildQueryableFilterClauses([{ ...filter, fieldKey: 'measure', value: ['-1.5', '2.25'] }],
        { measure: { type: 'number' } }), ['measure BETWEEN -1.5 AND 2.25']);
});

test('rejects incomplete, reversed, non-finite, out-of-bounds, or non-integer ranges', () => {
    const queryables = { scale: { type: 'integer', minimum: 0, maximum: 10000 } };
    for (const value of [['', ''], ['1', ''], ['2', '1'], ['1.5', '2'], ['-1', '3'],
        ['1', '10001'], ['1', 'Infinity'], ['1', '1e999'], 7000]) {
        assert.throws(() => buildQueryableFilterClauses([
            { id: 'scale', fieldKey: 'scale', type: 'number', operation: 'between', value },
        ], queryables), NumericRangeError);
    }
});

test('drops enum selections that the current schema no longer advertises', () => {
    assert.deepEqual(buildQueryableFilterClauses([
        { id: 'mode', fieldKey: 'mode', type: 'string', operation: '=', value: 'removed' },
        ], { mode: { type: 'string', enum: ['current'] } }), []);
});

test('ignores saved geometry_valid filters even without queryables', () => {
    assert.deepEqual(buildQueryableFilterClauses([
        { id: 'validity', fieldKey: 'geometry_valid', type: 'boolean', operation: '=', value: false },
    ]), []);
});

test('adds the fixed geometry-validity constraint only when advertised', () => {
    assert.equal(buildGeometryValidityFilter([{ geometry_valid: { type: 'boolean' } }]), 'geometry_valid = TRUE');
    assert.equal(buildGeometryValidityFilter([{ geometry_valid: { type: ['boolean', 'null'] } }]), 'geometry_valid = TRUE');
    assert.equal(buildGeometryValidityFilter([{ other: { type: 'boolean' } }]), '');
    assert.equal(buildGeometryValidityFilter([{ geometry_valid: { type: 'boolean' } }], true), '');
});

test('only constrains open_data in NAPL free-photo mode', () => {
    assert.equal(buildNaplOpenDataFilter(true), 'open_data = TRUE');
    assert.equal(buildNaplOpenDataFilter(false), '');
});

test('builds the editable NAPL geometry-validity filter', () => {
    const selection = DEFAULT_NAPL_GEOMETRY_VALID_FILTER;
    assert.equal(buildNaplGeometryValidityFilter([selection]), 'geometry_valid = TRUE');
    assert.equal(buildNaplGeometryValidityFilter([{ ...selection, value: false }]), 'geometry_valid = FALSE');
    assert.equal(buildNaplGeometryValidityFilter([{ ...selection, operation: undefined, value: undefined }]), '');
    assert.equal(buildNaplGeometryValidityFilter([]), '');
    assert.deepEqual(buildQueryableFilterClauses([selection], { geometry_valid: { type: 'boolean' } }), []);
});

test('omits geometry_valid if any searched collection does not advertise it', () => {
    assert.equal(buildGeometryValidityFilter([
        { geometry_valid: { type: 'boolean' } },
        { platform: { type: 'string' } },
    ]), '');
    assert.equal(buildGeometryValidityFilter([
        { platform: { type: 'string' } },
        { geometry_valid: { type: 'boolean' } },
    ]), '');
    assert.equal(buildGeometryValidityFilter([
        { geometry_valid: { type: 'boolean' } },
        {},
    ]), '');
});

test('adds geometry_valid only when every searched collection advertises a boolean queryable', () => {
    assert.equal(buildGeometryValidityFilter([
        { geometry_valid: { type: 'boolean' } },
        { geometry_valid: { type: ['boolean', 'null'] } },
    ]), 'geometry_valid = TRUE');
    assert.equal(buildGeometryValidityFilter([
        { geometry_valid: { type: 'boolean' } },
        { geometry_valid: { type: 'string' } },
    ]), '');
    assert.equal(buildGeometryValidityFilter([{}, {}]), '');
    assert.equal(buildGeometryValidityFilter([]), '');
});

test('builds the NAPL thumbnail-availability filter from its editable boolean choice', () => {
    const queryables = { order_key: { type: 'string' } };
    const any = [{ id: NAPL_THUMBNAIL_FILTER_FIELD, fieldKey: NAPL_THUMBNAIL_FILTER_FIELD }];
    const available = [{ id: NAPL_THUMBNAIL_FILTER_FIELD, fieldKey: NAPL_THUMBNAIL_FILTER_FIELD, type: 'boolean', operation: '=', value: true }];
    const unavailable = [{ id: NAPL_THUMBNAIL_FILTER_FIELD, fieldKey: NAPL_THUMBNAIL_FILTER_FIELD, type: 'boolean', operation: '=', value: false }];

    assert.equal(buildNaplThumbnailAvailableFilter(any, queryables), '');
    assert.equal(buildNaplThumbnailAvailableFilter(available, queryables), 'order_key IS NOT NULL');
    assert.equal(buildNaplThumbnailAvailableFilter(unavailable, queryables), 'order_key IS NULL');
    assert.equal(buildNaplThumbnailAvailableFilter(available, {}), '');
});

test('rejects explicitly invalid, missing, empty, or non-finite geometries', () => {
    const point = { type: 'Point', coordinates: [0, 0] } as GeoJSON.Point;
    const properties = { geometry_valid: false };

    assert.equal(hasUsableItemGeometry({ geometry: point, properties }), false);
    assert.equal(hasUsableItemGeometry({ geometry: null, properties: {} }), false);
    assert.equal(hasUsableItemGeometry({
        geometry: { type: 'GeometryCollection', geometries: [] }, properties: {},
    }), false);
    assert.equal(hasUsableItemGeometry({
        geometry: { type: 'Point', coordinates: [Number.NaN, 0] }, properties: {},
    }), false);
    assert.equal(hasUsableItemGeometry({ geometry: point, properties: {} }), true);
    assert.equal(hasUsableItemGeometry({ geometry: point, properties: {} }, true), false);
    assert.equal(hasUsableItemGeometry({ geometry: point, properties: { geometry_valid: true } }, true), true);
});

test('can keep geometry-invalid records in NAPL search results while retaining existing geometry filtering elsewhere', () => {
    const point = { type: 'Point', coordinates: [0, 0] } as GeoJSON.Point;
    const items = [
        { id: 'invalid', collection: 'NAPL', properties: { geometry_valid: false }, geometry: point },
        { id: 'valid', collection: 'NAPL', properties: { geometry_valid: true }, geometry: point },
    ] as STACItem[];
    const validityCollections = new Set(['NAPL']);

    assert.deepEqual(getSearchResultItems(items, true, validityCollections), items);
    assert.deepEqual(getSearchResultItems(items, false, validityCollections), [items[1]]);
});