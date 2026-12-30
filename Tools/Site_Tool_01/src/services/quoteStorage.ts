import type { QuoteAuditRecord, SyncState } from '../types/sync';

const DB_NAME = 'gaops_site_tool_01_db';
const DB_VERSION = 1;
const STORE_QUOTES = 'quotes';

const memoryFallback = new Map<string, QuoteAuditRecord>();

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof globalThis.indexedDB === 'undefined') {
      resolve(null);
      return;
    }

    const request = globalThis.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_QUOTES)) {
        const store = db.createObjectStore(STORE_QUOTES, { keyPath: 'quoteId' });
        store.createIndex('vendorId', 'vendorId', { unique: false });
        store.createIndex('syncState', 'syncState', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

export async function saveQuoteRecord(record: QuoteAuditRecord): Promise<void> {
  memoryFallback.set(record.quoteId, record);
  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_QUOTES, 'readwrite');
    tx.objectStore(STORE_QUOTES).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listQuoteRecords(vendorId?: string): Promise<QuoteAuditRecord[]> {
  const db = await openDb();
  let items: QuoteAuditRecord[];

  if (!db) {
    items = Array.from(memoryFallback.values());
  } else {
    items = await new Promise<QuoteAuditRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_QUOTES, 'readonly');
      const req = tx.objectStore(STORE_QUOTES).getAll();
      req.onsuccess = () => resolve((req.result as QuoteAuditRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
  }

  const filtered = vendorId ? items.filter((item) => item.vendorId === vendorId) : items;
  return filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function listPendingSyncRecords(): Promise<QuoteAuditRecord[]> {
  const all = await listQuoteRecords();
  return all.filter((item) => item.syncState === 'PENDING_ONLINE' || item.syncState === 'CONFLICT');
}

export async function markQuoteSyncState(
  quoteId: string,
  syncState: SyncState,
  extra?: { syncedAt?: string; serverReceiptId?: string }
): Promise<void> {
  const all = await listQuoteRecords();
  const current = all.find((item) => item.quoteId === quoteId);
  if (!current) return;

  const updated: QuoteAuditRecord = {
    ...current,
    syncState,
    syncedAt: extra?.syncedAt ?? current.syncedAt,
    serverReceiptId: extra?.serverReceiptId ?? current.serverReceiptId,
  };

  await saveQuoteRecord(updated);
}
