import { area, bbox, booleanDisjoint, booleanValid, feature, featureCollection, intersect } from '@turf/turf';
import type { STACItem } from '../types';

type Footprint = GeoJSON.Polygon | GeoJSON.MultiPolygon;

export interface InsarPair {
  first: STACItem;
  second: STACItem;
  overlap: number;
  days: number;
  satellite: string;
  orbit: number;
  beam: string;
  polarizations: string[];
}

export interface InsarResults {
  pairs: InsarPair[];
  stacks: InsarStack[];
  examined: number;
  excluded: number;
  incomplete: boolean;
}

export interface InsarStack {
  items: STACItem[];
  pairs: InsarPair[];
  satellite: string;
  orbit: number;
  beam: string;
  polarizations: string[];
}

export function stackBeamModes(stack: InsarStack): string[] {
  return [...new Set(stack.items.map(item => item.properties.beam_mode_type ?? item.properties.beam_mode)
    .filter((mode): mode is string => typeof mode === 'string' && !!mode.trim())
    .map(mode => mode.trim()))].sort();
}

export function groupInsarStacks(pairs: InsarPair[]): InsarStack[] {
  const items = new Map<string, STACItem>();
  const matches = new Map<string, Map<string, InsarPair>>();
  for (const pair of pairs) {
    items.set(pair.first.id, pair.first);
    items.set(pair.second.id, pair.second);
    for (const [first, second] of [[pair.first.id, pair.second.id], [pair.second.id, pair.first.id]]) {
      if (!matches.has(first)) matches.set(first, new Map());
      matches.get(first)!.set(second, pair);
    }
  }
  const ordered = [...items.values()].sort((a, b) =>
    Date.parse(String(a.properties.datetime)) - Date.parse(String(b.properties.datetime)) || a.id.localeCompare(b.id));
  const groups: STACItem[][] = [];
  for (const item of ordered) {
    const group = groups.find(candidate => candidate.every(member => matches.get(item.id)?.has(member.id)));
    if (group) group.push(item);
    else groups.push([item]);
  }
  return groups.filter(group => group.length > 1).map(group => {
    const stackPairs = group.flatMap((item, index) =>
      group.slice(index + 1).map(other => matches.get(item.id)!.get(other.id)!));
    const { satellite, orbit, beam, polarizations } = stackPairs[0];
    return { items: group, pairs: stackPairs, satellite, orbit, beam, polarizations };
  });
}

interface Candidate {
  item: STACItem;
  footprint: GeoJSON.Feature<Footprint>;
  area: number;
  time: number;
  satellite: string;
  orbit: number;
  beam: string;
  polarizations: string[];
  key: string;
}

export function findInsarPairs(items: STACItem[], minimumOverlap: number, definitiveOnly: boolean) {
  if (!Number.isFinite(minimumOverlap) || minimumOverlap < 0 || minimumOverlap > 100) {
    throw new Error('Invalid overlap threshold');
  }
  const candidates: Candidate[] = [];
  let excluded = 0;
  const seen = new Set<string>();

  for (const item of items) {
    const identity = JSON.stringify([item.collection, item.id]);
    if (seen.has(identity)) continue;
    seen.add(identity);
    const p = item.properties;
    const satellite = p?.satellite_id;
    const orbit = p?.['sat:relative_orbit'];
    const direction = p?.['sat:orbit_state'];
    const beam = p?.beam_mnemonic;
    const rawPolarizations: unknown = p?.['sar:polarizations'];
    const polarizations = Array.isArray(rawPolarizations) && rawPolarizations.every(value => typeof value === 'string' && value.trim())
      ? [...new Set<string>(rawPolarizations.map(value => value.trim().toUpperCase()))].sort()
      : [];
    const time = typeof p?.datetime === 'string' ? Date.parse(p.datetime) : NaN;
    const geometry = item.geometry;
    if (item.collection !== 'RCMImageProducts' || p?.['product:type'] !== 'SLC'
      || (definitiveOnly && p.orbit_data_source !== 'Definitive')
      || typeof satellite !== 'string' || !satellite.trim()
      || typeof orbit !== 'number' || !Number.isInteger(orbit) || orbit < 1
      || (direction !== 'ascending' && direction !== 'descending')
      || typeof beam !== 'string' || !beam.trim() || polarizations.length === 0
      || !Number.isFinite(time) || !geometry || (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon')) {
      excluded += 1;
      continue;
    }

    const footprint = feature(geometry);
    const bounds = bbox(footprint);
    const footprintArea = area(footprint);
    if (!bounds.every(Number.isFinite) || bounds[2] - bounds[0] > 180
      || !Number.isFinite(footprintArea) || footprintArea <= 0 || !booleanValid(footprint)) {
      excluded += 1;
      continue;
    }
    candidates.push({
      item, footprint, area: footprintArea, time, satellite, orbit, beam, polarizations,
      key: JSON.stringify([satellite, orbit, direction, beam, polarizations]),
    });
  }

  const groups = new Map<string, Candidate[]>();
  for (const candidate of candidates) {
    const group = groups.get(candidate.key) ?? [];
    group.push(candidate);
    groups.set(candidate.key, group);
  }
  const pairs: InsarPair[] = [];
  for (const group of groups.values()) {
    group.sort((a, b) => a.time - b.time);
    for (let i = 0; i < group.length; i += 1) {
      for (let j = i + 1; j < group.length; j += 1) {
        const first = group[i];
        const second = group[j];
        if (first.time === second.time || booleanDisjoint(first.footprint, second.footprint)) continue;
        const intersection = intersect(featureCollection([first.footprint, second.footprint]));
        if (!intersection) continue;
        const overlap = Math.min(100, 100 * area(intersection) / Math.max(first.area, second.area));
        // Avoid rejecting an exact threshold because of floating-point rounding.
        if (overlap <= 0 || overlap + 1e-9 < minimumOverlap) continue;
        pairs.push({
          first: first.item, second: second.item, overlap,
          days: (second.time - first.time) / 86_400_000,
          satellite: first.satellite, orbit: first.orbit, beam: first.beam, polarizations: first.polarizations,
        });
      }
    }
  }
  return { pairs, excluded, examined: seen.size };
}
