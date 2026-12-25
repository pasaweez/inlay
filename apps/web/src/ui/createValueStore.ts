import { useSyncExternalStore } from 'react';

/** A value outside React, for code that must reach the UI also before it is mounted. */
export function createValueStore<Value>(initialValue: Value) {
  let value = initialValue;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  const get = () => value;
  return {
    get,
    set(change: Value | ((current: Value) => Value)) {
      value =
        typeof change === 'function'
          ? (change as (current: Value) => Value)(value)
          : change;
      listeners.forEach((listener) => listener());
    },
    subscribe,
    use: () => useSyncExternalStore(subscribe, get),
  };
}
