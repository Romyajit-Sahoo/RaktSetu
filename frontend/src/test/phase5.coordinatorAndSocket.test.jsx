import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { AppRoutes } from '../App';
import { useSocket } from '../hooks/useSocket';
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

function SocketProbe({ token, onReconnect }) {
  const { connectionState } = useSocket({ token, onReconnect });
  return <span data-testid="conn-state">{connectionState}</span>;
}

describe('Phase 5 Real-time and Coordinator Dashboard', () => {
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

  it('tracks socket reconnect state and triggers onReconnect only after a disconnect', () => {
    const onReconnect = vi.fn();
    render(<SocketProbe token="synthetic-jwt" onReconnect={onReconnect} />);

    expect(screen.getByTestId('conn-state')).toHaveTextContent('connecting');

    emitMockSocket('connect');
    expect(screen.getByTestId('conn-state')).toHaveTextContent('connected');
    expect(onReconnect).not.toHaveBeenCalled();

    emitMockSocket('disconnect');
    expect(screen.getByTestId('conn-state')).toHaveTextContent('reconnecting');

    emitMockSocket('connect');
    expect(screen.getByTestId('conn-state')).toHaveTextContent('connected');
    expect(onReconnect).toHaveBeenCalledTimes(1);
  });

  it('updates coordinator live list on request:created and marks a request reviewed', async () => {
    setAuthSession({ accessToken: 'synthetic-coord-jwt', role: 'coordinator' });

    const fetchMock = vi.fn(async (url, init) => {
      if (String(url).includes('/requests/req_2/review') && init?.method === 'PATCH') {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: { reviewStatus: 'reviewed', status: 'bank_search' },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: [
            {
              requestId: 'req_1',
              bloodGroup: 'A+',
              component: 'whole_blood',
              units: 1,
              urgency: 'planned',
              hospitalName: 'Synthetic Hospital Central',
              status: 'bank_search',
              reviewStatus: 'reviewed',
              createdAt: '2026-12-07T09:00:00Z',
            },
          ],
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/coordinator');

    expect(await screen.findByText(/A\+ · Whole blood/i)).toBeInTheDocument();

    emitMockSocket('request:created', {
      requestId: 'req_2',
      bloodGroup: 'O+',
      component: 'prbc',
      units: 2,
      urgency: 'critical',
      hospitalName: 'Synthetic Hospital Central',
      status: 'bank_search',
      reviewStatus: 'unreviewed',
    });

    expect(await screen.findByText(/O\+ · Red cells \(PRBC\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Not yet reviewed/i)).toBeInTheDocument();

    const listItems = screen.getAllByRole('listitem');
    expect(listItems[0]).toHaveTextContent(/Critical/i);

    fireEvent.click(screen.getByRole('button', { name: /Mark reviewed/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Yes/i }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([u, opts]) => String(u).includes('/requests/req_2/review') && opts?.method === 'PATCH'
        )
      ).toBe(true);
    });
  });

  it('renders coordinator request detail with timeline and saves status update', async () => {
    setAuthSession({ accessToken: 'synthetic-coord-jwt', role: 'coordinator' });

    let currentStatus = 'verified';
    const fetchMock = vi.fn(async (url, init) => {
      if (String(url).includes('/requests/req_55/status') && init?.method === 'PATCH') {
        currentStatus = 'hospital_coordination';
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({ success: true, data: { status: currentStatus } }),
        };
      }
      if (String(url).includes('/requests/req_55/detail')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              requestId: 'req_55',
              bloodGroup: 'B+',
              component: 'platelets',
              units: 2,
              urgency: 'urgent',
              hospitalName: 'Synthetic Hospital Patia',
              contactPhone: '9000000088',
              createdVia: 'form',
              status: currentStatus,
              bankResults: [
                {
                  bloodBankId: 'b_3',
                  name: 'Synthetic Blood Bank Patia',
                  phone: '0674-0000003',
                  reportedUnits: 3,
                  stockBadge: 'green',
                  lastUpdated: '2026-12-07T10:00:00Z',
                },
              ],
              timeline: [
                {
                  action: 'request.created',
                  role: 'guest',
                  after: { status: 'awaiting_verification' },
                  timestamp: '2026-12-07T09:50:00Z',
                },
              ],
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

    renderAt('/coordinator/requests/req_55');

    expect(await screen.findByText(/Synthetic Hospital Patia/i)).toBeInTheDocument();
    expect(screen.getByText(/request\.created/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Call$/i })).toHaveAttribute('href', 'tel:9000000088');

    fireEvent.change(screen.getByLabelText(/Current status/i), {
      target: { value: 'hospital_coordination' },
    });
    fireEvent.change(screen.getByLabelText(/Note/i), {
      target: { value: 'Called synthetic bank' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save status/i }));

    expect(await screen.findByText(/Status updated\./i)).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([u, opts]) => String(u).includes('/requests/req_55/status') && opts?.method === 'PATCH'
      )
    ).toBe(true);
  });

  it('updates TrackPage live when status:changed arrives and shows refreshing on disconnect', async () => {
    let callCount = 0;
    const fetchMock = vi.fn(async () => {
      callCount += 1;
      const verified = callCount >= 2;
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: {
            status: verified ? 'donor_search' : 'awaiting_verification',
            bloodGroup: 'O+',
            units: 2,
            hospitalName: 'Synthetic Hospital Bhubaneswar Central',
            steps: [
              { key: 'received', done: true },
              { key: 'banks_searched', done: true },
              { key: 'coordinator_notified', done: verified },
              { key: 'arrangement', done: false },
              { key: 'completed', done: false },
            ],
            willingDonorCount: verified ? 1 : 0,
            updatedAt: '2026-12-07T10:30:00Z',
          },
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/track/tok_live_123');

    expect(await screen.findByText(/0 potential donors/i)).toBeInTheDocument();

    emitMockSocket('disconnect');
    expect(screen.getByText(/Refreshing live status/i)).toBeInTheDocument();

    emitMockSocket('connect');
    emitMockSocket('status:changed', { status: 'donor_search' });

    expect(await screen.findByText(/1 potential donors/i)).toBeInTheDocument();
  });
});
