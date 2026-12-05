import type { STACCollection } from '../types';

const DAY_MS = 86400000;
const MIN_DAY = -719162;
const MAX_DAY = 2932896;

export interface CollectionTimelineScale {
  start: number;
  end: number;
  present: number;
}

export const timelineDayFromDate = (date: Date): number => {
  const utc = new Date(0);
  utc.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());
  utc.setUTCHours(0, 0, 0, 0);
  return Math.floor(utc.getTime() / DAY_MS);
};

export const timelineDayToDate = (day: number): string => {
  const date = new Date(day * DAY_MS);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${String(date.getUTCFullYear()).padStart(4, '0')}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
};

const extentDay = (value: string, present: number): number => {
  const time = Date.parse(value);
  const day = Number.isFinite(time) ? timelineDayFromDate(new Date(time)) : NaN;
  return Number.isFinite(day) && day >= MIN_DAY && day <= MAX_DAY ? Math.min(day, present) : NaN;
};

export const getCollectionTimelineScale = (
  collections: STACCollection[],
  selectedDays: number[] = [],
  present = timelineDayFromDate(new Date()),
): CollectionTimelineScale | null => {
  const intervals = collections.flatMap(collection => collection.extent?.temporal?.interval ?? [])
    .map(([start, end]) => ({
      start: start === null ? null : extentDay(start, present),
      end: end === null ? null : extentDay(end, present),
    }))
    .filter(interval =>
      (interval.start === null || Number.isFinite(interval.start)) &&
      (interval.end === null || Number.isFinite(interval.end)) &&
      (interval.start === null || interval.end === null || interval.start <= interval.end),
    );
  const starts = intervals.flatMap(interval => interval.start === null ? [] : [interval.start]);
  const ends = intervals.flatMap(interval => interval.end === null ? [] : [interval.end]);
  if (!starts.length && !ends.length) return null;

  const start = Math.min(...starts, ...ends, ...selectedDays);
  const end = Math.max(...starts, ...ends, ...selectedDays,
    ...(intervals.some(interval => interval.end === null) ? [present] : []));
  if (start === end) {
    return { start: Math.max(MIN_DAY, start - 365), end: Math.min(MAX_DAY, end + 365), present };
  }
  return { start, end, present };
};

export const getCollectionTimelineSegments = (collection: STACCollection, scale: CollectionTimelineScale) =>
  (collection.extent?.temporal?.interval ?? []).flatMap(([start, end]) => {
    const startDay = start === null ? scale.start : extentDay(start, scale.present);
    const endDay = end === null ? scale.present : extentDay(end, scale.present);
    if (!Number.isFinite(startDay) || !Number.isFinite(endDay) || startDay > endDay) return [];
    const left = Math.max(0, Math.min(99.5, (startDay - scale.start) / (scale.end - scale.start) * 100));
    const right = Math.max(left, Math.min(100, (endDay - scale.start) / (scale.end - scale.start) * 100));
    return [{ left, width: Math.min(100 - left, Math.max(0.5, right - left)) }];
  });

export const getTimelineHighlightSegments = (
  segments: Array<{ left: number; width: number }>,
  scale: CollectionTimelineScale,
  startDay: number,
  endDay: number,
) => {
  const start = Math.max(0, Math.min(100, (startDay - scale.start) / (scale.end - scale.start) * 100));
  const end = Math.max(0, Math.min(100, (endDay - scale.start) / (scale.end - scale.start) * 100));
  const selectionStart = start === end ? Math.min(start, 99.5) : start;
  const selectionEnd = start === end ? Math.min(100, start + 0.5) : end;
  return segments.flatMap(segment => {
    const left = Math.max(segment.left, selectionStart);
    const right = Math.min(segment.left + segment.width, selectionEnd);
    return right > left ? [{ left, width: right - left }] : [];
  });
};
