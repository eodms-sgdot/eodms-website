import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createValueStore } from '../src/utils/ValueStore.ts';

test('panel subscribers see the latest selection and stop receiving updates after unsubscribe', () => {
  const store = createValueStore<string[]>([]);
  const observed: string[][] = [];
  const unsubscribe = store.subscribe(() => observed.push(store.getSnapshot()));
  store.set(previous => [...previous, 'first']);
  store.set(previous => [...previous, 'second']);
  assert.deepEqual(observed, [['first'], ['first', 'second']]);
  assert.equal(store.set(store.getSnapshot()), false);
  unsubscribe();
  store.set([]);
  assert.equal(observed.length, 2);
});
