import axios from 'axios';
import type { StacSearchParams, StacSearchService } from './StacSearchService';

const PAGE_SIZE = 50;
const MAX_PAGES = 5;
const MAX_PRODUCTS = PAGE_SIZE * MAX_PAGES;

export async function searchInsarCandidates(
  service: Pick<StacSearchService, 'search' | 'nextPage' | 'getLoadedItems'>,
  params: StacSearchParams,
  definitiveOnly: boolean,
  getHeaders: () => Promise<Record<string, string>>,
  isCurrent: () => boolean,
  onProgress: (count: number) => void,
) {
  const checkCurrent = () => {
    if (!isCurrent()) throw new axios.CanceledError();
  };
  const headers = await getHeaders();
  checkCurrent();
  const searchParams: StacSearchParams = {
    ...params,
    limit: PAGE_SIZE,
    filter: [params.filter && `(${params.filter})`, `"product:type" = 'SLC'`,
      definitiveOnly && "orbit_data_source = 'Definitive'"].filter(Boolean).join(' AND '),
  };
  let page = await service.search(searchParams, headers);
  checkCurrent();
  onProgress(service.getLoadedItems().length);
  for (let count = 1; count < MAX_PAGES && page.hasNext && service.getLoadedItems().length < MAX_PRODUCTS; count += 1) {
    page = await service.nextPage(getHeaders);
    checkCurrent();
    onProgress(service.getLoadedItems().length);
  }
  const items = service.getLoadedItems();
  return { items: items.slice(0, MAX_PRODUCTS), incomplete: page.hasNext || items.length > MAX_PRODUCTS };
}
