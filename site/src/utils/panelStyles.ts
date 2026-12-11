import type { Theme } from '@mui/material/styles';

// Shared by every experience (EODMS, NAPL) so panel chrome stays consistent.

export const heroShadow = (theme: Theme) => theme.palette.mode === 'dark'
  ? '0 6px 14px -2px rgba(0, 0, 0, 0.7)'
  : '0 6px 14px -2px rgba(0, 0, 0, 0.4)';

export const panelFooterShadow = (theme: Theme) => theme.palette.mode === 'dark'
  ? '0 -6px 14px -2px rgba(0, 0, 0, 0.7)'
  : '0 -6px 14px -2px rgba(0, 0, 0, 0.3)';

// Side panels cast onto the map and sit tucked under the top bar's shadow.
export const TOP_TUCK_SHADOW = 'inset 0 10px 8px -8px rgba(0,0,0,0.35)';
// Above Leaflet panes/controls (400-1000) so the bottom sheet shadow falls over the map, below MUI modals (1300).
export const MOBILE_DRAWER_Z_INDEX = 1001;
export const MOBILE_DRAWER_SHADOW = '0 -6px 16px -2px rgba(0,0,0,0.35)';
