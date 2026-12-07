import api from './api';

export function getMyDonorDashboard() {
  return api.get('/donors/me');
}

export function registerDonorProfile(payload) {
  return api.post('/donors/register', payload);
}

export function updateDonorConsent(payload) {
  return api.patch('/donors/consent', payload);
}

export function updateDonorAvailability(availability) {
  return api.patch('/donors/availability', { availability });
}

export function respondToDonorAlert(donorId, payload) {
  return api.post(`/donors/${encodeURIComponent(donorId)}/response`, payload);
}

export function saveDonorPushSubscription(subscription) {
  return api.post('/donors/push-subscription', { subscription });
}

export function getVapidPublicKey() {
  return api.get('/donors/vapid-public-key');
}

export function getCoordinatorDonorMatches(requestId) {
  return api.get(`/donors/matches/${encodeURIComponent(requestId)}`);
}
