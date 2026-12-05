// Banco de dados local (IndexedDB). Tudo fica só no aparelho da Barbara.
const DB_NAME = 'meu-closet';
const DB_VER = 1;
let _db = null;

function open() {
  if (_db) return Promise.resolve(_db);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('items')) db.createObjectStore('items', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('looks')) db.createObjectStore('looks', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'key' });
    };
    req.onsuccess = () => { _db = req.result; resolve(_db); };
    req.onerror = () => reject(req.error);
  });
}

function tx(store, mode, fn) {
  return open().then(db => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    const r = fn(s);
    t.oncomplete = () => resolve(r && 'result' in r ? r.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

export const db = {
  all: (store) => tx(store, 'readonly', s => s.getAll()),
  put: (store, obj) => tx(store, 'readwrite', s => s.put(obj)),
  del: (store, id) => tx(store, 'readwrite', s => s.delete(id)),
  clear: (store) => tx(store, 'readwrite', s => s.clear()),
  async getKV(key, fallback = null) {
    const r = await tx('kv', 'readonly', s => s.get(key));
    return r ? r.value : fallback;
  },
  setKV: (key, value) => tx('kv', 'readwrite', s => s.put({ key, value })),
};

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ---------- Backup ----------
function blobToDataURL(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}
async function dataURLToBlob(url) {
  const r = await fetch(url);
  return r.blob();
}

export async function exportBackup() {
  const items = await db.all('items');
  const out = [];
  for (const it of items) {
    const copy = { ...it };
    if (it.image instanceof Blob) copy.image = await blobToDataURL(it.image);
    out.push(copy);
  }
  return JSON.stringify({
    app: 'meu-closet', version: 1, savedAt: new Date().toISOString(),
    items: out,
    looks: await db.all('looks'),
    profile: await db.getKV('profile'),
    plan: await db.getKV('plan', {}),
  });
}

export async function importBackup(text) {
  const data = JSON.parse(text);
  if (data.app !== 'meu-closet') throw new Error('Esse arquivo não é um backup do Meu Closet.');
  await db.clear('items');
  await db.clear('looks');
  for (const it of data.items || []) {
    const copy = { ...it };
    if (typeof it.image === 'string') copy.image = await dataURLToBlob(it.image);
    await db.put('items', copy);
  }
  for (const l of data.looks || []) await db.put('looks', l);
  if (data.profile) await db.setKV('profile', data.profile);
  await db.setKV('plan', data.plan || {});
}

export async function wipeAll() {
  await db.clear('items');
  await db.clear('looks');
  await db.clear('kv');
}
