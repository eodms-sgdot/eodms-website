import { Box, Typography } from '@mui/material';
import { useContext } from 'react';
import { AppContext } from '../AppContext';

export default function EodmsWelcome() {
  const { t } = useContext(AppContext)!;

  return (
    <Box
      component="section"
      sx={{
        position: 'relative',
        zIndex: 1,
        borderBottom: '4px solid',
        borderColor: 'primary.main',
        boxShadow: theme => theme.palette.mode === 'dark'
          ? '0 4px 10px rgba(0, 0, 0, 0.45)'
          : '0 4px 10px rgba(0, 0, 0, 0.18)',
      }}
    >
      <Box sx={{ position: 'relative', height: 190, overflow: 'hidden', bgcolor: '#173f4b' }}>
        <Box sx={{ position: 'absolute', inset: 0, overflow: 'hidden', containerType: 'size' }}>
          <Box
            sx={{
              position: 'absolute',
              width: 'max(100cqw, calc(100cqh * 4 / 3))',
              height: 'max(100cqh, calc(100cqw * 3 / 4))',
              left: 'calc((100cqw - max(100cqw, calc(100cqh * 4 / 3))) * 0.65)',
              top: 'calc((100cqh - max(100cqh, calc(100cqw * 3 / 4))) * 0.14)',
            }}
          >
            <Box
              component="img"
              src={`${import.meta.env.BASE_URL.replace(/\/+$/, '')}/ICAN3.jpg`}
              alt={t('eodmsWelcomeImageAlt')}
              sx={{ display: 'block', width: '100%', height: '100%' }}
            />
            {[{ left: '64.86%', top: '25.63%' }, { left: '64.78%', top: '26.65%' }].map(beacon => (
              <Box
                key={beacon.left}
                aria-hidden="true"
                sx={{
                  position: 'absolute',
                  ...beacon,
                  width: '0.25%',
                  aspectRatio: '1',
                  borderRadius: '50%',
                  transform: 'translate(-50%, -50%)',
                  background: '#ff3027',
                  boxShadow: '0 0 8px 4px #ff3027, 0 0 24px 10px rgba(255, 35, 25, 0.65)',
                  animation: 'antennaBeacon 2.4s ease-in-out infinite',
                  '@keyframes antennaBeacon': {
                    '0%, 15%, 45%, 100%': { opacity: 0 },
                    '24%, 32%': { opacity: 1 },
                  },
                  '@media (prefers-reduced-motion: reduce)': { animation: 'none', opacity: 0.7 },
                }}
              />
            ))}
          </Box>
        </Box>
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
            alignItems: 'center',
            textAlign: 'center',
            p: 2,
            pb: 0.25,
            background: 'linear-gradient(180deg, transparent 40%, rgba(0, 0, 0, 0.62) 100%)',
            color: 'common.white',
          }}
        >
          <Typography
            variant="h5"
            component="h1"
            sx={{ fontSize: '0.8125rem', fontWeight: 700, lineHeight: 1.15, whiteSpace: 'nowrap' }}
          >
            {t('eodmsBrandTitle')}
          </Typography>
          <Typography variant="caption" component="p" sx={{ mt: 0.25, fontSize: '0.625rem' }}>
            {t('eodmsWelcomeTitle')}
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}
