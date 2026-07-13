const copy = (value) => value == null ? value : structuredClone(value);

export function createFakeIndexedDB() {
  const databases = new Map();
  return {
    open(name) {
      const request = {};
      queueMicrotask(() => {
        const fresh = !databases.has(name);
        const db = databases.get(name) ?? new FakeDatabase();
        databases.set(name, db);
        request.result = db;
        if (fresh) request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    },
  };
}

class FakeDatabase {
  constructor() {
    this.stores = new Map();
    this.objectStoreNames = { contains: (name) => this.stores.has(name) };
  }
  createObjectStore(name) { this.stores.set(name, new Map()); }
  transaction(name) {
    const names = Array.isArray(name) ? name : [name];
    const transaction = {
      objectStore: (storeName) => {
        const data = this.stores.get(storeName ?? names[0]);
        if (!data) throw new Error(`missing store: ${storeName}`);
        return new FakeObjectStore(data);
      },
    };
    queueMicrotask(() => transaction.oncomplete?.());
    return transaction;
  }
  close() {}
}

class FakeObjectStore {
  constructor(data) { this.data = data; }
  get(key) { return asyncRequest(() => copy(this.data.get(key))); }
  getAll() { return asyncRequest(() => [...this.data.values()].map(copy)); }
  put(value) { return asyncRequest(() => { this.data.set(value.id, copy(value)); return value.id; }); }
  delete(key) { return asyncRequest(() => this.data.delete(key)); }
  clear() { return asyncRequest(() => this.data.clear()); }
}

function asyncRequest(operation) {
  const request = {};
  queueMicrotask(() => {
    try { request.result = operation(); request.onsuccess?.(); }
    catch (error) { request.error = error; request.onerror?.(); }
  });
  return request;
}
