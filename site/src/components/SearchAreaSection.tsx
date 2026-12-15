import { useContext } from 'react';
import { bbox as geometryBbox } from '@turf/turf';
import { Box, Typography } from '@mui/material';
import { AppContext } from '../AppContext';
import { getAoiParts, type AoiGeometry } from '../utils/GeoJsonAoi';
import SearchInstructions from './SearchInstructions';
import SearchSection from './SearchSection';

interface SearchAreaSectionProps {
  geometry: AoiGeometry | null;
  bbox: string | null;
  onClear: () => void;
  onMapControlHint: (control: 'location' | 'draw') => void;
  onClose?: () => void;
}

export default function SearchAreaSection({ geometry, bbox, onClear, onMapControlHint, onClose }: SearchAreaSectionProps) {
  const { t } = useContext(AppContext)!;
  const parts = geometry ? getAoiParts(geometry) : [];
  const count = geometry ? parts.length : bbox ? 1 : 0;
  const bounds = geometry ? parts.map(part => geometryBbox(part)) : bbox ? [bbox.split(',').map(Number)] : [];
  const formatBounds = (bounds: number[]) => bounds.map(value => Number(value.toFixed(4))).join(', ');

  return (
    <SearchSection title={t('searchArea')} summary={t(count === 1 ? 'areaCountOne' : 'areaCountMany').replace('{count}', String(count))}
      hasValue={count > 0} onReset={onClear}>
      <Box sx={{ px: 1, pb: 0.5 }}>
        {count === 0 && <SearchInstructions onMapControlHint={onMapControlHint} onClose={onClose} />}
        {count > 0 && <Box component="ol" sx={{ pl: 2.5, mb: 0, mt: 1 }}>
          {bounds.map((areaBounds, index) => (
            <Typography component="li" variant="caption" color="text.secondary" key={index}>
              {t('areaBounds')}: {formatBounds(areaBounds)}
            </Typography>
          ))}
        </Box>}
      </Box>
    </SearchSection>
  );
}
