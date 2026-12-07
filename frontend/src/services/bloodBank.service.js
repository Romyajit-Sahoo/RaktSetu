import api from './api';

export function getMyBloodBankDashboard() {
  return api.get('/bloodbanks/mine');
}

export function updateBloodBankInventory(payload) {
  return api.put('/inventory', payload);
}

export function confirmBloodBankAvailability(requestId, payload) {
  return api.post(`/bloodbanks/requests/${encodeURIComponent(requestId)}/confirm`, payload);
}
