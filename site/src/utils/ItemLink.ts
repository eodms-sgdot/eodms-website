export type ItemLink =
  | { kind: 'item'; collection: string; uuid: string }
  | { kind: 'invalid' };

export function readItemLink(search: string, fixedCollectionId?: string): ItemLink | null {
  const params = new URLSearchParams(search);
  if (!params.has('collection') && !params.has('uuid')) return null;

  const collections = params.getAll('collection');
  const uuids = params.getAll('uuid');
  const collection = collections[0]?.trim();
  const uuid = uuids[0]?.trim();
  if (collections.length !== 1 || uuids.length !== 1 || !collection || !uuid ||
      collection === '.' || collection === '..' || uuid === '.' || uuid === '..' ||
      (fixedCollectionId && collection !== fixedCollectionId)) {
    return { kind: 'invalid' };
  }
  return { kind: 'item', collection, uuid };
}

export function buildItemUrl(endpoint: string, collection: string, uuid: string): string {
  return `${endpoint}/collections/${encodeURIComponent(collection)}/items/${encodeURIComponent(uuid)}`;
}
