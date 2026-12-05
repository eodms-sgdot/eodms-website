
/**
 * Field names for session values.
 */
export const fields = {

    language: "language",
    stacEndpoint: "stac-url",
    displayMode: "display-mode",
    baseMap: "basemap",
    thumbnailOpacity: "thumbnail-opacity",
    
    filters: "filters",
    searchLimit: "searchLimit",
    searchTemporal: "searchTemporal",
    searchStartDate: "searchStartDate",
    searchEndDate: "searchEndDate",
    sortBy: "sortBy",
    locationSearchProvider: "search-provider",

    username: "username",
    token: "auth-token",
    authSource: "auth-token-aaa-source",
    decodedToken: "auth-token-decoded",
    expiry: "auth-token-expiry",
    refreshToken: "refresh-token",
    refreshExpiry: "refresh-token-expiry",
    collectionsCache: "collections-cache",
}

export function getThumbnailOpacity(storage: Pick<Storage, 'getItem'>): number {
    const saved = storage.getItem(fields.thumbnailOpacity);
    if (saved === null) return 80;
    const value = saved.trim() === '' ? NaN : Number(saved);
    if (Number.isInteger(value) && value >= 0 && value <= 100) return value;
    console.warn('Invalid saved thumbnail opacity; using the default of 80%.');
    return 80;
}

export function recordAuthSource(
    storage: Pick<Storage, 'setItem'>,
    endpointUrl: string,
    proxyUpstream: unknown,
    proxyEnvironment: unknown,
    usesLocalProxy: boolean,
) {
    const url = usesLocalProxy
        ? typeof proxyUpstream === 'string' && proxyUpstream ? proxyUpstream : null
        : endpointUrl;
    const environment = usesLocalProxy && typeof proxyEnvironment === 'string' && proxyEnvironment
        ? proxyEnvironment : null;
    storage.setItem(fields.authSource, JSON.stringify({ url, environment }));
}