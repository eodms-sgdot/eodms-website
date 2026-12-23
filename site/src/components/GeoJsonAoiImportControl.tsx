import { useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Alert, CircularProgress, IconButton, Snackbar, Tooltip } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import FileUploadOutlinedIcon from '@mui/icons-material/FileUploadOutlined';
import L from 'leaflet';
import { useMap } from 'react-leaflet';
import { AppContext } from '../AppContext';
import { AoiImportError, MAX_AOI_FILE_BYTES, parseGeoJsonAoiImport, type AoiGeometry } from '../utils/GeoJsonAoi';
import { appDesign } from '../theme';

interface GeoJsonAoiImportControlProps {
  container: HTMLElement;
  onImport: (geometry: AoiGeometry, bounds: [number, number, number, number]) => void;
}

export default function GeoJsonAoiImportControl({ container, onImport }: GeoJsonAoiImportControlProps) {
  const map = useMap();
  const theme = useTheme();
  const { t } = useContext(AppContext)!;
  const inputRef = useRef<HTMLInputElement>(null);
  const requestRef = useRef(0);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ severity: 'error' | 'warning'; message: string } | null>(null);

  useEffect(() => {
    L.DomEvent.disableClickPropagation(container);
    L.DomEvent.disableScrollPropagation(container);
    return () => {
      requestRef.current = -1;
    };
  }, [container]);

  useEffect(() => {
    // Ensure the button renders properly
    const button = container.querySelector<HTMLElement>('.MuiIconButton-root');
    if (button) {
      // Let the button style naturally - don't force colors
      button.style.setProperty('filter', 'none', 'important');
    }
  }, [container]);

  return createPortal(<>
    <Tooltip title={t('importGeoJsonAoiTooltip')} placement="right" slotProps={{ tooltip: { sx: { whiteSpace: 'pre-line' } } }}>
      <span style={{ display: 'block' }}>
        <IconButton aria-label={t('importGeoJsonAoi')} disabled={loading} onClick={() => inputRef.current?.click()}
          sx={{ width: '100%', height: appDesign.controlSize, borderRadius: 0, bgcolor: 'background.paper', color: 'text.secondary', '&:hover': { bgcolor: theme.palette.mode === 'dark' ? appDesign.darkHover : appDesign.lightHover } }}>
          {loading ? <CircularProgress size={20} /> : <FileUploadOutlinedIcon sx={{ fontSize: 20 }} />}
        </IconButton>
      </span>
    </Tooltip>
    <input ref={inputRef} type="file" accept=".geojson,.json,application/geo+json,application/json" hidden
      aria-label={t('importGeoJsonAoi')}
      onChange={async event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (!file) return;
        const request = ++requestRef.current;
        setLoading(true);
        setNotice(null);
        try {
          if (file.size > MAX_AOI_FILE_BYTES) throw new AoiImportError('aoiFileTooLarge');
          const { geometry, skippedFeatures } = parseGeoJsonAoiImport(await file.text());
          if (request !== requestRef.current) return;
          const bounds = L.geoJSON(geometry).getBounds();
          onImport(geometry, [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()]);
          map.fitBounds(bounds, { padding: [24, 24], maxZoom: 14 });
          if (skippedFeatures > 0) setNotice({
            severity: 'warning', message: t('aoiSkippedEmpty').replace('{count}', String(skippedFeatures)),
          });
        } catch (failure) {
          if (request === requestRef.current) setNotice({
            severity: 'error', message: t(failure instanceof AoiImportError ? failure.translationKey : 'aoiInvalidGeoJson'),
          });
        } finally {
          if (request === requestRef.current) setLoading(false);
        }
      }} />
    <Snackbar open={notice !== null} autoHideDuration={notice?.severity === 'error' ? 8000 : null}
      onClose={() => setNotice(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
      {notice ? <Alert severity={notice.severity} onClose={() => setNotice(null)}>{notice.message}</Alert> : undefined}
    </Snackbar>
  </>, container);
}