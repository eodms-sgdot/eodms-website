import axios from "axios";
import type { STACItem } from "../types";
import { buildStacSearchUrl, type StacSearchParams } from "../utils/StacSearchUrl";
import { buildItemUrl } from "../utils/ItemLink";
export type { StacSearchParams } from "../utils/StacSearchUrl";

export interface StacSearchResult {
  items: STACItem[];
  nextUrl: string | null;
  currentPage: number;
  totalDiscoveredPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
  numberMatched: number | null;
}

interface CachedPage {
  items: STACItem[];
  nextUrl: string | null;
  numberMatched: number | null;
}

/**
 *
 */
export class StacSearchService {
  private stacEndpoint: string;
  private pages: CachedPage[] = [];
  private currentPage: number = 0;
  private numberMatched: number | null = null;
  private supportsSorting: boolean = false;
  private supportsSearch: boolean = false;
  private _sortingSupportPromise: Promise<void>;
  private _searchSupportPromise: Promise<void>;
  private abortController: AbortController | null = null;
  private searchRequestId = 0;

  constructor(stacEndpoint: string, onSortingSupportResolved?: (supports: boolean) => void, 
      onSearchSupportResolved?: (supports: boolean) => void) {

    this.stacEndpoint = stacEndpoint;
    this._sortingSupportPromise = this.checkSortingSupport(onSortingSupportResolved);
    this._searchSupportPromise = this.checkSearchSupport(onSearchSupportResolved);
  }

  /**
   * Checks to see if the STAC endpoint supports sorting.
   * 
   * @param onResult 
   */
  private async checkSortingSupport(onResult?: (supports: boolean) => void): Promise<void> {
    try {
      const response = await axios.get<{ conformsTo: string[] }>(this.stacEndpoint, {withCredentials: true });
      this.supportsSorting = response.data.conformsTo?.some(c =>
        c.toLowerCase().includes('sort')
      ) ?? false;
    } catch {
      this.supportsSorting = false;
    }
    
    onResult?.(this.supportsSorting);
  }

  /**
   * Checks to see if the STAC endpoint supports a /search endpoint.
   * 
   * @param onResult 
   */
  private async checkSearchSupport(onResult?: (supports: boolean) => void): Promise<void> {
    try {
      const response = await axios.get<{ conformsTo: string[] }>(this.stacEndpoint, {withCredentials: true });
      this.supportsSearch = response.data.conformsTo?.some(c =>
        c.toLowerCase().includes('item-search')
      ) ?? false;
    } catch {
      this.supportsSearch = false;
    }
    
    onResult?.(this.supportsSearch);
  }

  /**
   * Executes a GET request against the given URL and returns the result.
   */
  private async fetch(
    url: string,
    headers: Record<string, string>,
    requestId: number,
  ): Promise<CachedPage> {

    const controller = new AbortController();
    this.abortController = controller;

    const response = await axios.get<{
      features: STACItem[];
      links: { rel: string; href: string }[];
      numberMatched: number | null;
    }>(url, { headers: { ...headers, Accept: "application/geo+json" }, withCredentials: true, signal: controller.signal }).finally(() => {
      if (this.abortController === controller) this.abortController = null;
    });

    if (requestId !== this.searchRequestId) throw new axios.CanceledError();

    return {
      items: response.data.features,
      nextUrl: response.data.links?.find((l) => l.rel === "next")?.href ?? null,
      numberMatched: response.data.numberMatched ?? null
    };
  }

  private pageResult(page: number): StacSearchResult {
    const cached = this.pages[page - 1];
    return {
      ...cached,
      currentPage: page,
      totalDiscoveredPages: this.pages.length,
      hasNext: !!cached.nextUrl,
      hasPrevious: page > 1,
    };
  }

  /**
   * Starts a new search, resetting all paging state.
   */
  async getSearchUrl(params: StacSearchParams): Promise<string> {
    await this._sortingSupportPromise;
    await this._searchSupportPromise;
    const url = buildStacSearchUrl(this.stacEndpoint, params, this.supportsSearch, this.supportsSorting);
    return new URL(url, window.location.href).href;
  }

  async search(
    params: StacSearchParams,
    headers: Record<string, string>,
  ): Promise<StacSearchResult> {
    this.cancel();
    const requestId = this.searchRequestId;
    const initialUrl = await this.getSearchUrl(params);
    if (requestId !== this.searchRequestId) throw new axios.CanceledError();
    const page = await this.fetch(initialUrl, headers, requestId);
    this.pages = [page];
    this.currentPage = 1;
    this.numberMatched = page.numberMatched;
    return this.pageResult(1);
  }

  async searchItem(collection: string, uuid: string, headers: Record<string, string>): Promise<StacSearchResult> {
    this.cancel();
    const requestId = this.searchRequestId;
    const controller = new AbortController();
    this.abortController = controller;
    const response = await axios.get<STACItem>(buildItemUrl(this.stacEndpoint, collection, uuid), {
      headers: { ...headers, Accept: "application/geo+json" },
      withCredentials: true,
      signal: controller.signal,
    }).finally(() => {
      if (this.abortController === controller) this.abortController = null;
    });
    if (requestId !== this.searchRequestId) throw new axios.CanceledError();
    this.pages = [{ items: [response.data], nextUrl: null, numberMatched: 1 }];
    this.currentPage = 1;
    this.numberMatched = 1;
    return this.pageResult(1);
  }

  /**
   * Fetches the next page of results.
   */
  async nextPage(getHeaders: () => Promise<Record<string, string>>): Promise<StacSearchResult> {
    const page = this.pages[this.currentPage - 1];
    if (!page?.nextUrl) {
      throw new Error("No next page available");
    }

    this.cancel();
    const requestId = this.searchRequestId;
    if (this.currentPage < this.pages.length) {
      this.currentPage += 1;
      return this.pageResult(this.currentPage);
    }

    const headers = await getHeaders();
    if (requestId !== this.searchRequestId) throw new axios.CanceledError();
    const next = await this.fetch(page.nextUrl, headers, requestId);
    if (next.items.length === 0 && !next.nextUrl) {
      page.nextUrl = null;
      return { ...this.pageResult(this.currentPage), items: [] };
    }
    this.pages.push(next);
    this.currentPage += 1;
    return this.pageResult(this.currentPage);
  }

  /**
   * Fetches the previous page of results.
   */
  async previousPage(): Promise<StacSearchResult> {
    if (this.currentPage <= 1) {
      throw new Error("No previous page available");
    }

    return this.goToPage(this.currentPage - 1);
  }

  /**
   * Navigates to a specific previously visited page.
   */
  async goToPage(
    page: number,
  ): Promise<StacSearchResult> {
    if (!Number.isInteger(page) || page < 1 || page > this.pages.length) {
      throw new Error(`Page ${page} is not available`);
    }

    this.cancel();
    this.currentPage = page;
    return this.pageResult(page);
  }

  getLoadedItems(): STACItem[] {
    return this.pages.flatMap(page => page.items);
  }

  /**
   * Updates the STAC endpoint, resetting all state.
   */
  setEndpoint(stacEndpoint: string, onSortingSupportResolved?: (supports: boolean) => void,
      onSearchSupportResolved?: (supports: boolean) => void): void {
    this.reset();
    this.stacEndpoint = stacEndpoint;
    this.supportsSorting = false;
    this.supportsSearch = false;
    this._sortingSupportPromise = this.checkSortingSupport(onSortingSupportResolved);
    this._searchSupportPromise = this.checkSearchSupport(onSearchSupportResolved);
  }

  /**
   * Aborts the in-flight request, if any. The awaiting call rejects with an axios cancel error.
   */
  cancel(): void {
    this.searchRequestId += 1;
    this.abortController?.abort();
    this.abortController = null;
  }

  /**
   * Re-initializes the current service information.
   */
  reset(): void {
    this.cancel();
    this.pages = [];
    this.currentPage = 0;
    this.numberMatched = null;
  }

  /**
   * Returns the number of items matched in the initial query. 
   * @returns the number of items matched in the initial query. 
   */
  getNumberMatched(): number | null {
    return this.numberMatched;
}
}
