import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BigButton from '../../components/ui/BigButton';
import AudioButton from '../../components/voice/AudioButton';
import MockDevPanel from '../../components/dev/MockDevPanel';
import { usePatientFrame } from '../../hooks/usePatientFrame';
import { useSocket } from '../../hooks/useSocket';
import { getDonorResponses, triggerDonorAlerts } from '../../services/request.service';
import { getErrorMessage, normalizeApiError } from '../../utils/errorHandler';

function playShortChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {
    // Ignore audio context restriction in headless or restricted browsers
  }
}

function formatCountdown(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function getSecondsUntil(isoTimestamp) {
  if (!isoTimestamp) return 0;
  const target = new Date(isoTimestamp).getTime();
  if (Number.isNaN(target)) return 0;
  return Math.max(0, Math.ceil((target - Date.now()) / 1000));
}

/**
 * CR-001 Patient Find Donors screen (§4.1):
 * Pre-tap explanation + immediate automatic donor wave trigger,
 * followed by live Socket.IO donor replies, wave countdown, and A15 escalation fallback.
 */
export function FindDonorsView({
  trackingToken = '',
  requestId = '',
  fallbackBanks = [],
  helpline = '104',
  onSearchMoreBanks,
  onHelp,
}) {
  const { t } = useTranslation();

  const [hasAlerted, setHasAlerted] = useState(false);
  const [alerting, setAlerting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [alertedCount, setAlertedCount] = useState(0);
  const [waitingCount, setWaitingCount] = useState(0);
  const [unavailableCount, setUnavailableCount] = useState(0);
  const [willing, setWilling] = useState([]);
  const [nextWaveAvailableAt, setNextWaveAvailableAt] = useState(null);
  const [countdownSec, setCountdownSec] = useState(0);
  const [flagged, setFlagged] = useState(false);
  const [expired, setExpired] = useState(false);
  const [escalated, setEscalated] = useState(false);
  const [announcedDonorName, setAnnouncedDonorName] = useState('');

  const audioText = announcedDonorName
    ? t('findDonors.donorWillingAudio', { name: announcedDonorName })
    : hasAlerted
      ? t('findDonors.liveAudioSummary', {
          alerted: alertedCount,
          willing: willing.length,
        })
      : t('request.audio.findDonors');

  usePatientFrame(audioText);

  useEffect(() => {
    if (!nextWaveAvailableAt) {
      setCountdownSec(0);
      return undefined;
    }
    const update = () => setCountdownSec(getSecondsUntil(nextWaveAvailableAt));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [nextWaveAvailableAt]);

  const applyResponsesSnapshot = useCallback((snapshot) => {
    if (!snapshot || typeof snapshot !== 'object') return;
    if (typeof snapshot.alertedCount === 'number') {
      setAlertedCount(snapshot.alertedCount);
    }
    if (typeof snapshot.waitingCount === 'number') {
      setWaitingCount(snapshot.waitingCount);
    }
    if (typeof snapshot.unavailableCount === 'number') {
      setUnavailableCount(snapshot.unavailableCount);
    }
    if (Array.isArray(snapshot.willing)) {
      setWilling(snapshot.willing);
    }
    if ('nextWaveAvailableAt' in snapshot) {
      setNextWaveAvailableAt(snapshot.nextWaveAvailableAt || null);
    }
  }, []);

  const refreshResponses = useCallback(async () => {
    if (!trackingToken) return;
    try {
      const data = await getDonorResponses(trackingToken);
      applyResponsesSnapshot(data);
    } catch {
      // Keep existing live state if reconnect fetch fails temporarily
    }
  }, [trackingToken, applyResponsesSnapshot]);

  const socketEvents = useMemo(
    () => ({
      'alerts:sent': (payload) => {
        setHasAlerted(true);
        if (typeof payload?.alertedCount === 'number') {
          setAlertedCount((prev) => Math.max(prev, payload.alertedCount));
          setWaitingCount((prev) =>
            prev === 0 && willing.length === 0 && unavailableCount === 0
              ? payload.alertedCount
              : prev
          );
        }
        if (payload?.nextWaveAvailableAt) {
          setNextWaveAvailableAt(payload.nextWaveAvailableAt);
        }
      },
      'donor:response': (payload) => {
        if (!payload) return;
        const counts = payload.counts;
        if (counts && typeof counts === 'object') {
          if (typeof counts.alertedCount === 'number') setAlertedCount(counts.alertedCount);
          if (typeof counts.waitingCount === 'number') setWaitingCount(counts.waitingCount);
          if (typeof counts.unavailableCount === 'number') {
            setUnavailableCount(counts.unavailableCount);
          }
        } else {
          setWaitingCount((prev) => Math.max(0, prev - 1));
          if (payload.response === 'unavailable') {
            setUnavailableCount((prev) => prev + 1);
          }
        }

        if (payload.response === 'willing' && payload.displayName) {
          setWilling((prev) => {
            const exists = prev.some(
              (item) =>
                item.displayName === payload.displayName && item.distanceKm === payload.distanceKm
            );
            if (exists) {
              return prev.map((item) =>
                item.displayName === payload.displayName && item.distanceKm === payload.distanceKm
                  ? { ...item, phone: payload.phone ?? item.phone }
                  : item
              );
            }
            return [
              ...prev,
              {
                displayName: payload.displayName,
                distanceKm: payload.distanceKm,
                phone: payload.phone ?? null,
                respondedAt: payload.respondedAt || new Date().toISOString(),
              },
            ];
          });
          setAnnouncedDonorName(payload.displayName);
          playShortChime();
        }
      },
      'request:flagged': () => {
        setFlagged(true);
      },
      'alerts:expired': () => {
        setExpired(true);
        setWilling((currentWilling) => {
          if (currentWilling.length === 0) {
            setEscalated(true);
          }
          return currentWilling;
        });
      },
    }),
    [unavailableCount, willing.length]
  );

  useSocket({
    enabled: Boolean(trackingToken && hasAlerted),
    trackingToken: trackingToken || null,
    events: socketEvents,
    onReconnect: refreshResponses,
  });

  const handleSendAlertWave = async () => {
    if (!trackingToken || alerting) return;
    setAlerting(true);
    setErrorMsg('');
    try {
      const data = await triggerDonorAlerts(trackingToken);
      setHasAlerted(true);
      setExpired(false);
      setFlagged(false);
      setEscalated(false);
      setAlertedCount((prev) => prev + (data?.alertedCount || 0));
      setWaitingCount((prev) => prev + (data?.alertedCount || 0));
      if (data?.nextWaveAvailableAt) {
        setNextWaveAvailableAt(data.nextWaveAvailableAt);
      }
      await refreshResponses();
    } catch (err) {
      const normalized = normalizeApiError(err);
      if (normalized.code === 'NO_MATCHING_DONORS') {
        setHasAlerted(true);
        if (willing.length === 0) {
          setEscalated(true);
        }
        setErrorMsg(t('errors.NO_MATCHING_DONORS'));
      } else if (normalized.code === 'ALERT_COOLDOWN') {
        if (normalized.retryAfterSec) {
          setNextWaveAvailableAt(
            new Date(Date.now() + normalized.retryAfterSec * 1000).toISOString()
          );
        }
        setErrorMsg(t('errors.ALERT_COOLDOWN'));
      } else {
        setErrorMsg(getErrorMessage(normalized, t));
      }
    } finally {
      setAlerting(false);
    }
  };

  if (!hasAlerted) {
    return (
      <section className="space-y-5">
        <h1 className="text-title text-ink">{t('findDonors.title')}</h1>

        <div className="rounded-btn bg-surface-card border border-ink/15 p-4 space-y-2">
          <p className="text-body text-ink">{t('findDonors.explain1')}</p>
          <p className="text-body text-ink-secondary">{t('findDonors.explain2')}</p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-btn border border-status-danger bg-status-danger/10 p-4 text-body font-semibold text-status-danger"
          >
            {errorMsg}
          </div>
        )}

        <div className="space-y-3">
          <BigButton
            icon="❤️"
            label={alerting ? t('common.loading') : t('banks.findDonorsCta')}
            disabled={alerting || !trackingToken}
            onClick={handleSendAlertWave}
          />
          <BigButton
            icon="🔎"
            label={t('findDonors.searchMoreBanks')}
            variant="secondary"
            onClick={onSearchMoreBanks}
          />
          <BigButton
            icon="📞"
            label={t('findDonors.talkToHospital')}
            variant="outline"
            onClick={onHelp}
          />
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-title text-ink">{t('findDonors.liveTitle')}</h1>
        <AudioButton text={audioText} label={t('nav.listen')} />
      </div>

      {flagged ? (
        <div
          role="alert"
          className="rounded-btn border-2 border-status-danger bg-status-danger/10 p-4 text-body font-semibold text-status-danger"
        >
          ✖ {t('findDonors.requestCancelled')}
        </div>
      ) : escalated ? (
        <div
          role="alert"
          className="rounded-btn border-2 border-status-danger bg-status-danger/10 p-4 space-y-3"
        >
          <h2 className="text-btn text-status-danger">⚠️ {t('escalation.title')}</h2>
          <p className="text-body text-ink">{t('escalation.message')}</p>
          <a
            href={`tel:${helpline}`}
            className="w-full min-h-btn rounded-btn bg-brand-red hover:bg-brand-red-dark text-white text-btn inline-flex items-center justify-center gap-2 px-4 no-underline"
          >
            <span aria-hidden="true">📞</span>
            <span>{t('escalation.callHelpline', { number: helpline })}</span>
          </a>
          {fallbackBanks.length > 0 && (
            <div className="space-y-2 pt-1">
              <p className="text-helper font-semibold text-ink">
                {t('escalation.otherBanksTitle')}
              </p>
              <ul className="space-y-1.5">
                {fallbackBanks.map((bank) => (
                  <li
                    key={bank.bloodBankId || bank.name}
                    className="rounded-btn bg-surface border border-ink/15 p-3 flex items-center justify-between gap-2 text-helper"
                  >
                    <span className="font-semibold text-ink">🏥 {bank.name}</span>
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
      ) : expired ? (
        <div
          role="status"
          className="rounded-btn border border-status-warning bg-status-warning/15 p-4 text-body font-semibold text-ink"
        >
          ⏳ {t('findDonors.alertsEnded')}
        </div>
      ) : (
        <div
          role="status"
          className="rounded-btn border border-status-info/30 bg-status-info/10 p-4 space-y-1"
        >
          <p className="text-btn text-ink">
            🔔 {t('findDonors.alertSentCount', { count: alertedCount })}
          </p>
          <p className="text-body text-ink-secondary">{t('findDonors.waitingForReplies')}</p>
        </div>
      )}

      {announcedDonorName && (
        <p role="status" className="text-helper font-semibold text-status-success">
          🔊 {t('findDonors.donorWillingAudio', { name: announcedDonorName })}
        </p>
      )}

      <div
        className={`rounded-btn border px-4 py-3 flex items-center gap-3 text-body ${
          willing.length > 0
            ? 'border-status-success bg-status-success/15 text-status-success font-semibold'
            : 'border-ink/15 bg-surface-card text-ink-secondary'
        }`}
      >
        <span aria-hidden="true">{willing.length > 0 ? '✅' : '⏳'}</span>
        <span>{t('findDonors.donorRepliedStep')}</span>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-btn border border-status-warning bg-status-warning/15 p-3 text-helper font-semibold text-ink"
        >
          {errorMsg}
        </div>
      )}

      <div className="space-y-3">
        <h2 className="text-btn text-ink">
          ✅ {t('findDonors.willingHeading', { count: willing.length })}
        </h2>

        {willing.length === 0 ? (
          <p className="text-helper text-ink-secondary">{t('findDonors.noWillingYet')}</p>
        ) : (
          <ul className="space-y-3">
            {willing.map((donor, idx) => (
              <li
                key={`${donor.displayName}-${idx}`}
                className="rounded-btn border border-status-success/40 bg-surface-card p-4 space-y-2"
              >
                <p className="text-btn text-ink">
                  {donor.displayName}
                  {typeof donor.distanceKm === 'number'
                    ? ` · ${donor.distanceKm.toFixed(1)} km`
                    : ''}
                </p>
                {donor.phone ? (
                  <a
                    href={`tel:${donor.phone}`}
                    className="w-full min-h-btn rounded-btn bg-brand-red hover:bg-brand-red-dark text-white text-btn inline-flex items-center justify-center gap-2 px-4 no-underline"
                  >
                    <span aria-hidden="true">📞</span>
                    <span>
                      {t('banks.callBank')} ({donor.phone})
                    </span>
                  </a>
                ) : (
                  <p className="text-helper font-semibold text-ink-secondary">
                    {t('findDonors.hospitalWillContact')}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-btn border border-ink/15 bg-surface-card px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-body font-semibold text-ink">
        <span>⏳ {t('findDonors.waitingCount', { count: waitingCount })}</span>
        <span>✖ {t('findDonors.unavailableCount', { count: unavailableCount })}</span>
      </div>

      <p className="text-helper text-ink-secondary">{t('findDonors.honestCopy')}</p>

      <div className="space-y-3">
        {!flagged && !escalated && (
          <BigButton
            icon="🔔"
            label={
              countdownSec > 0
                ? t('findDonors.alertMoreWait', { countdown: formatCountdown(countdownSec) })
                : t('findDonors.alertMoreDonors')
            }
            variant="secondary"
            disabled={alerting || countdownSec > 0 || getSecondsUntil(nextWaveAvailableAt) > 0}
            onClick={handleSendAlertWave}
          />
        )}
        <BigButton
          icon="🔎"
          label={t('findDonors.searchMoreBanks')}
          variant="secondary"
          onClick={onSearchMoreBanks}
        />
        {trackingToken && (
          <Link
            to={`/track/${trackingToken}`}
            className="w-full min-h-btn rounded-btn bg-brand-red hover:bg-brand-red-dark text-white text-btn inline-flex items-center justify-center gap-2 px-4 no-underline"
          >
            <span aria-hidden="true">📍</span>
            <span>{t('home.trackRequest')}</span>
          </Link>
        )}
        <BigButton
          icon="📞"
          label={t('findDonors.talkToHospital')}
          variant="outline"
          onClick={onHelp}
        />
      </div>

      <MockDevPanel requestId={requestId} onDataChanged={refreshResponses} />
    </section>
  );
}

export default FindDonorsView;
