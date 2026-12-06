import { useContext, useId, useState } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Box, Button, Chip, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { AppContext } from '../AppContext';
import type { STACCollection, STACQueryable } from '../types';
import { isCountedFilter } from '../utils/FilterBuilder';
import { NAPL_THUMBNAIL_FILTER_FIELD } from '../utils/QueryableFilterUtils';
import FilterPanel from './filters/FilterPanel';

export default function SearchFilterSection({ selectedCollections, loading, filterCount, clearFilters,
  customAndAnytimeOnly = false, prioritizeNaplQueryables = false, defaultOpen = false }: {
  selectedCollections: STACCollection[];
  loading: boolean;
  filterCount: number;
  clearFilters: () => void;
  customAndAnytimeOnly?: boolean;
  prioritizeNaplQueryables?: boolean;
  defaultOpen?: boolean;
}) {
  const { t, filters } = useContext(AppContext)!;
  const [open, setOpen] = useState(defaultOpen);
  const [queryables, setQueryables] = useState(new Map<string, Record<string, STACQueryable>>());
  const id = useId();
  const canFilter = !loading && selectedCollections.length === 1;
  const collectionId = selectedCollections.length === 1 ? selectedCollections[0].id : null;
  const expanded = open && canFilter;
  const preview = collectionId ? (filters[collectionId] ?? []).filter(isCountedFilter).map(filter => {
    const label = filter.fieldKey === NAPL_THUMBNAIL_FILTER_FIELD
      ? t('thumbnailAvailable')
      : queryables.get(collectionId)?.[filter.fieldKey]?.title || filter.fieldKey;
    const value = filter.value;
    const displayValue = typeof value === 'boolean' ? t(value ? 'trueValue' : 'falseValue')
      : value === null ? t('nullValue')
      : Array.isArray(value) ? value.map(bound => bound ?? '…').join(' – ')
      : typeof value === 'object' ? value.duration : String(value);
    return `${label} ${filter.operation} ${displayValue}`;
  }).join(', ') : '';

  return <Box sx={{ position: 'relative' }}>
    <Accordion expanded={expanded} onChange={(_, nextExpanded) => setOpen(nextExpanded)} disabled={!canFilter} disableGutters>
      <AccordionSummary id={`${id}-header`} aria-controls={`${id}-content`} expandIcon={<ExpandMoreIcon />} sx={filterCount > 0 ? { '& .MuiAccordionSummary-content': { pr: 12 } } : undefined}>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>{t('filters')}</Typography>
            {!expanded && filterCount > 0 && <Chip component="span" size="small" color="primary" label={filterCount}
              sx={{ height: 20, '& .MuiChip-label': { px: 0.75 } }} />}
            <Typography variant="caption" color="text.secondary">
              {filterCount === 1 ? t('activeFilterOne') : t('activeFilterCount').replace('{count}', String(filterCount))}
            </Typography>
          </Box>
          {!expanded && preview && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', overflowWrap: 'anywhere' }}>
            {preview}
          </Typography>}
        </Box>
      </AccordionSummary>
      <AccordionDetails sx={{ pt: 0 }}>
        {open && canFilter && <FilterPanel inline prioritizeNaplQueryables={prioritizeNaplQueryables}
          customAndAnytimeOnly={customAndAnytimeOnly} selectedCollections={selectedCollections}
          countFilters={() => filterCount} clearFilters={clearFilters} onClose={() => setOpen(false)} onQueryablesLoaded={setQueryables} />}
      </AccordionDetails>
    </Accordion>
    {filterCount > 0 && <Button size="small" onClick={clearFilters} aria-label={t('resetFilters')} title={t('resetFilters')}
      sx={{ position: 'absolute', top: 0, right: 40, height: 48, minWidth: 0, px: 0, textTransform: 'none', textDecoration: 'underline' }}>
      {t('reset')}
    </Button>}
  </Box>;
}
