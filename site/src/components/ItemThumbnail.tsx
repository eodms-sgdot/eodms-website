import { useContext, useEffect, useState } from 'react';
import { Box, CircularProgress, Tooltip } from '@mui/material';
import HideImageIcon from '@mui/icons-material/HideImage';
import axios from 'axios';
import { AppContext } from '../AppContext';
import type { STACItem } from '../types';
import { buildItemUrl, getThumbnailUrl } from '../utils/ItemLink';

export default function ItemThumbnail({ collection, itemId, open }: { collection?: string; itemId?: string; open: boolean }) {
  const { stacEndpoint, getValidAuthToken, t } = useContext(AppContext)!;
  const [thumbnailUrl, setThumbnailUrl] = useState<string>();
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    if (!open || !itemId || !collection) return;
    const controller = new AbortController();
    const load = async () => {
      try {
        const token = await getValidAuthToken();
        if (controller.signal.aborted) return;
        const response = await axios.get<STACItem>(buildItemUrl(stacEndpoint, collection, itemId), {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/geo+json' },
          withCredentials: true,
          signal: controller.signal,
        });
        const url = getThumbnailUrl(response.data, stacEndpoint);
        if (!controller.signal.aborted) {
          setThumbnailUrl(url);
          setUnavailable(!url);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error('Could not load item thumbnail:', error);
          setUnavailable(true);
        }
      }
    };
    void load();
    return () => controller.abort();
  }, [open, itemId, collection, stacEndpoint, getValidAuthToken]);

  return (
    <Box sx={{ width: 72, height: 72, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'action.hover' }}>
      {thumbnailUrl && !unavailable ? (
        <Box component="img" src={thumbnailUrl} alt="" loading="lazy"
          onError={() => setUnavailable(true)}
          sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : unavailable || !itemId || !collection ? (
        <Tooltip title={t('thumbnailUnavailable')}><HideImageIcon color="disabled" aria-label={t('thumbnailUnavailable')} /></Tooltip>
      ) : <CircularProgress size={20} />}
    </Box>
  );
}
