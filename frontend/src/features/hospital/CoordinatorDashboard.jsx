import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import StaffLayout from '../../components/layout/StaffLayout';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import EmptyState from '../../components/ui/EmptyState';
import ErrorState from '../../components/ui/ErrorState';
import MockDevPanel from '../../components/dev/MockDevPanel';
import { useSocket } from '../../hooks/useSocket';
import {
  listCoordinatorRequests,
  reviewCoordinatorRequest,
} from '../../services/coordinator.service';
import { getAuthSession } from '../../utils/authStorage';
import { URGENCY_PRIORITY } from '../../utils/constants';
import { getErrorMessage } from '../../utils/errorHandler';

const URGENCY_BADGES = {
  critical: {
    icon: '🔴',
    classes: 'bg-status-danger/15 text-status-danger border-status-danger/40',
  },
  urgent: {
    icon: '🟠',
    classes: 'bg-status-offline/15 text-status-offline border-status-offline/40',
  },
  planned: { icon: '🔵', classes: 'bg-status-info/15 text-status-info border-status-info/40' },
};

const FILTER_GROUPS = {
  all: null,
  needs_verification: new Set(['submitted', 'awaiting_verification']),
  in_progress: new Set([
    'verified',
    'bank_search',
    'donor_search',
    'donor_responded',
    'hospital_coordination',
    'medical_screening',
    'escalated',
  ]),
  closed: new Set(['fulfilled', 'cancelled', 'closed']),
};

function getRequestId(req) {
  return req?.requestId || req?._id || req?.id;
}

/**
 * Hospital Coordinator Dashboard (C1 in UI_UX.md) with live Socket.IO updates,
 * urgency-first sorting, status filters, and quick verification.
 */
export function CoordinatorDashboard() {
  const { t, i18n } = useTranslation();
  const session = getAuthSession();

  const [requests, setRequests] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [highlightedIds, setHighlightedIds] = useState(() => new Set());
  const [reviewAction, setReviewAction] = useState(null);
  const [reviewing, setReviewing] = useState(false);
  const [escalationNotice, setEscalationNotice] = useState(false);

  const fetchRequests = useCallback(async () => {
    setError('');
    try {
      const data = await listCoordinatorRequests();
      const rows = Array.isArray(data) ? data : data?.requests || data?.items || [];
      setRequests(rows);
    } catch (err) {
      setError(getErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const socketEvents = useMemo(
    () => ({
      'request:created': (payload) => {
        const id = getRequestId(payload);
        if (!id) return;
        setRequests((prev) => {
          if (prev.some((r) => getRequestId(r) === id)) {
            return prev;
          }
          return [
            {
              ...payload,
              status: payload.status || 'awaiting_verification',
              createdAt: payload.createdAt || new Date().toISOString(),
            },
            ...prev,
          ];
        });
        setHighlightedIds((prev) => {
          const next = new Set(prev);
          next.add(id);
          return next;
        });
      },
      'status:changed': (payload) => {
        const id = getRequestId(payload);
        if (!id) return;
        setRequests((prev) =>
          prev.map((r) =>
            getRequestId(r) === id
              ? { ...r, status: payload.status, updatedAt: payload.updatedAt || r.updatedAt }
              : r
          )
        );
      },
      'escalation:triggered': (payload) => {
        const id = getRequestId(payload);
        setEscalationNotice(true);
        if (!id) return;
        setRequests((prev) =>
          prev.map((r) => (getRequestId(r) === id ? { ...r, status: 'escalated' } : r))
        );
      },
      'alerts:sent': () => {
        fetchRequests();
      },
      'donor:response': () => {
        fetchRequests();
      },
      'request:flagged': () => {
        fetchRequests();
      },
    }),
    [fetchRequests]
  );

  const { connectionState } = useSocket({
    enabled: Boolean(session?.accessToken),
    token: session?.accessToken,
    events: socketEvents,
    onReconnect: fetchRequests,
  });

  const filteredAndSorted = useMemo(() => {
    const allowedSet = FILTER_GROUPS[filter];
    const filtered =
      filter === 'needs_verification'
        ? requests.filter(
            (r) =>
              r.reviewStatus === 'unreviewed' ||
              (!r.reviewStatus && FILTER_GROUPS.needs_verification.has(r.status))
          )
        : allowedSet
          ? requests.filter((r) => allowedSet.has(r.status))
          : requests;

    return [...filtered].sort((a, b) => {
      const pa = URGENCY_PRIORITY[a.urgency] ?? 99;
      const pb = URGENCY_PRIORITY[b.urgency] ?? 99;
      if (pa !== pb) return pa - pb;
      const ta = new Date(a.createdAt || 0).getTime();
      const tb = new Date(b.createdAt || 0).getTime();
      return ta - tb;
    });
  }, [requests, filter]);

  const handleConfirmReview = async () => {
    if (!reviewAction?.id || reviewing) return;
    setReviewing(true);
    setActionError('');
    try {
      const updated = await reviewCoordinatorRequest(reviewAction.id, {
        reviewStatus: reviewAction.reviewStatus,
      });
      setRequests((prev) =>
        prev.map((r) =>
          getRequestId(r) === reviewAction.id
            ? {
                ...r,
                reviewStatus: updated?.reviewStatus || reviewAction.reviewStatus,
                status:
                  updated?.status ||
                  (reviewAction.reviewStatus === 'flagged' ? 'cancelled' : r.status),
              }
            : r
        )
      );
      setReviewAction(null);
    } catch (err) {
      setActionError(getErrorMessage(err, t));
      setReviewAction(null);
    } finally {
      setReviewing(false);
    }
  };

  return (
    <StaffLayout
      title={t('routes.coordinator.title')}
      connectionState={connectionState}
      navItems={[
        { to: '/coordinator', label: t('coordinator.navRequests'), icon: '📋', active: true },
      ]}
    >
      <div className="space-y-5">
        <div
          role="tablist"
          aria-label={t('coordinator.filterLabel')}
          className="flex flex-wrap gap-2"
        >
          {Object.keys(FILTER_GROUPS).map((key) => {
            const active = filter === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(key)}
                className={`min-h-touch px-4 rounded-btn border font-semibold text-helper transition-colors ${
                  active
                    ? 'bg-brand-red text-white border-brand-red'
                    : 'bg-surface-card text-ink border-ink/15 hover:bg-black/5'
                }`}
              >
                {t(`coordinator.filters.${key}`)}
              </button>
            );
          })}
        </div>

        {escalationNotice && (
          <div
            role="alert"
            className="rounded-btn border border-status-danger bg-status-danger/10 p-4 text-body font-semibold text-status-danger"
          >
            ⚠️ {t('coordinator.escalationAlert')}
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

        {loading ? (
          <div role="status" className="rounded-btn bg-surface-card p-6 text-center text-body">
            ⏳ {t('common.loading')}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={fetchRequests} />
        ) : filteredAndSorted.length === 0 ? (
          <EmptyState icon="📋" message={t('coordinator.emptyRequests')} />
        ) : (
          <ul className="space-y-3">
            {filteredAndSorted.map((req) => {
              const id = getRequestId(req);
              const urgencyCfg = URGENCY_BADGES[req.urgency] || URGENCY_BADGES.urgent;
              const effectiveReview =
                req.reviewStatus ||
                (req.status === 'awaiting_verification' || req.status === 'submitted'
                  ? 'unreviewed'
                  : 'reviewed');
              const isUnreviewed = effectiveReview === 'unreviewed';
              const isFlagged = effectiveReview === 'flagged';
              const isHighlighted = highlightedIds.has(id);
              const alertSummary = req.alertSummary || null;

              return (
                <li
                  key={id}
                  className={`rounded-btn border p-4 bg-surface-card space-y-3 ${
                    isHighlighted ? 'border-brand-red ring-2 ring-brand-red/30' : 'border-ink/15'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-bold ${urgencyCfg.classes}`}
                      >
                        <span aria-hidden="true">{urgencyCfg.icon}</span>
                        <span>{t(`coordinator.urgency.${req.urgency || 'urgent'}`)}</span>
                      </span>
                      {isUnreviewed && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-status-warning/20 border border-status-warning px-3 py-1 text-sm font-bold text-ink">
                          ⚠️ {t('coordinator.reviewStatus.unreviewed')}
                        </span>
                      )}
                      {req.status === 'escalated' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-status-danger text-white px-3 py-1 text-sm font-bold">
                          ⚠️ {t('coordinator.escalatedBadge')}
                        </span>
                      )}
                    </div>

                    <span className="text-helper text-ink-secondary">
                      {req.createdAt
                        ? new Date(req.createdAt).toLocaleTimeString(
                            i18n.resolvedLanguage || 'en-IN',
                            { hour: '2-digit', minute: '2-digit' }
                          )
                        : ''}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <p className="text-btn text-ink">
                      🩸 {req.bloodGroup === 'unknown' ? t('request.dontKnow') : req.bloodGroup} ·{' '}
                      {req.component === 'unknown'
                        ? t('request.dontKnow')
                        : t(`request.components.${req.component}`, {
                            defaultValue: req.component,
                          })}{' '}
                      · {t('banks.unitsCount', { count: req.units || 1 })}
                    </p>
                    {(req.hospitalName || req.hospital?.name) && (
                      <p className="text-helper text-ink-secondary">
                        🏥 {req.hospitalName || req.hospital?.name}
                      </p>
                    )}
                    <p className="text-helper font-semibold text-ink">
                      {t('track.statusLabel')}:{' '}
                      {t(`track.statusValues.${req.status}`, { defaultValue: req.status })}
                    </p>
                    {alertSummary && alertSummary.sent > 0 && (
                      <p className="text-helper text-ink-secondary">
                        🔔 {t('coordinator.alertSummaryLine', alertSummary)}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {isUnreviewed && (
                      <button
                        type="button"
                        onClick={() => setReviewAction({ id, reviewStatus: 'reviewed' })}
                        className="min-h-touch px-4 rounded-btn bg-status-success hover:opacity-95 text-white font-bold text-helper"
                      >
                        ✅ {t('coordinator.markReviewedButton')}
                      </button>
                    )}
                    {!isFlagged && !['fulfilled', 'cancelled', 'closed'].includes(req.status) && (
                      <button
                        type="button"
                        onClick={() => setReviewAction({ id, reviewStatus: 'flagged' })}
                        className="min-h-touch px-4 rounded-btn border border-status-danger bg-surface hover:bg-status-danger/10 text-status-danger font-bold text-helper"
                      >
                        🚩 {t('coordinator.flagFakeButton')}
                      </button>
                    )}
                    <Link
                      to={`/coordinator/requests/${encodeURIComponent(id)}`}
                      className="min-h-touch px-4 rounded-btn border border-ink/20 bg-surface hover:bg-black/5 text-ink font-bold text-helper inline-flex items-center no-underline"
                    >
                      {t('coordinator.openButton')}
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <MockDevPanel onDataChanged={fetchRequests} />
      </div>

      <ConfirmDialog
        open={Boolean(reviewAction)}
        title={
          reviewAction?.reviewStatus === 'flagged'
            ? t('coordinator.flagConfirmTitle')
            : t('coordinator.reviewConfirmTitle')
        }
        message={
          reviewAction?.reviewStatus === 'flagged'
            ? t('coordinator.flagConfirmMessage')
            : t('coordinator.reviewConfirmMessage')
        }
        onConfirm={handleConfirmReview}
        onCancel={() => setReviewAction(null)}
      />
    </StaffLayout>
  );
}

export default CoordinatorDashboard;
