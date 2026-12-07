import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import en from '../i18n/en.json';
import hi from '../i18n/hi.json';
import or from '../i18n/or.json';
import { AppRoutes } from '../App';
import { clearAuthSession, getAuthSession, setAuthSession } from '../utils/authStorage';

function flattenKeys(obj, prefix = '') {
  return Object.entries(obj).flatMap(([key, val]) => {
    const full = prefix ? `${prefix}.${key}` : key;
    return val && typeof val === 'object' && !Array.isArray(val) ? flattenKeys(val, full) : [full];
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

describe('Phase 3 Auth and Role Guards', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    clearAuthSession();
    vi.restoreAllMocks();
    await i18n.changeLanguage('en');
  });

  it('logs in a coordinator and redirects to /coordinator', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: {
          accessToken: 'synthetic-access-coord',
          refreshToken: 'synthetic-refresh-coord',
          role: 'coordinator',
          user: { id: 'u_coord_1', role: 'coordinator', hospitalId: 'h_1', bloodBankId: null },
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/login');

    fireEvent.change(screen.getByLabelText(/Phone number/i), { target: { value: '9000000010' } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'SyntheticPass#1' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign in/i }));

    expect(
      await screen.findByRole('heading', { name: /Hospital coordinator dashboard/i })
    ).toBeInTheDocument();

    const stored = getAuthSession();
    expect(stored?.accessToken).toBe('synthetic-access-coord');
    expect(stored?.refreshToken).toBe('synthetic-refresh-coord');
    expect(stored?.role).toBe('coordinator');
    expect(stored?.user?.hospitalId).toBe('h_1');
  });

  it('displays pending approval error on 403 login response', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Pending approval', details: [] },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/login');

    fireEvent.change(screen.getByLabelText(/Phone number/i), { target: { value: '9000000011' } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'SyntheticPass#1' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign in/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/pending approval/i);
  });

  it('registers a staff user and shows pending approval notice', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: { userId: 'u_staff_99', role: 'bloodbank', status: 'pending' },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/login');

    fireEvent.click(screen.getByRole('tab', { name: /Register/i }));
    fireEvent.change(screen.getByLabelText(/Full name/i), {
      target: { value: 'Synthetic Staff' },
    });
    fireEvent.change(screen.getByLabelText(/Account type/i), { target: { value: 'bloodbank' } });
    fireEvent.change(screen.getByLabelText(/Phone number/i), { target: { value: '9000000012' } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'SyntheticPass#1' } });
    fireEvent.click(screen.getByRole('button', { name: /Create account/i }));

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent(/admin must approve/i);
  });

  it('blocks unauthenticated guests from protected routes', () => {
    renderAt('/admin');
    expect(screen.getByRole('heading', { name: /Donor and staff login/i })).toBeInTheDocument();
  });

  it('redirects a wrong role away from another role dashboard to their own dashboard', async () => {
    setAuthSession({ accessToken: 'synthetic-donor-token', role: 'donor' });
    renderAt('/coordinator');
    expect(await screen.findByRole('heading', { name: /Donor dashboard/i })).toBeInTheDocument();
  });

  it('signs out from dashboard and returns to /login', async () => {
    setAuthSession({ accessToken: 'synthetic-admin-token', role: 'admin' });
    renderAt('/admin');

    expect(await screen.findByRole('heading', { name: /Admin dashboard/i })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /Sign out/i })[0]);

    await waitFor(() => {
      expect(getAuthSession()).toBeNull();
    });
    expect(screen.getByRole('heading', { name: /Donor and staff login/i })).toBeInTheDocument();
  });

  it('maintains identical i18n keys across en, hi, and or', () => {
    const enKeys = flattenKeys(en).sort();
    const hiKeys = flattenKeys(hi).sort();
    const orKeys = flattenKeys(or).sort();

    expect(hiKeys).toEqual(enKeys);
    expect(orKeys).toEqual(enKeys);
  });
});
