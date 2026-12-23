export interface StacSearchParams {
  bbox?: [number, number, number, number];
  collections: string[];
  limit: number;
  datetime?: string;
  filter?: string;
  spatialPredicates?: string[];
  sortby?: string;
}

export const MAX_SEARCH_URL_LENGTH = 3500;

export class SearchUrlTooLongError extends Error {}

export function spatialFilter(predicates: string[]): string {
  return predicates.length === 1 ? predicates[0] : `(${predicates.join(' OR ')})`;
}

export function buildStacSearchUrl(
  endpoint: string,
  params: StacSearchParams,
  supportsSearch: boolean,
  supportsSorting: boolean,
): string {
  const query = new URLSearchParams();
  if (supportsSearch) query.set('collections', params.collections.join(','));
  if (params.bbox) query.set('bbox', params.bbox.join(','));
  query.set('limit', String(params.limit));

  if (params.datetime) query.set('datetime', params.datetime);
  const filter = [params.filter && params.spatialPredicates?.length ? `(${params.filter})` : params.filter,
    params.spatialPredicates?.length ? spatialFilter(params.spatialPredicates) : undefined]
    .filter(Boolean).join(' AND ');
  if (filter) {
    query.set('filter-lang', 'cql2-text');
    query.set('filter', filter);
  }
  if (params.sortby && supportsSorting) query.set('sortby', params.sortby);

  const path = supportsSearch ? '/search' : `/collections/${params.collections[0]}/items`;
  return `${endpoint}${path}?${query}`;
}

export function buildStacSearchUrls(
  endpoint: string,
  params: StacSearchParams,
  supportsSearch: boolean,
  supportsSorting: boolean,
  baseUrl: string,
): string[] {
  const build = (predicates: string[] | undefined) => new URL(buildStacSearchUrl(endpoint,
    { ...params, spatialPredicates: predicates }, supportsSearch, supportsSorting), baseUrl).href;
  const full = build(params.spatialPredicates);
  if (full.length <= MAX_SEARCH_URL_LENGTH || !params.spatialPredicates?.length) return [full];
  const urls: string[] = [];
  let chunk: string[] = [];
  for (const predicate of params.spatialPredicates) {
    const candidate = [...chunk, predicate];
    if (build(candidate).length <= MAX_SEARCH_URL_LENGTH) {
      chunk = candidate;
      continue;
    }
    if (!chunk.length) throw new SearchUrlTooLongError();
    urls.push(build(chunk));
    chunk = [predicate];
    if (build(chunk).length > MAX_SEARCH_URL_LENGTH) throw new SearchUrlTooLongError();
  }
  if (chunk.length) urls.push(build(chunk));
  return urls;
}

export function formatStacSearchUrlForCopy(url: string): string {
  const parsed = new URL(url);
  const queryStart = parsed.href.indexOf('?');
  const hashStart = parsed.href.indexOf('#');
  const base = parsed.href.slice(0, queryStart >= 0 ? queryStart : hashStart >= 0 ? hashStart : undefined);
  const query = Array.from(parsed.searchParams, ([key, value]) => {
    const readableValue = value.replace(/[&+#%\u0000-\u001f\u007f]/g, character => encodeURIComponent(character));
    return `${encodeURIComponent(key)}=${readableValue}`;
  }).join('&');
  return `${base}${query ? `?${query}` : ''}${parsed.hash}`;
}