export interface StacSearchParams {
  bbox?: [number, number, number, number];
  collections: string[];
  limit: number;
  datetime?: string;
  filter?: string;
  sortby?: string;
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
  if (params.filter) {
    query.set('filter-lang', 'cql2-text');
    query.set('filter', params.filter);
  }
  if (params.sortby && supportsSorting) query.set('sortby', params.sortby);

  const path = supportsSearch ? '/search' : `/collections/${params.collections[0]}/items`;
  return `${endpoint}${path}?${query}`;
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