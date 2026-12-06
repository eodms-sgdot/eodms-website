import { useContext, useId, useState } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Box, Button, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { AppContext } from '../../AppContext';
import type { TranslationKey } from '../../i18n';
import type { STACCollection } from '../../types';
import { dateRangeError } from '../../utils/PartialDates';
import CollectionTimelinePicker from './CollectionTimelinePicker';
import DatePicker from './DatePicker';

const relativeLabels: Record<string, TranslationKey> = {
  anytime: 'anytime', '1': 'last24Hours', '2': 'last48Hours', '30': 'last30',
  '90': 'last90', '365': 'last1Year',
};

export default function SearchDateSection({ selectedCollections, searchTemporal, setSearchTemporal,
  startDate, setStartDate, endDate, setEndDate, customAndAnytimeOnly = false, getCollectionDisplayName }: {
  selectedCollections: STACCollection[];
  searchTemporal: string;
  setSearchTemporal: (value: string) => void;
  startDate: string;
  setStartDate: (value: string) => void;
  endDate: string;
  setEndDate: (value: string) => void;
  customAndAnytimeOnly?: boolean;
  getCollectionDisplayName?: (collection: STACCollection) => string;
}) {
  const { t } = useContext(AppContext)!;
  const [open, setOpen] = useState(false);
  const id = useId();
  const isOpenBound = (value: string) => !value || value === '..';
  const summary = searchTemporal === 'custom'
    ? dateRangeError(startDate, endDate)
      ? t('invalidDates')
      : isOpenBound(startDate) && isOpenBound(endDate)
        ? t('anytime')
        : `${isOpenBound(startDate) ? '…' : startDate} – ${isOpenBound(endDate) ? '…' : endDate}`
    : relativeLabels[searchTemporal] ? t(relativeLabels[searchTemporal]) : searchTemporal;

  return <Box sx={{ position: 'relative' }} data-tour="time-picker">
  <Accordion expanded={open} onChange={(_, expanded) => setOpen(expanded)} disableGutters>
    <AccordionSummary expandIcon={<ExpandMoreIcon />} aria-controls={`${id}-content`} id={`${id}-header`}
      sx={searchTemporal !== 'anytime' ? { '& .MuiAccordionSummary-content': { pr: 12 } } : undefined}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>{t('time')}</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{summary}</Typography>
      </Box>
    </AccordionSummary>
    <AccordionDetails sx={{ pt: 0 }}>
      {open && <DatePicker customAndAnytimeOnly={customAndAnytimeOnly} label={t('dates')}
        searchTemporal={searchTemporal} setSearchTemporal={setSearchTemporal}
        startDate={startDate} setStartDate={setStartDate} endDate={endDate} setEndDate={setEndDate}
        customContent={<CollectionTimelinePicker collections={selectedCollections} startDate={startDate} endDate={endDate}
          setStartDate={setStartDate} setEndDate={setEndDate} getCollectionDisplayName={getCollectionDisplayName} />}
        onChange={() => {}} />}
    </AccordionDetails>
  </Accordion>
  {searchTemporal !== 'anytime' && <Button size="small" aria-label={t('resetTimeRange')} title={t('resetTimeRange')}
    onClick={() => { setStartDate(''); setEndDate(''); setSearchTemporal('anytime'); }}
    sx={{ position: 'absolute', top: 0, right: 40, height: 48, minWidth: 0, px: 0, textTransform: 'none', textDecoration: 'underline' }}>
    {t('reset')}
  </Button>}
  </Box>;
}
