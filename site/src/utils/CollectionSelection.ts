import type { STACCollection } from '../types';

export const isCollectionSelected = (selected: STACCollection[], collection: STACCollection): boolean =>
  selected.some(current => current.id === collection.id);

export const refreshCollectionSelection = (
  selected: STACCollection[],
  collections: STACCollection[],
  linkedCollectionId?: string,
): STACCollection[] => {
  const updated = collections.filter(collection => isCollectionSelected(selected, collection));
  const linked = selected.find(collection => collection.id === linkedCollectionId);
  if (linked && !isCollectionSelected(updated, linked)) updated.push(linked);
  return updated;
};

export const toggleCollectionSelection = (
  selected: STACCollection[],
  collection: STACCollection,
  supportsSearch: boolean,
): STACCollection[] => {
  const unique = [...new Map(selected.map(current => [current.id, current])).values()];
  if (isCollectionSelected(unique, collection)) {
    return unique.filter(current => current.id !== collection.id);
  }
  return supportsSearch ? [...unique, collection] : [collection];
};