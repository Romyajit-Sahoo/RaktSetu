import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { AppRoutes } from '../App';
import FindDonorsView from '../features/patient/FindDonorsView';
import { clearAuthSession, setAuthSession } from '../utils/authStorage';

const socketListeners = new Map();
const mockSocketInstance = {
  on: vi.fn((event, cb) => {
    if (!socketListeners.has(event)) {
      socketListeners.set(event, new Set());
    }
    socketListeners.get(event).add(cb);
  }),
  off: vi.fn((event, cb) => {
    socketListeners.get(event)?.delete(cb);
  }),
  disconnect: vi.fn(),
};

vi.mock('../services/socket', () => ({
  createSocketConnection: vi.fn(() => mockSocketInstance),
}));

function emitMockSocket(event, payload) {
  act(() => {
    const handlers = socketListeners.get(event);
    if (handlers) {
      handlers.forEach((cb) => cb(payload));
    }
  });
}

function renderWithRouter(ui, initialEntries = ['/']) {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </I18nextProvider>
  );
}

describe('CR-001 Automatic Donor Alert Flow', () => {
  beforeEach(async () => {
    socketListeners.clear();
    mockSocketInstance.on.mockClear();
    mockSocketInstance.off.mockClear();
    mockSocketInstance.disconnect.mockClear();
    window.localStorage.clear();
    clearAuthSession();
    vi.restoreAllMocks();
    await i18n.changeLanguage('en');
  });

  it('triggers donor alert wave on tap, renders live willing donors with opt-in phone privacy, and handles reconnect (CR1.13)', async () => {
    const futureWaveAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    let responsesFetchCount = 0;

    const fetchMock = vi.fn(async (url, init) => {
      if (String(url).includes('/requests/tok_cr001/donor-alerts') && init?.method === 'POST') {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              wave: 1,
              alertedCount: 4,
              radiusKm: 10,
              nextWaveAvailableAt: futureWaveAt,
              expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
            },
          }),
        };
      }
      if (String(url).includes('/requests/tok_cr001/donor-responses')) {
        responsesFetchCount += 1;
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              alertedCount: 4,
              waitingCount: 4,
              unavailableCount: 0,
              willing: [],
              nextWaveAvailableAt: futureWaveAt,
            },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ success: true, data: {} }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderWithRouter(
      <FindDonorsView
        trackingToken="tok_cr001"
        requestId="req_cr001"
        fallbackBanks={[]}
        onSearchMoreBanks={vi.fn()}
        onHelp={vi.fn()}
      />
    );

    // Pre-tap: hospital-team gate box is deleted
    expect(screen.queryByText(/Your request is with the hospital team/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Find donors near me/i }));

    expect(await screen.findByRole('heading', { name: /Donors near you/i })).toBeInTheDocument();
    expect(screen.getByText(/Alert sent to 4 donors/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Alert more donors/i })).toBeDisabled();

    // Connect socket, then receive willing donor WITH phone + willing donor WITHOUT phone + unavailable
    emitMockSocket('connect');
    emitMockSocket('donor:response', {
      displayName: 'Anita D.',
      distanceKm: 2.5,
      response: 'willing',
      phone: '9000000001',
      counts: { alertedCount: 4, waitingCount: 3, unavailableCount: 0 },
    });
    emitMockSocket('donor:response', {
      displayName: 'Rahul S.',
      distanceKm: 4.1,
      response: 'willing',
      phone: null,
      counts: { alertedCount: 4, waitingCount: 2, unavailableCount: 0 },
    });
    emitMockSocket('donor:response', {
      displayName: 'Priya M.',
      distanceKm: 4.8,
      response: 'unavailable',
      counts: { alertedCount: 4, waitingCount: 1, unavailableCount: 1 },
    });

    expect(await screen.findByText(/Anita D\. · 2\.5 km/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Call \(9000000001\)/i })).toHaveAttribute(
      'href',
      'tel:9000000001'
    );
    expect(screen.getByText(/Rahul S\. · 4\.1 km/i)).toBeInTheDocument();
    expect(screen.getByText(/The hospital team will contact this donor/i)).toBeInTheDocument();
    // Non-willing donor name is NEVER exposed
    expect(screen.queryByText(/Priya M\./i)).not.toBeInTheDocument();
    expect(screen.getByText(/Waiting: 1/i)).toBeInTheDocument();
    expect(screen.getByText(/Not available: 1/i)).toBeInTheDocument();
    expect(screen.getByText(/Rahul S\. is willing to help/i)).toBeInTheDocument();

    // Socket reconnect re-fetches /donor-responses
    const beforeReconnect = responsesFetchCount;
    emitMockSocket('disconnect');
    emitMockSocket('connect');
    await waitFor(() => expect(responsesFetchCount).toBeGreaterThan(beforeReconnect));
  });

  it('shows A15 escalation fallback when alerts expire with zero willing donors (CR1.13)', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (String(url).includes('/donor-alerts')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: { wave: 1, alertedCount: 2, radiusKm: 10 },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: { alertedCount: 2, waitingCount: 2, unavailableCount: 0, willing: [] },
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderWithRouter(
      <FindDonorsView
        trackingToken="tok_exp"
        requestId="req_exp"
        fallbackBanks={[
          { bloodBankId: 'b_c', name: 'SCB Medical College Blood Bank', phone: '0671-0000003' },
        ]}
        onSearchMoreBanks={vi.fn()}
        onHelp={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Find donors near me/i }));
    expect(await screen.findByText(/Alert sent to 2 donors/i)).toBeInTheDocument();

    emitMockSocket('alerts:expired', { requestRef: 'req_exp' });

    expect(await screen.findByText(/We need more help/i)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Call State Blood Helpline \(104\)/i })
    ).toHaveAttribute('href', 'tel:104');
    expect(screen.getByText(/SCB Medical College Blood Bank/i)).toBeInTheDocument();
  });

  it('renders unreviewed badge, unticked share-phone checkbox, and expiry/flag updates on DonorDashboard (CR1.14)', async () => {
    setAuthSession({ accessToken: 'synthetic-donor-jwt', role: 'donor' });

    const fetchMock = vi.fn(async (url, init) => {
      if (String(url).includes('/donors/d_01/response') && init?.method === 'POST') {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: { status: 'willing', respondedAt: '2026-12-08T00:10:00Z' },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: {
            registered: true,
            profile: {
              donorId: 'd_01',
              bloodGroup: 'O+',
              availability: true,
              consents: { contact: true, location: true, notifications: true },
            },
            alerts: [
              {
                matchId: 'm_1',
                requestRef: 'req_alert_1',
                bloodGroup: 'O+',
                component: 'prbc',
                area: 'AIIMS Bhubaneswar',
                unreviewed: true,
                matchStatus: 'notified',
              },
              {
                matchId: 'm_2',
                requestRef: 'req_alert_2',
                bloodGroup: 'O+',
                component: 'whole_blood',
                area: 'Patia',
                unreviewed: true,
                matchStatus: 'notified',
              },
            ],
          },
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderWithRouter(<AppRoutes />, ['/donor']);

    expect(await screen.findByText(/AIIMS Bhubaneswar/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Not yet reviewed by hospital/i).length).toBeGreaterThanOrEqual(1);

    const shareCheckboxes = screen.getAllByLabelText(
      /Share my phone number with the patient's family/i
    );
    expect(shareCheckboxes[0]).not.toBeChecked();
    fireEvent.click(shareCheckboxes[0]);
    expect(shareCheckboxes[0]).toBeChecked();

    fireEvent.click(screen.getAllByRole('button', { name: /I'm willing/i })[0]);

    await waitFor(() => {
      const postCall = fetchMock.mock.calls.find(
        ([u, opts]) => String(u).includes('/donors/d_01/response') && opts?.method === 'POST'
      );
      expect(postCall).toBeDefined();
      expect(JSON.parse(postCall[1].body)).toEqual({
        requestRef: 'req_alert_1',
        response: 'willing',
        sharePhoneWithPatient: true,
      });
    });

    expect(
      await screen.findByText(/patient's family or the hospital team may contact you/i)
    ).toBeInTheDocument();

    emitMockSocket('request:flagged', { requestRef: 'req_alert_2' });
    expect(await screen.findByText(/Request cancelled/i)).toBeInTheDocument();
  });

  it('shows Coordinator parallel review controls, live Donor Alert Panel, and MockDevPanel when mockMode=true (CR1.12, CR1.15)', async () => {
    setAuthSession({ accessToken: 'synthetic-coord-jwt', role: 'coordinator' });

    const fetchMock = vi.fn(async (url, init) => {
      if (String(url).endsWith('/health')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              status: 'ok',
              db: 'connected',
              aiMockMode: true,
              mockMode: true,
              mockScenario: 'no_stock',
            },
          }),
        };
      }
      if (String(url).includes('/requests/req_99/review') && init?.method === 'PATCH') {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: { reviewStatus: 'flagged', status: 'cancelled' },
          }),
        };
      }
      if (String(url).includes('/dev/mock/simulate-donor-response') && init?.method === 'POST') {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({ success: true, data: { status: 'willing' } }),
        };
      }
      if (String(url).includes('/donors/matches/req_99')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: [
              {
                donorId: 'd_01',
                bloodGroup: 'O+',
                distanceKm: 2.1,
                status: 'willing',
                phone: '9000000001',
              },
              {
                donorId: 'd_02',
                bloodGroup: 'O+',
                distanceKm: 3.5,
                status: 'notified',
                phone: '9000000002',
              },
              {
                donorId: 'd_03',
                bloodGroup: 'O-',
                distanceKm: 4.0,
                status: 'unavailable',
                phone: '9000000003',
              },
            ],
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: {
            requestId: 'req_99',
            bloodGroup: 'O+',
            component: 'prbc',
            units: 2,
            urgency: 'critical',
            hospitalName: 'AIIMS Bhubaneswar',
            status: 'donor_responded',
            reviewStatus: 'unreviewed',
            bankResults: [],
            timeline: [],
          },
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderWithRouter(<AppRoutes />, ['/coordinator/requests/req_99']);

    expect(await screen.findByText(/Not yet reviewed/i)).toBeInTheDocument();
    expect(screen.getByTestId('coord-panel-sent')).toHaveTextContent('3');
    expect(screen.getByTestId('coord-panel-willing')).toHaveTextContent('1');
    expect(screen.getByTestId('coord-panel-waiting')).toHaveTextContent('1');
    expect(screen.getByTestId('coord-panel-unavailable')).toHaveTextContent('1');

    // Dev panel rendered because mockMode=true
    expect(await screen.findByText(/Demo mock controls/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Simulate willing/i }));
    expect(await screen.findByText(/Mock donor reply triggered\./i)).toBeInTheDocument();

    // Flag as fake -> confirm -> PATCH /requests/req_99/review
    fireEvent.click(screen.getByRole('button', { name: /Flag as fake/i }));
    fireEvent.click(screen.getByRole('button', { name: /Yes/i }));

    await waitFor(() => {
      const flagCall = fetchMock.mock.calls.find(
        ([u, opts]) => String(u).includes('/requests/req_99/review') && opts?.method === 'PATCH'
      );
      expect(flagCall).toBeDefined();
      expect(JSON.parse(flagCall[1].body)).toMatchObject({ reviewStatus: 'flagged' });
    });
  });
});
