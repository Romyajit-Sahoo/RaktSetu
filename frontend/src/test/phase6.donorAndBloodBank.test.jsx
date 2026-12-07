import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { AppRoutes } from '../App';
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

describe('Phase 6 Donor & Blood Bank Dashboards', () => {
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

  it('renders B1 donor wizard with unticked consents and registers donor profile', async () => {
    setAuthSession({ accessToken: 'synthetic-donor-jwt', role: 'donor' });

    let registered = false;
    const fetchMock = vi.fn(async (url, init) => {
      if (String(url).includes('/donors/register') && init?.method === 'POST') {
        registered = true;
        return {
          ok: true,
          status: 201,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              donorId: 'd_new_1',
              bloodGroup: 'O+',
              availability: true,
              consents: { contact: true, location: true, notifications: true },
            },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: registered
            ? {
                registered: true,
                profile: {
                  donorId: 'd_new_1',
                  bloodGroup: 'O+',
                  availability: true,
                  consents: { contact: true, location: true, notifications: true },
                },
                alerts: [],
              }
            : { registered: false, profile: null, alerts: [] },
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/donor');

    expect(await screen.findByText(/Your blood group/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /O\+/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    expect(await screen.findByText(/Where do you live/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Or choose district/i), {
      target: { value: 'khordha' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    expect(await screen.findByText(/Your choices \(consent\)/i)).toBeInTheDocument();
    const checkboxes = screen.getAllByRole('checkbox');
    // 3 consent checkboxes + 1 neverDonated checkbox -> all unticked by default
    checkboxes.forEach((cb) => expect(cb).not.toBeChecked());

    fireEvent.click(checkboxes[0]);
    fireEvent.click(checkboxes[1]);
    fireEvent.click(checkboxes[2]);
    fireEvent.click(checkboxes[3]);
    fireEvent.click(screen.getByRole('button', { name: /Finish donor setup/i }));

    expect(await screen.findByText(/I can help/i)).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([u, opts]) => String(u).includes('/donors/register') && opts?.method === 'POST'
      )
    ).toBe(true);
  });

  it('shows live donor:alert on DonorDashboard, handles willing reply and consent withdrawal', async () => {
    setAuthSession({ accessToken: 'synthetic-donor-jwt', role: 'donor' });

    const fetchMock = vi.fn(async (url, init) => {
      if (String(url).includes('/donors/d_1/response') && init?.method === 'POST') {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: { status: 'willing', respondedAt: '2026-12-07T11:00:00Z' },
          }),
        };
      }
      if (String(url).includes('/donors/consent') && init?.method === 'PATCH') {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: { consents: { contact: false, location: true, notifications: true } },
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
              donorId: 'd_1',
              bloodGroup: 'O-',
              availability: true,
              consents: { contact: true, location: true, notifications: true },
            },
            alerts: [],
          },
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/donor');

    expect(
      await screen.findByText(/No active blood requests near you right now/i)
    ).toBeInTheDocument();

    emitMockSocket('donor:alert', {
      requestRef: '675400000000000000000099',
      bloodGroup: 'O-',
      component: 'prbc',
      area: 'Synthetic Hospital Bhubaneswar Central',
    });

    expect(await screen.findByText(/Synthetic Hospital Bhubaneswar Central/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /I'm willing/i }));
    expect(
      await screen.findByText(/patient's family or the hospital team may contact you/i)
    ).toBeInTheDocument();

    const consentCheckbox = screen.getByLabelText(/You may contact me about blood needs/i);
    fireEvent.click(consentCheckbox);

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([u, opts]) => String(u).includes('/donors/consent') && opts?.method === 'PATCH'
        )
      ).toBe(true);
    });
  });

  it('displays Potential donors with tap-to-call and disclaimer on Coordinator RequestDetailView', async () => {
    setAuthSession({ accessToken: 'synthetic-coord-jwt', role: 'coordinator' });

    const fetchMock = vi.fn(async (url) => {
      if (String(url).includes('/donors/matches/req_77')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: [
              {
                donorId: 'd_44',
                bloodGroup: 'O-',
                distanceKm: 2.5,
                generalArea: 'Khandagiri',
                status: 'willing',
                phone: '9000000002',
                isPotentialDonorOnly: true,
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
            requestId: 'req_77',
            bloodGroup: 'O-',
            component: 'prbc',
            units: 1,
            urgency: 'critical',
            hospitalName: 'Synthetic Hospital Bhubaneswar Central',
            status: 'donor_responded',
            bankResults: [],
            timeline: [],
          },
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/coordinator/requests/req_77');

    expect(
      await screen.findByText(/Potential donor\. Eligibility to be checked by professionals/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /9000000002/i })).toHaveAttribute(
      'href',
      'tel:9000000002'
    );
  });

  it('updates BloodBankDashboard inventory and confirms availability for incoming request', async () => {
    setAuthSession({ accessToken: 'synthetic-bank-jwt', role: 'bloodbank' });

    const fetchMock = vi.fn(async (url, init) => {
      if (String(url).includes('/inventory') && init?.method === 'PUT') {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              bloodBankId: 'b_1',
              bloodGroup: 'O+',
              component: 'prbc',
              unitsAvailable: 9,
              lastUpdated: '2026-12-07T11:15:00Z',
            },
          }),
        };
      }
      if (String(url).includes('/bloodbanks/requests/req_88/confirm') && init?.method === 'POST') {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({ success: true, data: { available: true } }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: {
            bloodBank: {
              bloodBankId: 'b_1',
              name: 'Synthetic Blood Bank Unit 6',
              address: 'Unit 6, Bhubaneswar',
            },
            inventory: [
              {
                bloodGroup: 'O+',
                component: 'prbc',
                unitsAvailable: 6,
                lastUpdated: '2026-12-07T10:00:00Z',
              },
            ],
            incomingRequests: [
              {
                requestId: 'req_88',
                bloodGroup: 'O+',
                component: 'prbc',
                units: 2,
                hospitalName: 'Synthetic Hospital Bhubaneswar Central',
                status: 'awaiting_verification',
              },
            ],
          },
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/bloodbank');

    expect(await screen.findByText(/Synthetic Blood Bank Unit 6/i)).toBeInTheDocument();

    const input = screen.getByLabelText(/O\+ Red cells \(PRBC\)/i);
    fireEvent.change(input, { target: { value: '9' } });
    const row = input.closest('td');
    fireEvent.click(row.querySelector('button'));

    expect(await screen.findByText(/Stock updated\./i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Confirm available/i }));
    expect(
      await screen.findByText(/Availability confirmed for the hospital coordinator/i)
    ).toBeInTheDocument();
  });
});
