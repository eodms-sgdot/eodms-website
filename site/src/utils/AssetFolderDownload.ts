type FolderDownloadFailure = 'invalidName' | 'exists' | 'download' | 'save';

export class AssetFolderDownloadError extends Error {
  readonly failure: FolderDownloadFailure;
  readonly assetName: string;
  readonly savedCount: number;

  constructor(
    failure: FolderDownloadFailure,
    assetName: string,
    savedCount: number,
    cause?: unknown,
  ) {
    super(`Could not save ${assetName}: ${failure}`, { cause });
    this.failure = failure;
    this.assetName = assetName;
    this.savedCount = savedCount;
  }
}

interface FolderAsset {
  href: string;
  title: string;
}

type DownloadDirectory = Pick<FileSystemDirectoryHandle, 'getFileHandle'>;

function getFilename(href: string): string {
  const filename = decodeURIComponent(new URL(href).pathname.split('/').pop() ?? '');
  if (!filename || filename === '.' || filename === '..'
    || /[\\/:*?"<>|]/.test(filename)
    || [...filename].some(character => character.charCodeAt(0) < 32)
    || /[. ]$/.test(filename)
    || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(filename)) {
    throw new Error('Invalid filename');
  }
  return filename;
}

export async function downloadAssetsToFolder(
  assets: readonly FolderAsset[],
  directory: DownloadDirectory,
  onProgress: (saved: number, total: number) => void,
  fetchAsset: typeof fetch = fetch,
): Promise<void> {
  let saved = 0;
  onProgress(saved, assets.length);
  for (const asset of assets) {
    let filename: string;
    try {
      filename = getFilename(asset.href);
    } catch (error) {
      throw new AssetFolderDownloadError('invalidName', asset.title, saved, error);
    }

    try {
      await directory.getFileHandle(filename);
      throw new AssetFolderDownloadError('exists', filename, saved);
    } catch (error) {
      if (error instanceof AssetFolderDownloadError) throw error;
      if (!(error instanceof DOMException && error.name === 'NotFoundError')) {
        throw new AssetFolderDownloadError('save', filename, saved, error);
      }
    }

    let body: ReadableStream<Uint8Array>;
    try {
      const response = await fetchAsset(asset.href, { credentials: 'omit' });
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
      body = response.body;
    } catch (error) {
      throw new AssetFolderDownloadError('download', filename, saved, error);
    }

    try {
      const file = await directory.getFileHandle(filename, { create: true });
      const writable = await file.createWritable();
      await body.pipeTo(writable);
    } catch (error) {
      throw new AssetFolderDownloadError('save', filename, saved, error);
    }
    saved += 1;
    onProgress(saved, assets.length);
  }
}
