import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import StaffLayout from '../../components/layout/StaffLayout';
import EmptyState from '../../components/ui/EmptyState';
import ErrorState from '../../components/ui/ErrorState';
import { useSocket } from '../../hooks/useSocket';
import {
  confirmBloodBankAvailability,
  getMyBloodBankDashboard,
  updateBloodBankInventory,
} from '../../services/bloodBank.service';
import { getAuthSession } from '../../utils/authStorage';
import { BLOOD_COMPONENTS, BLOOD_GROUPS } from '../../utils/constants';
import { getErrorMessage } from '../../utils/errorHandler';

/**
 * Blood bank staff dashboard (C2 in UI_UX.md): inventory stock grid with live timestamps
 * and incoming stock confirmation requests.
 */
export function BloodBankDashboard() {
  const { t, i18n } = useTranslation();
  const session = getAuthSession();

  const [bloodBank, setBloodBank] = useState(null);
  const [inventoryMap, setInventoryMap] = useState({});
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [savingKey, setSavingKey] = useState('');

  const fetchDashboard = useCallback(async () => {
    setError('');
    try {
      const data = await getMyBloodBankDashboard();
      setBloodBank(data?.bloodBank || null);
      const nextMap = {};
      for (const item of data?.inventory || []) {
        nextMap[`${item.bloodGroup}:${item.component}`] = item;
      }
      setInventoryMap(nextMap);
      setIncomingRequests(Array.isArray(data?.incomingRequests) ? data.incomingRequests : []);
    } catch (err) {
      setError(getErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const socketEvents = useMemo(
    () => ({
      'inventory:updated': (payload) => {
        if (!payload?.bloodGroup || !payload?.component) return;
        const key = `${payload.bloodGroup}:${payload.component}`;
        setInventoryMap((prev) => ({
          ...prev,
          [key]: {
            ...(prev[key] || {}),
            ...payload,
          },
        }));
      },
    }),
    []
  );

  const { connectionState } = useSocket({
    enabled: Boolean(session?.accessToken),
    token: session?.accessToken,
    events: socketEvents,
    onReconnect: fetchDashboard,
  });

  const handleUnitChange = (bloodGroup, component, rawVal) => {
    const num = Math.max(0, Number.parseInt(rawVal || '0', 10) || 0);
    const key = `${bloodGroup}:${component}`;
    setInventoryMap((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] || { bloodGroup, component }),
        unitsAvailable: num,
      },
    }));
  };

  const handleSaveCell = async (bloodGroup, component) => {
    if (!bloodBank?.bloodBankId || savingKey) return;
    const key = `${bloodGroup}:${component}`;
    const current = inventoryMap[key];
    setSavingKey(key);
    setActionError('');
    setActionMessage('');
    try {
      const updated = await updateBloodBankInventory({
        bloodBankId: bloodBank.bloodBankId,
        bloodGroup,
        component,
        unitsAvailable: current?.unitsAvailable ?? 0,
      });
      setInventoryMap((prev) => ({ ...prev, [key]: updated }));
      setLastSavedAt(updated.lastUpdated || new Date().toISOString());
      setActionMessage(t('bloodbank.savedNotice'));
    } catch (err) {
      setActionError(getErrorMessage(err, t));
    } finally {
      setSavingKey('');
    }
  };

  const handleConfirmRequest = async (reqItem) => {
    if (savingKey) return;
    setSavingKey(`confirm:${reqItem.requestId}`);
    setActionError('');
    setActionMessage('');
    try {
      await confirmBloodBankAvailability(reqItem.requestId, {
        available: true,
        unitsAvailable: reqItem.units,
      });
      setActionMessage(t('bloodbank.confirmSuccess'));
      await fetchDashboard();
    } catch (err) {
      setActionError(getErrorMessage(err, t));
    } finally {
      setSavingKey('');
    }
  };

  return (
    <StaffLayout
      title={t('routes.bloodbank.title')}
      connectionState={connectionState}
      navItems={[{ to: '/bloodbank', label: t('bloodbank.navStock'), icon: '🏥', active: true }]}
    >
      {loading ? (
        <div role="status" className="rounded-btn bg-surface-card p-6 text-center text-body">
          ⏳ {t('common.loading')}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={fetchDashboard} />
      ) : (
        <div className="space-y-6">
          {bloodBank && (
            <div className="rounded-btn border border-ink/15 bg-surface-card p-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-btn text-ink">🏥 {bloodBank.name}</h2>
                <p className="text-helper text-ink-secondary">{bloodBank.address}</p>
              </div>
              {lastSavedAt && (
                <span className="text-helper font-semibold text-status-success">
                  ✔ {t('bloodbank.savedAt')}{' '}
                  {new Date(lastSavedAt).toLocaleTimeString(i18n.resolvedLanguage || 'en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              )}
            </div>
          )}

          {actionMessage && (
            <div
              role="status"
              className="rounded-btn border border-status-success bg-status-success/10 p-4 text-body font-semibold text-status-success"
            >
              ✅ {actionMessage}
            </div>
          )}

          {actionError && (
            <div
              role="alert"
              className="rounded-btn border border-status-danger bg-status-danger/10 p-4 text-body font-semibold text-status-danger"
            >
              {actionError}
            </div>
          )}

          <div className="rounded-btn border border-ink/15 bg-surface-card p-4 overflow-x-auto">
            <h2 className="text-btn text-ink mb-3">{t('bloodbank.stockGridTitle')}</h2>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-ink/15 text-helper text-ink-secondary">
                  <th className="py-2 pr-3">{t('confirm.bloodGroup')}</th>
                  {BLOOD_COMPONENTS.map((comp) => (
                    <th key={comp.value} className="py-2 px-2">
                      {t(`request.components.${comp.value}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {BLOOD_GROUPS.map((bg) => (
                  <tr key={bg} className="border-b border-ink/10">
                    <td className="py-3 pr-3 font-bold text-ink">🩸 {bg}</td>
                    {BLOOD_COMPONENTS.map((comp) => {
                      const key = `${bg}:${comp.value}`;
                      const cell = inventoryMap[key];
                      const units = cell?.unitsAvailable ?? 0;
                      return (
                        <td key={comp.value} className="py-2 px-2">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              max={500}
                              aria-label={`${bg} ${t(`request.components.${comp.value}`)}`}
                              value={units}
                              onChange={(e) => handleUnitChange(bg, comp.value, e.target.value)}
                              className="w-20 min-h-touch rounded-btn border border-ink/25 bg-surface px-2 text-body text-ink"
                            />
                            <button
                              type="button"
                              disabled={savingKey === key}
                              onClick={() => handleSaveCell(bg, comp.value)}
                              className="min-h-touch px-3 rounded-btn bg-brand-red hover:bg-brand-red-dark disabled:opacity-60 text-white font-semibold text-sm"
                            >
                              {savingKey === key ? '...' : t('bloodbank.saveButton')}
                            </button>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <section className="space-y-3">
            <h2 className="text-btn text-ink">{t('bloodbank.requestsTitle')}</h2>
            {incomingRequests.length === 0 ? (
              <EmptyState icon="📋" message={t('bloodbank.noRequests')} />
            ) : (
              <ul className="space-y-3">
                {incomingRequests.map((reqItem) => (
                  <li
                    key={reqItem.requestId}
                    className="rounded-btn border border-ink/15 bg-surface-card p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-btn text-ink">
                        🩸 {reqItem.bloodGroup} ·{' '}
                        {t(`request.components.${reqItem.component}`, {
                          defaultValue: reqItem.component,
                        })}{' '}
                        · {t('banks.unitsCount', { count: reqItem.units || 1 })}
                      </p>
                      {reqItem.hospitalName && (
                        <p className="text-helper text-ink-secondary">🏥 {reqItem.hospitalName}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={savingKey === `confirm:${reqItem.requestId}`}
                      onClick={() => handleConfirmRequest(reqItem)}
                      className="min-h-btn px-4 rounded-btn bg-status-success hover:opacity-95 text-white text-btn"
                    >
                      ✅ {t('bloodbank.confirmAvailableButton')}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </StaffLayout>
  );
}

export default BloodBankDashboard;
