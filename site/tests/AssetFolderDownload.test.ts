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
  const requested: string[] = [];
  await downloadAssetsToFolder(assets, directory, saved => progress.push(saved), async (input, init) => {
    requested.push(String(input));
    assert.equal(init?.credentials, 'omit');
    return new Response('asset data');
  });
  assert.deepEqual(progress, [0, 1, 2]);
  assert.deepEqual(requested, assets.map(asset => asset.href));
  assert.equal(files.get('a file.tif'), 'asset data');
  assert.equal(files.get('metadata.xml'), 'asset data');
});

test('stops without overwriting an existing file and reports completed files', async () => {
  const { directory, files } = fakeDirectory({ 'metadata.xml': 'original' });
  await assert.rejects(downloadAssetsToFolder(assets, directory, () => {}, async () => new Response('new')),
    error => error instanceof AssetFolderDownloadError && error.failure === 'exists' && error.savedCount === 1);
  assert.equal(files.get('metadata.xml'), 'original');
  assert.equal(files.get('a file.tif'), 'new');
});

test('reports failed HTTP downloads and rejects unsafe filenames before writing', async () => {
  const { directory, files } = fakeDirectory();
  await assert.rejects(downloadAssetsToFolder(assets, directory, () => {}, async () => new Response(null, { status: 403 })),
    error => error instanceof AssetFolderDownloadError && error.failure === 'download' && error.savedCount === 0);
  await assert.rejects(downloadAssetsToFolder([{ title: 'Unsafe', href: 'https://example.test/%2Fbad.tif' }], directory, () => {}),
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
  await assert.rejects(downloadAssetsToFolder(assets, directory, () => {}, async () => new Response('data')),
    error => error instanceof AssetFolderDownloadError && error.failure === 'save' && error.savedCount === 0);
});
