import React, { useEffect, useState, useContext, useCallback, useMemo, useRef } from 'react';
import { Box, Typography, Checkbox, FormGroup, Divider, Select, MenuItem, FormControl, InputLabel, CircularProgress, Button, IconButton, Tooltip, Badge, Alert, Snackbar, Chip, ToggleButton, ToggleButtonGroup } from '@mui/material';
import axios from 'axios';
import { AppContext } from '../AppContext';
import type { STACCollection } from '../types'; 
import type { TranslationKey } from '../i18n';
import FilterIcon from '@mui/icons-material/FilterAlt';
import FilterPanel from './filters/FilterPanel';
import DatePicker from './datepicker/DatePicker';
import { getCollection, getCollections } from '../services/StacService';
import { fields } from '../session';
import { isTemporalFilterField } from '../utils/FilterBuilder';
import Blind from './Blind';
import SearchIcon from '@mui/icons-material/Search';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import NaplWelcome from './NaplWelcome';
import { getCollectionTags } from '../utils/CollectionTags';
import { isCollectionSelected, toggleCollectionSelection } from '../utils/CollectionSelection';

/**
 * Properties for the SearchPanel component.
 */
export interface SearchPanelProps {
  /** The current URL of the STAC catalog API */
  stacEndpoint: string;
  /** Collection ID enforced by a fixed-collection experience */
  fixedCollectionId?: string;
  /** Show the NAPL collection mode selector above Search */
  showNaplCollectionToggle?: boolean;
  /** Whether the NAPL experience is searching open-data products */
  naplOpenData: boolean;
  /** Change whether the NAPL experience searches open-data products */
  onNaplOpenDataChange: (openData: boolean) => void;
  /** Array of collections currently selected by the user */
  selectedCollections: STACCollection[];
  /** State setter for updating the selected collections */
  setSelectedCollections: React.Dispatch<React.SetStateAction<STACCollection[]>>;
  /** Callback when all available collections are loaded */
  onCollectionsLoaded?: (collections: STACCollection[]) => void;
  /** The maximum number of records to return from the STAC search */
  searchLimit: number;
  /** State setter for the search limit */
  setSearchLimit: (limit: number) => void;
  /** The selected predefined temporal range (e.g., 'anytime', '30', 'custom') */
  searchTemporal: string;
  /** State setter for the temporal range selection */
  setSearchTemporal: (val: string) => void;
  /** Custom start date string in YYYY-MM-DD format */
  startDate: string;
  /** State setter for the custom start date */
  setStartDate: (val: string) => void;
  /** Custom end date string in YYYY-MM-DD format */
  endDate: string;
  /** State setter for the custom end date */
  setEndDate: (val: string) => void;
  /** Boolean indicating if the STAC endpoint supports /search */
  supportsSearch: boolean;
  /** Boolean indicating if the STAC endpoint supports sorting */
  supportsSorting: boolean;
  /** The current sort order */
  sortby: string;
  /** State setter for the sort order */
  setSortby: (val: string) => void;
  /** Callback to execute a search */
  executeSearch: () => void;
  getSearchUrl: () => Promise<string>;
}

const getCollectionDateRange = (collection: STACCollection, t: (key: TranslationKey) => string) => {
  const intervals = collection.extent?.temporal?.interval;
  if (!intervals?.length) return null;

  const formatYear = (date: string) => Date.parse(date) > Date.now() ? t('present') : date.slice(0, 4);
  const ranges = intervals.map(([start, end]) => {
    if (!start && !end) return `(${t('anytime')})`;
    return `(${start ? formatYear(start) : '...'} - ${end ? formatYear(end) : t('present')})`;
  });
  return ranges.join('; ');
};

interface CollectionTimelineScale {
  start: number;
  end: number;
  present: number;
}

const getCollectionTimelineScale = (collections: STACCollection[]): CollectionTimelineScale | null => {
  const present = Date.now();
  const intervals = collections.flatMap(collection => collection.extent?.temporal?.interval ?? [])
    .map(([start, end]) => ({
      start: start === null ? null : Math.min(Date.parse(start), present),
      end: end === null ? null : Math.min(Date.parse(end), present),
    }))
    .filter(interval =>
      (interval.start === null || Number.isFinite(interval.start)) &&
      (interval.end === null || Number.isFinite(interval.end)),
    );
  if (intervals.length === 0) return null;

  const starts = intervals.flatMap(({ start }) => start === null ? [] : [start]);
  const ends = intervals.flatMap(({ end }) => end === null ? [] : [end]);
  const start = starts.length ? Math.min(...starts) : ends.length ? Math.min(...ends) : present - 365 * 24 * 60 * 60 * 1000;
  const end = Math.max(start, ...ends, ...(intervals.some(interval => interval.end === null) ? [present] : []));
  if (end === start && end === present) {
    return { start: start - 365 * 24 * 60 * 60 * 1000, end, present };
  }
  return { start, end: end === start ? start + 365 * 24 * 60 * 60 * 1000 : end, present };
};

const getCollectionTimelineSegments = (collection: STACCollection, scale: CollectionTimelineScale) => {
  const duration = scale.end - scale.start;
  return (collection.extent?.temporal?.interval ?? []).flatMap(([start, end]) => {
    const startTime = start === null ? scale.start : Math.min(Date.parse(start), scale.present);
    const endTime = end === null ? scale.present : Math.min(Date.parse(end), scale.present);
    if (!Number.isFinite(startTime) || !Number.isFinite(endTime)) return [];

    const left = Math.max(0, Math.min(100, ((startTime - scale.start) / duration) * 100));
    const right = Math.max(left, Math.min(100, ((endTime - scale.start) / duration) * 100));
    return [{ left, width: Math.max(0.5, right - left) }];
  });
};

/**
 * Sidebar component that fetches available STAC collections and provides 
 * form controls for filtering searches by temporal extent and pagination limits.
 * * @param {SearchPanelProps} props - The properties controlling the form states.
 * @returns {JSX.Element} The rendered Search Panel drawer content.
 */
export default function SearchPanel({ 
  stacEndpoint, fixedCollectionId, showNaplCollectionToggle, naplOpenData, onNaplOpenDataChange, selectedCollections, setSelectedCollections, onCollectionsLoaded,
  searchTemporal, setSearchTemporal, startDate, setStartDate, endDate, setEndDate, supportsSearch,
  supportsSorting, sortby, setSortby, executeSearch, getSearchUrl
}: SearchPanelProps) {
  
  const [collections, setCollections] = useState<STACCollection[]>([]);
  const timelineScale = useMemo(() => getCollectionTimelineScale(collections), [collections]);
  const [loading, setLoading] = useState(false);
  const [copying, setCopying] = useState(false);
  const [collectionInfoId, setCollectionInfoId] = useState<string | null>(null);
  const [copyNotice, setCopyNotice] = useState<{ message: string; severity: 'success' | 'error' } | null>(null);
  const [collectionsError, setCollectionsError] = useState<{ key: TranslationKey; status?: number } | null>(null);
  const {
    authToken,
    setUsername,
    setAuthToken,
    setAuthExpiry,
    setRefreshToken,
    setRefreshExpiry,
    setIsAuthOpen,
    setAuthErrorMessage,
    filters,
    setFilters,
    getValidAuthToken,
    t,
  } = useContext(AppContext)!;
  const [filterButtonEl, setFilterButtonEl] = useState<HTMLButtonElement | null>(null);

  // Identifies what the list shows; a refreshed token keeps it, so that refetch runs silently.
  const listKey = `${stacEndpoint}|${!!authToken}|${fixedCollectionId ?? ''}`;
  const lastListKey = useRef<string | null>(null);

  /**
   * Function that counts the currently applied filters
   * @returns The number of currently applied filters
   */
  const countFilters = useCallback(():number => {
    let count = 0;

    if (filters) {
      Object.keys(filters)
        .filter(collectionName => !fixedCollectionId || collectionName === fixedCollectionId)
        .forEach((collectionName) => {
          filters[collectionName].forEach((filterValue) => {
              if(filterValue.operation && filterValue.value !== undefined && filterValue.value !== '' && !isTemporalFilterField(filterValue.fieldKey)) {
                count = count + 1;
              }
          });  
      });
    };

    return count;
  }, [filters, fixedCollectionId]);

  useEffect(() => {
    /**
     * Fetches the available geospatial collections from the active STAC endpoint.
     * Uses the authorization token if one is provided in the AppContext.
     * * @async
     */
    const fetchCollections = async () => {
      const silent = lastListKey.current === listKey;
      lastListKey.current = listKey;
      if (!silent) setLoading(true);
      setCollectionsError(null);
      // Keep the existing array (and object identities) when nothing changed.
      const keepIfSame = (next: STACCollection[]) => (prev: STACCollection[]) =>
        JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
      try {
        const collectionAuthToken = authToken ? await getValidAuthToken() : null;
        if (fixedCollectionId) {
          const collection = await getCollection(stacEndpoint, fixedCollectionId, collectionAuthToken);
          if (cancelled) return;
          const collectionsArray = [collection];
          setCollections(keepIfSame(collectionsArray));
          onCollectionsLoaded?.(collectionsArray);
          if (!silent) setSelectedCollections([collection]);
        } else {
          const collections = await getCollections(stacEndpoint, collectionAuthToken);
          if (cancelled) return;
          setCollections(keepIfSame(collections));
          onCollectionsLoaded?.(collections);
          setSelectedCollections(previous => {
            const updated = collections.filter(collection => isCollectionSelected(previous, collection));
            return updated;
          });
        }
      } catch (error: unknown) {
        if (cancelled) return;
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          // This can happen after a page refresh when a stale auth token is still present
          // in localStorage. Clearing the auth session lets the user sign back in without
          // leaving the collections list permanently blank.
          setUsername(null);
          setAuthToken(null);
          setAuthExpiry(null);
          setRefreshToken(null);
          setRefreshExpiry(null);
          setAuthErrorMessage('errorCredentialsExpired');
          setIsAuthOpen(true);
        } else {
          const status = axios.isAxiosError(error) ? error.response?.status : undefined;
          setCollectionsError({
            key: status === 429 ? 'collectionsRateLimited' : 'failedToLoadCollections',
            status,
          });
        }
      } finally {
        setLoading(false);
      }
    };
    let cancelled = false;
    fetchCollections();
    return () => { cancelled = true; };
  }, [
    stacEndpoint, authToken, listKey, fixedCollectionId, setSelectedCollections,
    setUsername, setAuthToken, setAuthExpiry, setRefreshToken, setRefreshExpiry,
    setAuthErrorMessage, setIsAuthOpen, getValidAuthToken,
  ]);


  /**
   * Function that clears the filters
   */
  const clearFilters = useCallback(() => {
    setFilters({});
    localStorage.removeItem(fields.filters);
  }, []);

  /**
   * Function that clears the selected collections
   * and the filters
   */
  const clearCollections = (() => {
    setSelectedCollections([])
    clearFilters();
  });

  /**
   * Function that handles checking/unchecking a collection
   * It adds/removes it from the selectedCollections list
   * & clears its filters if it's being unchecked
   * @param collection The checked/unchecked collection
   */
  const toggleCollection = ((collection: STACCollection) => {
    // Without item-search only one collection can be queried, so selecting replaces the selection.
    if(!supportsSearch && !isCollectionSelected(selectedCollections, collection)) {
      setFilters({ [collection.id]: [] });
      setSelectedCollections([collection]);
      return;
    }

    if(isCollectionSelected(selectedCollections, collection)) {
      const updated = {...filters};
      delete updated[collection.id];
      setFilters(updated);
      countFilters();
    } else {
      const updated = {...filters};
      updated[collection.id] = [];
      setFilters(updated);
      countFilters();
    }

    setSelectedCollections(prev => toggleCollectionSelection(prev, collection, supportsSearch))
  });

  return (
    <Box sx={{display: "flex", flexDirection: "column", height: "100%" }} data-tour="collections">
      {fixedCollectionId ? <NaplWelcome /> : <Box
        sx={{
          p: 2,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          bgcolor: "primary.main",
          color: "white",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, p:0 }}>
          <Typography variant="h6">
            {t("collections")}
          </Typography>

          {selectedCollections.length > 0 && (
            <Tooltip title={t('clearCollectionsHover')}>
              <Button sx={{color: "white", textTransform: "none", textDecoration: "underline", p:0}} 
                  onClick={clearCollections}>
                {t("clear")} ({selectedCollections.length})
              </Button>
            </Tooltip>
          )}
        </Box>

        <Tooltip title={t("filtersHover")}>
          <span>
            <Button
              onClick={(e) => setFilterButtonEl(e.currentTarget)}
              sx={{ minWidth: "40px", p: 0, alignSelf: 'center' }}
              disabled={selectedCollections.length !== 1}
            >
              <Badge color="warning" badgeContent={countFilters()}>
                {<FilterIcon sx={{color: (selectedCollections.length === 1 ? "white" : "grey")}}/>}
              </Badge>
            </Button>
          </span>
        </Tooltip>
      </Box>}

      {collectionsError && <Alert severity="error" sx={{ mx: 2, mt: 1 }}>
        {t(collectionsError.key)}{collectionsError.status ? ` (HTTP ${collectionsError.status})` : ''}
      </Alert>}

      <Blind open={Boolean(filterButtonEl)} onClose={() => setFilterButtonEl(null)}>
        <FilterPanel
          selectedCollections={selectedCollections}
          customAndAnytimeOnly={showNaplCollectionToggle}
          countFilters={countFilters}
          clearFilters={clearFilters}
          onClose={() => setFilterButtonEl(null)}
        />
      </Blind>

      {loading ? (
        <CircularProgress size={24} sx={{ my: 2, alignSelf: "center" }} />
      ) : !fixedCollectionId ? (
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            overflowY: "auto",
            minHeight: 120,
            p: 2,
          }}
        >
          <FormGroup>
            {collections.map((c) => {
              const tags = getCollectionTags(c);
              const dateRange = getCollectionDateRange(c, t);
              const timelineSegments = timelineScale ? getCollectionTimelineSegments(c, timelineScale) : [];
              const isInfoOpen = collectionInfoId === c.id;
              const collectionName = c.title || c.id;
              const checkboxId = `collection-checkbox-${encodeURIComponent(c.id)}`;
              return (
                <Box key={c.id} sx={{ width: '100%' }}>
                  <Box sx={{ display: 'flex', alignItems: 'flex-start', width: '100%' }}>
                    <Checkbox
                      id={checkboxId}
                      size="small"
                      checked={isCollectionSelected(selectedCollections, c)}
                      onChange={() => toggleCollection(c)}
                      sx={{ pt: '2px', mr: 1 }}
                    />
                    <Box sx={{ flex: '1 1 auto', minWidth: 0, py: 0.25 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
                        <Typography component="label" htmlFor={checkboxId} variant="body2" sx={{ minWidth: 0 }}>
                          {collectionName}
                        </Typography>
                      </Box>
                      {(timelineSegments.length > 0 || dateRange || tags.length > 0 || c.description) && (
                        <Box sx={{ mt: 0.35, mb: 0.25 }}>
                          {timelineSegments.length > 0 && (
                            <Box component="label" htmlFor={checkboxId} sx={{ display: 'block' }}>
                              <Box
                                role="img"
                                aria-label={`${c.title || c.id}: ${dateRange}`}
                                sx={{ position: 'relative', height: 7, borderRadius: 1, bgcolor: 'action.hover', overflow: 'hidden', pointerEvents: 'none' }}
                              >
                                {timelineSegments.map((segment, index) => (
                                  <Box
                                    key={`${c.id}-temporal-segment-${index}`}
                                    sx={{
                                      position: 'absolute',
                                      left: `${segment.left}%`,
                                      width: `${segment.width}%`,
                                      top: 0,
                                      bottom: 0,
                                      backgroundImage: 'repeating-linear-gradient(135deg, rgba(96,125,139,0.85) 0px, rgba(96,125,139,0.85) 2px, transparent 2px, transparent 5px)',
                                    }}
                                  />
                                ))}
                              </Box>
                            </Box>
                          )}
                          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 0.5, rowGap: 0.5, mt: 0.25 }}>
                            <Box component="label" htmlFor={checkboxId} sx={{ display: 'flex', flex: '1 1 auto', minWidth: 0, alignItems: 'center', columnGap: 1 }}>
                              {dateRange && <Typography variant="caption" sx={{ lineHeight: 1.2, color: 'text.disabled' }}>{dateRange}</Typography>}
                              {tags.length > 0 && (
                                <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 0.5, ml: 'auto' }}>
                                  {tags.map(tag => (
                                    <Chip key={tag} component="span" size="small" variant="outlined"
                                      label={tag === 'ceosArd' ? 'CEOS-ARD' : tag === 'sar' ? 'SAR' : t(tag === 'aerial' ? 'collectionAerial' : 'collectionOptical')}
                                      color={tag === 'sar' ? 'info' : tag === 'aerial' ? 'warning' : tag === 'optical' ? 'success' : 'default'}
                                      sx={{ height: 18, fontSize: '0.625rem', borderRadius: '9px', '& .MuiChip-label': { px: 0.75 } }} />
                                  ))}
                                </Box>
                              )}
                            </Box>
                            {c.description && (
                              <IconButton
                                size="small"
                                aria-label={`${t(isInfoOpen ? 'hideDetails' : 'showDetails')}: ${collectionName}`}
                                aria-expanded={isInfoOpen}
                                aria-controls={`collection-description-${encodeURIComponent(c.id)}`}
                                onClick={() => setCollectionInfoId(isInfoOpen ? null : c.id)}
                                sx={{ flexShrink: 0, width: 18, height: 18, p: 0 }}
                              >
                                <InfoOutlinedIcon sx={{ fontSize: 14 }} />
                              </IconButton>
                            )}
                          </Box>
                        </Box>
                      )}
                    </Box>
                  </Box>
                  {isInfoOpen && c.description && (
                    <Box
                      id={`collection-description-${encodeURIComponent(c.id)}`}
                      sx={{ ml: 5.5, mt: 0.25, mb: 0.5, p: 1, borderRadius: 1, bgcolor: 'action.hover' }}
                    >
                      <Typography variant="caption" color="text.secondary">
                        {c.description}
                      </Typography>
                    </Box>
                  )}
                </Box>
              );
            })}
          </FormGroup>
        </Box>
      ) : null}

      <Divider />
      {showNaplCollectionToggle && (
        <Typography variant="body2" sx={{ mx: 2, mt: 1.5 }}>
          {t('naplSearchInstructions')}
        </Typography>
      )}
      {fixedCollectionId && (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', px: 2, pt: 1 }}>
          <Tooltip title={t("filtersHover")}>
            <span>
              <Button
                onClick={(e) => setFilterButtonEl(e.currentTarget)}
                disabled={loading || selectedCollections.length !== 1}
                sx={{ minWidth: 40 }}
              >
                <Badge color="warning" badgeContent={countFilters()}>
                  <FilterIcon />
                </Badge>
              </Button>
            </span>
          </Tooltip>
        </Box>
      )}
      {showNaplCollectionToggle && (
        <ToggleButtonGroup
          exclusive
          fullWidth
          size="small"
          value={naplOpenData}
          onChange={(_, openData: boolean | null) => {
            if (openData !== null) onNaplOpenDataChange(openData);
          }}
          aria-label={t('naplCollectionMode')}
          sx={{ mx: 2, mt: 1.5, width: 'auto' }}
        >
          <ToggleButton value={true} aria-label={t('naplOpenCollectionMode')} title={t('naplOpenCollectionMode')} sx={{ flex: 1, whiteSpace: 'nowrap', fontSize: '0.75rem', lineHeight: 1.2, px: 0.5 }}>
            {t('naplOpenCollectionShort')}
          </ToggleButton>
          <ToggleButton value={false} aria-label={t('naplPaidCollectionMode')} title={t('naplPaidCollectionMode')} sx={{ flex: 1, whiteSpace: 'nowrap', fontSize: '0.75rem', lineHeight: 1.2, px: 0.5 }}>
            {t('naplPaidCollectionShort')}
          </ToggleButton>
        </ToggleButtonGroup>
      )}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, m: 2 }}>
      <Button
        variant="contained"
        startIcon={<SearchIcon />}
        onClick={executeSearch}
        sx={{ flexGrow: 1 }}
        data-tour="search-button"
      >
        {t("search")}
      </Button>
      {!showNaplCollectionToggle && (
      <Tooltip title={t('copySearchUrl')}>
        <span>
          <IconButton aria-label={t('copySearchUrl')} disabled={copying} onClick={async () => {
            setCopying(true);
            try {
              const url = await getSearchUrl();
              try {
                await navigator.clipboard.writeText(url);
              } catch {
                throw new Error(t('copySearchUrlFailed'));
              }
              setCopyNotice({ message: t('searchUrlCopied'), severity: 'success' });
            } catch (error) {
              setCopyNotice({ message: error instanceof Error ? error.message : t('copySearchUrlFailed'), severity: 'error' });
            } finally {
              setCopying(false);
            }
          }} sx={{ width: 40, height: 40 }}>
            {copying ? <CircularProgress size={20} /> : <ContentCopyIcon fontSize="small" />}
          </IconButton>
        </span>
      </Tooltip>
      )}
      </Box>
      <Snackbar open={!!copyNotice} autoHideDuration={4000} onClose={() => setCopyNotice(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity={copyNotice?.severity} onClose={() => setCopyNotice(null)}>{copyNotice?.message}</Alert>
      </Snackbar>

      <Box sx={{ mt: "auto", display: "flex", flexDirection: "column", gap: 2, p:2 }}>
        <Box data-tour="time-picker">
          <DatePicker
            customAndAnytimeOnly={showNaplCollectionToggle}
            searchTemporal={searchTemporal}
            setSearchTemporal={setSearchTemporal}
            startDate={startDate}
            setStartDate={setStartDate}
            endDate={endDate}
            setEndDate={setEndDate}
            onChange={() => {}}
          />
        </Box>

        {supportsSorting && (
          <FormControl fullWidth size="small" disabled={selectedCollections.length > 1}>
            <InputLabel>{t('sortBy')}</InputLabel>
            <Select value={sortby} label={t('sortBy')} onChange={(e) => setSortby(e.target.value)}>
              <MenuItem value="">{t('noSort')}</MenuItem>
              <MenuItem value="-datetime">{t('newestFirst')}</MenuItem>
              <MenuItem value="+datetime">{t('oldestFirst')}</MenuItem>
            </Select>
          </FormControl>
        )}
      </Box>
    </Box>
  );
}