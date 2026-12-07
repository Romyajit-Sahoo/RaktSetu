import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import StaffLayout from '../../components/layout/StaffLayout';
import EmptyState from '../../components/ui/EmptyState';
import ErrorState from '../../components/ui/ErrorState';
import AudioButton from '../../components/voice/AudioButton';
import { useSocket } from '../../hooks/useSocket';
import {
  getMyDonorDashboard,
  respondToDonorAlert,
  updateDonorAvailability,
  updateDonorConsent,
} from '../../services/donor.service';
import { getAuthSession } from '../../utils/authStorage';
import { getErrorMessage } from '../../utils/errorHandler';
import DonorRegistrationWizard from './DonorRegistrationWizard';

/**
 * Voluntary donor dashboard (B2 in UI_UX.md): availability switch, live minimum-data alerts,
 * one-tap "I'm willing" / "Not available" reply, and immediate consent withdrawal.
 */
export function DonorDashboard() {
  const { t } = useTranslation();
  const session = getAuthSession();

  const [registered, setRegistered] = useState(true);
  const [profile, setProfile] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [savingId, setSavingId] = useState('');
  const [sharePhoneByRef, setSharePhoneByRef] = useState({});

  const fetchDashboard = useCallback(async () => {
    setError('');
    try {
      const data = await getMyDonorDashboard();
      setRegistered(Boolean(data?.registered));
      setProfile(data?.profile || null);
      setAlerts(Array.isArray(data?.alerts) ? data.alerts : []);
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
      'donor:alert': (payload) => {
        if (!payload?.requestRef) return;
        setAlerts((prev) => {
          if (prev.some((a) => a.requestRef === payload.requestRef)) {
            return prev;
          }
          return [
            {
              matchId: payload.requestRef,
              requestRef: payload.requestRef,
              bloodGroup: payload.bloodGroup,
              component: payload.component,
              area: payload.area,
              unreviewed: payload.unreviewed ?? true,
              expiresAt: payload.expiresAt || null,
              matchStatus: 'notified',
              createdAt: new Date().toISOString(),
            },
            ...prev,
          ];
        });
      },
      'request:flagged': (payload) => {
        setAlerts((prev) =>
          prev.map((item) =>
            !payload?.requestRef || item.requestRef === payload.requestRef
              ? { ...item, matchStatus: 'cancelled' }
              : item
          )
        );
      },
      'alerts:expired': (payload) => {
        setAlerts((prev) =>
          prev.map((item) =>
            !payload?.requestRef || item.requestRef === payload.requestRef
              ? {
                  ...item,
                  matchStatus: item.matchStatus === 'notified' ? 'expired' : item.matchStatus,
                }
              : item
          )
        );
      },
    }),
    []
  );

  const { connectionState } = useSocket({
    enabled: Boolean(session?.accessToken && registered && profile),
    token: session?.accessToken,
    events: socketEvents,
    onReconnect: fetchDashboard,
  });

  const handleToggleAvailability = async () => {
    if (!profile || savingId) return;
    setSavingId('availability');
    setActionError('');
    setActionMessage('');
    try {
      const nextValue = !profile.availability;
      const updated = await updateDonorAvailability(nextValue);
      setProfile((prev) => ({ ...prev, availability: updated.availability }));
    } catch (err) {
      setActionError(getErrorMessage(err, t));
    } finally {
      setSavingId('');
    }
  };

  const handleReply = async (requestRef, response) => {
    if (!profile?.donorId || savingId) return;
    setSavingId(requestRef);
    setActionError('');
    setActionMessage('');
    try {
      const sharePhoneWithPatient =
        response === 'willing' ? Boolean(sharePhoneByRef[requestRef]) : false;
      const res = await respondToDonorAlert(profile.donorId, {
        requestRef,
        response,
        sharePhoneWithPatient,
      });
      setAlerts((prev) =>
        prev.map((item) =>
          item.requestRef === requestRef
            ? { ...item, matchStatus: res.status || response, respondedAt: res.respondedAt }
            : item
        )
      );
      if (response === 'willing') {
        setActionMessage(t('donor.willingConfirmation'));
      } else {
        setActionMessage(t('donor.unavailableConfirmation'));
      }
    } catch (err) {
      setActionError(getErrorMessage(err, t));
    } finally {
      setSavingId('');
    }
  };

  const handleConsentToggle = async (key) => {
    if (!profile || savingId) return;
    setSavingId(`consent:${key}`);
    setActionError('');
    setActionMessage('');
    try {
      const nextVal = !profile.consents?.[key];
      const updated = await updateDonorConsent({ [key]: nextVal });
      setProfile((prev) => ({ ...prev, consents: updated.consents }));
      setActionMessage(t('donor.consents.savedNotice'));
    } catch (err) {
      setActionError(getErrorMessage(err, t));
    } finally {
      setSavingId('');
    }
  };

  return (
    <StaffLayout
      title={t('routes.donor.title')}
      connectionState={connectionState}
      navItems={[{ to: '/donor', label: t('donor.navAlerts'), icon: '🔔', active: true }]}
    >
      {loading ? (
        <div role="status" className="rounded-btn bg-surface-card p-6 text-center text-body">
          ⏳ {t('common.loading')}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={fetchDashboard} />
      ) : !registered || !profile ? (
        <DonorRegistrationWizard
          onRegistered={(newProfile) => {
            setProfile(newProfile);
            setRegistered(true);
            fetchDashboard();
          }}
        />
      ) : (
        <div className="space-y-6 max-w-3xl">
          <div className="rounded-btn border border-ink/15 bg-surface-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-title text-ink">
                🩸 {t('donor.yourBloodGroup')}: {profile.bloodGroup}
              </p>
              <p className="text-body font-semibold text-ink">
                {profile.availability
                  ? `🟢 ${t('donor.statusAvailable')}`
                  : `⚪ ${t('donor.statusUnavailable')}`}
              </p>
            </div>
            <button
              type="button"
              disabled={savingId === 'availability'}
              onClick={handleToggleAvailability}
              className="min-h-btn px-5 rounded-btn border border-ink/20 bg-surface hover:bg-black/5 text-ink text-btn"
            >
              {profile.availability ? t('donor.switchUnavailable') : t('donor.switchAvailable')}
            </button>
          </div>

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

          <section className="space-y-3">
            <h2 className="text-btn text-ink">🔔 {t('donor.alertsTitle')}</h2>
            {alerts.length === 0 ? (
              <EmptyState icon="🔔" message={t('donor.noAlerts')} />
            ) : (
              <ul className="space-y-3">
                {alerts.map((alert) => (
                  <li
                    key={alert.requestRef}
                    className="rounded-btn border border-ink/15 bg-surface-card p-4 space-y-3"
                  >
                    <div className="space-y-1">
                      <p className="text-btn text-ink">
                        🩸 {alert.bloodGroup} ·{' '}
                        {t(`request.components.${alert.component}`, {
                          defaultValue: alert.component,
                        })}
                      </p>
                      <p className="text-body text-ink-secondary">📍 {alert.area}</p>
                      <p className="text-helper text-ink-secondary">
                        {t('donor.referenceLabel')}: {alert.requestRef.slice(-6).toUpperCase()} ·{' '}
                        {t(`donor.matchStatuses.${alert.matchStatus}`, {
                          defaultValue: alert.matchStatus,
                        })}
                      </p>
                      {(alert.unreviewed || alert.reviewStatus === 'unreviewed') && (
                        <p className="inline-flex items-center gap-1 rounded-full bg-status-warning/20 border border-status-warning px-3 py-0.5 text-sm font-semibold text-ink">
                          ⚠️ {t('donor.unreviewedBadge')}
                        </p>
                      )}
                    </div>

                    {alert.matchStatus === 'notified' && (
                      <div className="space-y-3">
                        <label className="flex items-start gap-3 rounded-btn border border-ink/10 bg-surface p-3 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(sharePhoneByRef[alert.requestRef])}
                            onChange={(e) =>
                              setSharePhoneByRef((prev) => ({
                                ...prev,
                                [alert.requestRef]: e.target.checked,
                              }))
                            }
                            className="mt-1 h-6 w-6 accent-brand-red shrink-0"
                          />
                          <span className="text-body text-ink">{t('donor.sharePhoneLabel')}</span>
                        </label>
                        <div className="flex flex-wrap gap-3">
                          <button
                            type="button"
                            disabled={savingId === alert.requestRef}
                            onClick={() => handleReply(alert.requestRef, 'willing')}
                            className="min-h-btn px-5 rounded-btn bg-status-success hover:opacity-95 text-white text-btn"
                          >
                            ✅ {t('donor.willingButton')}
                          </button>
                          <button
                            type="button"
                            disabled={savingId === alert.requestRef}
                            onClick={() => handleReply(alert.requestRef, 'unavailable')}
                            className="min-h-btn px-5 rounded-btn border border-ink/25 bg-surface hover:bg-black/5 text-ink text-btn"
                          >
                            ✖ {t('donor.unavailableButton')}
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-btn border border-ink/15 bg-surface-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-btn text-ink">{t('donor.consents.title')}</h2>
              <AudioButton text={t('donor.consents.audio')} />
            </div>
            {['contact', 'location', 'notifications'].map((key) => (
              <label
                key={key}
                className="flex items-start gap-3 rounded-btn border border-ink/10 bg-surface p-3 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={Boolean(profile.consents?.[key])}
                  disabled={savingId === `consent:${key}`}
                  onChange={() => handleConsentToggle(key)}
                  className="mt-1 h-6 w-6 accent-brand-red shrink-0"
                />
                <span className="text-body text-ink">{t(`donor.consents.${key}`)}</span>
              </label>
            ))}
            <p className="text-helper text-ink-secondary">{t('donor.consents.changeAnytime')}</p>
          </section>
        </div>
      )}
    </StaffLayout>
  );
}

export default DonorDashboard;
