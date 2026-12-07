import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import StaffLayout from '../../components/layout/StaffLayout';
import EmptyState from '../../components/ui/EmptyState';
import ErrorState from '../../components/ui/ErrorState';
import {
  approvePendingEntity,
  getAdminAuditLogs,
  getPendingApprovals,
} from '../../services/admin.service';
import { getErrorMessage } from '../../utils/errorHandler';

/**
 * Admin dashboard (C3 in UI_UX.md): pending hospital/blood-bank/staff approvals
 * and filterable non-PII audit log viewer.
 */
export function AdminDashboard() {
  const { t, i18n } = useTranslation();

  const [pending, setPending] = useState({ users: [], hospitals: [], bloodBanks: [] });
  const [auditLogs, setAuditLogs] = useState([]);
  const [actionFilter, setActionFilter] = useState('');
  const [actorFilter, setActorFilter] = useState('');
  const [entityIdFilter, setEntityIdFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [savingId, setSavingId] = useState('');

  const fetchAll = useCallback(async () => {
    setError('');
    try {
      const [pendingData, logsData] = await Promise.all([
        getPendingApprovals(),
        getAdminAuditLogs({
          action: actionFilter.trim() || undefined,
          actor: actorFilter.trim() || undefined,
          entityId: entityIdFilter.trim() || undefined,
        }),
      ]);
      setPending({
        users: Array.isArray(pendingData?.users) ? pendingData.users : [],
        hospitals: Array.isArray(pendingData?.hospitals) ? pendingData.hospitals : [],
        bloodBanks: Array.isArray(pendingData?.bloodBanks) ? pendingData.bloodBanks : [],
      });
      setAuditLogs(Array.isArray(logsData?.items) ? logsData.items : []);
    } catch (err) {
      setError(getErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  }, [actionFilter, actorFilter, entityIdFilter, t]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handleDecision = async (id, entityType, approved) => {
    if (savingId) return;
    setSavingId(id);
    setActionError('');
    setActionMessage('');
    try {
      await approvePendingEntity(id, { approved, entityType });
      setActionMessage(approved ? t('admin.approvedSuccess') : t('admin.rejectedSuccess'));
      await fetchAll();
    } catch (err) {
      setActionError(getErrorMessage(err, t));
    } finally {
      setSavingId('');
    }
  };

  const pendingItems = [
    ...pending.hospitals.map((h) => ({ ...h, kindLabel: t('admin.kinds.hospital') })),
    ...pending.bloodBanks.map((b) => ({ ...b, kindLabel: t('admin.kinds.bloodbank') })),
    ...pending.users.map((u) => ({
      ...u,
      kindLabel: t(`auth.roles.${u.role}`, { defaultValue: u.role }),
    })),
  ];

  const handleFilterSubmit = (e) => {
    e.preventDefault();
    fetchAll();
  };

  return (
    <StaffLayout
      title={t('routes.admin.title')}
      connectionState="connected"
      navItems={[{ to: '/admin', label: t('admin.navApprovals'), icon: '🛡️', active: true }]}
    >
      {loading ? (
        <div role="status" className="rounded-btn bg-surface-card p-6 text-center text-body">
          ⏳ {t('common.loading')}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={fetchAll} />
      ) : (
        <div className="space-y-6">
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
            <h2 className="text-btn text-ink">
              {t('admin.pendingTitle')} ({pendingItems.length})
            </h2>
            {pendingItems.length === 0 ? (
              <EmptyState icon="✅" message={t('admin.noPending')} />
            ) : (
              <ul className="space-y-3">
                {pendingItems.map((item) => (
                  <li
                    key={`${item.entityType}-${item.id}`}
                    className="rounded-btn border border-ink/15 bg-surface-card p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-btn text-ink">
                        {item.name} ({item.kindLabel})
                      </p>
                      {item.city && <p className="text-helper text-ink-secondary">{item.city}</p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={savingId === item.id}
                        onClick={() => handleDecision(item.id, item.entityType, true)}
                        className="min-h-touch px-4 rounded-btn bg-status-success hover:opacity-95 text-white font-bold text-helper"
                      >
                        ✅ {t('admin.approveButton')}
                      </button>
                      <button
                        type="button"
                        disabled={savingId === item.id}
                        onClick={() => handleDecision(item.id, item.entityType, false)}
                        className="min-h-touch px-4 rounded-btn border border-status-danger bg-surface hover:bg-status-danger/10 text-status-danger font-bold text-helper"
                      >
                        ✖ {t('admin.rejectButton')}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-btn border border-ink/15 bg-surface-card p-4 space-y-4">
            <h2 className="text-btn text-ink">{t('admin.auditTitle')}</h2>

            <form
              onSubmit={handleFilterSubmit}
              className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
            >
              <div>
                <label
                  htmlFor="audit-action-filter"
                  className="block text-helper font-semibold text-ink mb-1"
                >
                  {t('admin.actionFilter')}
                </label>
                <input
                  id="audit-action-filter"
                  type="text"
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value)}
                  placeholder="request.verified"
                  className="w-full min-h-touch rounded-btn border border-ink/25 bg-surface px-3 text-body text-ink"
                />
              </div>
              <div>
                <label
                  htmlFor="audit-actor-filter"
                  className="block text-helper font-semibold text-ink mb-1"
                >
                  {t('admin.actorFilter')}
                </label>
                <input
                  id="audit-actor-filter"
                  type="text"
                  value={actorFilter}
                  onChange={(e) => setActorFilter(e.target.value)}
                  placeholder="guest / userId"
                  className="w-full min-h-touch rounded-btn border border-ink/25 bg-surface px-3 text-body text-ink"
                />
              </div>
              <div>
                <label
                  htmlFor="audit-entity-filter"
                  className="block text-helper font-semibold text-ink mb-1"
                >
                  {t('admin.entityFilter')}
                </label>
                <input
                  id="audit-entity-filter"
                  type="text"
                  value={entityIdFilter}
                  onChange={(e) => setEntityIdFilter(e.target.value)}
                  placeholder="entityId"
                  className="w-full min-h-touch rounded-btn border border-ink/25 bg-surface px-3 text-body text-ink"
                />
              </div>
              <button
                type="submit"
                className="min-h-touch px-4 rounded-btn bg-brand-red hover:bg-brand-red-dark text-white font-bold text-helper"
              >
                {t('admin.applyFilters')}
              </button>
            </form>

            {auditLogs.length === 0 ? (
              <p className="text-helper text-ink-secondary">{t('coordinator.noTimeline')}</p>
            ) : (
              <ul className="space-y-2">
                {auditLogs.map((entry, idx) => (
                  <li
                    key={`${entry.action}-${entry.entityId}-${idx}`}
                    className="rounded-btn bg-surface border border-ink/10 px-3 py-2 text-helper flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="font-semibold text-ink">
                      {entry.action} · {entry.entity} ({entry.entityId})
                    </span>
                    <span className="text-ink-secondary">
                      {entry.role} ({entry.actor}) ·{' '}
                      {entry.timestamp
                        ? new Date(entry.timestamp).toLocaleString(i18n.resolvedLanguage || 'en-IN')
                        : ''}
                    </span>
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

export default AdminDashboard;
