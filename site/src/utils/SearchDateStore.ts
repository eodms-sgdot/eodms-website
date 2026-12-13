type DateEndpoint = 'start' | 'end';

export function createSearchDateStore() {
  let snapshot = { start: '', end: '', revision: 0 };
  return {
    getSnapshot: () => snapshot,
    set(endpoint: DateEndpoint, value: string) {
      if (snapshot[endpoint] === value) return false;
      snapshot = { ...snapshot, [endpoint]: value, revision: snapshot.revision + 1 };
      return true;
    },
  };
}

export type SearchDateStore = ReturnType<typeof createSearchDateStore>;
