import api from './api';

/**
 * Triggers a simulated mock donor reply in MOCK_MODE=true (CR1.12).
 * @param {{ requestId: string, donorId?: string, response: 'willing' | 'unavailable', sharePhone?: boolean }} payload
 */
export async function simulateMockDonorResponse(payload) {
  return api.post('/dev/mock/simulate-donor-response', payload, { skipAuthRefresh: true });
}

/**
 * Resets synthetic mock data for the selected scenario in MOCK_MODE=true (CR1.12).
 * @param {{ scenario?: 'no_stock' | 'stock_available' }} [payload]
 */
export async function resetMockData(payload = {}) {
  return api.post('/dev/mock/reset', payload, { skipAuthRefresh: true });
}
