import api from './api';

/**
 * Searches hospitals by query string and optional coordinates.
 * @param {{ q?: string, lat?: number, lng?: number }} params
 */
export async function searchHospitals({ q = '', lat, lng } = {}) {
  const searchParams = new URLSearchParams();
  if (q.trim()) searchParams.set('q', q.trim());
  if (typeof lat === 'number' && typeof lng === 'number') {
    searchParams.set('lat', String(lat));
    searchParams.set('lng', String(lng));
  }
  const qs = searchParams.toString();
  return api.get(`/hospitals/search${qs ? `?${qs}` : ''}`, { skipAuthRefresh: true });
}

/**
 * Searches nearby blood banks sorted by distance with stock badge and freshness.
 * @param {{ bloodGroup?: string, component?: string, units?: number, lat: number, lng: number, radiusKm?: number }} params
 */
export async function searchBloodBanks({ bloodGroup, component, units, lat, lng, radiusKm = 25 }) {
  const searchParams = new URLSearchParams();
  if (bloodGroup && bloodGroup !== 'unknown') searchParams.set('bloodGroup', bloodGroup);
  if (component && component !== 'unknown') searchParams.set('component', component);
  if (units) searchParams.set('units', String(units));
  searchParams.set('lat', String(lat));
  searchParams.set('lng', String(lng));
  searchParams.set('radiusKm', String(radiusKm));

  return api.get(`/bloodbanks/search?${searchParams.toString()}`, { skipAuthRefresh: true });
}

/**
 * Creates a new blood request (only called after mandatory confirmation screen).
 * @param {object} payload
 */
export async function createBloodRequest(payload) {
  return api.post('/requests', payload, { skipAuthRefresh: true });
}

/**
 * Fetches patient-safe tracking status for a tracking token.
 * @param {string} trackingToken
 */
export async function getRequestByTrackingToken(trackingToken) {
  const encoded = encodeURIComponent(String(trackingToken || '').trim());
  return api.get(`/requests/${encoded}`, { skipAuthRefresh: true });
}

/**
 * Triggers an automatic donor alert wave for a patient request (CR-001).
 * @param {string} trackingToken
 */
export async function triggerDonorAlerts(trackingToken) {
  const encoded = encodeURIComponent(String(trackingToken || '').trim());
  return api.post(`/requests/${encoded}/donor-alerts`, {}, { skipAuthRefresh: true });
}

/**
 * Fetches patient-safe live donor responses and counts for a request (CR-001).
 * @param {string} trackingToken
 */
export async function getDonorResponses(trackingToken) {
  const encoded = encodeURIComponent(String(trackingToken || '').trim());
  return api.get(`/requests/${encoded}/donor-responses`, { skipAuthRefresh: true });
}
