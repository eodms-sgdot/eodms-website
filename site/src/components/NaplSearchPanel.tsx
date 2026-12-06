import { useContext } from 'react';
import { Alert, Box, Button, IconButton, Link, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import SearchIcon from '@mui/icons-material/Search';
import { AppContext } from '../AppContext';
import type { STACCollection } from '../types';
import NaplWelcome from './NaplWelcome';
import NaplContactInfo from './NaplContactInfo';
import SearchDateSection from './datepicker/SearchDateSection';
import SearchFilterSection from './SearchFilterSection';
import SearchSortMenu from './SearchSortMenu';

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
  onClose?: () => void;
}

export default function NaplSearchPanel({
  collectionId, selectedCollections, loading, collectionsError, naplOpenData, onNaplOpenDataChange,
  filterCount, clearFilters, searchTemporal, setSearchTemporal, startDate, setStartDate, endDate,
  setEndDate, supportsSorting, sortby, setSortby, executeSearch, onMapControlHint, onClose,
}: NaplSearchPanelProps) {
  const { t } = useContext(AppContext)!;
  const canFilter = !loading && selectedCollections.length === 1 && selectedCollections[0].id === collectionId;

  return (
    <Box id="search-panel" sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, position: 'relative' }} data-tour="collections">
      {onClose && (
        <IconButton aria-label={t('closeSearchPanel')} onClick={onClose} size="small"
          sx={{ position: 'absolute', top: 4, right: 4, zIndex: 2, color: 'common.white', bgcolor: 'rgba(0, 0, 0, 0.5)', '&:hover': { bgcolor: 'rgba(0, 0, 0, 0.7)' } }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      )}
      <Box sx={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', pt: onClose ? 5 : 0 }}>
        <NaplWelcome hideHero={Boolean(onClose)} />
        {collectionsError && <Alert severity="error" sx={{ mx: 2, mt: 1 }}>{collectionsError}</Alert>}
        <Typography variant="body2" sx={{ mx: 2, mt: 1.5 }}>
          {t('naplSearchInstructions').split(/(\{location\}|\{draw\})/).map((part, index) => {
            if (part !== '{location}' && part !== '{draw}') return part;
            const control = part === '{location}' ? 'location' : 'draw';
            return <Link key={index} component="button" type="button" onClick={() => {
              onClose?.();
              onMapControlHint(control);
            }} sx={{ fontSize: 'inherit', verticalAlign: 'baseline', textAlign: 'inherit' }}>
              {t(control === 'location' ? 'naplSearchLocationLink' : 'naplSearchDrawLink')}
            </Link>;
          })}
        </Typography>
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
          <SearchFilterSection selectedCollections={selectedCollections} loading={!canFilter}
            filterCount={filterCount} clearFilters={clearFilters} customAndAnytimeOnly prioritizeNaplQueryables />
          {supportsSorting && <SearchSortMenu sortby={sortby} setSortby={setSortby} />}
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
