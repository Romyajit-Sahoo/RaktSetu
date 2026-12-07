import api from './api';

export function getPendingApprovals() {
  return api.get('/admin/pending');
}

export function approvePendingEntity(id, payload) {
  return api.patch(`/admin/approve/${encodeURIComponent(id)}`, payload);
}

export function getAdminAuditLogs(params = {}) {
  const query = new URLSearchParams();
  if (params.entityId) query.set('entityId', params.entityId);
  if (params.actor) query.set('actor', params.actor);
  if (params.action) query.set('action', params.action);
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  const qs = query.toString();
  return api.get(`/admin/audit-logs${qs ? `?${qs}` : ''}`);
}
