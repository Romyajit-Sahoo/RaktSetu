import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { AppRoutes } from '../App';
import { clearMemoryDraftsForTests, listPendingDrafts } from '../offline/draftsDb';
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

function renderAt(initialEntry) {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AppRoutes />
      </MemoryRouter>
    </I18nextProvider>
  );
}

describe('Phase 8 Resilience, Offline Drafts & Escalation UI', () => {
  beforeEach(async () => {
    socketListeners.clear();
    window.localStorage.clear();
    clearAuthSession();
    await clearMemoryDraftsForTests();
    vi.restoreAllMocks();
    await i18n.changeLanguage('en');
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
  });

  it('saves offline draft with "Not sent yet" badge (S1) and auto-syncs to Request sent (S3) on reconnect', async () => {
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: false,
    });

    let postAllowed = false;
    const fetchMock = vi.fn(async (url, init) => {
      if (String(url).includes('/hospitals/search')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: [
              {
                hospitalId: 'h_1',
                name: 'Synthetic Hospital Bhubaneswar Central',
                location: { type: 'Point', coordinates: [85.8256, 20.2588] },
              },
            ],
          }),
        };
      }
      if (String(url).endsWith('/requests') && init?.method === 'POST') {
        if (!postAllowed) {
          throw new TypeError('Failed to fetch');
        }
        return {
          ok: true,
          status: 201,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              requestId: 'r_sync_1',
              trackingToken: 'tok_synced_after_reconnect_1234',
              status: 'awaiting_verification',
              bankResults: [],
            },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ success: true, data: [] }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/request');
    fireEvent.click(screen.getByRole('button', { name: /Choose with buttons/i }));
    fireEvent.click(screen.getByRole('button', { name: /🩸 O\+$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Red cells \(PRBC\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Synthetic Hospital/i }));
    fireEvent.click(screen.getByRole('button', { name: /Yes, this is correct/i }));

    const districtSelects = screen.getAllByLabelText(/Or choose district/i);
    fireEvent.change(districtSelects[1], { target: { value: 'khordha' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    fireEvent.change(screen.getByLabelText(/Phone number/i), { target: { value: '9000000099' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Send request/i }));

    // S1: Shows Not sent yet badge, NEVER shows Request sent
    expect(await screen.findByText(/🟠\s*Not sent yet/i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Request sent/i })).not.toBeInTheDocument();
    expect((await listPendingDrafts()).length).toBe(1);

    // Network returns -> online event triggers auto-sync (S3)
    postAllowed = true;
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });

    expect(await screen.findByRole('heading', { name: /Request sent/i })).toBeInTheDocument();
    expect(screen.getByTestId('tracking-token')).toHaveTextContent(
      'tok_synced_after_reconnect_1234'
    );
    expect((await listPendingDrafts()).length).toBe(0);
  }, 15000);

  it('renders A15 escalation panel with helpline and fallback banks on TrackPage when escalated', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: {
          status: 'escalated',
          bloodGroup: 'O-',
          units: 2,
          hospitalName: 'Synthetic Hospital Bhubaneswar Central',
          steps: [
            { key: 'received', done: true },
            { key: 'banks_searched', done: true },
            { key: 'coordinator_notified', done: true },
            { key: 'arrangement', done: false },
            { key: 'completed', done: false },
          ],
          willingDonorCount: 0,
          helpline: '104',
          nearbyBanks: [
            {
              bloodBankId: 'b_9',
              name: 'Synthetic Blood Bank Cuttack',
              distanceKm: 21.4,
              phone: '0671-0000004',
            },
          ],
          updatedAt: '2026-12-07T12:00:00Z',
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/track/tok_escalated_123');

    expect(await screen.findByText(/We need more help/i)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Call State Blood Helpline \(104\)/i })
    ).toHaveAttribute('href', 'tel:104');
    expect(screen.getByText(/Synthetic Blood Bank Cuttack/i)).toBeInTheDocument();
  });

  it('shows live escalation alert and Escalate badge on CoordinatorDashboard when escalation:triggered arrives', async () => {
    setAuthSession({ accessToken: 'synthetic-coord-jwt', role: 'coordinator' });

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: [
          {
            requestId: 'req_esc_1',
            bloodGroup: 'A-',
            component: 'prbc',
            units: 1,
            urgency: 'critical',
            status: 'awaiting_verification',
            createdAt: '2026-12-07T09:00:00Z',
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/coordinator');
    expect(await screen.findByText(/A- · Red cells \(PRBC\)/i)).toBeInTheDocument();

    emitMockSocket('escalation:triggered', {
      requestId: 'req_esc_1',
      reason: 'verification_timeout',
    });

    expect(await screen.findByText(/Escalation triggered/i)).toBeInTheDocument();
    expect(screen.getByText(/⚠️\s*Escalate$/i)).toBeInTheDocument();
  });
});
