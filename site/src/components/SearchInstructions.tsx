import { useContext } from 'react';
import { Link, Typography } from '@mui/material';
import { AppContext } from '../AppContext';

interface SearchInstructionsProps {
  experience: 'eodms' | 'napl';
  onMapControlHint: (control: 'location' | 'draw') => void;
  onClose?: () => void;
}

export default function SearchInstructions({ experience, onMapControlHint, onClose }: SearchInstructionsProps) {
  const { t } = useContext(AppContext)!;

  return (
    <Typography variant="body2">
      {t(experience === 'napl' ? 'naplSearchInstructions' : 'eodmsSearchInstructions').split(/(\{location\}|\{draw\})/).map((part, index) => {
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
