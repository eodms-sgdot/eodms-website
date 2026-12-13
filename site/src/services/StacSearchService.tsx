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

/**
 *
 */
export class StacSearchService {
  private stacEndpoint: string;
  private urlHistory: string[] = [];
  private currentPage: number = 0;
  private nextUrl: string | null = null;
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
  ): Promise<StacSearchResult> {

    headers["Accept"] = "application/geo+json";

    this.abortController?.abort();
    const controller = new AbortController();
    this.abortController = controller;

    const response = await axios.get<{
      features: STACItem[];
      links: { rel: string; href: string }[];
      numberMatched: number | null;
    }>(url, { headers, withCredentials: true, signal: controller.signal }).finally(() => {
      if (this.abortController === controller) this.abortController = null;
    });

    this.nextUrl =
      response.data.links?.find((l) => l.rel === "next")?.href ?? null;

    return {
      items: response.data.features,
      nextUrl: this.nextUrl,
      currentPage: this.currentPage,
      totalDiscoveredPages: this.urlHistory.length,
      hasNext: !!this.nextUrl,
      hasPrevious: this.currentPage > 1,
      numberMatched: response.data.numberMatched ?? null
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
    const requestId = ++this.searchRequestId;
    const initialUrl = await this.getSearchUrl(params);
    const previous = { urlHistory: this.urlHistory, currentPage: this.currentPage, nextUrl: this.nextUrl };
    this.urlHistory = [initialUrl];
    this.currentPage = 1;
    this.nextUrl = null;

    try {
      const response = await this.fetch(initialUrl, headers);
      this.numberMatched = response.numberMatched;
      return response;
    } catch (e) {
      // Keep paging consistent with the results still on screen.
      if (requestId === this.searchRequestId) Object.assign(this, previous);
      throw e;
    }
  }

  async searchItem(collection: string, uuid: string, headers: Record<string, string>): Promise<StacSearchResult> {
    this.abortController?.abort();
    const controller = new AbortController();
    this.abortController = controller;
    const response = await axios.get<STACItem>(buildItemUrl(this.stacEndpoint, collection, uuid), {
      headers: { ...headers, Accept: "application/geo+json" },
      withCredentials: true,
      signal: controller.signal,
    }).finally(() => {
      if (this.abortController === controller) this.abortController = null;
    });
    return {
      items: [response.data], nextUrl: null, currentPage: 1, totalDiscoveredPages: 1,
      hasNext: false, hasPrevious: false, numberMatched: 1,
    };
  }

  /**
   * Fetches the next page of results.
   */
  async nextPage(headers: Record<string, string>): Promise<StacSearchResult> {
    if (!this.nextUrl) {
      throw new Error("No next page available");
    }

    const previousPage = this.currentPage;
    const nextUrl = this.nextUrl;
    this.currentPage += 1;

    const addedHistoryEntry = this.urlHistory.length < this.currentPage;
    if (addedHistoryEntry) {
      this.urlHistory.push(nextUrl);
    }

    try {
      const result = await this.fetch(nextUrl, headers);
      if (result.items.length === 0 && !result.hasNext) {
        this.currentPage = previousPage;
        if (addedHistoryEntry) this.urlHistory.pop();
        this.nextUrl = null;
        return {
          ...result,
          nextUrl: null,
          currentPage: previousPage,
          totalDiscoveredPages: this.urlHistory.length,
          hasNext: false,
          hasPrevious: previousPage > 1,
        };
      }

      return result;
    } catch (error) {
      this.currentPage = previousPage;
      if (addedHistoryEntry) this.urlHistory.pop();
      this.nextUrl = nextUrl;
      throw error;
    }
  }

  /**
   * Fetches the previous page of results.
   */
  async previousPage(
    headers: Record<string, string>,
  ): Promise<StacSearchResult> {
    if (this.currentPage <= 1) {
      throw new Error("No previous page available");
    }

    this.currentPage -= 1;

    return this.fetch(this.urlHistory[this.currentPage - 1], headers);
  }

  /**
   * Navigates to a specific previously visited page.
   */
  async goToPage(
    page: number,
    headers: Record<string, string>,
  ): Promise<StacSearchResult> {
    if (page < 1 || page > this.urlHistory.length) {
      throw new Error(`Page ${page} is not available`);
    }

    this.currentPage = page;

    return this.fetch(this.urlHistory[page - 1], headers);
  }

  /**
   * Updates the STAC endpoint, resetting all state.
   */
  setEndpoint(stacEndpoint: string, onSortingSupportResolved?: (supports: boolean) => void,
      onSearchSupportResolved?: (supports: boolean) => void): void {
    this.searchRequestId += 1;
    this.stacEndpoint = stacEndpoint;
    this.urlHistory = [];
    this.currentPage = 0;
    this.nextUrl = null;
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
    this.searchRequestId += 1;
    this.urlHistory = [];
    this.currentPage = 0;
    this.nextUrl = null;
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
