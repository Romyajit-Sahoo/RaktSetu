import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BigButton from '../components/ui/BigButton';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import ProgressSteps from '../components/ui/ProgressSteps';
import MockDevPanel from '../components/dev/MockDevPanel';
import { usePatientFrame } from '../hooks/usePatientFrame';
import { useSocket } from '../hooks/useSocket';
import { getDonorResponses, getRequestByTrackingToken } from '../services/request.service';
import { getErrorMessage } from '../utils/errorHandler';

/**
 * Live request tracking screen (A14 in UI_UX.md) at /track and /track/:token.
 * Connects Socket.IO with trackingToken and re-fetches authoritative state on reconnect.
 */
export function TrackPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { openHelp } = usePatientFrame(t('routes.track.subtitle'));

  const [tokenInput, setTokenInput] = useState(token || '');
  const [trackingData, setTrackingData] = useState(null);
  const [donorResponses, setDonorResponses] = useState(null);
  const [loading, setLoading] = useState(false);
  const [slowLoading, setSlowLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!loading) {
      setSlowLoading(false);
      return undefined;
    }
    const timer = setTimeout(() => setSlowLoading(true), 4000);
    return () => clearTimeout(timer);
  }, [loading]);

  const loadTracking = useCallback(
    async (targetToken) => {
      const clean = String(targetToken || '').trim();
      if (!clean) {
        setTrackingData(null);
        setError('');
        return;
      }
      setLoading(true);
      setError('');
      try {
        const [data, responses] = await Promise.all([
          getRequestByTrackingToken(clean),
          getDonorResponses(clean).catch(() => null),
        ]);
        setTrackingData(data);
        if (responses && Array.isArray(responses.willing)) {
          setDonorResponses(responses);
        } else {
          setDonorResponses(null);
        }
      } catch (err) {
        setTrackingData(null);
        setDonorResponses(null);
        setError(getErrorMessage(err, t));
      } finally {
        setLoading(false);
      }
    },
    [t]
  );

  useEffect(() => {
    setTokenInput(token || '');
    loadTracking(token);
  }, [token, loadTracking]);

  const socketEvents = useMemo(
    () => ({
      'request:verified': () => {
        if (token) loadTracking(token);
      },
      'status:changed': () => {
        if (token) loadTracking(token);
      },
      'alerts:sent': () => {
        if (token) loadTracking(token);
      },
      'donor:response': () => {
        if (token) loadTracking(token);
      },
      'request:flagged': () => {
        if (token) loadTracking(token);
      },
      'alerts:expired': () => {
        if (token) loadTracking(token);
      },
    }),
    [token, loadTracking]
  );

  const handleSocketReconnect = useCallback(() => {
    if (token) {
      loadTracking(token);
    }
  }, [token, loadTracking]);

  const { connectionState } = useSocket({
    enabled: Boolean(token),
    trackingToken: token || null,
    events: socketEvents,
    onReconnect: handleSocketReconnect,
  });

  const handleLookupSubmit = (e) => {
    e.preventDefault();
    const clean = tokenInput.trim();
    if (!clean) return;
    if (clean === token) {
      loadTracking(clean);
    } else {
      navigate(`/track/${encodeURIComponent(clean)}`);
    }
  };

  return (
    <section className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-title text-ink">{t('routes.track.title')}</h1>
        <p className="text-body text-ink-secondary">{t('routes.track.subtitle')}</p>
      </div>

      {token && connectionState === 'reconnecting' && (
        <div
          role="status"
          className="rounded-btn border border-status-offline bg-status-offline/10 px-4 py-2 text-helper font-semibold text-status-offline"
        >
          🔄 {t('track.refreshing')}
        </div>
      )}

      <form onSubmit={handleLookupSubmit} className="space-y-3">
        <label htmlFor="track-token-input" className="block text-body font-semibold text-ink">
          {t('track.enterCodeLabel')}
        </label>
        <input
          id="track-token-input"
          type="text"
          value={tokenInput}
          onChange={(e) => setTokenInput(e.target.value)}
          placeholder={t('track.codePlaceholder')}
          className="w-full min-h-btn rounded-btn border border-ink/25 bg-surface px-4 text-body text-ink"
        />
        <BigButton
          type="submit"
          icon="📍"
          label={t('track.lookupButton')}
          disabled={!tokenInput.trim() || loading}
        />
      </form>

      {loading && (
        <div
          role="status"
          className="rounded-btn bg-surface-card p-5 text-center space-y-2 text-body"
        >
          <p>⏳ {t('common.loading')}</p>
          {slowLoading && (
            <p className="text-helper text-status-offline font-semibold">
              {t('common.slowNetwork')}
            </p>
          )}
        </div>
      )}

      {!loading && error && (
        <ErrorState
          message={error}
          onRetry={token ? () => loadTracking(token) : undefined}
          onHelp={openHelp}
        />
      )}

      {!loading && !error && !token && <EmptyState icon="📍" message={t('track.emptyPrompt')} />}

      {!loading && !error && trackingData && (
        <div className="space-y-4">
          <div className="rounded-btn border border-ink/15 bg-surface-card p-4 space-y-1">
            <p className="text-btn text-ink">
              🩸{' '}
              {trackingData.bloodGroup === 'unknown'
                ? t('request.dontKnow')
                : trackingData.bloodGroup || '—'}
              {typeof trackingData.units === 'number'
                ? ` · ${t('banks.unitsCount', { count: trackingData.units })}`
                : ''}
              {trackingData.hospitalName ? ` · ${trackingData.hospitalName}` : ''}
            </p>
            <p className="text-helper text-ink-secondary">
              {t('track.statusLabel')}:{' '}
              {t(`track.statusValues.${trackingData.status}`, {
                defaultValue: trackingData.status,
              })}
            </p>
            {trackingData.reviewStatus && (
              <p className="text-helper font-semibold text-ink">
                {trackingData.reviewStatus === 'unreviewed'
                  ? `⚠️ ${t('coordinator.reviewStatus.unreviewed')}`
                  : trackingData.reviewStatus === 'reviewed'
                    ? `✅ ${t('coordinator.reviewStatus.reviewed')}`
                    : `✖ ${t('coordinator.reviewStatus.flagged')}`}
              </p>
            )}
          </div>

          <ProgressSteps steps={trackingData.steps || []} />

          {trackingData.status === 'escalated' && (
            <div
              role="alert"
              className="rounded-btn border-2 border-status-danger bg-status-danger/10 p-4 space-y-3"
            >
              <h2 className="text-btn text-status-danger">⚠️ {t('escalation.title')}</h2>
              <p className="text-body text-ink">{t('escalation.message')}</p>
              <a
                href={`tel:${trackingData.helpline || '104'}`}
                className="w-full min-h-btn rounded-btn bg-brand-red hover:bg-brand-red-dark text-white text-btn inline-flex items-center justify-center gap-2 px-4 no-underline"
              >
                <span aria-hidden="true">📞</span>
                <span>
                  {t('escalation.callHelpline', {
                    number: trackingData.helpline || '104',
                  })}
                </span>
              </a>
              {Array.isArray(trackingData.nearbyBanks) && trackingData.nearbyBanks.length > 0 && (
                <div className="space-y-2 pt-1">
                  <p className="text-helper font-semibold text-ink">
                    {t('escalation.otherBanksTitle')}
                  </p>
                  <ul className="space-y-1.5">
                    {trackingData.nearbyBanks.map((bank) => (
                      <li
                        key={bank.bloodBankId}
                        className="rounded-btn bg-surface border border-ink/15 p-3 flex items-center justify-between gap-2 text-helper"
                      >
                        <span className="font-semibold text-ink">
                          🏥 {bank.name} ({bank.distanceKm} km)
                        </span>
                        {bank.phone && (
                          <a
                            href={`tel:${bank.phone}`}
                            className="text-status-info font-bold underline"
                          >
                            📞 {t('banks.callBank')}
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className="rounded-btn border border-ink/15 bg-surface-card p-4 space-y-3">
            <p className="text-body font-semibold text-ink">
              ❤️ {t('track.willingDonors', { count: trackingData.willingDonorCount ?? 0 })}
            </p>
            {donorResponses && donorResponses.alertedCount > 0 && (
              <div className="flex flex-wrap gap-4 text-helper font-semibold text-ink-secondary">
                <span>
                  ⏳ {t('findDonors.waitingCount', { count: donorResponses.waitingCount ?? 0 })}
                </span>
                <span>
                  ✖{' '}
                  {t('findDonors.unavailableCount', {
                    count: donorResponses.unavailableCount ?? 0,
                  })}
                </span>
              </div>
            )}
            {donorResponses && donorResponses.willing.length > 0 && (
              <ul className="space-y-2">
                {donorResponses.willing.map((donor, idx) => (
                  <li
                    key={`${donor.displayName}-${idx}`}
                    className="rounded-btn bg-surface border border-status-success/30 p-3 space-y-1.5"
                  >
                    <p className="text-body font-bold text-ink">
                      ✅ {donor.displayName}
                      {typeof donor.distanceKm === 'number'
                        ? ` · ${donor.distanceKm.toFixed(1)} km`
                        : ''}
                    </p>
                    {donor.phone ? (
                      <a
                        href={`tel:${donor.phone}`}
                        className="min-h-touch px-4 rounded-btn bg-brand-red hover:bg-brand-red-dark text-white font-bold text-helper inline-flex items-center gap-2 no-underline"
                      >
                        <span aria-hidden="true">📞</span>
                        <span>
                          {t('banks.callBank')} ({donor.phone})
                        </span>
                      </a>
                    ) : (
                      <p className="text-helper text-ink-secondary">
                        {t('findDonors.hospitalWillContact')}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {trackingData.updatedAt && (
              <p className="text-helper text-ink-secondary">
                {t('track.lastUpdated')}:{' '}
                {new Date(trackingData.updatedAt).toLocaleTimeString(
                  i18n.resolvedLanguage || 'en-IN',
                  {
                    hour: '2-digit',
                    minute: '2-digit',
                  }
                )}
              </p>
            )}
          </div>

          <MockDevPanel
            requestId={trackingData.requestId || ''}
            onDataChanged={() => loadTracking(token)}
          />

          <div className="space-y-3">
            <BigButton
              icon="🔄"
              label={t('track.refreshStatus')}
              variant="secondary"
              onClick={() => loadTracking(token)}
            />
            <BigButton
              icon="📞"
              label={t('findDonors.talkToHospital')}
              variant="outline"
              onClick={openHelp}
            />
            <Link
              to="/banks"
              className="w-full min-h-btn rounded-btn bg-surface-card hover:bg-black/5 text-ink text-btn border border-ink/15 inline-flex items-center justify-center gap-2 px-4 no-underline"
            >
              <span aria-hidden="true">🔎</span>
              <span>{t('track.seeBanksAgain')}</span>
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}

export default TrackPage;
