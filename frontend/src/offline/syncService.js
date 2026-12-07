import { createBloodRequest } from '../services/request.service';
import { listPendingDrafts, updateDraftStatus } from './draftsDb';

/**
 * Attempts to sync all pending offline blood-request drafts to POST /requests.
 * Never marks a draft sent unless the server returns a valid response with trackingToken.
 */
export async function syncPendingDrafts({ onProgress } = {}) {
  const pending = await listPendingDrafts();
  if (pending.length === 0) {
    return { synced: [], failed: [] };
  }

  const synced = [];
  const failed = [];

  for (const draft of pending) {
    await updateDraftStatus(draft.localId, {
      status: 'syncing',
      attempts: (draft.attempts || 0) + 1,
    });
    if (onProgress) onProgress({ state: 'syncing', draft });

    try {
      const result = await createBloodRequest(draft.payload);
      if (result?.trackingToken) {
        const updated = await updateDraftStatus(draft.localId, {
          status: 'sent',
          trackingToken: result.trackingToken,
          requestId: result.requestId || null,
          bankResults: result.bankResults || [],
        });
        synced.push({ draft: updated, result });
        if (onProgress) onProgress({ state: 'sent', draft: updated, result });
      } else {
        throw new Error('Missing trackingToken from server');
      }
    } catch (err) {
      const reverted = await updateDraftStatus(draft.localId, {
        status: 'pending',
      });
      failed.push({ draft: reverted, error: err });
      if (onProgress) onProgress({ state: 'pending', draft: reverted, error: err });
    }
  }

  return { synced, failed };
}
