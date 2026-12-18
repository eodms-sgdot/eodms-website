import { useContext } from 'react';
import { Alert, Box, Button, Link, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { AppContext } from '../AppContext';
import type { FilterValue, STACCollection } from '../types';
import type { ValueStore } from '../utils/ValueStore';
import NaplWelcome from './NaplWelcome';
import NaplContactInfo from './NaplContactInfo';
import SearchDateSection from './datepicker/SearchDateSection';
import SearchFilterSection from './SearchFilterSection';
import { SearchSortControl } from './SearchSortMenu';
import SearchAreaSection from './SearchAreaSection';
import type { AoiGeometry } from '../utils/GeoJsonAoi';
import SearchPanelLayout from './SearchPanelLayout';
import { appDesign } from '../theme';
import { NAPL_HELP_VIDEOS_URL } from '../config/support.config';

interface NaplSearchPanelProps {
  collectionId: string;
  selectedCollections: STACCollection[];
  loading: boolean;
  collectionsError: string | null;
  naplOpenData: boolean;
  onNaplOpenDataChange: (openData: boolean) => void;
  filterStore: ValueStore<Record<string, FilterValue[]>>;
  setFilters: (filters: Record<string, FilterValue[]>) => void;
  clearFilters: () => void;
  searchTemporal: string;
  setSearchTemporal: (value: string) => void;
  startDate: string;
  setStartDate: (value: string) => void;
  endDate: string;
  setEndDate: (value: string) => void;
  supportsSorting: boolean;
  sortStore: ValueStore<string>;
  setSortby: (value: string) => void;
  executeSearch: () => void;
  onMapControlHint: (control: 'location' | 'draw') => void;
  aoiGeometry: AoiGeometry | null;
  aoiBbox: string | null;
  onClearAoi: () => void;
  compactMobileDrawer?: boolean;
  onClose?: () => void;
  onStartTour: () => void;
}

export default function NaplSearchPanel({
  collectionId, selectedCollections, loading, collectionsError, naplOpenData, onNaplOpenDataChange,
  filterStore, setFilters, clearFilters, searchTemporal, setSearchTemporal, startDate, setStartDate, endDate,
  setEndDate, supportsSorting, sortStore, setSortby, executeSearch, onMapControlHint, aoiGeometry, aoiBbox, onClearAoi, compactMobileDrawer, onClose, onStartTour,
}: NaplSearchPanelProps) {
  const { t } = useContext(AppContext)!;
  const canFilter = !loading && selectedCollections.length === 1 && selectedCollections[0].id === collectionId;

  return (
    <SearchPanelLayout
      onClose={onClose}
      compactMobileDrawer={compactMobileDrawer}
      footer={<>
        <Button sx={{ flex: 1, minHeight: appDesign.controlSize, fontSize: appDesign.interfaceText }} variant="contained" startIcon={<SearchIcon />} onClick={executeSearch} data-tour="search-button">
          {t('search')}
        </Button>
        <NaplContactInfo />
      </>}
    >
      <NaplWelcome hideHero={Boolean(onClose)} onStartTour={onStartTour} />
      <Box sx={{ mx: 2, mt: 1.5 }}>
        <Typography variant="body2">
          {t('naplSearchInstructions').split('{videos}').map((part, index) => index === 0 ? part : (
            <span key={index}><Link href={NAPL_HELP_VIDEOS_URL} target="_blank" rel="noopener noreferrer">
              {t('naplSearchHelpVideosLink')}
            </Link>{part}</span>
          ))}
        </Typography>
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
        <Box><SearchAreaSection geometry={aoiGeometry} bbox={aoiBbox} onClear={onClearAoi}
          onMapControlHint={onMapControlHint} onClose={onClose} /></Box>
        <Box><SearchDateSection customAndAnytimeOnly selectedCollections={selectedCollections}
          searchTemporal={searchTemporal} setSearchTemporal={setSearchTemporal}
          initialStartDate={startDate} onStartDateChange={setStartDate}
          initialEndDate={endDate} onEndDateChange={setEndDate} /></Box>
        <Box><SearchFilterSection selectedCollections={selectedCollections} loading={!canFilter}
          filterStore={filterStore} setFilters={setFilters} fixedCollectionId={collectionId}
          clearFilters={clearFilters} customAndAnytimeOnly prioritizeNaplQueryables /></Box>
        {supportsSorting && <Box><SearchSortControl sortStore={sortStore} setSortby={setSortby} /></Box>}
      </Box>
    </SearchPanelLayout>
  );
}
