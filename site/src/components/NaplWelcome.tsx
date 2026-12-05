import { Box, Typography } from '@mui/material';
import { AppContext } from '../AppContext';
import { useContext } from 'react';
import NaplContactInfo from './NaplContactInfo';

export default function NaplWelcome() {
  const { t } = useContext(AppContext)!;

  return (
    <Box
      component="section"
      sx={{
        position: 'relative',
        zIndex: 1,
        borderBottom: '4px solid',
        borderColor: '#b79252',
        boxShadow: theme => theme.palette.mode === 'dark'
          ? '0 4px 10px rgba(0, 0, 0, 0.45)'
          : '0 4px 10px rgba(0, 0, 0, 0.18)',
      }}
    >
      <Box sx={{ position: 'relative', height: 190, overflow: 'hidden', bgcolor: '#173f4b' }}>
        <Box
          component="img"
          src={`${import.meta.env.BASE_URL.replace(/\/+$/, '')}/A28409_318.png`}
          alt="Archival black-and-white aerial photograph of a city"
          sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', transform: 'scale(1.12)' }}
        />
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
            p: 2,
            background: 'linear-gradient(180deg, transparent 20%, rgba(0, 0, 0, 0.75) 100%)',
            color: 'common.white',
          }}
        >
          <Typography variant="subtitle1" component="h1" sx={{ fontWeight: 700 }}>
            {t('naplWelcomeTitle')}
          </Typography>
        </Box>
      </Box>
      <Box sx={{ px: 2, py: 1.5, bgcolor: 'background.paper' }}>
        <NaplContactInfo />
      </Box>
    </Box>
  );
}