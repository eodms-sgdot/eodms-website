import React, { useEffect, useState, useContext, useCallback, useRef, useSyncExternalStore } from 'react';
import { Box, ButtonBase, Typography, Checkbox, Collapse, FormGroup, FormControlLabel, CircularProgress, Button, IconButton, Tooltip, Alert, Chip, TextField, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { alpha } from '@mui/material/styles';
import axios from 'axios';
import { AppContext } from '../AppContext';
import type { FilterValue, STACCollection } from '../types';
import type { ValueStore } from '../utils/ValueStore';
import type { TranslationKey } from '../i18n';
import SearchFilterSection from './SearchFilterSection';
import SearchDateSection from './datepicker/SearchDateSection';
import { SearchSortControl } from './SearchSortMenu';
import SearchSection from './SearchSection';
import SearchAreaSection from './SearchAreaSection';
import type { AoiGeometry } from '../utils/GeoJsonAoi';
import { getCollection, getCollections } from '../services/StacService';
import { fields } from '../session';
import SearchIcon from '@mui/icons-material/Search';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import SearchPanelLayout from './SearchPanelLayout';
import NaplWelcome from './NaplWelcome';
import NaplSearchPanel from './NaplSearchPanel';
import EodmsWelcome from './EodmsWelcome';
import { getCollectionTags, isCogCollection } from '../utils/CollectionTags';
import { isCollectionSelected, refreshCollectionSelection, toggleCollectionSelection } from '../utils/CollectionSelection';
import { getEodmsCollectionDisplayName } from '../utils/CollectionDisplayName';
import { groupEodmsCollections, type CollectionCategory } from '../utils/CollectionGroups';
import { appDesign } from '../theme';
import CollectionPicker from './CollectionPicker';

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
  collectionStore: ValueStore<STACCollection[]>;
  /** Retain a linked collection while the catalog list is refreshed. */
  linkedCollectionId?: string;
  /** State setter for updating the selected collections */
  setSelectedCollections: React.Dispatch<React.SetStateAction<STACCollection[]>>;
  filterStore: ValueStore<Record<string, FilterValue[]>>;
  setFilters: (filters: Record<string, FilterValue[]>) => void;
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
  sortStore: ValueStore<string>;
  /** State setter for the sort order */
  setSortby: (val: string) => void;
  /** Callback to execute a search */
  executeSearch: () => void;
  onSearchInsar?: () => void;
  insarMode?: boolean;
  insarSettings?: {
    overlap: string;
    definitiveOnly: boolean;
    busy: boolean;
    onOverlapChange: (value: string) => void;
    onDefinitiveChange: (value: boolean) => void;
  };
  /** Highlight a map control referenced by the search instructions. */
  onMapControlHint: (control: 'location' | 'draw') => void;
  aoiGeometry: AoiGeometry | null;
  aoiBbox: string | null;
  onClearAoi: () => void;
  compactMobileDrawer?: boolean;
  onClose?: () => void;
  onStartTour: () => void;
}

/**
 * Sidebar component that fetches available STAC collections and provides 
 * form controls for filtering searches by temporal extent and pagination limits.
 * * @param {SearchPanelProps} props - The properties controlling the form states.
 * @returns {JSX.Element} The rendered Search Panel drawer content.
 */
export default function SearchPanel({ 
  stacEndpoint, fixedCollectionId, showNaplCollectionToggle, naplOpenData, onNaplOpenDataChange, collectionStore, linkedCollectionId, setSelectedCollections, filterStore, setFilters, onCollectionsLoaded,
  searchTemporal, setSearchTemporal, startDate, setStartDate, endDate, setEndDate, supportsSearch,
  supportsSorting, sortStore, setSortby, executeSearch, onSearchInsar, insarMode, insarSettings, onMapControlHint, aoiGeometry, aoiBbox, onClearAoi, compactMobileDrawer, onClose, onStartTour
}: SearchPanelProps) {
  const selectedCollections = useSyncExternalStore(collectionStore.subscribe, collectionStore.getSnapshot, collectionStore.getSnapshot);
  const overlapValue = Number(insarSettings?.overlap);
  const validOverlap = !!insarSettings?.overlap.trim() && Number.isFinite(overlapValue) && overlapValue >= 0 && overlapValue <= 100;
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
    getValidAuthToken,
    t, language,
  } = useContext(AppContext)!;

  // Identifies what the list shows; a refreshed token keeps it, so that refetch runs silently.
  const listKey = `${stacEndpoint}|${!!authToken}|${fixedCollectionId ?? ''}`;
  const lastListKey = useRef<string | null>(null);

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
  }, [setFilters]);

  const clearCollectionFilters = useCallback((collectionName: string) => {
    const updatedFilters = { ...filterStore.getSnapshot() };
    delete updatedFilters[collectionName];
    setFilters(updatedFilters);
    if (Object.keys(updatedFilters).length === 0) localStorage.removeItem(fields.filters);
  }, [filterStore, setFilters]);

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
    const filters = filterStore.getSnapshot();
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
          color="default"
          sx={{ height: 18, fontSize: '0.625rem', borderRadius: '9px', borderColor: 'divider', color: 'text.secondary', '& .MuiChip-label': { px: 0.75 } }} />
      ))}
    </Box>
  );

  const renderCollectionRow = (c: STACCollection, label: string, onToggle: (collection: STACCollection) => void, category: CollectionCategory, hideTags = false) => {
    const isInfoOpen = collectionInfoId === c.id;
    const isSelected = isCollectionSelected(selectedCollections, c);
    const collectionName = getEodmsCollectionDisplayName(c);
    const checkboxId = `collection-checkbox-${encodeURIComponent(c.id)}`;
    return (
      <Box key={c.id} sx={{ width: '100%' }}>
        <Box sx={{
          display: 'flex',
          alignItems: 'center',
          width: '100%',
          minHeight: appDesign.controlSize + 4,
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
            onChange={() => onToggle(c)}
            slotProps={{ input: { 'aria-label': collectionName } }}
            sx={{ p: 0, width: 24, height: 24, mr: 0.5, flexShrink: 0 }}
          />
          <Box sx={{ display: 'flex', flex: '1 1 auto', flexWrap: 'wrap', alignItems: 'center', gap: 0.5, minWidth: 0, minHeight: 24 }}>
            <Typography component="label" htmlFor={checkboxId} variant="body2" title={label !== collectionName ? collectionName : undefined}
              sx={{ minWidth: 0, maxWidth: '100%', overflowWrap: 'anywhere',
                fontWeight: isSelected ? 600 : 400 }}>
              {label}
            </Typography>
            {renderTags([...(hideTags ? [] : getCollectionTags(c).filter(tag => tag !== category)), ...(isCogCollection(c) ? ['cog'] : [])], checkboxId)}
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

  const renderCollectionRows = (items: STACCollection[], onToggle: (collection: STACCollection) => void, category: CollectionCategory) => (
    <FormGroup>
      {groupEodmsCollections(items, getEodmsCollectionDisplayName).map(group => {
        if (group.items.length === 1) return renderCollectionRow(group.items[0].collection, group.items[0].label, onToggle, category);
        const members = group.items.map(item => item.collection);
        const isOpen = openMissions[group.mission] ?? true;
        const groupTags = [...new Set(members.flatMap(getCollectionTags))].filter(tag => tag !== category);
        const itemsId = `collection-group-${encodeURIComponent(group.mission)}-items`;
        return (
          <Box key={`group:${group.mission}`} sx={{ width: '100%' }}>
            <ButtonBase
              aria-label={`${t(isOpen ? 'collapseCollectionGroup' : 'expandCollectionGroup')}: ${group.mission}`}
              aria-expanded={isOpen}
              aria-controls={itemsId}
              onClick={() => setOpenMissions(previous => ({ ...previous, [group.mission]: !isOpen }))}
              sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', width: '100%', minHeight: appDesign.controlSize + 4, px: 0.25, py: 0.25, borderLeft: '3px solid transparent', borderRadius: 1, textAlign: 'left', bgcolor: theme => alpha(theme.palette.text.primary, 0.045), '&:hover': { bgcolor: theme => alpha(theme.palette.text.primary, 0.09) } }}
            >
              <ExpandMoreIcon fontSize="small" sx={{ width: 24, height: 24, mr: 0.5, flexShrink: 0, transition: 'transform 150ms', transform: isOpen ? 'none' : 'rotate(-90deg)' }} />
              <Box component="span" sx={{ display: 'flex', flex: '1 1 auto', flexWrap: 'wrap', alignItems: 'center', gap: 0.5, minWidth: 0, minHeight: 24 }}>
                <Typography component="span" variant="body2">
                  {group.mission}
                </Typography>
                {renderTags(groupTags)}
              </Box>
            </ButtonBase>
            <Collapse in={isOpen} id={itemsId}>
              <Box sx={{
                pl: 2.5,
                position: 'relative',
                '&::before': {
                  content: '""',
                  position: 'absolute',
                  left: '16.5px',
                  top: 0,
                  bottom: 12,
                  width: '1px',
                  bgcolor: 'divider',
                  pointerEvents: 'none',
                },
              }}>
                {group.items.map(item => renderCollectionRow(item.collection, item.label, onToggle, category, groupTags.length === 1))}
              </Box>
            </Collapse>
          </Box>
        );
      })}
    </FormGroup>
  );

  if (showNaplCollectionToggle && fixedCollectionId) {
    return <NaplSearchPanel
      collectionId={fixedCollectionId}
      selectedCollections={selectedCollections}
      loading={loading}
      collectionsError={collectionsError ? `${t(collectionsError.key)}${collectionsError.status ? ` (HTTP ${collectionsError.status})` : ''}` : null}
      naplOpenData={naplOpenData}
      onNaplOpenDataChange={onNaplOpenDataChange}
      filterStore={filterStore}
      setFilters={setFilters}
      clearFilters={() => clearCollectionFilters(fixedCollectionId)}
      searchTemporal={searchTemporal}
      setSearchTemporal={setSearchTemporal}
      startDate={startDate}
      setStartDate={setStartDate}
      endDate={endDate}
      setEndDate={setEndDate}
      supportsSorting={supportsSorting}
      sortStore={sortStore}
      setSortby={setSortby}
      executeSearch={executeSearch}
      onMapControlHint={onMapControlHint}
      aoiGeometry={aoiGeometry}
      aoiBbox={aoiBbox}
      onClearAoi={onClearAoi}
      compactMobileDrawer={compactMobileDrawer}
      onClose={onClose}
      onStartTour={onStartTour}
    />;
  }

  return (
    <SearchPanelLayout
      onClose={onClose}
      compactMobileDrawer={compactMobileDrawer}
      footer={<>
        {!insarMode && <Button variant="contained" startIcon={<SearchIcon />} onClick={executeSearch}
          disabled={!showNaplCollectionToggle && !fixedCollectionId && selectedCollections.length === 0}
          sx={{ flexGrow: 1, minHeight: appDesign.controlSize, fontSize: appDesign.interfaceText }} data-tour="search-button">
          {t('search')}
        </Button>}
        {onSearchInsar && <Button variant="contained" onClick={onSearchInsar}
          disabled={loading || insarSettings?.busy || !validOverlap || selectedCollections.length !== 1 || selectedCollections[0].id !== 'RCMImageProducts'}>
          {t('insarFind')}
        </Button>}
        {insarMode && <Button component="a" href={`./index.html?lang=${language}`}>{t('insarBackToSearch')}</Button>}
      </>}
    >
      {insarMode ? <Box sx={{ px: 2, pt: 2 }}>
        <Typography component="h1" variant="h6">{t('insarTitle')}</Typography>
        <Typography variant="body2">{t('insarCollectionInfo')}</Typography>
      </Box> : fixedCollectionId ? <NaplWelcome hideHero={Boolean(onClose)} onStartTour={onStartTour} /> : !onClose && <EodmsWelcome onStartTour={onStartTour} />}
      {collectionsError && (!onClose || fixedCollectionId) && <Alert severity="error" sx={{ mx: 2, mt: 1 }}>
        {t(collectionsError.key)}{collectionsError.status ? ` (HTTP ${collectionsError.status})` : ''}
      </Alert>}
      <Box sx={{ display: "flex", flexDirection: "column", px: 2, pt: 2, pb: 2 }}>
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
            <CollectionPicker collections={collections} selectedCollections={selectedCollections}
              onToggle={toggleCollection} renderCollections={renderCollectionRows} />
          )}
        </SearchSection>}
          <Box sx={{ mt: 1 }}>
            <SearchAreaSection geometry={aoiGeometry} bbox={aoiBbox} onClear={onClearAoi}
              onMapControlHint={onMapControlHint} onClose={onClose} />
          </Box>
          <Box sx={{ mt: 1 }}>
            <SearchDateSection
              selectedCollections={selectedCollections} customAndAnytimeOnly={showNaplCollectionToggle}
              getCollectionDisplayName={fixedCollectionId ? undefined : getEodmsCollectionDisplayName}
              searchTemporal={searchTemporal} setSearchTemporal={setSearchTemporal}
              initialStartDate={startDate} onStartDateChange={setStartDate}
              initialEndDate={endDate} onEndDateChange={setEndDate} />
          </Box>
          <Box sx={{ mt: 1 }}>
            <SearchFilterSection
              selectedCollections={selectedCollections} loading={loading}
              filterStore={filterStore} setFilters={setFilters} fixedCollectionId={fixedCollectionId}
              clearFilters={fixedCollectionId ? () => clearCollectionFilters(fixedCollectionId) : clearFilters}
              customAndAnytimeOnly={showNaplCollectionToggle} prioritizeNaplQueryables={showNaplCollectionToggle} />
          </Box>
          {insarSettings && <Box sx={{ mt: 2 }}>
            <Alert severity="info" role="note" sx={{ mb: 1 }}>{t('insarDescription')}</Alert>
            <TextField fullWidth size="small" label={t('insarOverlap')} type="number" value={insarSettings.overlap}
              disabled={insarSettings.busy} onChange={event => insarSettings.onOverlapChange(event.target.value)}
              error={!validOverlap} helperText={t('insarOverlapHelp')} slotProps={{ htmlInput: { min: 0, max: 100, step: 1 } }} />
            <FormControlLabel control={<Checkbox checked={insarSettings.definitiveOnly} disabled={insarSettings.busy}
              onChange={event => insarSettings.onDefinitiveChange(event.target.checked)} />} label={t('insarDefinitive')} />
          </Box>}
          {supportsSorting && <Box sx={{ mt: 1 }}>
            <SearchSortControl
              sortStore={sortStore} setSortby={setSortby} disabled={selectedCollections.length > 1} />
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
    </SearchPanelLayout>
  );
}