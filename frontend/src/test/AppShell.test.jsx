import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';
import i18n, { LANG_STORAGE_KEY } from '../i18n';
import { AppRoutes } from '../App';
import { clearAuthSession, setAuthSession } from '../utils/authStorage';

vi.mock('../services/api', () => ({
  default: {
    get: vi.fn().mockResolvedValue([]),
  },
  checkHealth: vi.fn().mockResolvedValue({ status: 'ok', db: 'disconnected', aiMockMode: true }),
}));

vi.mock('../services/socket', () => ({
  createSocketConnection: vi.fn(() => ({
    on: vi.fn(),
    off: vi.fn(),
    disconnect: vi.fn(),
  })),
}));

function renderAt(initialEntry) {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AppRoutes />
      </MemoryRouter>
    </I18nextProvider>
  );
}

describe('RaktaSetu Phase 1 shell', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    clearAuthSession();
    await i18n.changeLanguage('en');
  });

  it('switches home text across English, Odia, and Hindi and persists selection', async () => {
    renderAt('/');

    expect(screen.getByText('I need blood')).toBeInTheDocument();
    expect(await screen.findByText(/Connected to server/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Switch language to Odia/i }));
    expect(screen.getByText('ମୋତେ ରକ୍ତ ଦରକାର')).toBeInTheDocument();
    expect(window.localStorage.getItem(LANG_STORAGE_KEY)).toBe('or');
    expect(document.documentElement.lang).toBe('or');

    fireEvent.click(screen.getByText('हिन्दी'));
    expect(screen.getByText('मुझे रक्त चाहिए')).toBeInTheDocument();
    expect(window.localStorage.getItem(LANG_STORAGE_KEY)).toBe('hi');
    expect(document.documentElement.lang).toBe('hi');
  });

  it('renders public patient routes without login', async () => {
    renderAt('/banks');
    expect(screen.getByRole('heading', { name: /Find blood banks/i })).toBeInTheDocument();
    expect(await screen.findByText(/No blood banks found nearby/i)).toBeInTheDocument();
  });

  it('redirects unauthenticated guests away from protected dashboards', () => {
    renderAt('/coordinator');
    expect(screen.getByRole('heading', { name: /Donor and staff login/i })).toBeInTheDocument();
  });

  it('allows access to protected dashboard when session role matches', async () => {
    setAuthSession({ accessToken: 'synthetic-test-token', role: 'coordinator' });
    renderAt('/coordinator');
    expect(
      await screen.findByRole('heading', { name: /Hospital coordinator dashboard/i })
    ).toBeInTheDocument();
  });
});
