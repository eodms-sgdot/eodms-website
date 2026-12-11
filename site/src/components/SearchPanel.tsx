import React, { useEffect, useState, useContext, useCallback, useRef } from 'react';
import { Box, ButtonBase, Typography, Checkbox, Collapse, FormGroup, Divider, CircularProgress, Button, IconButton, Tooltip, Alert, Chip, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { alpha } from '@mui/material/styles';
import axios from 'axios';
import { AppContext } from '../AppContext';
import type { STACCollection } from '../types'; 
import type { TranslationKey } from '../i18n';
import SearchFilterSection from './SearchFilterSection';
import SearchDateSection from './datepicker/SearchDateSection';
import SearchSortMenu from './SearchSortMenu';
import SearchSection from './SearchSection';
import SearchInstructions from './SearchInstructions';
import { getCollection, getCollections } from '../services/StacService';
import { fields } from '../session';
import { isCountedFilter } from '../utils/FilterBuilder';
import SearchIcon from '@mui/icons-material/Search';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { SearchPanelHeader } from './PanelHeader';
import NaplWelcome from './NaplWelcome';
import NaplContactInfo from './NaplContactInfo';
import NaplSearchPanel from './NaplSearchPanel';
import EodmsWelcome from './EodmsWelcome';
import { getCollectionTags, isCogCollection } from '../utils/CollectionTags';
import { isCollectionSelected, refreshCollectionSelection, toggleCollectionSelection } from '../utils/CollectionSelection';
import { getEodmsCollectionDisplayName } from '../utils/CollectionDisplayName';
import { groupEodmsCollections } from '../utils/CollectionGroups';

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
  /** Retain a linked collection while the catalog list is refreshed. */
  linkedCollectionId?: string;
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
  /** Highlight a map control referenced by the search instructions. */
  onMapControlHint: (control: 'location' | 'draw') => void;
  compactMobileDrawer?: boolean;
  onClose?: () => void;
}

/**
 * Sidebar component that fetches available STAC collections and provides 
 * form controls for filtering searches by temporal extent and pagination limits.
 * * @param {SearchPanelProps} props - The properties controlling the form states.
 * @returns {JSX.Element} The rendered Search Panel drawer content.
 */
export default function SearchPanel({ 
  stacEndpoint, fixedCollectionId, showNaplCollectionToggle, naplOpenData, onNaplOpenDataChange, selectedCollections, linkedCollectionId, setSelectedCollections, onCollectionsLoaded,
  searchTemporal, setSearchTemporal, startDate, setStartDate, endDate, setEndDate, supportsSearch,
  supportsSorting, sortby, setSortby, executeSearch, onMapControlHint, compactMobileDrawer, onClose
}: SearchPanelProps) {
  
  const [collections, setCollections] = useState<STACCollection[]>([]);
  const [loading, setLoading] = useState(false);
  const [collectionInfoId, setCollectionInfoId] = useState<string | null>(null);
  const [openMissions, setOpenMissions] = useState<Record<string, boolean>>({});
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

  // Identifies what the list shows; a refreshed token keeps it, so that refetch runs silently.
  const listKey = `${stacEndpoint}|${!!authToken}|${fixedCollectionId ?? ''}`;
  const lastListKey = useRef<string | null>(null);

  /**
   * Function that counts the currently applied filters
   * @returns The number of currently applied filters
   */
  const countFilters = useCallback((collectionName?: string):number => {
    let count = 0;

    if (filters) {
      Object.keys(filters)
        .filter(name => collectionName ? name === collectionName : !fixedCollectionId || name === fixedCollectionId)
        .forEach((name) => {
          filters[name].forEach((filterValue) => {
              if(isCountedFilter(filterValue)) {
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
          setSelectedCollections(previous => refreshCollectionSelection(previous, collections, linkedCollectionId));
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
    stacEndpoint, authToken, listKey, fixedCollectionId, linkedCollectionId, setSelectedCollections,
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

  const clearCollectionFilters = useCallback((collectionName: string) => {
    const updatedFilters = { ...filters };
    delete updatedFilters[collectionName];
    setFilters(updatedFilters);
    if (Object.keys(updatedFilters).length === 0) localStorage.removeItem(fields.filters);
  }, [filters, setFilters]);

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
   * It adds/removes it from the selectedCollections list and clears filters
   * when multiple collections are selected.
   * @param collection The checked/unchecked collection
   */
  const toggleCollection = ((collection: STACCollection) => {
    // Without item-search only one collection can be queried, so selecting replaces the selection.
    if(!supportsSearch && !isCollectionSelected(selectedCollections, collection)) {
      setFilters({ [collection.id]: [] });
      setSelectedCollections([collection]);
      return;
    }

    const updatedSelection = toggleCollectionSelection(selectedCollections, collection, supportsSearch);

    if (updatedSelection.length > 1) {
      clearFilters();
    } else if(isCollectionSelected(selectedCollections, collection)) {
      const updated = {...filters};
      delete updated[collection.id];
      setFilters(updated);
    } else {
      const updated = {...filters};
      updated[collection.id] = [];
      setFilters(updated);
    }

    setSelectedCollections(updatedSelection);
  });

  const renderTags = (tags: string[], checkboxId?: string) => tags.length > 0 && (
    <Box component={checkboxId ? 'label' : 'span'} htmlFor={checkboxId} sx={{ display: 'flex', flexWrap: 'wrap', gap: '2px', minWidth: 0, maxWidth: '100%' }}>
      {tags.map(tag => (
        <Chip key={tag} component="span" size="small" variant="outlined"
          label={tag === 'sar' ? 'SAR' : tag === 'cog' ? 'COG' : t(tag === 'aerial' ? 'collectionAerial' : 'collectionOptical')}
          title={tag === 'cog' ? t('collectionCog') : undefined}
          color={tag === 'sar' ? 'info' : tag === 'aerial' ? 'warning' : tag === 'cog' ? 'secondary' : 'success'}
          sx={{ height: 18, fontSize: '0.625rem', borderRadius: '9px', '& .MuiChip-label': { px: 0.75 } }} />
      ))}
    </Box>
  );

  const renderCollectionRow = (c: STACCollection, label: string, hideTags = false) => {
    const isInfoOpen = collectionInfoId === c.id;
    const isSelected = isCollectionSelected(selectedCollections, c);
    const collectionName = getEodmsCollectionDisplayName(c);
    const checkboxId = `collection-checkbox-${encodeURIComponent(c.id)}`;
    return (
      <Box key={c.id} sx={{ width: '100%' }}>
        <Box sx={{
          display: 'flex',
          alignItems: 'flex-start',
          width: '100%',
          px: 0.25,
          py: 0.25,
          borderLeft: '3px solid',
          borderColor: isSelected ? 'primary.main' : 'transparent',
          borderRadius: 1,
          bgcolor: isSelected ? theme => alpha(theme.palette.primary.main, 0.1) : 'transparent',
        }}>
          <Checkbox
            id={checkboxId}
            size="small"
            checked={isSelected}
            onChange={() => toggleCollection(c)}
            slotProps={{ input: { 'aria-label': collectionName } }}
            sx={{ p: 0, width: 24, height: 24, mr: 0.5, flexShrink: 0 }}
          />
          <Box sx={{ display: 'flex', flex: '1 1 auto', flexWrap: 'wrap', alignItems: 'center', gap: 0.5, minWidth: 0, minHeight: 24 }}>
            <Typography component="label" htmlFor={checkboxId} variant="body2" title={label !== collectionName ? collectionName : undefined}
              sx={{ minWidth: 0, maxWidth: '100%', overflowWrap: 'anywhere',
                fontWeight: isSelected ? 600 : 400 }}>
              {label}
            </Typography>
            {renderTags([...(hideTags ? [] : getCollectionTags(c)), ...(isCogCollection(c) ? ['cog'] : [])], checkboxId)}
          </Box>
          {c.description && <IconButton
            size="small"
            aria-label={`${t(isInfoOpen ? 'hideDetails' : 'showDetails')}: ${collectionName}`}
            aria-expanded={isInfoOpen}
            aria-controls={`collection-description-${encodeURIComponent(c.id)}`}
            onClick={() => setCollectionInfoId(isInfoOpen ? null : c.id)}
            sx={{ flexShrink: 0, width: 24, height: 24, p: 0 }}
          >
            <InfoOutlinedIcon fontSize="small" />
          </IconButton>}
        </Box>
        {isInfoOpen && c.description && (
          <Box
            id={`collection-description-${encodeURIComponent(c.id)}`}
            sx={{ ml: 1, mt: 0.25, mb: 0.5, p: 1, borderRadius: 1, bgcolor: 'action.hover' }}
          >
            <Typography variant="caption" color="text.secondary">
              {c.description}
            </Typography>
          </Box>
        )}
      </Box>
    );
  };

  if (showNaplCollectionToggle && fixedCollectionId) {
    return <NaplSearchPanel
      collectionId={fixedCollectionId}
      selectedCollections={selectedCollections}
      loading={loading}
      collectionsError={collectionsError ? `${t(collectionsError.key)}${collectionsError.status ? ` (HTTP ${collectionsError.status})` : ''}` : null}
      naplOpenData={naplOpenData}
      onNaplOpenDataChange={onNaplOpenDataChange}
      filterCount={countFilters(fixedCollectionId)}
      clearFilters={() => clearCollectionFilters(fixedCollectionId)}
      searchTemporal={searchTemporal}
      setSearchTemporal={setSearchTemporal}
      startDate={startDate}
      setStartDate={setStartDate}
      endDate={endDate}
      setEndDate={setEndDate}
      supportsSorting={supportsSorting}
      sortby={sortby}
      setSortby={setSortby}
      executeSearch={executeSearch}
      onMapControlHint={onMapControlHint}
      compactMobileDrawer={compactMobileDrawer}
      onClose={onClose}
    />;
  }

  return (
    <Box id="search-panel" sx={{display: "flex", flexDirection: "column", height: "100%", minHeight: 0, position: "relative" }} data-tour="collections">
      {onClose && <SearchPanelHeader onClose={onClose} compactMobileDrawer={compactMobileDrawer} />}
      {fixedCollectionId ? <NaplWelcome hideHero={Boolean(onClose)} /> : !onClose && <EodmsWelcome />}

      {collectionsError && (!onClose || fixedCollectionId) && <Alert severity="error" sx={{ mx: 2, mt: 1 }}>
        {t(collectionsError.key)}{collectionsError.status ? ` (HTTP ${collectionsError.status})` : ''}
      </Alert>}

      <Box sx={{
        display: "flex", flexDirection: "column", flex: "1 1 auto", overflowY: "auto",
        minHeight: 0, px: 2, pt: 2, pb: 2,
      }}>
      {!fixedCollectionId && <SearchInstructions experience="eodms" onMapControlHint={onMapControlHint} onClose={onClose} />}
      {collectionsError && onClose && !fixedCollectionId && <Alert severity="error" sx={{ mb: 1 }}>
        {t(collectionsError.key)}{collectionsError.status ? ` (HTTP ${collectionsError.status})` : ''}
      </Alert>}
      {!fixedCollectionId && <SearchSection
        title={t('collections')}
        badge={selectedCollections.length}
        summary=""
        detailSummary={selectedCollections.length > 0 ? selectedCollections.map(getEodmsCollectionDisplayName).join(', ') : ''}
        hasValue={selectedCollections.length > 0}
        onReset={clearCollections}
        defaultOpen={!fixedCollectionId}
      >
        {loading ? (
          <CircularProgress size={24} sx={{ my: 2 }} />
        ) : (
          <FormGroup>
            {groupEodmsCollections(collections, getEodmsCollectionDisplayName).map(group => {
              if (group.items.length === 1) return renderCollectionRow(group.items[0].collection, group.items[0].label);
              const members = group.items.map(item => item.collection);
              const selectedCount = members.filter(c => isCollectionSelected(selectedCollections, c)).length;
              const isOpen = openMissions[group.mission] ?? true;
              const groupTags = [...new Set(members.flatMap(getCollectionTags))];
              const itemsId = `collection-group-${encodeURIComponent(group.mission)}-items`;
              return (
                <Box key={`group:${group.mission}`} sx={{ width: '100%' }}>
                  <ButtonBase
                    aria-label={`${t(isOpen ? 'collapseCollectionGroup' : 'expandCollectionGroup')}: ${group.mission}`}
                    aria-expanded={isOpen}
                    aria-controls={itemsId}
                    onClick={() => setOpenMissions(previous => ({ ...previous, [group.mission]: !isOpen }))}
                    sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', width: '100%', px: 0.25, py: 0.25, borderLeft: '3px solid transparent', borderRadius: 1, textAlign: 'left', '&:hover': { bgcolor: 'action.hover' } }}
                  >
                    <ExpandMoreIcon fontSize="small" sx={{ width: 24, height: 24, mr: 0.5, flexShrink: 0, transition: 'transform 150ms', transform: isOpen ? 'none' : 'rotate(-90deg)' }} />
                    <Box component="span" sx={{ display: 'flex', flex: '1 1 auto', flexWrap: 'wrap', alignItems: 'center', gap: 0.5, minWidth: 0, minHeight: 24 }}>
                      <Typography component="span" variant="body2" sx={{ fontWeight: selectedCount > 0 ? 600 : 500 }}>
                        {group.mission}
                      </Typography>
                      <Typography component="span" variant="caption" color="text.secondary">
                        {selectedCount > 0 ? `${selectedCount}/${members.length}` : members.length}
                      </Typography>
                      {renderTags(groupTags)}
                    </Box>
                  </ButtonBase>
                  <Collapse in={isOpen} id={itemsId}>
                    <Box sx={{ pl: 2.5 }}>
                      {group.items.map(item => renderCollectionRow(item.collection, item.label, groupTags.length === 1))}
                    </Box>
                  </Collapse>
                </Box>
              );
            })}
          </FormGroup>
        )}
      </SearchSection>}
        <Box sx={{ mt: 1 }}>
          <SearchDateSection
            selectedCollections={selectedCollections} customAndAnytimeOnly={showNaplCollectionToggle}
            getCollectionDisplayName={fixedCollectionId ? undefined : getEodmsCollectionDisplayName}
            searchTemporal={searchTemporal} setSearchTemporal={setSearchTemporal}
            startDate={startDate} setStartDate={setStartDate} endDate={endDate} setEndDate={setEndDate} />
        </Box>
        <Box sx={{ mt: 1 }}>
          <SearchFilterSection
            selectedCollections={selectedCollections} loading={loading}
            filterCount={countFilters()} clearFilters={fixedCollectionId ? () => clearCollectionFilters(fixedCollectionId) : clearFilters}
            customAndAnytimeOnly={showNaplCollectionToggle} prioritizeNaplQueryables={showNaplCollectionToggle} />
        </Box>
        {supportsSorting && <Box sx={{ mt: 1 }}>
          <SearchSortMenu
            sortby={sortby} setSortby={setSortby} disabled={selectedCollections.length > 1} />
        </Box>}
      {showNaplCollectionToggle && !fixedCollectionId && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mx: 2, mt: 1.5 }}>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={naplOpenData}
            onChange={(_, openData: boolean | null) => {
              if (openData !== null) onNaplOpenDataChange(openData);
            }}
            aria-label={t('naplCollectionMode')}
            sx={{
              flex: 1,
              minWidth: 0,
              '& .MuiToggleButton-root': { flex: 1, minWidth: 0, textTransform: 'none' },
              '& .MuiToggleButton-root.Mui-selected': { bgcolor: 'primary.main', color: 'primary.contrastText' },
              '& .MuiToggleButton-root.Mui-selected:hover': { bgcolor: 'primary.dark' },
            }}
          >
            <Tooltip title={t('naplOpenCollectionTooltip')}>
              <ToggleButton value={true} aria-label={t('naplOpenCollectionMode')} title={t('naplOpenCollectionMode')} sx={{ whiteSpace: 'nowrap', fontSize: '0.75rem', lineHeight: 1.2, px: 0.5 }}>
                {t('naplOpenCollectionShort')}
              </ToggleButton>
            </Tooltip>
            <ToggleButton value={false} aria-label={t('naplPaidCollectionMode')} title={t('naplPaidCollectionMode')} sx={{ whiteSpace: 'nowrap', fontSize: '0.75rem', lineHeight: 1.2, px: 0.5 }}>
              {t('naplPaidCollectionShort')}
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>
      )}
      {showNaplCollectionToggle && naplOpenData === true && (
        <Alert severity="info" sx={{ mx: 2, mt: 1.5, mb: 0 }}>
          {t('naplOpenCollectionTooltip')}
        </Alert>
      )}
      </Box>
      <Divider sx={{ borderColor: 'divider', borderBottomWidth: 2 }} />
      <Box sx={{
        position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 1,
        flexShrink: 0, px: 2, py: 1.5, bgcolor: 'action.hover',
        boxShadow: theme => theme.palette.mode === 'dark'
          ? '0 -4px 10px rgba(0, 0, 0, 0.4)' : '0 -4px 10px rgba(0, 0, 0, 0.14)',
      }}>
        <Button variant="contained" startIcon={<SearchIcon />} onClick={executeSearch}
          sx={{ flexGrow: 1 }} data-tour="search-button">
          {selectedCollections.length === 1 ? t('searchOneCollection') : t('searchCollections').replace('{count}', String(selectedCollections.length))}
        </Button>
        {fixedCollectionId && <NaplContactInfo />}
      </Box>
    </Box>
  );
}