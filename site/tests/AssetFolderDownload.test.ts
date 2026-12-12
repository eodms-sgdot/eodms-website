import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AssetFolderDownloadError, downloadAssetsToFolder } from '../src/utils/AssetFolderDownload.ts';

function fakeDirectory(initial: Record<string, string> = {}) {
  const files = new Map(Object.entries(initial));
  const directory = {
    async getFileHandle(name: string, options?: { create?: boolean }) {
      if (!files.has(name) && !options?.create) throw new DOMException('Not found', 'NotFoundError');
      return {
        async createWritable() {
          let content = '';
          return new WritableStream({
            write(chunk: Uint8Array) { content += new TextDecoder().decode(chunk); },
            close() { files.set(name, content); },
          });
        },
      };
    },
  };
  return { files, directory };
}

const assets = [
  { title: 'First', href: 'https://example.test/a%20file.tif' },
  { title: 'Second', href: 'https://example.test/metadata.xml?version=1' },
];

test('streams each asset into the chosen directory and reports progress', async () => {
  const { directory, files } = fakeDirectory();
  const progress: number[] = [];
  const bytes: number[] = [];
  const requested: string[] = [];
  await downloadAssetsToFolder(assets, directory, state => {
    progress.push(state.saved);
    bytes.push(state.receivedBytes);
  }, new AbortController().signal, async (input, init) => {
    requested.push(String(input));
    assert.equal(init?.credentials, 'omit');
    return new Response('asset data', { headers: { 'Content-Length': '10' } });
  });
  assert.deepEqual([...new Set(progress)], [0, 1, 2]);
  assert.ok(bytes.includes(10));
  assert.deepEqual(requested, assets.map(asset => asset.href));
  assert.equal(files.get('a file.tif'), 'asset data');
  assert.equal(files.get('metadata.xml'), 'asset data');
});

test('stops without overwriting an existing file and reports completed files', async () => {
  const { directory, files } = fakeDirectory({ 'metadata.xml': 'original' });
  await assert.rejects(downloadAssetsToFolder(assets, directory, () => {}, new AbortController().signal, async () => new Response('new')),
    error => error instanceof AssetFolderDownloadError && error.failure === 'exists' && error.savedCount === 1);
  assert.equal(files.get('metadata.xml'), 'original');
  assert.equal(files.get('a file.tif'), 'new');
});

test('reports failed HTTP downloads and rejects unsafe filenames before writing', async () => {
  const { directory, files } = fakeDirectory();
  await assert.rejects(downloadAssetsToFolder(assets, directory, () => {}, new AbortController().signal, async () => new Response(null, { status: 403 })),
    error => error instanceof AssetFolderDownloadError && error.failure === 'download' && error.savedCount === 0);
  await assert.rejects(downloadAssetsToFolder([{ title: 'Unsafe', href: 'https://example.test/%2Fbad.tif' }], directory, () => {}, new AbortController().signal),
    error => error instanceof AssetFolderDownloadError && error.failure === 'invalidName');
  assert.equal(files.size, 0);
});

test('reports write failures without claiming the file was saved', async () => {
  const directory = {
    async getFileHandle(_name: string, options?: { create?: boolean }) {
      if (!options?.create) throw new DOMException('Not found', 'NotFoundError');
      return {
        async createWritable() {
          return new WritableStream({ write() { throw new Error('Disk full'); } });
        },
      };
    },
  };
  await assert.rejects(downloadAssetsToFolder(assets, directory, () => {}, new AbortController().signal, async () => new Response('data')),
    error => error instanceof AssetFolderDownloadError && error.failure === 'save' && error.savedCount === 0);
});

test('cancellation stops the active stream and prevents later files from starting', async () => {
  const controller = new AbortController();
  let sourceCancelled = false;
  let writeAborted = false;
  let requests = 0;
  const directory = {
    async getFileHandle(_name: string, options?: { create?: boolean }) {
      if (!options?.create) throw new DOMException('Not found', 'NotFoundError');
      return {
        async createWritable() {
          return new WritableStream({
            write() {},
            abort() { writeAborted = true; },
          });
        },
      };
    },
  };
  await assert.rejects(downloadAssetsToFolder(assets, directory, state => {
    if (state.receivedBytes > 0) controller.abort();
  }, controller.signal, async () => {
    requests += 1;
    return new Response(new ReadableStream({
      start(stream) { stream.enqueue(new Uint8Array([1, 2, 3])); },
      cancel() { sourceCancelled = true; },
    }));
  }), error => error instanceof DOMException && error.name === 'AbortError');
  assert.equal(requests, 1);
  assert.equal(sourceCancelled, true);
  assert.equal(writeAborted, true);
});

test('cancellation between files preserves completed files without starting the next one', async () => {
  const { directory, files } = fakeDirectory();
  const controller = new AbortController();
  let requests = 0;
  await assert.rejects(downloadAssetsToFolder(assets, directory, state => {
    if (state.saved === 1) controller.abort();
  }, controller.signal, async () => {
    requests += 1;
    return new Response('complete');
  }), error => error instanceof DOMException && error.name === 'AbortError');
  assert.equal(requests, 1);
  assert.equal(files.get('a file.tif'), 'complete');
  assert.equal(files.has('metadata.xml'), false);
});
