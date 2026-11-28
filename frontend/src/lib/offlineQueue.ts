import type { TradeType } from "./types";

export interface QueuedCapture {
  id: string;
  created_at: string;
  filename: string;
  mime_type: string;
  data_url: string;
  trades: TradeType[];
  captured_slots: string[];
  available_slots: string[];
  field_note: string;
  visual_tag?: string;
  assigned_slot: string;
  photo_action: string;
}

const DB_NAME = "fieldproof-offline-db";
const STORE_NAME = "captures";
const LS_KEY = "fieldproof_offline_queue_v1";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
}

function readLocal(): QueuedCapture[] {
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as QueuedCapture[]) : [];
  } catch {
    return [];
  }
}

function writeLocal(items: QueuedCapture[]): void {
  try {
    window.localStorage.setItem(LS_KEY, JSON.stringify(items));
  } catch {
    // Storage quota exceeded; ignore silently in fallback mode
  }
}

export async function listQueuedCaptures(): Promise<QueuedCapture[]> {
  try {
    const db = await openDb();
    return await new Promise<QueuedCapture[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () =>
        resolve(
          ((req.result as QueuedCapture[]) ?? []).sort((a, b) =>
            b.created_at.localeCompare(a.created_at)
          )
        );
      req.onerror = () => reject(req.error);
    });
  } catch {
    return readLocal();
  }
}

export async function enqueueCapture(
  item: Omit<QueuedCapture, "id" | "created_at">
): Promise<QueuedCapture> {
  const record: QueuedCapture = {
    ...item,
    id: `cap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    created_at: new Date().toISOString(),
  };
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    writeLocal([record, ...readLocal()].slice(0, 25));
  }
  return record;
}

export async function removeQueuedCapture(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    writeLocal(readLocal().filter((item) => item.id !== id));
  }
}

export async function clearOfflineQueue(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    writeLocal([]);
  }
}

export function dataUrlToFile(
  dataUrl: string,
  filename: string,
  mimeType = "image/jpeg"
): File {
  const parts = dataUrl.split(",");
  const bstr = atob(parts[1] ?? "");
  const bytes = new Uint8Array(bstr.length);
  for (let i = 0; i < bstr.length; i++) {
    bytes[i] = bstr.charCodeAt(i);
  }
  return new File([bytes], filename, { type: mimeType });
}

export async function flushOfflineQueue(
  syncFn: (item: QueuedCapture) => Promise<boolean>
): Promise<{ synced: number; remaining: number }> {
  const items = await listQueuedCaptures();
  let synced = 0;
  for (const item of items) {
    try {
      const ok = await syncFn(item);
      if (ok) {
        await removeQueuedCapture(item.id);
        synced++;
      }
    } catch {
      // Keep item queued for next sync attempt
    }
  }
  const left = await listQueuedCaptures();
  return { synced, remaining: left.length };
}
