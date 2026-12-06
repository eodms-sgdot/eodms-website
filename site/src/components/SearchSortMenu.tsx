import { useContext, useId, useState } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, FormControlLabel, Radio, RadioGroup, Typography, Box } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { AppContext } from '../AppContext';

export default function SearchSortMenu({ sortby, setSortby, disabled = false, defaultOpen = false }: {
  sortby: string;
  setSortby: (value: string) => void;
  disabled?: boolean;
  defaultOpen?: boolean;
}) {
  const { t } = useContext(AppContext)!;
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const options = [
    { value: '', label: t('noSort') },
    { value: '-datetime', label: t('newestFirst') },
    { value: '+datetime', label: t('oldestFirst') },
  ];

  return <Accordion expanded={open && !disabled} onChange={(_, expanded) => setOpen(expanded)} disabled={disabled} disableGutters>
    <AccordionSummary expandIcon={<ExpandMoreIcon />} aria-controls={`${id}-content`} id={`${id}-header`}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 1 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>{t('sortBy')}</Typography>
        <Typography variant="caption" color="text.secondary">
          {disabled ? t('noSort') : options.find(option => option.value === sortby)?.label ?? sortby}
        </Typography>
      </Box>
    </AccordionSummary>
    <AccordionDetails sx={{ pt: 0 }}>
      <RadioGroup aria-label={t('sortBy')} value={sortby} onChange={event => setSortby(event.target.value)}>
        {options.map(option => <FormControlLabel key={option.value} value={option.value}
          control={<Radio size="small" />} label={option.label} />)}
      </RadioGroup>
    </AccordionDetails>
  </Accordion>;
}
