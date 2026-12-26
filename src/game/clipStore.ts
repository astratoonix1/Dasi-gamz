import { AudioCategory, detectAudioSlotFromFilename } from './audioSlots';

export interface StoredClipRecord {
  slotKey: string; // e.g. 'auto_01' or 'song'
  fileName: string;
  category: AudioCategory | 'song';
  indexInCategory: number;
  globalId: number;
  mimeType: string;
  size: number;
  blob: Blob;
  updatedAt: number;
}

export interface ClipMeta {
  slotKey: string;
  fileName: string;
  category: AudioCategory | 'song';
  indexInCategory: number;
  globalId: number;
  size: number;
  url: string;
  source: 'uploaded' | 'repo';
}

const DB_NAME = 'delivery_kalesh_audio_pack_v1';
const STORE_NAME = 'clips';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'slotKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveClipFile(file: File, forceSlotKey?: string): Promise<StoredClipRecord | null> {
  let slotKey = forceSlotKey;
  let category: AudioCategory | 'song' = 'fall';
  let indexInCategory = 1;
  let globalId = 126;

  if (slotKey === 'song') {
    category = 'song';
    indexInCategory = 0;
    globalId = 0;
  } else if (slotKey) {
    const detected = detectAudioSlotFromFilename(`${slotKey}.mp3`);
    if (detected && detected.category) {
      category = detected.category;
      indexInCategory = detected.indexInCategory ?? 1;
      globalId = detected.globalId ?? 1;
    }
  } else {
    const detected = detectAudioSlotFromFilename(file.name);
    if (!detected) return null;
    slotKey = detected.slotKey;
    category = detected.type === 'song' ? 'song' : detected.category ?? 'fall';
    indexInCategory = detected.indexInCategory ?? 0;
    globalId = detected.globalId ?? 0;
  }

  const record: StoredClipRecord = {
    slotKey,
    fileName: file.name,
    category,
    indexInCategory,
    globalId,
    mimeType: file.type || 'audio/mpeg',
    size: file.size,
    blob: file,
    updatedAt: Date.now(),
  };

  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return record;
}

export async function loadAllStoredClips(): Promise<StoredClipRecord[]> {
  try {
    const db = await openDb();
    const rows = await new Promise<StoredClipRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as StoredClipRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows;
  } catch {
    return [];
  }
}

export async function deleteStoredClip(slotKey: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(slotKey);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function clearAllStoredClips(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
