import { useState, useContext, useEffect, useLayoutEffect, useEffectEvent, useRef, useCallback, useMemo } from 'react';
import { Avatar, Box, Divider, Drawer, Fab, IconButton, AppBar, Toolbar, Button, Tooltip, Snackbar, Alert, Badge, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Link, Menu, MenuItem, ListItemIcon, ListItemText, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import PersonOutlineIcon from '@mui/icons-material/PersonOutlined';
import SettingsIcon from '@mui/icons-material/Settings';
import ManageSearchIcon from '@mui/icons-material/ManageSearch';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import RouteIcon from '@mui/icons-material/Route';
import GuidanceIcon from '@mui/icons-material/TravelExplore';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatOutlined';
import GitHubIcon from '@mui/icons-material/GitHub';
import LinkIcon from '@mui/icons-material/Link';
import { useSearchParams } from 'react-router-dom';
import { AppContext } from '../AppContext';
import StacMap from '../components/StacMap';
import SearchPanel from '../components/SearchPanel';
import ResultsPanel from '../components/ResultsPanel';
import InsarStacksResultsPanel from '../components/InsarStacksResultsPanel';
import AuthPanel from '../components/AuthPanel';
import TermsOfUseDialog from '../components/TermsOfUseDialog';
import InteractiveTour, { type TourStep } from '../components/InteractiveTour';
import { useTour } from '../hooks/useTour';
import { getTourSteps } from '../config/tourSteps.config';
import type { FilterValue, STACCollection, STACItem } from '../types';
import { createDateRange } from '../utils/DateUtils';
import { isProcessingItem } from '../utils/ProcessingCollection';
import { customDateRange, DateSearchError } from '../utils/PartialDates';
import { buildFilter } from '../utils/FilterBuilder';
import { buildGeometryValidityFilter, buildNaplGeometryValidityFilter, buildNaplOpenDataFilter, buildNaplThumbnailAvailableFilter, hasGeometryValidityQueryable, NumericRangeError } from '../utils/QueryableFilterUtils';
import LoadingMask from '../components/masker/LoadingMask';
import { StacSearchService } from '../services/StacSearchService';
import { searchInsarCandidates } from '../services/InsarSearchService';
import type { StacSearchParams, StacSearchResult } from '../services/StacSearchService';
import LogoutPanel from '../components/LogoutPanel';
import DownloadingSharpIcon from '@mui/icons-material/DownloadingSharp';
import DownloadPanel from '../components/DownloadPanel';
import ProcessingPanel from '../components/ProcessingPanel';
import { useProcessingJobs } from '../hooks/useProcessingJobs';
import type { ProcessingJob, ProcessingSubmission } from '../services/ProcessingService';
import ScienceIcon from '@mui/icons-material/Science';
import OrderReadyNotifier from '../components/OrderReadyNotifier';
import PreferencesPanel from '../components/PreferencesPanel';
import FeedbackControl from '../components/FeedbackControl';
import ResourcesPanel from '../components/ResourcesPanel';
import { useIsMobile, getInitials } from '../utils/RenderingUtils';
import { getItemsExtent } from '../utils/GeometryUtils';
import { getCollection, getQueryables } from '../services/StacService';
import { getSearchResultItems, hasUsableItemGeometry } from '../utils/STACItemUtils';
import axios from 'axios';
import type { ExplorerExperience } from '../experiences';
import { SkyBar } from '../components/OrbitCharm';
import LoaderCycle from '../components/LoaderCycle';
import { INSAR_SEARCH_LOADERS, NAPL_SEARCH_LOADERS, SEARCH_LOADERS } from '../components/searchLoaderList';
import Blind from '../components/Blind';
import { BlindContainerContext } from '../components/BlindContainerContext';
import { isStagingEndpoint } from '../utils/StagingUtils';
import { AoiImportError, buildAoiSpatialPredicates, type AoiGeometry } from '../utils/GeoJsonAoi';
import { SearchUrlTooLongError } from '../utils/StacSearchUrl';
import { readItemLink } from '../utils/ItemLink';
import { MOBILE_DRAWER_SHADOW, MOBILE_DRAWER_Z_INDEX, TOP_TUCK_SHADOW } from '../utils/panelStyles';
import AssetFolderDownloadProvider from '../components/AssetFolderDownloadProvider';
import type { SearchDateStore } from '../utils/SearchDateStore';
import { createValueStore, type ValueStore } from '../utils/ValueStore';
import { appDesign } from '../theme';
import type { Theme } from '@mui/material/styles';
import { getSearchErrorDetails } from '../utils/HttpErrorDetails';
import type { TranslationKey } from '../i18n';
import { findInsarPairs, groupInsarStacks, type InsarResults } from '../utils/InsarPairs';

const DRAWER_WIDTH = 320;
const MIN_RESULTS_WIDTH = 320;
const MAX_RESULTS_WIDTH = 640;
const MIN_MAP_WIDTH = 320;
const PANEL_RESIZE_BREAKPOINT = DRAWER_WIDTH + MIN_RESULTS_WIDTH + MIN_MAP_WIDTH;
// Matches useIsMobile's default so the first render agrees with it.
const MOBILE_BREAKPOINT = 1024;
const MOBILE_QUERY = `(max-width: ${MOBILE_BREAKPOINT}px), (pointer: coarse) and (hover: none)`;

const searchFetchError = (error: unknown, t: (key: TranslationKey) => string) => ({
  message: t('errorFetch'),
  details: getSearchErrorDetails(error),
});

const headerLinkSx = {
  minWidth: 0,
  minHeight: appDesign.controlSize,
  px: 1,
  fontSize: appDesign.interfaceText,
  fontWeight: 400,
  lineHeight: 1.5,
  textDecoration: 'underline',
  whiteSpace: 'nowrap',
} as const;

const barButtonSx = (active: boolean) => ({
  width: 34,
  height: 34,
  borderRadius: 1.5,
  color: active ? 'primary.main' : 'text.secondary',
  bgcolor: active ? 'action.selected' : 'transparent',
  '& .MuiBadge-badge': { fontSize: 10, height: 16, minWidth: 16, px: 0.5 },
});

const mapFocusSx = {
  '&:focus-visible, &.Mui-focusVisible': {
    outline: (theme: Theme) => `3px solid ${theme.palette.mode === 'dark' ? theme.palette.primary.main : appDesign.lightFocus}`,
    outlineOffset: '-3px',
  },
};

const mapFilledFocusSx = {
  '&&:focus-visible, &&.Mui-focusVisible': {
    outline: (theme: Theme) => `2px solid ${theme.palette.primary.contrastText}`,
    outlineOffset: '-2px',
    boxShadow: (theme: Theme) => `0 0 0 3px ${theme.palette.mode === 'dark' ? theme.palette.primary.main : appDesign.lightFocus}`,
  },
};

/**
 * Main application layout and state controller for the GEO.CA STAC Explorer.
 * Coordinates data flow between the Map, Search Panel, and Results Panel.
 * * @returns {JSX.Element} The rendered Landing Screen layout.
 */
interface LandingScreenProps {
  experience: ExplorerExperience;
  searchDates: SearchDateStore;
  filterStore: ValueStore<Record<string, FilterValue[]>>;
}

export default function LandingScreen({ experience, searchDates, filterStore }: LandingScreenProps) {
  const { isActive: tourActive, startTour, endTour, startStep: tourStartStep } = useTour();
  const [searchParams, setSearchParams] = useSearchParams();
  
  const { stacEndpoint, searchLimit, setSearchLimit, searchTemporal, setSearchTemporal,
    username, authToken, getValidAuthToken, isAuthOpen, setIsAuthOpen,
    displayMode, bbox, setBbox, language, setLanguage, t } = useContext(AppContext)!;
  const tourSteps = getTourSteps(experience.id === 'napl' ? 'napl' : 'eodms', language);
  
  const [contentEl, setContentEl] = useState<HTMLDivElement | null>(null);
  const mapControlHintRef = useRef<{ elements: Element[]; timer: number } | null>(null);
  const [manualTermsOpen, setManualTermsOpen] = useState(false);
  const [overflowAnchor, setOverflowAnchor] = useState<HTMLElement | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [leftOpen, setLeftOpen] = useState(() => !window.matchMedia(MOBILE_QUERY).matches);
  const [rightOpen, setRightOpen] = useState(false);
  const [resultsWidth, setResultsWidth] = useState(MIN_RESULTS_WIDTH);
  const [isResizingResults, setIsResizingResults] = useState(false);
  const [searchResults, setSearchResults] = useState<STACItem[]>([]);
  const [mapResults, setMapResults] = useState<STACItem[]>([]);
  const [loadedResults, setLoadedResults] = useState<STACItem[]>([]);
  const [insarBusy, setInsarBusy] = useState(false);
  const [insarProgress, setInsarProgress] = useState(0);
  const [insarResults, setInsarResults] = useState<InsarResults | null>(null);
  const [insarError, setInsarError] = useState<string | null>(null);
  const [insarOverlap, setInsarOverlap] = useState('50');
  const [insarDefinitive, setInsarDefinitive] = useState(true);
  const [processingReceipt, setProcessingReceipt] = useState<{ username: string; submission: ProcessingSubmission; job: ProcessingJob | null; processId: string; itemId: string } | null>(null);
  const [submissionToastOpen, setSubmissionToastOpen] = useState(false);
  const { jobs: processingJobs, jobsLoaded: processingJobsLoaded, error: processingJobsError, refreshJobs, refreshJob, registerJob, retryJob, retryableJobIDs, jobDetailsByID, clearProcessingHistory } = useProcessingJobs(experience.id === 'eodms' ? username : null, getValidAuthToken);
  const [numberMatched, setNumberMatched] = useState<number | null>(null);
  const fixedCollectionId = experience.fixedCollectionId;
  const [itemLink] = useState(() => readItemLink(window.location.search, fixedCollectionId));
  const searchStateDirty = useRef(itemLink?.kind === 'invalid');
  const itemLinkHandled = useRef(false);
  const [naplOpenData, setNaplOpenData] = useState(false);
  const [collectionStore] = useState(() => createValueStore<STACCollection[]>(
    fixedCollectionId || itemLink?.kind === 'item'
      ? [{ id: fixedCollectionId || (itemLink?.kind === 'item' ? itemLink.collection : ''), description: '', links: [] }]
      : [],
  ));
  const [allCollections, setAllCollections] = useState<STACCollection[]>([]);
  const [zoomBounds, setZoomBounds] = useState<[number, number, number, number] | null>(null);

  const [isSearching, setIsSearching] = useState(false);
  const [searchAnimation, setSearchAnimation] = useState(0);
  const [searchError, setSearchError] = useState<{ message: string; details?: string } | null>(() =>
    itemLink?.kind === 'invalid' ? { message: t('itemLinkInvalid') } : null,
  );
  const [searchErrorDialog, setSearchErrorDialog] = useState<string | null>(null);
  const [aoiGeometry, setAoiGeometry] = useState<AoiGeometry | null>(null);
  const replaceBboxAoi = useCallback((value: string | null) => {
    setAoiGeometry(null);
    setBbox(value);
  }, [setBbox]);
  const handleLocationSelected = useCallback((locationBbox: [number, number, number, number]) => {
    replaceBboxAoi(locationBbox.join(','));
  }, [replaceBboxAoi]);
  const handleAoiImported = useCallback((geometry: AoiGeometry, bounds: [number, number, number, number]) => {
    setAoiGeometry(geometry);
    setBbox(bounds.join(','));
  }, [setBbox]);
  const searchRequestId = useRef(0);
  const geometryValidityCollections = useRef(new Set<string>());

  const [selectedFootprints, setSelectedFootprints] = useState<Set<string>>(() => new Set());
  const [focusedItem, setFocusedItem] = useState<string | null>(null);
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);
  const [activeThumbnails, setActiveThumbnails] = useState<Record<string, string>>({});
  const [mapActionTarget, setMapActionTarget] = useState<{ id: string; element: HTMLElement } | null>(null);
  const handleMapActionTargetChange = useCallback((id: string, element: HTMLElement | null, previousElement?: HTMLElement) => {
    setMapActionTarget(previous => element ? { id, element } : previous?.id === id && previous.element === previousElement ? null : previous);
  }, []);

  const [supportsSearch, setSupportsSearch] = useState<boolean>(false);
  const [supportsSorting, setSupportsSorting] = useState<boolean>(false);
  const [sortStore] = useState(() => createValueStore('-datetime'));

  const isMobile = useIsMobile(MOBILE_BREAKPOINT);

  const getAvailableLayoutWidth = () => contentEl?.clientWidth ?? window.innerWidth;
  const canShowBothSidePanels = () => getAvailableLayoutWidth() >= PANEL_RESIZE_BREAKPOINT;
  const getMaxResultsWidth = (showLeft = leftOpen) => {
    const availableWidth = getAvailableLayoutWidth();
    const leftWidth = !isMobile && showLeft ? DRAWER_WIDTH : 0;
    return Math.max(MIN_RESULTS_WIDTH, Math.min(
      MAX_RESULTS_WIDTH,
      Math.floor(availableWidth * 0.45),
      availableWidth - leftWidth - MIN_MAP_WIDTH,
    ));
  };
  const clampResultsWidth = (width: number) =>
    Math.max(MIN_RESULTS_WIDTH, Math.min(width, getMaxResultsWidth()));

  // Only one mobile drawer can be open at a time.
  const showLeftPanel = (open: boolean) => {
    setLeftOpen(open);
    if (open && (isMobile || !canShowBothSidePanels())) setRightOpen(false);
  };
  const showRightPanel = (open: boolean) => {
    setRightOpen(open);
    if (open && (isMobile || !canShowBothSidePanels())) setLeftOpen(false);
  };
  const closeSearchForMobile = useEffectEvent(() => {
    if (rightOpen) setLeftOpen(false);
  });
  useEffect(() => {
    const mobileQuery = window.matchMedia(MOBILE_QUERY);
    const handleMobileChange = (event: MediaQueryListEvent) => {
      if (event.matches) closeSearchForMobile();
    };
    mobileQuery.addEventListener('change', handleMobileChange);
    return () => mobileQuery.removeEventListener('change', handleMobileChange);
  }, []);
  const highlightMapControl = (control: 'location' | 'draw') => {
    const previous = mapControlHintRef.current;
    if (previous) {
      window.clearTimeout(previous.timer);
      previous.elements.forEach(element => element.classList.remove('stac-instruction-highlight'));
      mapControlHintRef.current = null;
    }
    const selector = control === 'location'
      ? '.leaflet-geosearch-bar form'
      : '.stac-aoi-control';
    const elements = Array.from(contentEl?.querySelectorAll(selector) ?? []);
    if (elements.length === 0) {
      console.warn(`Map control not found: ${control}`);
      return;
    }
    elements.forEach(element => {
      element.getBoundingClientRect();
      element.classList.add('stac-instruction-highlight');
    });
    if (isMobile) {
      const target = elements[0].querySelector<HTMLElement>(
        control === 'location' ? 'input' : '.leaflet-draw-draw-polygon',
      );
      if (target instanceof HTMLElement) target.focus({ preventScroll: true });
    }
    const timer = window.setTimeout(() => {
      elements.forEach(element => element.classList.remove('stac-instruction-highlight'));
      mapControlHintRef.current = null;
    }, 2400);
    mapControlHintRef.current = { elements, timer };
  };
  useEffect(() => () => {
    const hint = mapControlHintRef.current;
    if (hint) {
      window.clearTimeout(hint.timer);
      hint.elements.forEach(element => element.classList.remove('stac-instruction-highlight'));
    }
  }, []);
  const calcResultsDrawerWidth = () => Math.min(resultsWidth, getMaxResultsWidth());

  // Clear all browser data (localStorage and cookies) for tour experience
  const clearBrowserData = () => {
    // Clear localStorage
    localStorage.clear();
    
    // Clear cookies
    document.cookie.split(";").forEach((c) => {
      const eqPos = c.indexOf("=");
      const name = eqPos > -1 ? c.substr(0, eqPos).trim() : c.trim();
      document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 UTC;path=/;`;
    });
  };

  const handleStartTour = () => {
    clearBrowserData();
    startTour(0);
  };

  // Auto-start tour if coming from cleared data or visiting #/tour
  useEffect(() => {
    if (experience.id === 'insarstacks') return;
    if (searchParams.get('tour') === 'start') {
      searchParams.delete('tour');
      setSearchParams(searchParams);
      startTour(0);
    }
  }, [experience.id, searchParams, setSearchParams, startTour]);

  const firstName = username?.trim().split(/\s+/)[0];
  const endpointMap = import.meta.env.VITE_EODMS_ENDPOINTS;
  const directStacEndpoint = /^https?:\/\//i.test(stacEndpoint);
  const activeStacOrigin = directStacEndpoint
    ? new URL(stacEndpoint).origin
    : import.meta.env.DEV ? endpointMap.eodmsDomain : window.location.origin;
  const activeApiOrigin = import.meta.env.DEV ? endpointMap.eodmsDomain : activeStacOrigin;
  const showStagingBadge = isStagingEndpoint(stacEndpoint, import.meta.env.DEV, endpointMap);
  const effectiveSearchEndpoint = directStacEndpoint
    ? stacEndpoint
    : `${activeStacOrigin}${stacEndpoint.startsWith("/") ? "" : "/"}${stacEndpoint}`;
  const effectiveNaplOrigin = import.meta.env.DEV
    ? endpointMap.stagingDomain || activeApiOrigin
    : activeStacOrigin;
  const stagingEndpointTooltip = [
    t("stagingEndpointTooltip"),
    `${t("endpointAAA")}: ${activeApiOrigin}/aaa/v1`,
    `${t("endpointSearch")}: ${effectiveSearchEndpoint}`,
    `${t("endpointDDS")}: ${activeApiOrigin}/dds/v1/item`,
    `${t("endpointProcessing")}: ${activeApiOrigin}/processing`,
    `${t("endpointNapl")}: ${effectiveNaplOrigin}/napl/v1`,
  ].join("\n");
  const proxyEndpointTooltip = [
    t("proxyEndpointTooltip"),
    `${t("endpointAAA")}: /aaa/v1/* -> ${endpointMap.localAaaProxy}/aaa/v1/* -> ${endpointMap.aaaUpstream}/aaa/v1/*`,
    `${t("endpointSearch")}: /search/* -> ${endpointMap.eodmsDomain}/search/*`,
    `${t("endpointDDS")}: /dds/* -> ${endpointMap.eodmsDomain}/dds/*`,
    `${t("endpointProcessing")}: /processing/* -> ${endpointMap.eodmsDomain}/processing/*`,
    `${t("endpointNapl")}: /napl/v1/* -> ${endpointMap.eodmsDomain}/napl/v1/*`,
  ].join("\n");

  const [searchService] = useState(() => new StacSearchService(stacEndpoint, setSupportsSorting, setSupportsSearch));

  // Keep the endpoint in sync; the service already checked the initial endpoint on creation.
  const lastEndpoint = useRef(stacEndpoint);
  useEffect(() => {
    if (lastEndpoint.current === stacEndpoint) return;
    lastEndpoint.current = stacEndpoint;
    searchService.setEndpoint(stacEndpoint, setSupportsSorting, setSupportsSearch);
  }, [searchService, stacEndpoint]);

  useEffect(() => {
    const timer = setTimeout(() => { window.dispatchEvent(new Event('resize')); }, 300);
    return () => clearTimeout(timer);
  }, [leftOpen, rightOpen]);

  useEffect(() => {
    const handleResize = () => {
      const availableWidth = contentEl?.clientWidth ?? window.innerWidth;
      const closeLeftPanel = !isMobile && leftOpen && rightOpen && availableWidth < PANEL_RESIZE_BREAKPOINT;
      if (closeLeftPanel) setLeftOpen(false);
      if (!isMobile && rightOpen) {
        const leftWidth = leftOpen && !closeLeftPanel ? DRAWER_WIDTH : 0;
        const maxWidth = Math.max(MIN_RESULTS_WIDTH, Math.min(
          MAX_RESULTS_WIDTH,
          Math.floor(availableWidth * 0.45),
          availableWidth - leftWidth - MIN_MAP_WIDTH,
        ));
        setResultsWidth(width => Math.min(width, maxWidth));
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [contentEl, isMobile, leftOpen, rightOpen]);

  const [pagingState, setPagingState] = useState<{
    hasNext: boolean;
    hasPrevious: boolean;
    currentPage: number;
    totalDiscoveredPages: number;
  }>({ hasNext: false, hasPrevious: false, currentPage: 1, totalDiscoveredPages: 1 });
  // Limit used by the active search when counting items discovered across pages.
  const [pageSize, setPageSize] = useState(searchLimit);
  const [discovered, setDiscovered] = useState({ count: 0, hasMore: false });

  const clearSearchResults = useCallback(() => {
    setSearchResults([]);
    setMapResults([]);
    setLoadedResults([]);
    setSelectedFootprints(new Set());
    setActiveThumbnails({});
    setFocusedItem(null);
    setHoveredItem(null);
    setNumberMatched(null);
    setPagingState({ hasNext: false, hasPrevious: false, currentPage: 1, totalDiscoveredPages: 1 });
    setDiscovered({ count: 0, hasMore: false });
    setInsarBusy(false);
    setInsarProgress(0);
    setInsarResults(null);
    setInsarError(null);
  }, []);

  const searchCriteriaKey = JSON.stringify({
    stacEndpoint,
    naplOpenData: experience.id === 'napl' ? naplOpenData : undefined,
    searchLimit,
    searchTemporal,
    bbox,
    aoiGeometry,
  });
  const currentSearchCriteria = useRef(searchCriteriaKey);
  const criteriaRevision = useRef(0);
  const resetSearch = useCallback(() => {
    if (!searchStateDirty.current) return;
    searchStateDirty.current = false;
    searchRequestId.current += 1;
    searchService.cancel();
    searchService.reset();
    setIsSearching(false);
    setSearchError(null);
    clearSearchResults();
  }, [clearSearchResults, searchService]);
  const resetSearchOnCriteriaChange = useEffectEvent(resetSearch);
  useLayoutEffect(() => {
    if (currentSearchCriteria.current === searchCriteriaKey) return;
    currentSearchCriteria.current = searchCriteriaKey;
    resetSearchOnCriteriaChange();
  }, [searchCriteriaKey]);

  const searchSessionUser = username && authToken ? username : null;
  const previousSearchSessionUser = useRef(searchSessionUser);
  useLayoutEffect(() => {
    const previous = previousSearchSessionUser.current;
    previousSearchSessionUser.current = searchSessionUser;
    if (previous !== searchSessionUser) {
      resetSearchOnCriteriaChange();
    }
  }, [experience.id, searchSessionUser]);

  const invalidatePanelCriteria = useCallback(() => {
    criteriaRevision.current += 1;
    resetSearch();
  }, [resetSearch]);
  const setSelectedCollections = useCallback<React.Dispatch<React.SetStateAction<STACCollection[]>>>(update => {
    const previous = collectionStore.getSnapshot();
    const next = typeof update === 'function' ? update(previous) : update;
    if (!collectionStore.set(next)) return;
    if (!fixedCollectionId && JSON.stringify(previous.map(collection => collection.id)) !== JSON.stringify(next.map(collection => collection.id))) {
      invalidatePanelCriteria();
    }
  }, [collectionStore, fixedCollectionId, invalidatePanelCriteria]);
  const setFilters = useCallback((next: Record<string, FilterValue[]>) => {
    if (JSON.stringify(filterStore.getSnapshot()) === JSON.stringify(next)) return;
    filterStore.set(next);
    invalidatePanelCriteria();
  }, [filterStore, invalidatePanelCriteria]);
  const setSortby = useCallback((value: string) => {
    if (sortStore.set(value)) invalidatePanelCriteria();
  }, [sortStore, invalidatePanelCriteria]);

  const updateSearchDate = (endpoint: 'start' | 'end', value: string) => {
    if (!searchDates.set(endpoint, value)) return;
    if (searchTemporal === 'custom') {
      resetSearch();
    }
  };

  /**
   * Creates the applicable headers needed for the STAC API request. 
   * 
   * @returns the applicable headers needed for the STAC API request.
   */
  const getHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };

    if (authToken) {
      try {
        headers['Authorization'] = `Bearer ${await getValidAuthToken()}`;
      } catch (e) {
        setRightOpen(false);
        throw e;
      }
    }

    return headers;
  };

  const handleSearchResult = (result: StacSearchResult, zoomToResults = true, includeAllItems = false) => {
    const usableItems = getSearchResultItems(result.items, false, geometryValidityCollections.current);
    const resultItems = getSearchResultItems(result.items, includeAllItems || experience.id === 'napl', geometryValidityCollections.current);
    setSearchResults(resultItems);
    setMapResults(usableItems);
    const loadedItems = getSearchResultItems(searchService.getLoadedItems(), includeAllItems || experience.id === 'napl', geometryValidityCollections.current);
    setLoadedResults([...new Map(loadedItems.map(item => [JSON.stringify([item.collection, item.id]), item])).values()]);
    setSelectedFootprints(new Set());
    setFocusedItem(null);
    const throughThisPage = (result.currentPage - 1) * pageSize + resultItems.length;
    setDiscovered(prev => throughThisPage >= prev.count ? { count: throughThisPage, hasMore: result.hasNext } : prev);
    const extent = getItemsExtent(usableItems);
    if (extent && zoomToResults) setZoomBounds(extent);
    setPagingState({
      hasNext: result.hasNext,
      hasPrevious: result.hasPrevious,
      currentPage: result.currentPage,
      totalDiscoveredPages: result.totalDiscoveredPages,
    });
  };

  /**
   * Called when the next page of results is requested. 
   */
  const handleNextPage = async () => {
    const requestId = ++searchRequestId.current;
    try {
      const result = await searchService.nextPage(getHeaders);
      if (requestId !== searchRequestId.current) return;
      if (result.items.length === 0 && !result.hasNext) {
        setPagingState(previous => ({ ...previous, hasNext: false }));
        setDiscovered(previous => ({ ...previous, hasMore: false }));
        return;
      }
      handleSearchResult(result);
    } catch (error) {
      if (requestId === searchRequestId.current) setSearchError(searchFetchError(error, t));
    }
  };

  /**
   * Called when the previous page of results is requested.
   */
  const handlePreviousPage = async () => {
    const requestId = ++searchRequestId.current;
    try {
      const result = await searchService.previousPage();
      if (requestId !== searchRequestId.current) return;
      handleSearchResult(result);
    } catch (error) {
      if (requestId === searchRequestId.current) setSearchError(searchFetchError(error, t));
    }
  };

  /**
   * Called when a particular page of results is requested. 
   */
  const handleGoToPage = async (page: number) => {
    const requestId = ++searchRequestId.current;
    try {
      const result = await searchService.goToPage(page);
      if (requestId !== searchRequestId.current) return;
      handleSearchResult(result);
    } catch (error) {
      if (requestId === searchRequestId.current) setSearchError(searchFetchError(error, t));
    }
  };

  /**
   * Toggles the selection state of a STAC item footprint.
   * Toggles whether a STAC item is checked (in the cart).
   * Automatically sets the map zoom bounds to the item when it is checked.
   * * @param {STACItem} item - The STAC item to toggle.
   */
  const handleToggleFootprint = (item: STACItem) => {
    if (selectedFootprints.has(item.id)) {
      setFocusedItem(previous => previous === item.id ? null : previous);
    }
    setSelectedFootprints(prev => {
      const next = new Set(prev);
      if (next.has(item.id)) {
        next.delete(item.id);
      } else {
        next.add(item.id);

        if(isMobile) {
          setRightOpen(false);
        }

        if (hasUsableItemGeometry(item, geometryValidityCollections.current.has(item.collection))) {
          setZoomBounds(getItemsExtent([item]));
        }
      }
      return next;
    });
  };

  const handleSetPageSelection = (items: STACItem[], selected: boolean) => {
    if (!selected) {
      setFocusedItem(previous => items.some(item => item.id === previous) ? null : previous);
    }
    setSelectedFootprints(previous => {
      const next = new Set(previous);
      items.forEach(item => selected ? next.add(item.id) : next.delete(item.id));
      return next;
    });
  };

  /**
   * Updates the zoomBounds, causing the map to zoom to those coordinates
   * @param item The result item to zoom to
   */
  const handleZoom =  (item: STACItem) => {
    setFocusedItem(item.id);
    if (hasUsableItemGeometry(item, geometryValidityCollections.current.has(item.collection))) {
      setZoomBounds(getItemsExtent([item]));
    }
  }

  const handleZoomToResults = () => {
    const extent = getItemsExtent(mapResults);
    if (!extent) return;
    setZoomBounds(extent);
  };

  /**
   * Clears the current results while preserving the current AOI.
   */
  const handleOnResultsClear = () => {
    searchStateDirty.current = !!searchError;
    searchRequestId.current += 1;
    searchService.cancel();
    setIsSearching(false);
    clearSearchResults();
    searchService.reset();
  }; 

  const cancelSearch = () => {
    searchRequestId.current += 1;
    searchService.cancel();
    setIsSearching(false);
  };

  /**
   * Toggles the visibility of a STAC item's thumbnail image overlay on the map.
   * * @param {string} id - The unique identifier of the STAC item.
   * @param {string | undefined} url - The URL of the thumbnail image asset.
   */
  const handleToggleThumbnail = (id: string, url: string | undefined) => {
    if (!url) return;
    if (activeThumbnails[id]) {
      setFocusedItem(previous => previous === id ? null : previous);
    }
    setActiveThumbnails(prev => {
      const next = { ...prev };
      if (next[id]) {
        delete next[id];
      }
      else {
        next[id] = url;

      }
      return next;
    });
  };

  const handleRemovePageThumbnails = (items: STACItem[]) => {
    setFocusedItem(previous => items.some(item => item.id === previous && activeThumbnails[item.id]) ? null : previous);
    setActiveThumbnails(previous => {
      const next = { ...previous };
      items.forEach(item => { delete next[item.id]; });
      return next;
    });
  };

  /**
   * Sets focus to a specific item when its footprint is clicked on the map.
   * * @param {string} id - The unique identifier of the clicked STAC item.
   */
  const handleMapFeatureClick = (id: string) => {
    setFocusedItem(id);
  };

  /**
   * Executes STAC API search queries, optionally within an Area of Interest (AOI).
   * Constructs the payload, applies temporal/spatial/queryables filters, and updates the search results state.
   * * @async
   * @param {[number, number, number, number]} searchBbox - Optional bounding box [West, South, East, North].
   * @param {STACCollection[]} overrideCollections - Optional collections to use instead of selectedCollections (for tour)
   * @param {string} overrideTemporal - Optional temporal option to use instead of searchTemporal (for tour)
   */
  const prepareSearch = async (searchBbox?: [number, number, number, number], searchGeometry?: AoiGeometry, overrideCollections?: STACCollection[], overrideTemporal?: string, requireQueryables = false) => {
    const collectionsToUse = overrideCollections || collectionStore.getSnapshot();
    const filters = filterStore.getSnapshot();
    const sortby = sortStore.getSnapshot();
    const collectionIDs = fixedCollectionId
      ? [fixedCollectionId]
      : collectionsToUse.map(collection => collection.id);

    if (collectionIDs.length === 0) {
      return null;
    }

    const params: StacSearchParams = {
      collections: collectionIDs,
      limit: searchLimit,
      ...(collectionsToUse.length <= 1 && {sortby}),
    };

      const temporalToUse = overrideTemporal || searchTemporal;
      if (temporalToUse === 'custom') {
        const { start, end } = searchDates.getSnapshot();
        params.datetime = customDateRange(start, end);
      } else if (temporalToUse !== 'anytime') {
        params.datetime = createDateRange(temporalToUse).join('/');
      }
      const queryablesToken = authToken ? await getValidAuthToken() : null;
      const queryablesByCollection = await Promise.all(collectionIDs.map(async collectionId => {
        let collection = collectionsToUse.find(selected => selected.id === collectionId);
        let queryablesUrl = collection?.links.find(link =>
          link.rel.includes('queryables') && link.type.includes('json'),
        )?.href;

        if (!queryablesUrl) {
          try {
            collection = await getCollection(stacEndpoint, collectionId, queryablesToken);
            queryablesUrl = collection.links.find(link =>
              link.rel.includes('queryables') && link.type.includes('json'),
            )?.href;
          } catch (error) {
            if (requireQueryables) throw error;
            console.warn(`Queryables for ${collectionId} unreachable`, error);
          }
        }

        if (!queryablesUrl) {
          if (requireQueryables) throw new Error(t('insarUnsupported'));
          return {};
        }
        try {
          return await getQueryables(queryablesUrl, queryablesToken);
        } catch (error) {
          if (requireQueryables) throw error;
          console.warn(`Queryables for ${collectionId} unreachable`, error);
          return {};
        }
      }));

      const userFiltersText = collectionIDs.length === 1
        ? buildFilter(filters[collectionIDs[0]] ?? [], queryablesByCollection[0])
        : '';
      const geometryValidityCollectionIds = collectionIDs.filter((_, index) =>
        hasGeometryValidityQueryable(queryablesByCollection[index]),
      );
      const geometryValidityFilter = buildGeometryValidityFilter(
        queryablesByCollection,
        experience.id === 'napl',
      );
      const naplGeometryValidityFilter = experience.id === 'napl' && collectionIDs.length === 1 && collectionIDs[0] === 'NAPL'
        ? buildNaplGeometryValidityFilter(filters.NAPL ?? [])
        : '';
      const naplThumbnailFilter = collectionIDs.length === 1 && collectionIDs[0] === 'NAPL'
        ? buildNaplThumbnailAvailableFilter(filters.NAPL ?? [], queryablesByCollection[0])
        : '';
      const naplOpenDataFilter = experience.id === 'napl' && collectionIDs.length === 1 && collectionIDs[0] === 'NAPL'
        ? buildNaplOpenDataFilter(naplOpenData)
        : '';
      
      // Use unified spatial filter approach: convert bbox to geometry filter for consistency
      if (searchGeometry) {
        params.spatialPredicates = buildAoiSpatialPredicates(searchGeometry);
      } else if (searchBbox) {
        const [west, south, east, north] = searchBbox;
        const bboxGeometry: AoiGeometry = {
          type: 'Polygon',
          coordinates: [[
            [west, south],
            [east, south],
            [east, north],
            [west, north],
            [west, south]
          ]]
        };
        params.spatialPredicates = buildAoiSpatialPredicates(bboxGeometry);
      }
      
      const filtersText = [userFiltersText && `(${userFiltersText})`, geometryValidityFilter, naplGeometryValidityFilter, naplThumbnailFilter, naplOpenDataFilter].filter(Boolean).join(' AND ');
      if (filtersText) params.filter = filtersText;
      return { params, geometryValidityCollectionIds, queryablesByCollection };
  };

  const handleSearch = async (searchBbox?: [number, number, number, number], zoomToResults = true, searchGeometry?: AoiGeometry, overrideCollections?: STACCollection[], overrideTemporal?: string) => {
    searchStateDirty.current = true;
    const requestId = ++searchRequestId.current;
    searchService.cancel();
    searchService.reset();
    setSearchError(null);
    clearSearchResults();

    setIsSearching(true);
    setSearchAnimation(previous => previous + 1);
    showRightPanel(true);

    try {
      const prepared = await prepareSearch(searchBbox, searchGeometry, overrideCollections, overrideTemporal);
      if (requestId !== searchRequestId.current) return;
      if (!prepared) {
        setSearchError({ message: t('errorSelectCollection') });
        return;
      }
      const { params, geometryValidityCollectionIds } = prepared;
      geometryValidityCollections.current = new Set(geometryValidityCollectionIds);
      const headers = await getHeaders();
      if (requestId !== searchRequestId.current) return;
      const result = await searchService.search(params, headers);
      if (requestId !== searchRequestId.current) return;
      setPageSize(params.limit);
      handleSearchResult(result, zoomToResults);
      setNumberMatched(searchService.getNumberMatched());
    } catch (e) {
      if (requestId !== searchRequestId.current) return;
      if (axios.isCancel(e)) return;
      setSearchError(e instanceof SearchUrlTooLongError ? { message: t('aoiSearchUrlTooLong') }
        : e instanceof DateSearchError || e instanceof AoiImportError || e instanceof NumericRangeError
          ? { message: t(e.translationKey) } : searchFetchError(e, t));
      setSearchResults([]);
    } finally {
      if (requestId === searchRequestId.current) setIsSearching(false);
    }
  };

  const openItemLink = useEffectEvent(async (collection: string, uuid: string) => {
    searchStateDirty.current = true;
    const requestId = ++searchRequestId.current;
    searchService.cancel();
    searchService.reset();
    geometryValidityCollections.current = new Set();
    clearSearchResults();
    setSearchError(null);
    setIsSearching(true);
    setSearchAnimation(previous => previous + 1);
    showRightPanel(true);
    try {
      const headers = await getHeaders();
      if (requestId !== searchRequestId.current) return;
      let targetCollection: STACCollection;
      try {
        const token = headers.Authorization?.startsWith('Bearer ') ? headers.Authorization.slice(7) : null;
        targetCollection = await getCollection(stacEndpoint, collection, token);
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 404) {
          if (requestId === searchRequestId.current) setSearchError({ message: t('itemLinkCollectionNotFound') });
          return;
        }
        throw error;
      }
      if (requestId !== searchRequestId.current) return;
      setSelectedCollections([targetCollection]);
      const result = await searchService.searchItem(collection, uuid, headers);
      if (requestId !== searchRequestId.current) return;
      setPageSize(1);
      handleSearchResult(result, true, true);
      setNumberMatched(result.numberMatched);
    } catch (error) {
      if (requestId !== searchRequestId.current || axios.isCancel(error)) return;
      setSearchError(axios.isAxiosError(error) && error.response?.status === 404
        ? { message: t('itemLinkNotFound') } : searchFetchError(error, t));
    } finally {
      if (requestId === searchRequestId.current) setIsSearching(false);
    }
  });

  useEffect(() => {
    if (itemLink?.kind !== 'item' || itemLinkHandled.current) return;
    itemLinkHandled.current = true;
    void openItemLink(itemLink.collection, itemLink.uuid);
  }, [itemLink]);

  const getCurrentSearchBbox = () => {
    const currentBbox = bbox?.split(',').map(Number);
    return currentBbox?.length === 4 && currentBbox.every(Number.isFinite)
      ? currentBbox as [number, number, number, number]
      : undefined;
  };

  const searchWithCurrentAoi = () => {
    void handleSearch(getCurrentSearchBbox(), true, aoiGeometry ?? undefined);
  };

  const cancelInsar = () => {
    searchRequestId.current += 1;
    searchService.cancel();
    setInsarBusy(false);
    setInsarError(t('insarCancelled'));
  };

  const searchInsar = async (minimumOverlap: number, definitiveOnly: boolean) => {
    searchStateDirty.current = true;
    const requestId = ++searchRequestId.current;
    searchService.cancel();
    searchService.reset();
    clearSearchResults();
    setSearchError(null);
    setInsarBusy(true);
    setSearchAnimation(previous => previous + 1);
    showRightPanel(true);
    try {
      const collections = collectionStore.getSnapshot();
      if (collections.length !== 1 || collections[0].id !== 'RCMImageProducts') {
        throw new Error(t('insarUnsupported'));
      }
      const prepared = await prepareSearch(getCurrentSearchBbox(), aoiGeometry ?? undefined, undefined, undefined, true);
      if (requestId !== searchRequestId.current) return;
      if (!prepared) throw new Error(t('insarUnsupported'));
      const queryables = prepared.queryablesByCollection[0];
      if (!queryables['product:type'] || (definitiveOnly && !queryables.orbit_data_source)) {
        throw new Error(t('insarUnsupported'));
      }
      const loaded = await searchInsarCandidates(searchService, prepared.params, definitiveOnly, getHeaders,
        () => requestId === searchRequestId.current, setInsarProgress);
      await new Promise(resolve => window.setTimeout(resolve, 0));
      if (requestId !== searchRequestId.current) return;
      const matches = findInsarPairs(loaded.items, minimumOverlap, definitiveOnly);
      const stacks = groupInsarStacks(matches.pairs);
      setInsarResults({ ...matches, stacks, incomplete: loaded.incomplete });
      const items = stacks.flatMap(stack => stack.items);
      setSearchResults(items);
      setLoadedResults(items);
      setMapResults(items);
      setDiscovered({ count: items.length, hasMore: false });
      const extent = getItemsExtent(items);
      if (extent) setZoomBounds(extent);
    } catch (error) {
      if (requestId !== searchRequestId.current || axios.isCancel(error)) return;
      setInsarError(error instanceof SearchUrlTooLongError ? t('aoiSearchUrlTooLong')
        : error instanceof DateSearchError || error instanceof AoiImportError || error instanceof NumericRangeError
          ? t(error.translationKey) : `${t('insarSearchFailed')} ${getSearchErrorDetails(error)}`);
    } finally {
      if (requestId === searchRequestId.current) setInsarBusy(false);
    }
  };

  // Tour demo search: select specified collection and search with specified time range
  const searchForTourDemo = useCallback(async (collectionId: string, temporalOption: string) => {
    try {
      // Try to find collection in all available collections
      let targetCollection = allCollections.find(c => c.id === collectionId);
      
      if (!targetCollection) {
        // If not found in loaded collections, try to fetch it directly
        console.warn(`Tour demo search: Collection "${collectionId}" not found in loaded collections. Attempting to fetch directly...`);
        try {
          const queryablesToken = authToken ? await getValidAuthToken() : null;
          targetCollection = await getCollection(stacEndpoint, collectionId, queryablesToken);
          console.log(`Successfully fetched collection "${collectionId}" directly`);
        } catch (error) {
          console.error(`Failed to fetch collection "${collectionId}":`, error);
          console.warn(`Tour demo search failed: Collection "${collectionId}" not found. Available: ${allCollections.map(c => c.id).join(', ')}`);
          searchStateDirty.current = true;
          setSearchError(searchFetchError(error, t));
          return;
        }
      }

      console.log(`Tour: Searching for ${collectionId} with temporal option ${temporalOption}`);
      
      // Set the selected collections to highlight the checkmark
      setSelectedCollections([targetCollection]);
      
      // Set time range to the specified option
      setSearchTemporal(temporalOption);
      
      // Use a small delay to let state updates settle, then trigger search
      setTimeout(() => {
        void handleSearch(getCurrentSearchBbox(), true, aoiGeometry ?? undefined, [targetCollection], temporalOption);
      }, 50);
    } catch (error) {
      console.error('Tour demo search failed:', error);
      searchStateDirty.current = true;
      setSearchError(searchFetchError(error, t));
    }
  }, [allCollections, aoiGeometry, authToken, stacEndpoint, t, getValidAuthToken]);

  const getCurrentSearchUrl = async () => {
    const criteria = currentSearchCriteria.current;
    const revision = searchDates.getSnapshot().revision;
    const panelRevision = criteriaRevision.current;
    let prepared;
    try {
      prepared = await prepareSearch(getCurrentSearchBbox(), aoiGeometry ?? undefined);
    } catch (error) {
      throw new Error(error instanceof SearchUrlTooLongError ? t('aoiSearchUrlTooLong')
        : error instanceof DateSearchError || error instanceof AoiImportError || error instanceof NumericRangeError
          ? t(error.translationKey) : t('errorFetch'), { cause: error });
    }
    if (!prepared) throw new Error(t('errorSelectCollection'));
    let urls: string[];
    try {
      urls = await searchService.getSearchUrls(prepared.params);
    } catch (error) {
      throw new Error(error instanceof SearchUrlTooLongError ? t('aoiSearchUrlTooLong') : t('errorFetch'), { cause: error });
    }
    if (criteria !== currentSearchCriteria.current || revision !== searchDates.getSnapshot().revision || panelRevision !== criteriaRevision.current) throw new Error(t('searchCriteriaChanged'));
    if (urls.length !== 1) throw new Error(t('searchMultipleUrls'));
    return urls[0];
  };

  const [openBlind, setOpenBlind] = useState<'downloads' | 'preferences' | 'processing' | 'resources' | null>(null);
  const isPreferencesOpen = openBlind === 'preferences';
  const isDownloadsOpen = openBlind === 'downloads';
  const isProcessingOpen = openBlind === 'processing';
  const isResourcesOpen = openBlind === 'resources';
  const processingCandidates = useMemo(() => searchResults.filter(item => selectedFootprints.has(item.id) && isProcessingItem(item)), [searchResults, selectedFootprints]);
  const toggleBlind = (blind: 'downloads' | 'preferences' | 'processing' | 'resources') => {
    setIsAuthOpen(false);
    setOpenBlind(current => current === blind ? null : blind);
  };

  const closeBlind = () => {
    console.log('closeBlind called, setting openBlind to null');
    setOpenBlind(null);
  };

  // On phones, the device back button closes whatever panel or blind is covering the map.
  const overlayOpen = isMobile && (leftOpen || rightOpen || isAuthOpen || openBlind !== null);
  useEffect(() => {
    if (!overlayOpen) return;
    window.history.pushState({ eodmsOverlay: true }, '');
    const onPopState = () => {
      // Landing back on one of our own entries (e.g. after a StrictMode remount) isn't a user "back".
      if (window.history.state?.eodmsOverlay) return;
      setLeftOpen(false);
      setRightOpen(false);
      setIsAuthOpen(false);
      setOpenBlind(null);
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      // Closed from the UI: drop the history entry we added.
      if (window.history.state?.eodmsOverlay) window.history.back();
    };
  }, [overlayOpen, setIsAuthOpen]);

  // Load data directly from localStorage
  const getLocalOrdersCount = (): number => {
    if (!username) {
      return 0;
    }

    try {
      const raw = localStorage.getItem(`orders_${username}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.length : 0;
    } catch {
      return 0;
    }
  };

  return (
    <AssetFolderDownloadProvider>
    <BlindContainerContext.Provider value={contentEl}>
    <Box sx={{
      display: 'flex',
      height: '100vh',
      '@supports (height: 100dvh)': { height: '100dvh' },
      width: '100%',
      flexDirection: 'column',
      overflow: 'hidden',
    }}>
      <AppBar position="static" color="default" sx={{ zIndex: (theme) => theme.zIndex.drawer + 1}}>
        <Toolbar variant="dense" sx={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) max-content',
          px: { xs: 1, sm: 2 },
        }}>
          <Box sx={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
          <Box
            component="a"
            href={language === 'en' ? 'https://natural-resources.canada.ca/' : 'https://ressources-naturelles.canada.ca/'}
            target="_blank"
            rel="noopener noreferrer"
            sx={{ display: 'flex', alignItems: 'center', ml: 1, mr: 1.5, flexShrink: 0,
              width: isMobile ? Math.round(22 * 155.4 / 75.97) : 'auto', overflow: 'hidden',
              '@media (max-width: 480px)': { ml: 0, mr: 0.5 } }}
          >
            <Box
              component="img"
              src={`${import.meta.env.BASE_URL.replace(/\/+$/, '')}/NRCan.svg`}
              alt={t('governmentOfCanada')}
              sx={{
                height: 22,
                width: 'auto',
                display: 'block',
                flexShrink: 0,
                objectFit: 'contain',
                // Official all-white monochrome form on dark backgrounds.
                filter: displayMode === 'dark' ? 'brightness(0) invert(1)' : 'none',
              }}
            />
          </Box>
          <Divider orientation="vertical" flexItem variant="middle" sx={{ mr: 1.5, '@media (max-width: 480px)': { mr: 0.5 } }} />
          <Typography component="div" variant="body2" sx={{
            fontWeight: 700,
            lineHeight: 1.2, px: isMobile ? 0.5 : 1, py: 0.5, minWidth: 0, flexShrink: 1,
            maxWidth: isMobile ? undefined : 'min(38vw, 420px)', overflowWrap: 'anywhere',
          }}>
            {isMobile
              ? experience.id === 'napl' ? t('naplTitle') : experience.id === 'insarstacks' ? t('insarTitle') : 'EODMS'
              : t(experience.id === 'napl' ? 'naplWelcomeTitle' : experience.id === 'insarstacks' ? 'insarTitle' : 'eodmsBrandTitle')}
          </Typography>
          <Chip
            label="BETA"
            size="small"
            color="secondary"
            sx={{ height: isMobile ? 18 : 26, fontSize: isMobile ? 9 : undefined, fontWeight: 700, flexShrink: 0, borderRadius: '999px', boxShadow: 1,
              '@media (max-width: 480px)': { '& .MuiChip-label': { px: 0.5 } } }}
          />
          <Box sx={{
            display: isMobile ? 'none' : 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: { xs: 0.75, sm: 1.25 },
            rowGap: 0.75,
            ml: { xs: 1, sm: 2 },
            minWidth: 0,
            maxWidth: { xs: 150, sm: 'min(38vw, 420px)' },
          }}>
            {showStagingBadge && (
              <Tooltip title={stagingEndpointTooltip} slotProps={{ tooltip: { sx: { whiteSpace: 'pre-line', maxWidth: 440 } } }}>
                <Chip
                  icon={<ScienceIcon fontSize="small" />}
                  label="STAGING"
                  size="small"
                  color="warning"
                  sx={{ height: 26, fontWeight: 700, flexShrink: 0, borderRadius: '999px', boxShadow: 1 }}
                />
              </Tooltip>
            )}
            {import.meta.env.DEV && (
              <Tooltip title={proxyEndpointTooltip} slotProps={{ tooltip: { sx: { whiteSpace: 'pre-line', maxWidth: 520 } } }}>
                <Chip
                  icon={<RouteIcon fontSize="small" />}
                  label="PROXY"
                  size="small"
                  color="info"
                  sx={{ height: 26, fontWeight: 700, flexShrink: 0, borderRadius: '999px', boxShadow: 1 }}
                />
              </Tooltip>
            )}
          </Box>

          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: isMobile ? 0.25 : 0.5, minWidth: 0 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Tooltip title={authToken && firstName ? `${t('hello')}${firstName}` : t('provideAuth')}>
              <IconButton
                onClick={() => { setOpenBlind(null); setIsAuthOpen(!isAuthOpen); }}
                sx={{ ...barButtonSx(isAuthOpen), ...(isMobile && { width: 44, height: 44 }) }}
                data-tour="login-button"
              >
                {authToken ? (
                  <Avatar sx={{ width: 24, height: 24, fontSize: 11, fontWeight: 700, bgcolor: 'primary.main', color: 'primary.contrastText' }}>
                    {getInitials(username) || <PersonOutlineIcon sx={{ fontSize: 16 }} />}
                  </Avatar>
                ) : <PersonOutlineIcon fontSize="small" />}
              </IconButton>
            </Tooltip>

            {!isMobile && username && experience.id !== 'napl' && (
              <Tooltip title={t('viewDownloads')}>
                <IconButton onClick={() => toggleBlind('downloads')} sx={barButtonSx(isDownloadsOpen)} data-tour="downloads-button">
                  <Badge badgeContent={getLocalOrdersCount()} color="warning" max={99}>
                    <DownloadingSharpIcon fontSize="small" />
                  </Badge>
                </IconButton>
              </Tooltip>
            )}

            {!isMobile && username && experience.id === 'eodms' && (
              <Tooltip title={`${t('processingJobs')} (${processingJobs?.length ?? 0})`}>
                <IconButton aria-label={`${t('processingJobs')} (${processingJobs?.length ?? 0})`} onClick={() => toggleBlind('processing')} sx={barButtonSx(isProcessingOpen)} data-tour="processing-button">
                  <Badge badgeContent={processingJobs?.length ?? 0} color="secondary" max={99}>
                    <ScienceIcon fontSize="small" />
                  </Badge>
                </IconButton>
              </Tooltip>
            )}

            {!isMobile && (
              <Tooltip title={t('preferences')}>
                <IconButton onClick={() => toggleBlind('preferences')} sx={barButtonSx(isPreferencesOpen)} data-tour="preferences-button">
                  <SettingsIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}

            <FeedbackControl isMobile={isMobile} hideTrigger open={feedbackOpen} onOpenChange={setFeedbackOpen} getSearchUrl={getCurrentSearchUrl} />

            <PreferencesPanel 
              open={isPreferencesOpen} 
              onClose={closeBlind}
            />

          </Box>

          {!isMobile && experience.id === 'eodms' && (
            <Button
              size="small"
              aria-haspopup="dialog"
              aria-controls={isResourcesOpen ? 'resources-panel' : undefined}
              aria-expanded={isResourcesOpen}
              onClick={() => toggleBlind('resources')}
              sx={headerLinkSx}
            >
              {t('resources')}
            </Button>
          )}

          {isMobile && (
            <IconButton
              aria-label={language === 'en' ? 'More options' : 'Plus d’options'}
              aria-controls={overflowAnchor ? 'mobile-overflow-menu' : undefined}
              aria-haspopup="menu"
              aria-expanded={Boolean(overflowAnchor)}
              onClick={(event) => setOverflowAnchor(event.currentTarget)}
              sx={{ width: 44, height: 44, flexShrink: 0 }}
            >
              <MoreVertIcon fontSize="small" />
            </IconButton>
          )}

          <Menu
            id="mobile-overflow-menu"
            anchorEl={overflowAnchor}
            open={Boolean(overflowAnchor)}
            onClose={() => setOverflowAnchor(null)}
            disableRestoreFocus={isResourcesOpen}
          >
            {(showStagingBadge || import.meta.env.DEV) && (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, px: 2, py: 1, maxWidth: 280 }}>
                {showStagingBadge && (
                  <Tooltip title={stagingEndpointTooltip} slotProps={{ tooltip: { sx: { whiteSpace: 'pre-line', maxWidth: 440 } } }}>
                    <Chip icon={<ScienceIcon fontSize="small" />} label="STAGING" size="small" color="warning" />
                  </Tooltip>
                )}
                {import.meta.env.DEV && (
                  <Tooltip title={proxyEndpointTooltip} slotProps={{ tooltip: { sx: { whiteSpace: 'pre-line', maxWidth: 520 } } }}>
                    <Chip icon={<RouteIcon fontSize="small" />} label="PROXY" size="small" color="info" />
                  </Tooltip>
                )}
              </Box>
            )}
            {username && experience.id !== 'napl' && (
              <MenuItem onClick={() => { setOverflowAnchor(null); toggleBlind('downloads'); }}>
                <ListItemIcon><Badge badgeContent={getLocalOrdersCount()} color="warning" max={99}><DownloadingSharpIcon fontSize="small" /></Badge></ListItemIcon>
                <ListItemText>{t('viewDownloads')}</ListItemText>
              </MenuItem>
            )}
            {username && experience.id === 'eodms' && (
              <MenuItem onClick={() => { setOverflowAnchor(null); toggleBlind('processing'); }}>
                <ListItemIcon><Badge badgeContent={processingJobs?.length ?? 0} color="secondary" max={99}><ScienceIcon fontSize="small" /></Badge></ListItemIcon>
                <ListItemText>{t('processingJobs')}</ListItemText>
              </MenuItem>
            )}
            <MenuItem onClick={() => { setOverflowAnchor(null); toggleBlind('preferences'); }}>
              <ListItemIcon><SettingsIcon fontSize="small" /></ListItemIcon>
              <ListItemText>{t('preferences')}</ListItemText>
            </MenuItem>
            {experience.id !== 'insarstacks' && <MenuItem onClick={() => { setOverflowAnchor(null); handleStartTour(); }}>
              <ListItemIcon><GuidanceIcon fontSize="small" /></ListItemIcon>
              <ListItemText>{t('takeTour')}</ListItemText>
            </MenuItem>}
            <MenuItem onClick={() => { setOverflowAnchor(null); setFeedbackOpen(true); }}>
              <ListItemIcon><ChatBubbleOutlineIcon fontSize="small" /></ListItemIcon>
              <ListItemText>{t('feedback')}</ListItemText>
            </MenuItem>
            {experience.id === 'eodms' && (
              <MenuItem aria-haspopup="dialog" onClick={() => { setOverflowAnchor(null); toggleBlind('resources'); }}>
                <ListItemIcon><LinkIcon fontSize="small" /></ListItemIcon>
                <ListItemText>{t('resources')}</ListItemText>
              </MenuItem>
            )}
            <MenuItem onClick={() => { setOverflowAnchor(null); showRightPanel(!rightOpen); }}>
              <ListItemIcon><Badge badgeContent={loadedResults.length > 0 ? `${loadedResults.length}${discovered.hasMore ? '…' : ''}` : 0} color="secondary"><ManageSearchIcon fontSize="small" /></Badge></ListItemIcon>
              <ListItemText>{t('toggleResults')}</ListItemText>
            </MenuItem>
            <MenuItem onClick={() => { setOverflowAnchor(null); showLeftPanel(!leftOpen); }}>
              <ListItemIcon><GuidanceIcon fontSize="small" /></ListItemIcon>
              <ListItemText>{t('toggleSearchPanel')}</ListItemText>
            </MenuItem>
          </Menu>

          {experience.id === 'eodms' && <ResourcesPanel open={isResourcesOpen} onClose={closeBlind} onOpenFeedback={() => {
            closeBlind();
            setFeedbackOpen(true);
          }} />}

          <Button
            size="small"
            lang={language === 'en' ? 'fr' : 'en'}
            aria-label={language === 'en' ? 'Français' : 'English'}
            onClick={() => setLanguage(language === 'en' ? 'fr' : 'en')}
            sx={{ ...headerLinkSx, ...(isMobile && { minWidth: 44, minHeight: 44, px: 0.5 }), flexShrink: 0 }}
          >
            {language === 'en' ? 'Français' : 'English'}
          </Button>

          <Blind open={isAuthOpen} onClose={() => setIsAuthOpen(false)} align="right" width={420}>
            {(() => {
              const termsLink = (
                <Button
                  size="small"
                  startIcon={<DescriptionOutlinedIcon />}
                  onClick={() => {
                    setIsAuthOpen(false);
                    setManualTermsOpen(true);
                  }}
                  sx={{ textTransform: 'none', color: 'text.secondary', ml: -0.5 }}
                >
                  {t('termsOfUseTitle')}
                </Button>
              );
              return !authToken ? <AuthPanel footerStart={termsLink} /> : <LogoutPanel footerStart={termsLink} />;
            })()}
          </Blind>
          {experience.id !== 'napl' && <DownloadPanel
            key={`downloads-${username ?? 'guest'}`}
            open={isDownloadsOpen}
            onClose={closeBlind}
          />}
          {experience.id === 'eodms' && <ProcessingPanel key={`processing-${username ?? 'guest'}`} open={isProcessingOpen && !!username} onClose={closeBlind} onSubmitted={(submission, job, processId, itemId, inputs, collection, orderKey) => {
            setProcessingReceipt(username ? { username, submission, job, processId, itemId } : null);
            setSubmissionToastOpen(true);
            registerJob(job, { processID: processId, inputs, collection, itemId, orderKey });
            void refreshJobs();
          }} onBatchSubmitted={submittedItemIDs => {
            const submitted = new Set(submittedItemIDs);
            setSelectedFootprints(current => new Set([...current].filter(itemID => !submitted.has(itemID))));
          }} receipt={processingReceipt?.username === username ? processingReceipt : null} jobs={processingJobs} jobsLoaded={processingJobsLoaded} jobsError={processingJobsError} onRefreshJobs={refreshJobs} onRefreshJob={refreshJob} onRetryJob={retryJob} retryableJobIDs={retryableJobIDs} jobDetailsByID={jobDetailsByID} onClearHistory={clearProcessingHistory} candidates={processingCandidates} />}
          </Box>
        </Toolbar>
        <SkyBar />
      </AppBar>

      <LoadingMask loading={isSearching || insarBusy} backdropOpacity={0.7} indicator={isSearching || insarBusy ? <LoaderCycle loaders={experience.id === 'insarstacks' ? INSAR_SEARCH_LOADERS : experience.id === 'napl' ? NAPL_SEARCH_LOADERS : SEARCH_LOADERS} start={searchAnimation} /> : undefined} onCancel={insarBusy ? cancelInsar : cancelSearch} cancelText={t('cancel')}>
        <Box ref={setContentEl} sx={{
          display: 'flex', flexGrow: 1, overflow: 'hidden', position: 'relative',
          flexDirection: isMobile ? 'column' : 'row', minHeight: 0,
          cursor: isResizingResults ? 'col-resize' : undefined,
          userSelect: isResizingResults ? 'none' : undefined,
        }}>
          <Drawer variant="persistent" anchor={isMobile ? 'bottom' : 'left'} open={leftOpen} sx={isMobile ? {
            order: 1, width: '100%', height: leftOpen ? '65%' : 0, flexShrink: 0, minHeight: 0, position: 'relative', zIndex: MOBILE_DRAWER_Z_INDEX,
            '& .MuiDrawer-paper': { width: '100%', height: '100%', position: 'relative', borderRadius: '12px 12px 0 0', boxShadow: MOBILE_DRAWER_SHADOW },
          } : { width: leftOpen ? DRAWER_WIDTH : 0, flexShrink: 0, '& .MuiDrawer-paper': { width: DRAWER_WIDTH, position: 'relative', boxShadow: `${TOP_TUCK_SHADOW}, 4px 0 12px -4px rgba(0,0,0,0.3)` } }}>
            <SearchPanel 
              stacEndpoint={stacEndpoint} fixedCollectionId={fixedCollectionId}
              showNaplCollectionToggle={experience.id === 'napl'} naplOpenData={naplOpenData} onNaplOpenDataChange={setNaplOpenData}
              collectionStore={collectionStore} linkedCollectionId={itemLink?.kind === 'item' ? itemLink.collection : undefined} setSelectedCollections={setSelectedCollections}
              filterStore={filterStore} setFilters={setFilters}
              onCollectionsLoaded={setAllCollections}
              searchLimit={searchLimit} setSearchLimit={setSearchLimit} searchTemporal={searchTemporal} setSearchTemporal={setSearchTemporal}
              startDate={searchDates.getSnapshot().start} setStartDate={value => updateSearchDate('start', value)}
              endDate={searchDates.getSnapshot().end} setEndDate={value => updateSearchDate('end', value)}
              supportsSearch={supportsSearch} supportsSorting={supportsSorting} sortStore={sortStore} setSortby={setSortby} executeSearch={searchWithCurrentAoi}
              onSearchInsar={experience.id === 'insarstacks' ? () => void searchInsar(Number(insarOverlap), insarDefinitive) : undefined}
              insarMode={experience.id === 'insarstacks'}
              insarSettings={experience.id === 'insarstacks' ? {
                overlap: insarOverlap, definitiveOnly: insarDefinitive, busy: insarBusy,
                onOverlapChange: value => { setInsarOverlap(value); resetSearch(); },
                onDefinitiveChange: value => { setInsarDefinitive(value); resetSearch(); },
              } : undefined}
              onMapControlHint={highlightMapControl}
              aoiGeometry={aoiGeometry} aoiBbox={bbox} onClearAoi={() => replaceBboxAoi(null)}
              compactMobileDrawer={isMobile}
              onClose={isMobile ? () => showLeftPanel(false) : undefined}
              onStartTour={handleStartTour}
            />
          </Drawer>
          <Box sx={{ display: 'flex', flexDirection: 'column', flexGrow: 1, minWidth: 0, minHeight: 0 }}>
          <Box sx={{ 
            flex: '1 1 0',
            minWidth: 0,
            minHeight: 0,
            position: 'relative',
            '& .leaflet-container': {
              backgroundColor: displayMode == 'dark'
              ? "rgb(34, 34, 34)"
              : "rgb(221, 221, 221)"
            },
            '& .leaflet-control-attribution a': {
              color: 'primary.main',
            },
            '& .leaflet-control-attribution': {
              color: 'text.primary',
              backgroundColor: 'background.paper',
            },
            '& .leaflet-tile-pane .leaflet-tile, & .leaflet-tile-pane canvas': {
              color: "#000000",
              filter: displayMode == 'dark'
              ? 'invert(100%) hue-rotate(180deg) brightness(95%) contrast(90%)' 
              : 'none',
            },
            '& .leaflet-marker-icon:not(.stac-map-action-chip), & .leaflet-popup-content-wrapper': {
              filter: displayMode == 'dark' 
              ? 'invert(100%) hue-rotate(-180deg)' 
              : 'none',
            } 
          }}>
            <StacMap aoiBbox={bbox} aoiGeometry={aoiGeometry} onAoiImported={handleAoiImported} onLocationSelected={handleLocationSelected} zoomBounds={zoomBounds} onZoomToResults={handleZoomToResults}
              searchResults={mapResults} selectedFootprints={selectedFootprints} onFeatureClick={handleMapFeatureClick} focusedItem={focusedItem}
              hoveredItem={hoveredItem} onHoverItem={setHoveredItem} focusCanada showLocationSearchBar
              compactControls={isMobile && (leftOpen || rightOpen)}
              activeThumbnails={activeThumbnails} allowThumbnailRotation={experience.id === 'napl'} setBbox={replaceBboxAoi}
              onMapActionTargetChange={handleMapActionTargetChange}
              mapCornerControls={
                <Box sx={{ display: 'flex', alignItems: 'center', bgcolor: 'background.paper', borderRadius: 1, boxShadow: 2 }}>
                  {experience.id !== 'insarstacks' && <Tooltip title={t('takeTour')}>
                    <IconButton aria-label={t('takeTour')} onClick={handleStartTour} sx={{ ...barButtonSx(tourActive), width: appDesign.controlSize, height: appDesign.controlSize, ...mapFocusSx }}>
                      <GuidanceIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>}
                  <Tooltip title={t('feedback')}>
                    <IconButton aria-label={t('feedback')} aria-haspopup="dialog" onClick={() => setFeedbackOpen(true)} sx={{ ...barButtonSx(feedbackOpen), width: appDesign.controlSize, height: appDesign.controlSize, ...mapFocusSx }}>
                      <ChatBubbleOutlineIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title={t('resourcesGithub')}>
                    <IconButton component="a" href="https://github.com/eodms-sgdot" target="_blank" rel="noopener noreferrer"
                      aria-label={`${t('resourcesGithub')} (${t('resourcesNewTab')})`}
                      sx={{ ...barButtonSx(false), width: appDesign.controlSize, height: appDesign.controlSize, ...mapFocusSx, '&.MuiIconButton-root': { color: 'text.secondary' } }}>
                      <GitHubIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Box>
              }
              mapCenterControls={isMobile && !leftOpen && !rightOpen && (
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <Tooltip title={t('openSearchPanel')}>
                    <Fab size="small" color="primary" aria-label={t('openSearchPanel')} aria-controls="search-panel" aria-expanded={false}
                      onClick={() => showLeftPanel(true)} sx={mapFilledFocusSx}>
                      <SearchIcon />
                    </Fab>
                  </Tooltip>
                  {loadedResults.length > 0 && <Tooltip title={t('openResultsPanel')}>
                    <Fab size="small" color="primary" aria-label={`${t('openResultsPanel')} (${loadedResults.length}${discovered.hasMore ? '…' : ''})`} aria-controls="results-panel" aria-expanded={false}
                      onClick={() => showRightPanel(true)} sx={mapFilledFocusSx}>
                      <Badge badgeContent={`${loadedResults.length}${discovered.hasMore ? '…' : ''}`} color="secondary">
                        <ManageSearchIcon />
                      </Badge>
                    </Fab>
                  </Tooltip>}
                </Box>
              )}
            />
            {!isMobile && (
              <Tooltip title={t(leftOpen ? 'closeSearchPanel' : 'openSearchPanel')} placement="right">
                <IconButton aria-label={t(leftOpen ? 'closeSearchPanel' : 'openSearchPanel')} aria-expanded={leftOpen} aria-controls="search-panel"
                  onClick={() => showLeftPanel(!leftOpen)}
                  sx={{
                    position: 'absolute', left: 10, top: 'var(--stac-panel-toggle-top, 64px)',
                    zIndex: 1001, width: 44, height: appDesign.controlSize, borderRadius: 1, ...mapFocusSx,
                    bgcolor: 'background.paper', color: leftOpen ? 'primary.main' : 'text.secondary', boxShadow: 2,
                    '&:hover': { bgcolor: 'background.paper' },
                  }}>
                  {leftOpen ? <ChevronLeftIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
                  <GuidanceIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </Tooltip>
            )}
            {!isMobile && loadedResults.length > 0 && (
              <Tooltip title={t(rightOpen ? 'closeResultsPanel' : 'openResultsPanel')} placement="left">
                <IconButton aria-label={t(rightOpen ? 'closeResultsPanel' : 'openResultsPanel')} aria-expanded={rightOpen} aria-controls="results-panel"
                  onClick={() => showRightPanel(!rightOpen)}
                  sx={{
                    position: 'absolute', right: 10, top: 'var(--stac-panel-toggle-top, 64px)',
                    zIndex: 1001, width: 44, height: appDesign.controlSize, borderRadius: 1, ...mapFocusSx,
                    bgcolor: 'background.paper', color: rightOpen ? 'primary.main' : 'text.secondary', boxShadow: 2,
                    '& .MuiBadge-badge': { right: 0, transform: 'translate(0, -50%)' },
                    '&:hover': { bgcolor: 'background.paper' },
                  }}>
                  <Badge badgeContent={loadedResults.length > 0 ? `${loadedResults.length}${discovered.hasMore ? '…' : ''}` : 0} color="secondary">
                    <ManageSearchIcon sx={{ fontSize: 18 }} />
                  </Badge>
                  {rightOpen ? <ChevronRightIcon fontSize="small" /> : <ChevronLeftIcon fontSize="small" />}
                </IconButton>
              </Tooltip>
            )}
          </Box>
          </Box>
          <Drawer variant="persistent" anchor={isMobile ? 'bottom' : 'right'} open={rightOpen} sx={isMobile ? {
            order: 1, width: '100%', height: rightOpen ? '65%' : 0, flexShrink: 0, minHeight: 0, position: 'relative', zIndex: MOBILE_DRAWER_Z_INDEX,
            '& .MuiDrawer-paper': { width: '100%', height: '100%', position: 'relative', borderRadius: '12px 12px 0 0', boxShadow: MOBILE_DRAWER_SHADOW },
          } : { width: rightOpen ? calcResultsDrawerWidth() : 0, flexShrink: 0, '& .MuiDrawer-paper': { width: calcResultsDrawerWidth(), position: 'relative', boxShadow: `${TOP_TUCK_SHADOW}, -4px 0 12px -4px rgba(0,0,0,0.3)` } }}>
            {experience.id === 'insarstacks' && !(itemLink?.kind === 'item' && searchResults.length > 0 && !insarResults) ? (
              <InsarStacksResultsPanel results={searchResults} collections={allCollections}
                pairResults={insarResults} busy={insarBusy} progress={insarProgress} error={insarError}
                open={rightOpen} compactMobileDrawer={isMobile} selected={selectedFootprints}
                focusedItem={focusedItem} hoveredItem={hoveredItem} mapActionTarget={mapActionTarget}
                activeThumbnails={activeThumbnails} onClose={() => showRightPanel(false)} onClear={handleOnResultsClear}
                onCancel={cancelInsar} onSelect={handleToggleFootprint} onSelectPage={handleSetPageSelection}
                onClearCart={() => {
                  setFocusedItem(previous => previous && selectedFootprints.has(previous) ? null : previous);
                  setSelectedFootprints(new Set());
                }}
                onZoom={handleZoom} onHoverItem={setHoveredItem} onToggleThumbnail={handleToggleThumbnail}
                onRemovePageThumbnails={handleRemovePageThumbnails} />
            ) : <ResultsPanel
              results={searchResults} loadedResults={loadedResults} collections={allCollections} open={rightOpen} onClose={() => showRightPanel(false)} onZoom={handleZoom}
              compactMobileDrawer={isMobile}
              onProcessCart={() => { setOpenBlind('processing'); setIsAuthOpen(false); }}
              isSearching={isSearching} selectedFootprints={selectedFootprints}
              onToggleFootprint={handleToggleFootprint} onSetPageSelection={handleSetPageSelection}
              onClearCart={() => {
                setFocusedItem(previous => previous && selectedFootprints.has(previous) ? null : previous);
                setSelectedFootprints(new Set());
              }} focusedItem={focusedItem}
              hoveredItem={hoveredItem} onHoverItem={setHoveredItem}
              mapActionTarget={mapActionTarget}
              activeThumbnails={activeThumbnails} onToggleThumbnail={handleToggleThumbnail} onRemovePageThumbnails={handleRemovePageThumbnails} onClear={handleOnResultsClear}
              hasNext={pagingState.hasNext} hasPrevious={pagingState.hasPrevious} 
              currentPage={pagingState.currentPage} totalDiscoveredPages={pagingState.totalDiscoveredPages} 
              onNextPage={handleNextPage} onPreviousPage={handlePreviousPage} onGoToPage={handleGoToPage} 
              numberMatched={numberMatched} userId={username} authToken={authToken} stacUrl={stacEndpoint}
              experienceId={experience.id}
            />}
          </Drawer>
          {rightOpen && !isMobile && (
            <Box
              role="separator"
              aria-label={t('resizeResultsPanel')}
              aria-orientation="vertical"
              aria-valuemin={MIN_RESULTS_WIDTH}
              aria-valuemax={getMaxResultsWidth()}
              aria-valuenow={Math.min(resultsWidth, getMaxResultsWidth())}
              tabIndex={0}
              title={t('resizeResultsPanel')}
              onKeyDown={event => {
                const step = event.shiftKey ? 64 : 16;
                if (event.key === 'ArrowLeft') {
                  event.preventDefault();
                  setResultsWidth(width => clampResultsWidth(width + step));
                } else if (event.key === 'ArrowRight') {
                  event.preventDefault();
                  setResultsWidth(width => clampResultsWidth(width - step));
                } else if (event.key === 'Home') {
                  event.preventDefault();
                  setResultsWidth(MIN_RESULTS_WIDTH);
                } else if (event.key === 'End') {
                  event.preventDefault();
                  setResultsWidth(getMaxResultsWidth());
                }
              }}
              onPointerDown={event => {
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                setIsResizingResults(true);
              }}
              onPointerMove={event => {
                if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                const bounds = contentEl?.getBoundingClientRect();
                if (bounds) setResultsWidth(clampResultsWidth(bounds.right - event.clientX));
              }}
              onPointerUp={event => {
                if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                  event.currentTarget.releasePointerCapture(event.pointerId);
                }
                setIsResizingResults(false);
              }}
              onPointerCancel={() => setIsResizingResults(false)}
              sx={{
                position: 'absolute',
                left: `calc(100% - ${calcResultsDrawerWidth()}px)`,
                top: 0,
                bottom: 0,
                width: 14,
                transform: 'translateX(-100%)',
                zIndex: theme => theme.zIndex.drawer - 1,
                cursor: 'col-resize',
                touchAction: 'none',
                '&::after': {
                  content: '""',
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  width: 4,
                  height: 48,
                  transform: 'translate(-50%, -50%)',
                  borderRadius: 2,
                  bgcolor: isResizingResults ? 'primary.main' : 'text.disabled',
                  transition: 'background-color 120ms ease, width 120ms ease',
                },
                '&:hover::after, &:focus-visible::after, &:active::after': {
                  width: 6,
                  bgcolor: 'primary.main',
                },
                '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 },
              }}
            />
          )}
        </Box>
      </LoadingMask>

      <Snackbar open={!!searchError} autoHideDuration={searchError?.details ? null : 5000}
        onClose={(_, reason) => { if (reason !== 'clickaway' || !searchError?.details) setSearchError(null); }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert onClose={() => setSearchError(null)} severity="error" sx={{ width: '100%' }}>
          {searchError?.message}
          {searchError?.details && <> (<Link component="button" type="button" color="inherit" underline="always"
            aria-label={t('searchErrorDetails')} onClick={() => setSearchErrorDialog(searchError.details ?? null)}>
            {t('searchErrorLink')}
          </Link>)</>}
        </Alert>
      </Snackbar>
      <Dialog open={searchErrorDialog !== null} onClose={() => setSearchErrorDialog(null)} aria-labelledby="search-error-dialog-title" maxWidth="sm" fullWidth>
        <DialogTitle id="search-error-dialog-title">{t('searchErrorDetails')}</DialogTitle>
        <DialogContent dividers>
          <Typography component="pre" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontFamily: 'monospace' }}>{searchErrorDialog}</Typography>
        </DialogContent>
        <DialogActions><Button onClick={() => setSearchErrorDialog(null)}>{t('close')}</Button></DialogActions>
      </Dialog>
      <Snackbar open={submissionToastOpen && processingReceipt?.username === username} autoHideDuration={15000}
        onClose={(_, reason) => { if (reason !== 'clickaway') setSubmissionToastOpen(false); }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}>
        <Alert severity="success" variant="filled" onClose={() => setSubmissionToastOpen(false)}
          action={<Button color="inherit" size="small" onClick={() => { setOpenBlind('processing'); setSubmissionToastOpen(false); }}>{t('processingJobs')}</Button>}>
          {t('processingSubmitted')} (HTTP {processingReceipt?.submission.status})
        </Alert>
      </Snackbar>
      {experience.id !== 'napl' && <OrderReadyNotifier />}
      <TermsOfUseDialog
        key={username ?? 'anonymous'}
        username={username}
        authenticated={!!authToken}
        manualOpen={manualTermsOpen}
        onManualClose={() => setManualTermsOpen(false)}
      />
    </Box>
    <InteractiveTour
      steps={tourSteps}
      isActive={tourActive}
      startStep={tourStartStep}
      onComplete={endTour}
      onStepChange={useCallback((step: TourStep) => {
        if (step.id === 'search-button' && experience.id === 'eodms' && step.collectionId && step.temporalOption) {
          // Auto-search when reaching search-button step
          void searchForTourDemo(step.collectionId, step.temporalOption);
        }
      }, [experience.id, searchForTourDemo])}
    />
    </BlindContainerContext.Provider>
    </AssetFolderDownloadProvider>
  );
}