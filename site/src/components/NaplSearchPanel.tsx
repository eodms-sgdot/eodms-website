import { useContext } from 'react';
import { Alert, Box, Button, ToggleButton, ToggleButtonGroup, Tooltip } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { AppContext } from '../AppContext';
import type { STACCollection } from '../types';
import NaplWelcome from './NaplWelcome';
import NaplContactInfo from './NaplContactInfo';
import SearchDateSection from './datepicker/SearchDateSection';
import SearchFilterSection from './SearchFilterSection';
import SearchSortMenu from './SearchSortMenu';
import SearchInstructions from './SearchInstructions';
import { SearchPanelHeader } from './PanelHeader';

interface NaplSearchPanelProps {
  collectionId: string;
  selectedCollections: STACCollection[];
  loading: boolean;
  collectionsError: string | null;
  naplOpenData: boolean;
  onNaplOpenDataChange: (openData: boolean) => void;
  filterCount: number;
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
  onMapControlHint: (control: 'location' | 'draw') => void;
  compactMobileDrawer?: boolean;
  onClose?: () => void;
}

export default function NaplSearchPanel({
  collectionId, selectedCollections, loading, collectionsError, naplOpenData, onNaplOpenDataChange,
  filterCount, clearFilters, searchTemporal, setSearchTemporal, startDate, setStartDate, endDate,
  setEndDate, supportsSorting, sortby, setSortby, executeSearch, onMapControlHint, compactMobileDrawer, onClose,
}: NaplSearchPanelProps) {
  const { t } = useContext(AppContext)!;
  const canFilter = !loading && selectedCollections.length === 1 && selectedCollections[0].id === collectionId;

  return (
    <Box id="search-panel" sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, position: 'relative' }} data-tour="collections">
      {onClose && <SearchPanelHeader onClose={onClose} compactMobileDrawer={compactMobileDrawer} />}
      <Box sx={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto' }}>
        <NaplWelcome hideHero={Boolean(onClose)} />
        <Box sx={{ mx: 2, mt: 1.5 }}>
          <SearchInstructions experience="napl" onMapControlHint={onMapControlHint} onClose={onClose} />
        </Box>
        {collectionsError && <Alert severity="error" sx={{ mx: 2, mt: 1 }}>{collectionsError}</Alert>}
        <Box sx={{ px: 2, pt: 1 }}>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={naplOpenData}
            onChange={(_, openData: boolean | null) => {
              if (openData !== null) onNaplOpenDataChange(openData);
            }}
            aria-label={t('naplCollectionMode')}
            sx={{
              width: '100%',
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
          {naplOpenData === true && (
            <Alert severity="info" sx={{ mt: 1.5 }}>
              {t('naplOpenCollectionTooltip')}
            </Alert>
          )}
        </Box>
        <Box sx={{ px: 2, py: 1.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Box><SearchDateSection customAndAnytimeOnly selectedCollections={selectedCollections}
            searchTemporal={searchTemporal} setSearchTemporal={setSearchTemporal}
            startDate={startDate} setStartDate={setStartDate} endDate={endDate} setEndDate={setEndDate} /></Box>
          <Box><SearchFilterSection selectedCollections={selectedCollections} loading={!canFilter}
            filterCount={filterCount} clearFilters={clearFilters} customAndAnytimeOnly prioritizeNaplQueryables /></Box>
          {supportsSorting && <Box><SearchSortMenu sortby={sortby} setSortby={setSortby} /></Box>}
        </Box>
      </Box>
      <Box sx={{
        display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 1, flexShrink: 0, px: 2, py: 1.5, bgcolor: 'action.hover',
        boxShadow: theme => theme.palette.mode === 'dark'
          ? '0 -4px 10px rgba(0, 0, 0, 0.4)' : '0 -4px 10px rgba(0, 0, 0, 0.14)',
      }}>
        <Button sx={{ flex: 1 }} variant="contained" startIcon={<SearchIcon />} onClick={executeSearch} data-tour="search-button">
          {selectedCollections.length === 1 ? t('searchOneCollection') : t('searchCollections').replace('{count}', String(selectedCollections.length))}
        </Button>
        <NaplContactInfo />
      </Box>
    </Box>
  );
}
