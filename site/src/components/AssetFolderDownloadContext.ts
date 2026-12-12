import { createContext } from 'react';
import type { FolderAsset } from '../utils/AssetFolderDownload';

export const AssetFolderDownloadContext = createContext<{
  busy: boolean;
  start: (assets: readonly FolderAsset[]) => void;
} | null>(null);
