import type { SetStateAction } from 'react';

export function createValueStore<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => value,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    set: (update: SetStateAction<T>) => {
      const next = typeof update === 'function' ? (update as (previous: T) => T)(value) : update;
      if (Object.is(value, next)) return false;
      value = next;
      listeners.forEach(listener => listener());
      return true;
    },
  };
}

export type ValueStore<T> = ReturnType<typeof createValueStore<T>>;
