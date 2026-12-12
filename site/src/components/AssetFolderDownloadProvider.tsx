import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Box, Button, LinearProgress, Paper, Snackbar, Typography } from '@mui/material';
import { AppContext } from '../AppContext';
import { AssetFolderDownloadError, downloadAssetsToFolder, type FolderAsset, type FolderDownloadProgress } from '../utils/AssetFolderDownload';
import { AssetFolderDownloadContext } from './AssetFolderDownloadContext';

declare global {
  interface Window {
    showDirectoryPicker?: (options: { mode: 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
  }
}

function formatBytes(bytes: number, language: string): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return `${new Intl.NumberFormat(language, { maximumFractionDigits: unit === 0 ? 0 : 1 }).format(value)} ${units[unit]}`;
}

export default function AssetFolderDownloadProvider({ children }: { children: ReactNode }) {
  const { t, language } = useContext(AppContext)!;
  const controllerRef = useRef<AbortController | null>(null);
  const savedRef = useRef(0);
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [progress, setProgress] = useState<FolderDownloadProgress | null>(null);
  const [notice, setNotice] = useState<{ message: string; severity: 'success' | 'warning' | 'error' } | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const start = async (assets: readonly FolderAsset[]) => {
    if (controllerRef.current) return;
    if (!window.showDirectoryPicker) {
      setNotice({ message: t('folderDownloadUnsupported'), severity: 'error' });
      return;
    }

    const controller = new AbortController();
    controllerRef.current = controller;
    savedRef.current = 0;
    setBusy(true);
    setNotice(null);
    let choosingFolder = true;
    try {
      const directory = await window.showDirectoryPicker({ mode: 'readwrite' });
      choosingFolder = false;
      controller.signal.throwIfAborted();
      await downloadAssetsToFolder(assets, directory, next => {
        savedRef.current = next.saved;
        setProgress(next);
      }, controller.signal);
      setNotice({ message: t('folderDownloadComplete').replace('{count}', String(assets.length)), severity: 'success' });
    } catch (error) {
      if (controller.signal.aborted) {
        setNotice({ message: t('folderDownloadCancelled').replace('{count}', String(savedRef.current)), severity: 'warning' });
      } else if (choosingFolder && error instanceof DOMException && error.name === 'AbortError') {
        setNotice(null);
      } else if (choosingFolder) {
        setNotice({ message: t('folderDownloadPickerFailed'), severity: 'error' });
      } else if (error instanceof AssetFolderDownloadError) {
        const key = error.failure === 'exists' ? 'folderDownloadExists'
          : error.failure === 'invalidName' ? 'folderDownloadInvalidName'
          : error.failure === 'download' ? 'folderDownloadFetchFailed' : 'folderDownloadSaveFailed';
        setNotice({ message: t(key).replace('{name}', error.assetName).replace('{count}', String(error.savedCount)), severity: 'error' });
      } else {
        setNotice({ message: t('folderDownloadUnexpected'), severity: 'error' });
      }
    } finally {
      controllerRef.current = null;
      setBusy(false);
      setCancelling(false);
      setProgress(null);
    }
  };

  const byteText = progress && (progress.totalBytes
    ? t('folderDownloadBytesOf').replace('{received}', formatBytes(progress.receivedBytes, language)).replace('{total}', formatBytes(progress.totalBytes, language))
    : t('folderDownloadBytes').replace('{received}', formatBytes(progress.receivedBytes, language)));

  return (
    <AssetFolderDownloadContext.Provider value={{ busy, start: assets => void start(assets) }}>
      {children}
      <Snackbar
        open={!!progress || !!notice}
        autoHideDuration={notice?.severity === 'success' ? 10000 : null}
        onClose={(_, reason) => { if (!progress && reason !== 'clickaway') setNotice(null); }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        {progress ? (
          <Paper elevation={6} sx={{ p: 2, width: 420, maxWidth: 'calc(100vw - 32px)' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
              <Typography variant="subtitle2" aria-live="polite">
                {t('folderDownloadProgress').replace('{saved}', String(progress.saved)).replace('{total}', String(progress.total))}
              </Typography>
              <Button size="small" disabled={cancelling} onClick={() => {
                setCancelling(true);
                controllerRef.current?.abort();
              }}>
                {t(cancelling ? 'folderDownloadCancelling' : 'cancel')}
              </Button>
            </Box>
            <Typography variant="body2" sx={{ mt: 0.5, overflowWrap: 'anywhere' }}>
              {t('folderDownloadCurrentFile').replace('{name}', progress.filename)}
            </Typography>
            <LinearProgress
              sx={{ mt: 1 }}
              aria-label={t('folderDownloadFileProgress')}
              variant={progress.totalBytes ? 'determinate' : 'indeterminate'}
              value={progress.totalBytes ? Math.min(100, 100 * progress.receivedBytes / progress.totalBytes) : undefined}
            />
            <Typography variant="caption" color="text.secondary">{byteText} {t('folderDownloadKeepOpen')}</Typography>
          </Paper>
        ) : (
          <Alert severity={notice?.severity ?? 'success'} onClose={() => setNotice(null)}>{notice?.message}</Alert>
        )}
      </Snackbar>
    </AssetFolderDownloadContext.Provider>
  );
}
