import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { SearchPanelHeader } from './PanelHeader';
import { panelFooterShadow } from '../utils/panelStyles';
import { appDesign } from '../theme';

interface SearchPanelLayoutProps {
  /** Closes the mobile drawer; when set, the mobile header is shown. */
  onClose?: () => void;
  compactMobileDrawer?: boolean;
  /** Content pinned below the scroll area (e.g. the Search button). */
  footer: ReactNode;
  /** Scrolling content, including any welcome hero. */
  children: ReactNode;
}

/** Shared shell for every experience's search panel: header, scroll area and footer. */
export default function SearchPanelLayout({ onClose, compactMobileDrawer, footer, children }: SearchPanelLayoutProps) {
  return (
    <Box id="search-panel" sx={{
      display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, position: 'relative',
      '& .MuiTypography-body2': { fontSize: appDesign.interfaceText },
    }} data-tour="collections">
      {onClose && <SearchPanelHeader onClose={onClose} compactMobileDrawer={compactMobileDrawer} />}
      {/* Own stacking context below the footer so the footer's shadow paints over scrolled content. */}
      <Box sx={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', position: 'relative', zIndex: 0 }}>
        {children}
      </Box>
      <Box sx={{
        position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 1,
        flexShrink: 0, px: 2, py: 1.5, bgcolor: 'action.hover',
        borderTop: '1px solid', borderColor: 'divider',
        boxShadow: panelFooterShadow,
      }}>
        {footer}
      </Box>
    </Box>
  );
}
