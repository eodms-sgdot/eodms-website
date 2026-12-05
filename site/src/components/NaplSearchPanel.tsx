import { useContext, useState } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, IconButton, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import CloseIcon from '@mui/icons-material/Close';
import SearchIcon from '@mui/icons-material/Search';
import { AppContext } from '../AppContext';
import type { FilterValue, STACCollection, STACQueryable } from '../types';
import { NAPL_THUMBNAIL_FILTER_FIELD } from '../utils/QueryableFilterUtils';
import NaplWelcome from './NaplWelcome';
import SearchDateSection from './datepicker/SearchDateSection';
import FilterPanel from './filters/FilterPanel';
import SearchSortMenu from './SearchSortMenu';

interface NaplSearchPanelProps {
  collectionId: string;
  selectedCollections: STACCollection[];
  loading: boolean;
  collectionsError: string | null;
  naplOpenData: boolean;
  onNaplOpenDataChange: (openData: boolean) => void;
  filterCount: number;
  activeFilters: FilterValue[];
  clearFilters: () => void;
  searchTemporal: string;
  setSearchTemporal: (value: string) => void;
  startDate: string;
  setStartDate: (value: string) => void;
  endDate: string;
  setEndDate: (value: string) => void;
  supportsSorting: boolean;
  sortby: string;
  setSortby: (value: string) => void;
  executeSearch: () => void;
  onClose?: () => void;
}

export default function NaplSearchPanel({
  collectionId, selectedCollections, loading, collectionsError, naplOpenData, onNaplOpenDataChange,
  filterCount, activeFilters, clearFilters, searchTemporal, setSearchTemporal, startDate, setStartDate, endDate,
  setEndDate, supportsSorting, sortby, setSortby, executeSearch, onClose,
}: NaplSearchPanelProps) {
  const { t } = useContext(AppContext)!;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [queryables, setQueryables] = useState(new Map<string, Record<string, STACQueryable>>());
  const canFilter = !loading && selectedCollections.length === 1 && selectedCollections[0].id === collectionId;
  const filterPreview = activeFilters.map(filter => {
    const label = filter.fieldKey === NAPL_THUMBNAIL_FILTER_FIELD
      ? t('thumbnailAvailable')
      : queryables.get(collectionId)?.[filter.fieldKey]?.title || filter.fieldKey;
    const value = filter.value;
    const displayValue = typeof value === 'boolean' ? t(value ? 'trueValue' : 'falseValue')
      : value === null ? t('nullValue')
      : Array.isArray(value) ? value.map(bound => bound ?? '…').join(' – ')
      : typeof value === 'object' ? value.duration : String(value);
    return `${label} ${filter.operation} ${displayValue}`;
  }).join(', ');

  return (
    <Box id="search-panel" sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, position: 'relative' }} data-tour="collections">
      {onClose && (
        <IconButton aria-label={t('closeSearchPanel')} onClick={onClose} size="small"
          sx={{ position: 'absolute', top: 4, right: 4, zIndex: 2, color: 'common.white', bgcolor: 'rgba(0, 0, 0, 0.5)', '&:hover': { bgcolor: 'rgba(0, 0, 0, 0.7)' } }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      )}
      <Box sx={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto' }}>
        <NaplWelcome />
        {collectionsError && <Alert severity="error" sx={{ mx: 2, mt: 1 }}>{collectionsError}</Alert>}
        <Typography variant="body2" sx={{ mx: 2, mt: 1.5 }}>{t('naplSearchInstructions')}</Typography>
        <Box sx={{ px: 2, pt: 1 }}>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={naplOpenData}
            onChange={(_, openData: boolean | null) => {
              if (openData !== null) onNaplOpenDataChange(openData);
            }}
            aria-label={t('naplCollectionMode')}
            sx={{ width: '100%', '& .MuiToggleButton-root': { flex: 1, minWidth: 0, textTransform: 'none' } }}
          >
            <ToggleButton value={true} aria-label={t('naplOpenCollectionMode')} title={t('naplOpenCollectionMode')} sx={{ whiteSpace: 'nowrap', fontSize: '0.75rem', lineHeight: 1.2, px: 0.5 }}>
              {t('naplOpenCollectionShort')}
            </ToggleButton>
            <ToggleButton value={false} aria-label={t('naplPaidCollectionMode')} title={t('naplPaidCollectionMode')} sx={{ whiteSpace: 'nowrap', fontSize: '0.75rem', lineHeight: 1.2, px: 0.5 }}>
              {t('naplPaidCollectionShort')}
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>
        <Box sx={{ px: 2, py: 1.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
          <SearchDateSection customAndAnytimeOnly selectedCollections={selectedCollections}
            searchTemporal={searchTemporal} setSearchTemporal={setSearchTemporal}
            startDate={startDate} setStartDate={setStartDate} endDate={endDate} setEndDate={setEndDate} />
          <Box sx={{ position: 'relative' }}>
          <Accordion expanded={filtersOpen && canFilter} onChange={(_, expanded) => setFiltersOpen(expanded)} disabled={!canFilter} disableGutters>
            <AccordionSummary expandIcon={<ExpandMoreIcon />} aria-controls="napl-filters-content" id="napl-filters-header"
              sx={filterCount > 0 ? { '& .MuiAccordionSummary-content': { pr: 12 } } : undefined}>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{t('filters')}</Typography>
                <Chip component="span" size="small" color="primary" label={filterCount}
                  sx={{ height: 20, '& .MuiChip-label': { px: 0.75 } }} />
                {!(filtersOpen && canFilter) && filterPreview && (
                  <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{filterPreview}</Typography>
                )}
              </Box>
            </AccordionSummary>
            <AccordionDetails sx={{ pt: 0 }}>
              {filtersOpen && canFilter && <>
                <FilterPanel inline prioritizeNaplQueryables customAndAnytimeOnly
                  selectedCollections={selectedCollections} countFilters={() => filterCount}
                  clearFilters={clearFilters} onClose={() => setFiltersOpen(false)} onQueryablesLoaded={setQueryables} />
              </>}
            </AccordionDetails>
          </Accordion>
          {filterCount > 0 && <Button size="small" onClick={clearFilters} aria-label={t('resetFilters')} title={t('resetFilters')}
            sx={{ position: 'absolute', top: 0, right: 40, height: 48, minWidth: 0, px: 0, textTransform: 'none', textDecoration: 'underline' }}>
            {t('reset')}
          </Button>}
          </Box>
        </Box>
      </Box>
      <Box sx={{
        display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0, px: 2, py: 1.5, bgcolor: 'action.hover',
        boxShadow: theme => theme.palette.mode === 'dark'
          ? '0 -4px 10px rgba(0, 0, 0, 0.4)' : '0 -4px 10px rgba(0, 0, 0, 0.14)',
      }}>
        <Button sx={{ flex: 1 }} variant="contained" startIcon={<SearchIcon />} onClick={executeSearch} data-tour="search-button">
          {t('search')}
        </Button>
        {supportsSorting && <SearchSortMenu sortby={sortby} setSortby={setSortby} />}
      </Box>
    </Box>
  );
}
