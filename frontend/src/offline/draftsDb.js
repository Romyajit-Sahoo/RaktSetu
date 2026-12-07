import Dexie from 'dexie';

const hasIndexedDb = typeof indexedDB !== 'undefined';

let dexieDb = null;
const memoryDrafts = new Map();
let memorySeq = 0;

function getDexieDb() {
  if (!hasIndexedDb) return null;
  if (!dexieDb) {
    dexieDb = new Dexie('raktasetu_offline');
    dexieDb.version(1).stores({
      drafts: '++id, localId, status, createdAt, trackingToken',
    });
  }
  return dexieDb;
}

export async function saveOfflineDraft(payload) {
  const localId = `draft_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const record = {
    localId,
    payload,
    status: 'pending',
    attempts: 0,
    createdAt: new Date().toISOString(),
    trackingToken: null,
  };

  const db = getDexieDb();
  if (db) {
    const id = await db.drafts.add(record);
    return { ...record, id };
  }

  memorySeq += 1;
  const memRecord = { ...record, id: memorySeq };
  memoryDrafts.set(localId, memRecord);
  return memRecord;
}

export async function listPendingDrafts() {
  const db = getDexieDb();
  if (db) {
    return db.drafts.where('status').anyOf(['pending', 'syncing']).toArray();
  }
  return [...memoryDrafts.values()].filter((d) => d.status === 'pending' || d.status === 'syncing');
}

export async function listAllDrafts() {
  const db = getDexieDb();
  if (db) {
    return db.drafts.toArray();
  }
  return [...memoryDrafts.values()];
}

export async function updateDraftStatus(localId, patch) {
  const db = getDexieDb();
  if (db) {
    const existing = await db.drafts.where('localId').equals(localId).first();
    if (!existing) return null;
    await db.drafts.update(existing.id, patch);
    return { ...existing, ...patch };
  }

  const existing = memoryDrafts.get(localId);
  if (!existing) return null;
  const updated = { ...existing, ...patch };
  memoryDrafts.set(localId, updated);
  return updated;
}

export async function clearMemoryDraftsForTests() {
  memoryDrafts.clear();
  memorySeq = 0;
  if (dexieDb) {
    await dexieDb.drafts.clear();
  }
}
