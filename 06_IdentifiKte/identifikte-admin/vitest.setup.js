import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// jsdom does not implement the Web Storage API, and Node 22's experimental
// global localStorage is disabled without --localstorage-file. Provide a small
// in-memory Storage so tests that use localStorage/sessionStorage behave like a
// browser. The methods live on Storage.prototype so that tests which spy on
// `Storage.prototype.getItem`/`setItem` (to simulate quota or read failures)
// work and restore correctly.
class MemoryStorage {
  constructor() {
    Object.defineProperty(this, '_store', { value: new Map() });
  }
  get length() { return this._store.size; }
  clear() { this._store.clear(); }
  getItem(key) { const k = String(key); return this._store.has(k) ? this._store.get(k) : null; }
  setItem(key, value) { this._store.set(String(key), String(value)); }
  removeItem(key) { this._store.delete(String(key)); }
  key(index) { return Array.from(this._store.keys())[index] ?? null; }
}

const defineGlobal = (name, value) => {
  Object.defineProperty(globalThis, name, { value, writable: true, configurable: true });
  if (typeof window !== 'undefined' && window !== globalThis) {
    Object.defineProperty(window, name, { value, writable: true, configurable: true });
  }
};

defineGlobal('Storage', MemoryStorage);
defineGlobal('localStorage', new MemoryStorage());
defineGlobal('sessionStorage', new MemoryStorage());

// Limpiar el DOM después de cada test
afterEach(() => {
  cleanup();
});
