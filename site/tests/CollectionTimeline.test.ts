import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getCollectionTimelineScale, getCollectionTimelineSegments, getTimelineHighlightSegments, timelineDayFromDate, timelineDayToDate } from '../src/utils/CollectionTimeline.ts';
import type { STACCollection } from '../src/types.ts';

process.env.TZ = 'UTC';

const collection = (id: string, interval: Array<[string | null, string | null]>): STACCollection =>
  ({ id, description: '', links: [], extent: { temporal: { interval } } });
const day = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000);
const present = day('2026-12-05');

test('uses a shared day scale for selected collections and manual dates', () => {
  const first = collection('first', [['1920-01-01T00:00:00Z', '2008-12-31T23:59:59Z']]);
  const second = collection('second', [['1995-01-01T00:00:00Z', null]]);
  const scale = getCollectionTimelineScale([first, second], [day('1900-01-01'), day('2030-01-01')], present);
  assert.deepEqual(scale, { start: day('1900-01-01'), end: day('2030-01-01'), present });
  assert.equal(getCollectionTimelineSegments(first, scale!).length, 1);
  const ongoing = getCollectionTimelineSegments(second, scale!)[0];
  assert.ok(ongoing.left > 0);
  assert.ok(ongoing.left + ongoing.width < 100);
});

test('handles unknown, malformed, reversed and point extents without inventing a timeline', () => {
  assert.equal(getCollectionTimelineScale([collection('unknown', [[null, null]])], [], present), null);
  assert.equal(getCollectionTimelineScale([collection('invalid', [['invalid', null]])], [], present), null);
  assert.equal(getCollectionTimelineScale([collection('reversed', [['2020-01-01', '2010-01-01']])], [], present), null);
  const point = collection('point', [['2000-01-01', '2000-01-01']]);
  const scale = getCollectionTimelineScale([point], [], present)!;
  assert.ok(scale.start < day('2000-01-01') && scale.end > day('2000-01-01'));
  assert.ok(getCollectionTimelineSegments(point, scale)[0].width > 0);
});

test('converts calendar days without daylight-saving or short-year shifts', () => {
  for (const date of ['0001-01-01', '1900-01-01', '2024-02-29', '2026-03-08', '9999-12-31']) {
    assert.equal(timelineDayToDate(day(date)), date);
  }
  const local = new Date(0);
  local.setFullYear(2026, 2, 8);
  local.setHours(15, 30, 0, 0);
  assert.equal(timelineDayToDate(timelineDayFromDate(local)), '2026-03-08');
});

test('places UTC extents on the local calendar day used by date inputs', () => {
  process.env.TZ = 'America/Toronto';
  try {
    const item = collection('local', [['2020-01-01T00:00:00Z', '2020-01-03T00:00:00Z']]);
    const scale = getCollectionTimelineScale([item], [], present)!;
    assert.equal(timelineDayToDate(scale.start), '2019-12-31');
    assert.equal(timelineDayToDate(scale.end), '2020-01-02');
  } finally {
    process.env.TZ = 'UTC';
  }
});

test('highlights only collection coverage intersecting the selected date range', () => {
  const scale = { start: 0, end: 100, present: 100 };
  const segments = [{ left: 10, width: 20 }, { left: 50, width: 30 }];
  assert.deepEqual(getTimelineHighlightSegments(segments, scale, 20, 60), [
    { left: 20, width: 10 }, { left: 50, width: 10 },
  ]);
  assert.deepEqual(getTimelineHighlightSegments(segments, scale, 31, 49), []);
  assert.deepEqual(getTimelineHighlightSegments(segments, scale, 0, 100), segments);
  assert.deepEqual(getTimelineHighlightSegments(segments, scale, 60, 60), [{ left: 60, width: 0.5 }]);
});
