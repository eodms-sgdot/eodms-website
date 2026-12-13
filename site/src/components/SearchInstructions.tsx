import { useContext } from 'react';
import { Link, Typography } from '@mui/material';
import { AppContext } from '../AppContext';
import { NAPL_HELP_VIDEOS_URL } from '../config/support.config';

interface SearchInstructionsProps {
  experience: 'eodms' | 'napl';
  onMapControlHint: (control: 'location' | 'draw') => void;
  onClose?: () => void;
}

export default function SearchInstructions({ experience, onMapControlHint, onClose }: SearchInstructionsProps) {
  const { t } = useContext(AppContext)!;

  if (experience === 'eodms') return null;

  return (
    <Typography variant="body2">
      {t('naplSearchInstructions').split(/(\{location\}|\{draw\}|\{videos\})/).map((part, index) => {
        if (part === '{videos}') return (
          <Link key={index} href={NAPL_HELP_VIDEOS_URL} target="_blank" rel="noopener noreferrer">
            {t('naplSearchHelpVideosLink')}
          </Link>
        );
        if (part !== '{location}' && part !== '{draw}') return part;
        const control = part === '{location}' ? 'location' : 'draw';
        return <Link key={index} component="button" type="button" onClick={() => {
          onClose?.();
          onMapControlHint(control);
        }} sx={{ fontSize: 'inherit', verticalAlign: 'baseline', textAlign: 'inherit' }}>
          {t(control === 'location' ? 'naplSearchLocationLink' : 'naplSearchDrawLink')}
        </Link>;
      })}
    </Typography>
  );
}
