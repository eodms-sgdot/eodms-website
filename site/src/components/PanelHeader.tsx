import { useContext, type ReactNode } from 'react';
import { Box, DialogTitle, IconButton, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { AppContext } from '../AppContext';

const panelHeaderSx = {
  px: 2,
  py: 0.75,
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  bgcolor: 'primary.main',
  color: 'primary.contrastText',
  '&& .Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.contrastText', outlineOffset: '-2px' },
} as const;

export function DialogPanelHeader({ children, id }: { children: ReactNode; id: string }) {
  return (
    <DialogTitle id={id} sx={{ ...panelHeaderSx, minHeight: 46, boxSizing: 'border-box', py: 0.125, gap: 1 }}>
      {children}
    </DialogTitle>
  );
}

export default function PanelHeader({ children, compactMobileDrawer = false }: {
  children: ReactNode;
  compactMobileDrawer?: boolean;
}) {
  return (
    <Box sx={{
      ...panelHeaderSx,
      ...(compactMobileDrawer && { '@media (max-height: 500px)': { position: 'sticky', top: 0, zIndex: 2, py: 0.5 } }),
    }}>
      {children}
    </Box>
  );
}

export function SearchPanelHeader({ onClose, compactMobileDrawer }: {
  onClose: () => void;
  compactMobileDrawer?: boolean;
}) {
  const { t } = useContext(AppContext)!;

  return (
    <PanelHeader compactMobileDrawer={compactMobileDrawer}>
      <Typography variant="h6">{t('mobileSearchSummary')}</Typography>
      <IconButton aria-label={t('closeSearchPanel')} onClick={onClose} size="small" sx={{ color: 'inherit' }}>
        <CloseIcon />
      </IconButton>
    </PanelHeader>
  );
}
