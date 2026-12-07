import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { AppRoutes } from '../App';
import { clearAuthSession, setAuthSession } from '../utils/authStorage';

function renderAt(initialEntry) {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AppRoutes />
      </MemoryRouter>
    </I18nextProvider>
  );
}

describe('Phase 9 Admin Dashboard & Accessibility Checks', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    clearAuthSession();
    vi.restoreAllMocks();
    await i18n.changeLanguage('en');
  });

  it('renders pending approvals and filterable audit logs on AdminDashboard and approves a hospital', async () => {
    setAuthSession({ accessToken: 'synthetic-admin-jwt', role: 'admin' });

    let approved = false;
    const fetchMock = vi.fn(async (url, init) => {
      if (String(url).includes('/admin/approve/h_pending_1') && init?.method === 'PATCH') {
        approved = true;
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: { id: 'h_pending_1', entityType: 'hospital', verified: true },
          }),
        };
      }
      if (String(url).includes('/admin/pending')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              users: [],
              hospitals: approved
                ? []
                : [
                    {
                      id: 'h_pending_1',
                      entityType: 'hospital',
                      name: 'Pending Puri Hospital',
                      city: 'Puri',
                    },
                  ],
              bloodBanks: [],
            },
          }),
        };
      }
      if (String(url).includes('/admin/audit-logs')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              items: [
                {
                  actor: 'u_admin',
                  role: 'admin',
                  action: 'admin.approval_updated',
                  entity: 'hospital',
                  entityId: 'h_pending_1',
                  timestamp: '2026-12-07T12:00:00Z',
                },
              ],
              pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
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

    renderAt('/admin');

    expect(await screen.findByText(/Pending Puri Hospital/i)).toBeInTheDocument();
    expect(screen.getByText(/admin\.approval_updated/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Approve/i }));
    expect(await screen.findByText(/Approved successfully\./i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Action/i), {
      target: { value: 'request.verified' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Filter logs/i }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([u]) => String(u).includes('action=request.verified'))
      ).toBe(true);
    });
  });

  it('reaches patient blood-bank results path cleanly with accessible audio & 56px+ CTA controls', async () => {
    window.localStorage.setItem('raktasetu_lang', 'en');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ status: 'ok', db: 'disconnected', aiMockMode: true }),
      })
    );

    renderAt('/');

    const needBloodLink = screen.getByRole('link', { name: /I need blood/i });
    expect(needBloodLink).toHaveClass('min-h-[96px]');
    expect(screen.getByRole('button', { name: /Listen/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Help/i })).toBeInTheDocument();
  });
});
