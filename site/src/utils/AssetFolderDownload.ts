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

export interface FolderAsset {
  href: string;
  title: string;
}

export interface FolderDownloadProgress {
  saved: number;
  total: number;
  filename: string;
  receivedBytes: number;
  totalBytes: number | null;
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
  onProgress: (progress: FolderDownloadProgress) => void,
  signal: AbortSignal,
  fetchAsset: typeof fetch = fetch,
): Promise<void> {
  let saved = 0;
  for (const asset of assets) {
    signal.throwIfAborted();
    let filename: string;
    try {
      filename = getFilename(asset.href);
    } catch (error) {
      throw new AssetFolderDownloadError('invalidName', asset.title, saved, error);
    }
    let receivedBytes = 0;
    let totalBytes: number | null = null;
    const reportProgress = () => onProgress({ saved, total: assets.length, filename, receivedBytes, totalBytes });
    reportProgress();

    try {
      await directory.getFileHandle(filename);
      throw new AssetFolderDownloadError('exists', filename, saved);
    } catch (error) {
      if (error instanceof AssetFolderDownloadError) throw error;
      if (!(error instanceof DOMException && error.name === 'NotFoundError')) {
        throw new AssetFolderDownloadError('save', filename, saved, error);
      }
    }
    signal.throwIfAborted();

    let body: ReadableStream<Uint8Array>;
    try {
      const response = await fetchAsset(asset.href, { credentials: 'omit', signal });
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
      body = response.body;
      const length = response.headers.get('content-length');
      const parsedLength = length === null ? NaN : Number(length);
      totalBytes = Number.isSafeInteger(parsedLength) && parsedLength > 0 ? parsedLength : null;
      reportProgress();
    } catch (error) {
      if (signal.aborted) throw signal.reason;
      throw new AssetFolderDownloadError('download', filename, saved, error);
    }

    try {
      signal.throwIfAborted();
      const file = await directory.getFileHandle(filename, { create: true });
      signal.throwIfAborted();
      const writable = await file.createWritable();
      let lastReport = 0;
      const progressStream = new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, controller) {
          receivedBytes += chunk.byteLength;
          const now = Date.now();
          if (now - lastReport >= 250) {
            lastReport = now;
            reportProgress();
          }
          controller.enqueue(chunk);
        },
      });
      await body.pipeThrough(progressStream, { signal }).pipeTo(writable, { signal });
    } catch (error) {
      if (signal.aborted) throw signal.reason;
      throw new AssetFolderDownloadError('save', filename, saved, error);
    }
    saved += 1;
    reportProgress();
  }
}
