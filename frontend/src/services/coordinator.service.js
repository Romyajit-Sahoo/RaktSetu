import api from './api';

/**
 * Lists hospital-scoped blood requests for the coordinator dashboard.
 * @param {{ status?: string, urgency?: string, page?: number, limit?: number }} params
 */
export async function listCoordinatorRequests({ status, urgency, page = 1, limit = 50 } = {}) {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (urgency) params.set('urgency', urgency);
  params.set('page', String(page));
  params.set('limit', String(limit));
  return api.get(`/requests?${params.toString()}`);
}

/**
 * Fetches full coordinator view + audit timeline for a blood request.
 * @param {string} requestId
 */
export async function getCoordinatorRequestDetail(requestId) {
  return api.get(`/requests/${encodeURIComponent(requestId)}/detail`);
}

/**
 * Verifies a request, unlocking donor alerts on the backend.
 * @param {string} requestId
 */
export async function verifyCoordinatorRequest(requestId) {
  return api.post(`/requests/${encodeURIComponent(requestId)}/verify`, {});
}

/**
 * Transitions request status via backend state machine.
 * @param {string} requestId
 * @param {{ status: string, note?: string }} payload
 */
export async function updateCoordinatorRequestStatus(requestId, { status, note }) {
  return api.patch(`/requests/${encodeURIComponent(requestId)}/status`, {
    status,
    ...(note ? { note } : {}),
  });
}

/**
 * Marks a request as reviewed or flags it as fake/spam (CR-001 parallel review).
 * @param {string} requestId
 * @param {{ reviewStatus: 'reviewed' | 'flagged', note?: string }} payload
 */
export async function reviewCoordinatorRequest(requestId, { reviewStatus, note }) {
  return api.patch(`/requests/${encodeURIComponent(requestId)}/review`, {
    reviewStatus,
    ...(note ? { note } : {}),
  });
}

/**
 * Cancels/rejects a request as coordinator.
 * @param {string} requestId
 * @param {{ note?: string }} [payload]
 */
export async function cancelCoordinatorRequest(requestId, payload = {}) {
  return api.post(`/requests/${encodeURIComponent(requestId)}/cancel`, payload);
}
