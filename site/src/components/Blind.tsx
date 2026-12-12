import { useContext, type ReactNode } from 'react';
import { Box, ButtonBase, Drawer, IconButton } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { AppContext } from '../AppContext';
import { BlindContainerContext } from './BlindContainerContext';

interface BlindProps {
  open: boolean;
  onClose: () => void;
  /** Which edge of the content area the blind hangs from */
  align?: 'left' | 'right';
  /** Maximum width in pixels on larger screens */
  width?: number;
  /** Lets focus leave the blind, e.g. for clipboard fallbacks or tooltips */
  disableEnforceFocus?: boolean;
  ariaLabelledBy?: string;
  children: ReactNode;
}

/** A panel that unrolls down from under the top bar like a window blind. */
export default function Blind({ open, onClose, align = 'left', width = 640, disableEnforceFocus, ariaLabelledBy, children }: BlindProps) {
  const container = useContext(BlindContainerContext);
  const { t } = useContext(AppContext)!;

  const handleClose = () => {
    console.log('Blind handleClose called, calling onClose', onClose);
    onClose();
  };

  return (
    <Drawer
      anchor="top"
      open={open}
      onClose={handleClose}
      container={container}
      disableAutoFocus={disableEnforceFocus}
      disableEnforceFocus={disableEnforceFocus}
      transitionDuration={{ enter: 380, exit: 240 }}
      sx={{ position: 'absolute', '& .MuiBackdrop-root': { position: 'absolute' } }}
      slotProps={{
        backdrop: { onClick: handleClose, sx: { cursor: 'pointer' } },
        transition: { easing: { enter: 'cubic-bezier(0.2, 0.8, 0.2, 1)', exit: 'cubic-bezier(0.4, 0, 1, 1)' } },
        paper: {
          'aria-labelledby': ariaLabelledBy,
          sx: {
            position: 'absolute',
            left: align === 'left' ? 0 : 'auto',
            right: align === 'right' ? 0 : 'auto',
            width: { xs: '100%', sm: `min(${width}px, 100%)` },
            maxHeight: '85%',
            display: 'flex',
            flexDirection: 'column',
            borderRadius: '0 0 12px 12px',
            // Solid paper colour (no dark-mode elevation tint) so content like autofill covers can match it.
            backgroundImage: 'none',
            // Inset top shadow makes the blind look tucked under the top bar.
            boxShadow: 'inset 0 10px 8px -8px rgba(0,0,0,0.35), 0 10px 24px rgba(0,0,0,0.25)',
          },
        },
      }}
    >
      <Box sx={{ position: 'relative', flex: 1, minHeight: 0, overflowY: 'auto', pt: 1 }}>
        {children}
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 2, py: 1, borderTop: '1px solid', borderColor: 'divider' }}>
        <Box />
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <ButtonBase
            aria-label={t('close')}
            onClick={handleClose}
            sx={{ py: 0.5, px: 1, '&:hover > span': { width: 64, bgcolor: 'primary.main' } }}
          >
            <Box component="span" sx={{ display: 'block', width: 40, height: 5, borderRadius: 3, bgcolor: 'divider', transition: 'width 150ms ease, background-color 150ms ease' }} />
          </ButtonBase>
          <IconButton
            aria-label={t('close')}
            size="small"
            onClick={handleClose}
            sx={{ p: 0.5 }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
      </Box>
    </Drawer>
  );
}
