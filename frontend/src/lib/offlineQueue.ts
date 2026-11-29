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
const IDB_TIMEOUT_MS = 1500;
const MAX_LOCAL_ITEMS = 6;
const MAX_LOCAL_THUMB_CHARS = 42_000;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error("IndexedDB open timed out"));
      }
    }, IDB_TIMEOUT_MS);

    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE_NAME)) {
          req.result.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      };
      req.onsuccess = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(req.result);
        } else {
          req.result.close();
        }
      };
      req.onerror = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          reject(req.error ?? new Error("IndexedDB open failed"));
        }
      };
      req.onblocked = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          reject(new Error("IndexedDB blocked"));
        }
      };
    } catch (err) {
      window.clearTimeout(timer);
      reject(err);
    }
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
  const compact = items.slice(0, MAX_LOCAL_ITEMS).map((it) => ({
    ...it,
    data_url: it.data_url.length <= MAX_LOCAL_THUMB_CHARS ? it.data_url : "",
  }));
  try {
    window.localStorage.setItem(LS_KEY, JSON.stringify(compact));
  } catch {
    // iOS Safari 5MB / private-mode quota guard: retry with metadata-only entries
    try {
      const stripped = compact.slice(0, 4).map((it) => ({ ...it, data_url: "" }));
      window.localStorage.setItem(LS_KEY, JSON.stringify(stripped));
    } catch {
      // Storage completely unavailable (strict private mode); continue in memory
    }
  }
}

export async function listQueuedCaptures(): Promise<QueuedCapture[]> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    return await new Promise<QueuedCapture[]>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readonly");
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
  } finally {
    db?.close();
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
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    writeLocal([record, ...readLocal()]);
  } finally {
    db?.close();
  }
  return record;
}

export async function removeQueuedCapture(id: string): Promise<void> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    writeLocal(readLocal().filter((item) => item.id !== id));
  } finally {
    db?.close();
  }
}

export async function clearOfflineQueue(): Promise<void> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    writeLocal([]);
  } finally {
    db?.close();
  }
}

export function dataUrlToFile(
  dataUrl: string,
  filename: string,
  mimeType = "image/jpeg"
): File {
  const parts = dataUrl.split(",");
  if (!parts[1]) {
    return new File([new Uint8Array(0)], filename, { type: mimeType });
  }
  const bstr = atob(parts[1]);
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
