import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import StaffLayout from '../../components/layout/StaffLayout';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import ErrorState from '../../components/ui/ErrorState';
import StockBadge from '../../components/ui/StockBadge';
import MockDevPanel from '../../components/dev/MockDevPanel';
import { useSocket } from '../../hooks/useSocket';
import {
  cancelCoordinatorRequest,
  getCoordinatorRequestDetail,
  reviewCoordinatorRequest,
  updateCoordinatorRequestStatus,
} from '../../services/coordinator.service';
import { getCoordinatorDonorMatches } from '../../services/donor.service';
import { getAuthSession } from '../../utils/authStorage';
import { COORDINATOR_STATUS_OPTIONS } from '../../utils/constants';
import { getErrorMessage } from '../../utils/errorHandler';

/**
 * Coordinator request detail screen (T5.7): verify, reject/cancel, update status,
 * tap-to-call patient contact, blood-bank results, and audit timeline.
 */
export function RequestDetailView() {
  const { id } = useParams();
  const { t, i18n } = useTranslation();
  const session = getAuthSession();

  const [detail, setDetail] = useState(null);
  const [donorMatches, setDonorMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [confirmAction, setConfirmAction] = useState(null);
  const [nextStatus, setNextStatus] = useState('hospital_coordination');
  const [statusNote, setStatusNote] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchDetail = useCallback(async () => {
    if (!id) return;
    setError('');
    try {
      const [data, matches] = await Promise.all([
        getCoordinatorRequestDetail(id),
        getCoordinatorDonorMatches(id).catch(() => []),
      ]);
      setDetail(data);
      setDonorMatches(Array.isArray(matches) ? matches : []);
      if (data?.status) {
        setNextStatus(data.status);
      }
    } catch (err) {
      setError(getErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  }, [id, t]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const socketEvents = useMemo(
    () => ({
      'status:changed': (payload) => {
        if (payload?.requestId === id) {
          fetchDetail();
        }
      },
      'donor:responded': (payload) => {
        if (!payload?.requestId || payload.requestId === id) {
          fetchDetail();
        }
      },
      'donor:response': () => {
        fetchDetail();
      },
      'alerts:sent': () => {
        fetchDetail();
      },
      'request:flagged': () => {
        fetchDetail();
      },
      'alerts:expired': () => {
        fetchDetail();
      },
    }),
    [id, fetchDetail]
  );

  const { connectionState } = useSocket({
    enabled: Boolean(session?.accessToken && id),
    token: session?.accessToken,
    events: socketEvents,
    onReconnect: fetchDetail,
  });

  const handleConfirmedAction = async () => {
    if (!confirmAction || saving) return;
    setSaving(true);
    setActionError('');
    setActionSuccess('');
    try {
      if (confirmAction === 'reviewed') {
        await reviewCoordinatorRequest(id, { reviewStatus: 'reviewed' });
        setActionSuccess(t('coordinator.reviewedSuccess'));
      } else if (confirmAction === 'flagged') {
        await reviewCoordinatorRequest(id, {
          reviewStatus: 'flagged',
          note: statusNote.trim() || undefined,
        });
        setActionSuccess(t('coordinator.flaggedSuccess'));
      } else if (confirmAction === 'cancel') {
        await cancelCoordinatorRequest(id, { note: statusNote.trim() || undefined });
        setActionSuccess(t('coordinator.cancelSuccess'));
      }
      setConfirmAction(null);
      await fetchDetail();
    } catch (err) {
      setActionError(getErrorMessage(err, t));
      setConfirmAction(null);
    } finally {
      setSaving(false);
    }
  };

  const handleStatusSave = async (e) => {
    e.preventDefault();
    if (!nextStatus || saving) return;
    setSaving(true);
    setActionError('');
    setActionSuccess('');
    try {
      await updateCoordinatorRequestStatus(id, {
        status: nextStatus,
        note: statusNote.trim() || undefined,
      });
      setStatusNote('');
      setActionSuccess(t('coordinator.statusSaved'));
      await fetchDetail();
    } catch (err) {
      setActionError(getErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  const effectiveReviewStatus =
    detail?.reviewStatus ||
    (detail?.status === 'awaiting_verification' || detail?.status === 'submitted'
      ? 'unreviewed'
      : 'reviewed');
  const canMarkReviewed = effectiveReviewStatus === 'unreviewed';
  const canFlagFake =
    detail &&
    effectiveReviewStatus !== 'flagged' &&
    !['fulfilled', 'cancelled', 'closed'].includes(detail.status);
  const canCancel = detail && !['fulfilled', 'cancelled', 'closed'].includes(detail.status);

  const donorPanelCounts = useMemo(() => {
    const willing = donorMatches.filter((m) => m.status === 'willing').length;
    const unavailable = donorMatches.filter((m) => m.status === 'unavailable').length;
    const waiting = donorMatches.filter((m) => m.status === 'notified').length;
    const sent =
      detail?.alertSummary?.sent ??
      (donorMatches.length > 0
        ? donorMatches.length
        : Array.isArray(detail?.alertWaves)
          ? detail.alertWaves.reduce((sum, w) => sum + (w.alertedCount || 0), 0)
          : 0);
    return { sent, willing, unavailable, waiting };
  }, [donorMatches, detail]);

  return (
    <StaffLayout
      title={t('coordinator.detailTitle')}
      connectionState={connectionState}
      navItems={[
        { to: '/coordinator', label: t('coordinator.navRequests'), icon: '📋', active: true },
      ]}
    >
      <div className="space-y-5">
        <Link
          to="/coordinator"
          className="inline-flex items-center gap-2 min-h-touch px-3 rounded-btn bg-surface-card hover:bg-black/5 text-ink font-semibold text-helper border border-ink/15 no-underline"
        >
          <span aria-hidden="true">←</span>
          <span>{t('coordinator.backToList')}</span>
        </Link>

        {loading ? (
          <div role="status" className="rounded-btn bg-surface-card p-6 text-center text-body">
            ⏳ {t('common.loading')}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={fetchDetail} />
        ) : detail ? (
          <>
            {actionSuccess && (
              <div
                role="status"
                className="rounded-btn border border-status-success bg-status-success/10 p-4 text-body font-semibold text-status-success"
              >
                ✅ {actionSuccess}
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

            <div className="rounded-btn border border-ink/15 bg-surface-card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-title text-ink">
                  🩸 {detail.bloodGroup === 'unknown' ? t('request.dontKnow') : detail.bloodGroup} ·{' '}
                  {detail.component === 'unknown'
                    ? t('request.dontKnow')
                    : t(`request.components.${detail.component}`, {
                        defaultValue: detail.component,
                      })}{' '}
                  · {t('banks.unitsCount', { count: detail.units || 1 })}
                </h2>
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-full bg-surface border border-ink/20 px-3 py-1 text-helper font-semibold text-ink">
                    {t(`track.statusValues.${detail.status}`, { defaultValue: detail.status })}
                  </span>
                  <span
                    className={`rounded-full border px-3 py-1 text-helper font-semibold ${
                      effectiveReviewStatus === 'unreviewed'
                        ? 'bg-status-warning/20 border-status-warning text-ink'
                        : effectiveReviewStatus === 'flagged'
                          ? 'bg-status-danger/15 border-status-danger text-status-danger'
                          : 'bg-status-success/15 border-status-success text-status-success'
                    }`}
                  >
                    {t(`coordinator.reviewStatus.${effectiveReviewStatus}`)}
                  </span>
                </div>
              </div>

              {detail.hospitalName && (
                <p className="text-body text-ink">🏥 {detail.hospitalName}</p>
              )}

              <p className="text-helper text-ink-secondary">
                {t('coordinator.createdVia')}: {detail.createdVia || 'form'}
                {detail.submittedBy?.type === 'helper' && detail.submittedBy?.helperName
                  ? ` · ${t('coordinator.helperLabel')}: ${detail.submittedBy.helperName}`
                  : ''}
              </p>

              {detail.contactPhone && (
                <div className="pt-1 flex flex-wrap items-center gap-3">
                  <span className="text-body font-semibold text-ink">📞 {detail.contactPhone}</span>
                  <a
                    href={`tel:${detail.contactPhone}`}
                    className="min-h-touch px-4 rounded-btn bg-brand-red hover:bg-brand-red-dark text-white font-bold text-helper inline-flex items-center gap-2 no-underline"
                  >
                    <span aria-hidden="true">📞</span>
                    <span>{t('banks.callBank')}</span>
                  </a>
                </div>
              )}

              {(canMarkReviewed || canFlagFake || canCancel) && (
                <div className="pt-2 flex flex-wrap gap-3">
                  {canMarkReviewed && (
                    <button
                      type="button"
                      onClick={() => setConfirmAction('reviewed')}
                      className="min-h-btn px-5 rounded-btn bg-status-success hover:opacity-95 text-white text-btn"
                    >
                      ✅ {t('coordinator.markReviewedButton')}
                    </button>
                  )}
                  {canFlagFake && (
                    <button
                      type="button"
                      onClick={() => setConfirmAction('flagged')}
                      className="min-h-btn px-5 rounded-btn border border-status-danger bg-surface hover:bg-status-danger/10 text-status-danger text-btn"
                    >
                      🚩 {t('coordinator.flagFakeButton')}
                    </button>
                  )}
                  {canCancel && (
                    <button
                      type="button"
                      onClick={() => setConfirmAction('cancel')}
                      className="min-h-btn px-5 rounded-btn border border-ink/25 bg-surface hover:bg-black/5 text-ink text-btn"
                    >
                      ✖ {t('coordinator.rejectButton')}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-btn border border-ink/15 bg-surface-card p-4 space-y-3">
                <h3 className="text-btn text-ink">{t('coordinator.bankResultsTitle')}</h3>
                {Array.isArray(detail.bankResults) && detail.bankResults.length > 0 ? (
                  <ul className="space-y-3">
                    {detail.bankResults.map((bank) => (
                      <li
                        key={bank.bloodBankId || bank.name}
                        className="rounded-btn bg-surface border border-ink/10 p-3 space-y-2"
                      >
                        <p className="font-bold text-ink">{bank.name}</p>
                        <StockBadge
                          badge={bank.stockBadge}
                          reportedUnits={bank.reportedUnits}
                          lastUpdated={bank.lastUpdated}
                        />
                        {bank.phone && (
                          <a
                            href={`tel:${bank.phone}`}
                            className="inline-flex items-center gap-1 text-helper text-status-info underline font-semibold"
                          >
                            📞 {t('banks.callBank')} ({bank.phone})
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-helper text-ink-secondary">{t('coordinator.noBankResults')}</p>
                )}
              </div>

              <form
                onSubmit={handleStatusSave}
                className="rounded-btn border border-ink/15 bg-surface-card p-4 space-y-3"
              >
                <h3 className="text-btn text-ink">{t('coordinator.updateStatusTitle')}</h3>

                <div>
                  <label
                    htmlFor="coord-next-status"
                    className="block text-helper font-semibold text-ink mb-1"
                  >
                    {t('track.statusLabel')}
                  </label>
                  <select
                    id="coord-next-status"
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value)}
                    className="w-full min-h-btn rounded-btn border border-ink/25 bg-surface px-3 text-body text-ink"
                  >
                    {COORDINATOR_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {t(`track.statusValues.${st}`, { defaultValue: st })}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="coord-status-note"
                    className="block text-helper font-semibold text-ink mb-1"
                  >
                    {t('coordinator.noteLabel')}
                  </label>
                  <input
                    id="coord-status-note"
                    type="text"
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    placeholder={t('coordinator.notePlaceholder')}
                    className="w-full min-h-btn rounded-btn border border-ink/25 bg-surface px-3 text-body text-ink"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full min-h-btn rounded-btn bg-brand-red hover:bg-brand-red-dark disabled:opacity-60 text-white text-btn px-4"
                >
                  {saving ? t('common.loading') : t('coordinator.saveStatusButton')}
                </button>
              </form>
            </div>

            <div className="rounded-btn border border-ink/15 bg-surface-card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-btn text-ink">{t('coordinator.potentialDonorsTitle')}</h3>
                <span className="rounded-full bg-status-info/10 text-status-info px-3 py-1 text-sm font-semibold">
                  {t('coordinator.potentialDonorLabel')}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="rounded-btn bg-surface border border-ink/10 p-2.5 text-center">
                  <p className="text-sm text-ink-secondary">{t('coordinator.donorPanel.sent')}</p>
                  <p className="text-btn text-ink" data-testid="coord-panel-sent">
                    {donorPanelCounts.sent}
                  </p>
                </div>
                <div className="rounded-btn bg-surface border border-status-success/30 p-2.5 text-center">
                  <p className="text-sm text-ink-secondary">
                    {t('coordinator.donorPanel.willing')}
                  </p>
                  <p className="text-btn text-status-success" data-testid="coord-panel-willing">
                    {donorPanelCounts.willing}
                  </p>
                </div>
                <div className="rounded-btn bg-surface border border-ink/10 p-2.5 text-center">
                  <p className="text-sm text-ink-secondary">
                    {t('coordinator.donorPanel.waiting')}
                  </p>
                  <p className="text-btn text-ink" data-testid="coord-panel-waiting">
                    {donorPanelCounts.waiting}
                  </p>
                </div>
                <div className="rounded-btn bg-surface border border-ink/10 p-2.5 text-center">
                  <p className="text-sm text-ink-secondary">
                    {t('coordinator.donorPanel.unavailable')}
                  </p>
                  <p className="text-btn text-ink" data-testid="coord-panel-unavailable">
                    {donorPanelCounts.unavailable}
                  </p>
                </div>
              </div>
              {donorMatches.length > 0 ? (
                <ul className="space-y-2">
                  {donorMatches.map((match, idx) => (
                    <li
                      key={match.donorId || idx}
                      className="rounded-btn bg-surface border border-ink/10 p-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <p className="font-bold text-ink">
                          ❤️ {t('coordinator.potentialDonorItem', { index: idx + 1 })} ·{' '}
                          {match.bloodGroup}
                          {typeof match.distanceKm === 'number' ? ` · ${match.distanceKm} km` : ''}
                        </p>
                        <p className="text-helper text-ink-secondary">
                          {t(`donor.matchStatuses.${match.status}`, {
                            defaultValue: match.status,
                          })}
                          {match.generalArea ? ` · ${match.generalArea}` : ''}
                        </p>
                      </div>
                      {match.phone && (
                        <a
                          href={`tel:${match.phone}`}
                          className="min-h-touch px-4 rounded-btn bg-brand-red hover:bg-brand-red-dark text-white font-bold text-helper inline-flex items-center gap-2 no-underline"
                        >
                          <span aria-hidden="true">📞</span>
                          <span>
                            {t('banks.callBank')} ({match.phone})
                          </span>
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-helper text-ink-secondary">{t('coordinator.noDonorMatches')}</p>
              )}
            </div>

            <div className="rounded-btn border border-ink/15 bg-surface-card p-4 space-y-3">
              <h3 className="text-btn text-ink">{t('coordinator.timelineTitle')}</h3>
              {Array.isArray(detail.timeline) && detail.timeline.length > 0 ? (
                <ul className="space-y-2">
                  {detail.timeline.map((entry, idx) => (
                    <li
                      key={entry._id || `${entry.action}-${idx}`}
                      className="rounded-btn bg-surface border border-ink/10 px-3 py-2 text-helper flex flex-wrap items-center justify-between gap-2"
                    >
                      <span className="font-semibold text-ink">
                        {entry.action}
                        {entry.after?.status
                          ? ` → ${t(`track.statusValues.${entry.after.status}`, { defaultValue: entry.after.status })}`
                          : ''}
                      </span>
                      <span className="text-ink-secondary">
                        {entry.role} ·{' '}
                        {entry.timestamp
                          ? new Date(entry.timestamp).toLocaleTimeString(
                              i18n.resolvedLanguage || 'en-IN',
                              { hour: '2-digit', minute: '2-digit' }
                            )
                          : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-helper text-ink-secondary">{t('coordinator.noTimeline')}</p>
              )}
            </div>

            <MockDevPanel requestId={id} onDataChanged={fetchDetail} />
          </>
        ) : null}
      </div>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction === 'reviewed'
            ? t('coordinator.reviewConfirmTitle')
            : confirmAction === 'flagged'
              ? t('coordinator.flagConfirmTitle')
              : t('coordinator.rejectConfirmTitle')
        }
        message={
          confirmAction === 'reviewed'
            ? t('coordinator.reviewConfirmMessage')
            : confirmAction === 'flagged'
              ? t('coordinator.flagConfirmMessage')
              : t('coordinator.rejectConfirmMessage')
        }
        onConfirm={handleConfirmedAction}
        onCancel={() => setConfirmAction(null)}
      />
    </StaffLayout>
  );
}

export default RequestDetailView;
