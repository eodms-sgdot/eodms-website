import { Box, Typography } from '@mui/material';
import { AppContext } from '../AppContext';
import { useContext } from 'react';
import WelcomeHero from './WelcomeHero';
import { appDesign } from '../theme';

export default function NaplWelcome({ hideHero = false, onStartTour }: { hideHero?: boolean; onStartTour: () => void }) {
  const { t } = useContext(AppContext)!;

  if (hideHero) return null;

  return (
    <WelcomeHero
      accentColor="#b79252"
      actionLabel={t('takeTour')}
      onClick={onStartTour}
      overlaySx={{ background: 'linear-gradient(180deg, transparent 20%, rgba(0, 0, 0, 0.75) 100%)' }}
      background={
        <Box
          component="img"
          src={`${import.meta.env.BASE_URL.replace(/\/+$/, '')}/A28409_318.png`}
          alt="Archival black-and-white aerial photograph of a city"
          sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', transform: 'scale(1.12)' }}
        />
      }
    >
      <Typography variant="subtitle1" component="h1" sx={{ fontFamily: appDesign.headingFont, fontWeight: 700 }}>
        {t('naplWelcomeTitle')}
      </Typography>
    </WelcomeHero>
  );
}
