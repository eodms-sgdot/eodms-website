import { useContext, useId, useState, type ReactNode } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Box, Button, Chip, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { AppContext } from '../AppContext';

export interface SearchSectionProps {
  title: string;
  badge?: number;
  summary: string;
  detailSummary?: string;
  hasValue: boolean;
  onReset: () => void;
  disabled?: boolean;
  defaultOpen?: boolean;
  children: ReactNode;
}

export default function SearchSection({
  title,
  badge,
  summary,
  detailSummary,
  hasValue,
  onReset,
  disabled = false,
  defaultOpen = false,
  children
}: SearchSectionProps) {
  const { t } = useContext(AppContext)!;
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const expanded = open && !disabled;

  return (
    <Accordion expanded={expanded} onChange={(_, nextExpanded) => setOpen(nextExpanded)} disabled={disabled} disableGutters>
      <Box>
        <AccordionSummary expandIcon={<ExpandMoreIcon />} aria-controls={`${id}-content`} id={`${id}-header`} sx={{ py: 0, minHeight: 0 }}>
          <Box sx={{ display: 'flex', width: '100%', minWidth: 0, flexWrap: 'wrap', alignItems: 'baseline', gap: 0.5 }}>
            <Typography variant="body2" sx={{ fontWeight: 600, flexShrink: 0 }}>{title}</Typography>
            {badge !== undefined && !expanded && badge > 0 && (
              <Chip component="span" size="small" color="primary" label={badge}
                sx={{ height: 20, '& .MuiChip-label': { px: 0.75 }, flexShrink: 0 }} />
            )}
            <Typography variant="caption" color="text.secondary" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
              {summary}
            </Typography>
            {hasValue && (
              <Button
                size="small"
                onClick={(e) => {
                  e.stopPropagation();
                  onReset();
                }}
                sx={{
                  textTransform: 'none',
                  textDecoration: 'underline',
                  p: 0,
                  minWidth: 0,
                  fontSize: '0.875rem',
                  flexShrink: 0,
                  flexBasis: '100%',
                  justifyContent: 'flex-start',
                  mt: 0,
                  mb: 0
                }}
              >
                {t('reset')}
              </Button>
            )}
          </Box>
        </AccordionSummary>
        {!expanded && detailSummary && (
          <Box sx={{ px: 2, py: 1, bgcolor: 'background.paper', borderTop: '1px solid', borderColor: 'divider' }}>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', overflowWrap: 'anywhere' }}>
              {detailSummary}
            </Typography>
          </Box>
        )}
      </Box>
      <AccordionDetails sx={{ pt: 2 }}>
        {children}
      </AccordionDetails>
    </Accordion>
  );
}
