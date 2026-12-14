import type { TooltipProps } from '@mui/material';

export function mapTooltipSlotProps(boundary: HTMLElement): TooltipProps['slotProps'] {
  return {
    popper: { modifiers: [
      { name: 'preventOverflow', options: { boundary, padding: 4 } },
      { name: 'flip', options: { boundary, padding: 4 } },
    ] },
    tooltip: { sx: { maxWidth: Math.max(0, Math.min(300, boundary.clientWidth - 8)), overflowWrap: 'anywhere' } },
  };
}
