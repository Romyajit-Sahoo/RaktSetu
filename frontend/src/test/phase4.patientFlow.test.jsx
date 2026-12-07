import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { AppRoutes } from '../App';

function renderAt(initialEntry) {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AppRoutes />
      </MemoryRouter>
    </I18nextProvider>
  );
}

describe('Phase 4 Patient Request Flow', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    vi.restoreAllMocks();
    await i18n.changeLanguage('en');
  });

  it('completes one-question flow, requires A7 confirmation & A9 consent, and shows A11 only after 201', async () => {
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
                city: 'Bhubaneswar',
                location: { type: 'Point', coordinates: [85.8256, 20.2588] },
              },
            ],
          }),
        };
      }
      if (String(url).endsWith('/requests') && init?.method === 'POST') {
        return {
          ok: true,
          status: 201,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              requestId: 'r_101',
              trackingToken: 'tok_synthetic_long_1234567890',
              status: 'awaiting_verification',
              bankResults: [
                {
                  bloodBankId: 'b_1',
                  name: 'Synthetic Blood Bank Unit 6',
                  distanceKm: 1.4,
                  phone: '0674-0000001',
                  reportedUnits: 6,
                  stockBadge: 'green',
                  lastUpdated: new Date().toISOString(),
                  directions: { lat: 20.26, lng: 85.826 },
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
        json: async () => ({ success: true, data: [] }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/request');

    // A3: Speak opens A4 and offers "Use buttons instead"
    fireEvent.click(screen.getByRole('button', { name: /Speak/i }));
    expect(
      screen.getByRole('heading', { name: /Tell us what blood you need/i })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Use buttons instead/i }));

    // A5.1: Blood group
    expect(screen.getByRole('heading', { name: /Which blood group/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /O\+/i }));

    // A5.2: Component
    expect(screen.getByRole('heading', { name: /Which blood type/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Red cells \(PRBC\)/i }));

    // A5.3: Units
    expect(screen.getByRole('heading', { name: /How many units/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    // A5.4: Hospital
    expect(screen.getByRole('heading', { name: /Which hospital/i })).toBeInTheDocument();
    const hospBtn = await screen.findByRole('button', {
      name: /Synthetic Hospital Bhubaneswar Central/i,
    });
    fireEvent.click(hospBtn);

    // A7: Mandatory Confirmation screen — POST /requests has NOT been called yet
    expect(screen.getByRole('heading', { name: /Is this correct/i })).toBeInTheDocument();
    expect(screen.getByText('O+')).toBeInTheDocument();
    expect(screen.getByText('Red cells (PRBC)')).toBeInTheDocument();
    expect(screen.getByText('2 units')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith('/requests'))).toBe(false);

    // Change units via Change button and verify it returns to A7
    const changeButtons = screen.getAllByRole('button', { name: /Change/i });
    fireEvent.click(changeButtons[2]);
    expect(screen.getByRole('heading', { name: /How many units/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '3' }));
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    expect(screen.getByRole('heading', { name: /Is this correct/i })).toBeInTheDocument();
    expect(screen.getByText('3 units')).toBeInTheDocument();

    // Tap Yes -> A8 Location
    fireEvent.click(screen.getByRole('button', { name: /Yes, this is correct/i }));
    expect(screen.getByRole('heading', { name: /Locations/i })).toBeInTheDocument();

    // Choose patient district (hospital location already prefilled from selected hospital)
    const districtSelects = screen.getAllByLabelText(/Or choose district/i);
    fireEvent.change(districtSelects[1], { target: { value: 'cuttack' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    // A9: Phone & unticked consent
    expect(screen.getByRole('heading', { name: /Your phone number/i })).toBeInTheDocument();
    const sendBtn = screen.getByRole('button', { name: /Send request/i });
    expect(sendBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Phone number/i), { target: { value: '9000000099' } });
    fireEvent.click(screen.getByRole('checkbox'));
    expect(sendBtn).not.toBeDisabled();

    fireEvent.click(sendBtn);

    // A11: Request sent appears ONLY after 201
    expect(await screen.findByRole('heading', { name: /Request sent/i })).toBeInTheDocument();
    expect(screen.getByTestId('tracking-token')).toHaveTextContent('tok_synthetic_long_1234567890');

    // Verify POST /requests body had separate patientLocation and hospitalLocation
    const postCall = fetchMock.mock.calls.find(
      ([u, opts]) => String(u).endsWith('/requests') && opts?.method === 'POST'
    );
    expect(postCall).toBeDefined();
    const sentBody = JSON.parse(postCall[1].body);
    expect(sentBody.units).toBe(3);
    expect(sentBody.hospitalLocation.coordinates).toEqual([85.8256, 20.2588]);
    expect(sentBody.patientLocation.coordinates).toEqual([85.8902, 20.4716]);

    // A12: See blood banks
    fireEvent.click(screen.getByRole('button', { name: /See blood banks/i }));
    expect(screen.getByRole('heading', { name: /Blood banks near you/i })).toBeInTheDocument();
    expect(screen.getByText(/Reported stock\. Please call to confirm/i)).toBeInTheDocument();
    expect(screen.getByText(/Synthetic Blood Bank Unit 6/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Call/i })).toHaveAttribute('href', 'tel:0674-0000001');

    // A13 / CR-001: Find donors near me (pre-tap screen without hospital-team gate box)
    fireEvent.click(screen.getByRole('button', { name: /Find donors near me/i }));
    expect(screen.getByRole('heading', { name: /Find donors/i })).toBeInTheDocument();
    expect(
      screen.getByText(/Registered consenting donors nearby will be asked/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/Your request is with the hospital team/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Find donors near me/i })).toBeInTheDocument();
  }, 15000);

  it('never shows Request sent when POST /requests fails', async () => {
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
                name: 'Synthetic Hospital',
                location: { type: 'Point', coordinates: [85.8256, 20.2588] },
              },
            ],
          }),
        };
      }
      if (String(url).endsWith('/requests') && init?.method === 'POST') {
        return {
          ok: false,
          status: 500,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: false,
            error: { code: 'INTERNAL_ERROR', message: 'DB error', details: [] },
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
    fireEvent.click(screen.getByRole('button', { name: /A\+/i }));
    fireEvent.click(screen.getByRole('button', { name: /Whole blood/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Synthetic Hospital/i }));
    fireEvent.click(screen.getByRole('button', { name: /Yes, this is correct/i }));

    const districtSelects = screen.getAllByLabelText(/Or choose district/i);
    fireEvent.change(districtSelects[1], { target: { value: 'khordha' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    fireEvent.change(screen.getByLabelText(/Phone number/i), { target: { value: '9000000099' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Send request/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Something went wrong on our server/i);
    });
    expect(screen.queryByRole('heading', { name: /Request sent/i })).not.toBeInTheDocument();
  });

  it('renders blood banks search results on /banks', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: [
          {
            bloodBankId: 'b_2',
            name: 'Synthetic Blood Bank Patrapada',
            distanceKm: 4.5,
            phone: '0674-0000002',
            reportedUnits: 2,
            stockBadge: 'yellow',
            lastUpdated: new Date().toISOString(),
            directions: { lat: 20.234, lng: 85.776 },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/banks');
    expect(await screen.findByText(/Synthetic Blood Bank Patrapada/i)).toBeInTheDocument();
    expect(screen.getByText(/4\.5 km away/i)).toBeInTheDocument();
    expect(screen.getByText(/Low or older report/i)).toBeInTheDocument();
  });

  it('renders live tracking steps and willing donor count on /track/:token', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: {
          status: 'donor_search',
          bloodGroup: 'O+',
          units: 2,
          hospitalName: 'Synthetic Hospital Bhubaneswar Central',
          steps: [
            { key: 'received', done: true },
            { key: 'banks_searched', done: true },
            { key: 'coordinator_notified', done: true },
            { key: 'arrangement', done: false },
            { key: 'completed', done: false },
          ],
          willingDonorCount: 2,
          updatedAt: '2026-12-07T10:30:00Z',
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/track/tok_synthetic_abc');

    expect(await screen.findByText(/2 potential donors said they can help/i)).toBeInTheDocument();
    expect(screen.getByText(/1\. Request received/i)).toBeInTheDocument();
    expect(screen.getByText(/4\. Arranging blood/i)).toBeInTheDocument();
  });
});
