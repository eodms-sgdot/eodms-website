import { useContext, useId, useState } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Box, Button, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { AppContext } from '../../AppContext';
import type { STACCollection } from '../../types';
import { getSearchDateSummary } from '../../utils/SearchDateSummary';
import CollectionTimelinePicker from './CollectionTimelinePicker';
import DatePicker from './DatePicker';

export default function SearchDateSection({ selectedCollections, searchTemporal, setSearchTemporal,
  startDate, setStartDate, endDate, setEndDate, customAndAnytimeOnly = false, getCollectionDisplayName, defaultOpen = false }: {
  selectedCollections: STACCollection[];
  searchTemporal: string;
  setSearchTemporal: (value: string) => void;
  startDate: string;
  setStartDate: (value: string) => void;
  endDate: string;
  setEndDate: (value: string) => void;
  customAndAnytimeOnly?: boolean;
  getCollectionDisplayName?: (collection: STACCollection) => string;
  defaultOpen?: boolean;
}) {
  const { t } = useContext(AppContext)!;
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const summary = getSearchDateSummary(searchTemporal, startDate, endDate, t);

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
