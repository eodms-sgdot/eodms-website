import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import type { SxProps, Theme } from '@mui/material/styles';
import { heroShadow } from '../utils/panelStyles';

interface WelcomeHeroProps {
  /** Colour of the bottom accent border (theme key or CSS colour). */
  accentColor: string;
  /** Background artwork filling the hero. */
  background: ReactNode;
  /** Extra styles for the overlay holding the title (alignment, gradient). */
  overlaySx?: SxProps<Theme>;
  /** Title content rendered over the artwork. */
  children: ReactNode;
  /** Accessible label and action for starting the guided tour. */
  actionLabel: string;
  onClick: () => void;
}

/** Shared welcome banner frame for every experience's search panel. */
export default function WelcomeHero({ accentColor, background, overlaySx, children, actionLabel, onClick }: WelcomeHeroProps) {
  return (
    <Box
      component="section"
      sx={{
        position: 'relative',
        zIndex: 1,
        borderBottom: '4px solid',
        borderColor: accentColor,
        boxShadow: heroShadow,
      }}
    >
      <Box
        component="button"
        type="button"
        aria-label={actionLabel}
        onClick={onClick}
        sx={{
          position: 'absolute',
          inset: '0 0 4px',
          zIndex: 2,
          width: '100%',
          border: 0,
          p: 0,
          bgcolor: 'transparent',
          cursor: 'pointer',
          '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: '-2px' },
        }}
      />
      <Box sx={{ position: 'relative', height: 190, overflow: 'hidden', bgcolor: '#173f4b', pointerEvents: 'none' }}>
        {background}
        <Box
          sx={[
            {
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'flex-end',
              p: 2,
              color: 'common.white',
            },
            ...(Array.isArray(overlaySx) ? overlaySx : [overlaySx]),
          ]}
        >
          {children}
        </Box>
      </Box>
    </Box>
  );
}
