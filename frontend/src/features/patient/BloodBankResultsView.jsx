import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import StockBadge from '../../components/ui/StockBadge';
import BigButton from '../../components/ui/BigButton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorState from '../../components/ui/ErrorState';

const LazyBloodBankMap = lazy(() => import('./BloodBankMap'));

/**
 * Shared Blood Bank Results display (A12 in UI_UX.md) with List/Map toggle,
 * StockBadge, Call + Directions links, mandatory "reported stock" warning, and Find Donors CTA.
 */
export function BloodBankResultsView({
  banks = [],
  loading = false,
  error = '',
  centerLat,
  centerLng,
  onRetry,
  onHelp,
  onFindDonors,
}) {
  const { t } = useTranslation();
  const [viewMode, setViewMode] = useState('list');
  const [slowLoading, setSlowLoading] = useState(false);

  useEffect(() => {
    if (!loading) {
      setSlowLoading(false);
      return undefined;
    }
    const timer = setTimeout(() => setSlowLoading(true), 4000);
    return () => clearTimeout(timer);
  }, [loading]);

  const hasGreenBank = banks.some((b) => b.stockBadge === 'green');

  if (loading) {
    return (
      <div
        role="status"
        className="rounded-btn bg-surface-card p-6 text-center space-y-2 text-body text-ink"
      >
        <p>⏳ {t('common.loading')}</p>
        {slowLoading && (
          <p className="text-helper text-status-offline font-semibold">{t('common.slowNetwork')}</p>
        )}
      </div>
    );
  }

  if (error) {
    return <ErrorState message={error} onRetry={onRetry} onHelp={onHelp} />;
  }

  return (
    <div className="space-y-4">
      <div
        role="note"
        className="rounded-btn bg-status-warning/25 border border-status-warning p-3 text-helper font-semibold text-ink"
      >
        ⚠️ {t('banks.reportedWarning')}
      </div>

      {banks.length > 0 && (
        <div
          role="tablist"
          aria-label={t('banks.viewModeLabel')}
          className="grid grid-cols-2 gap-2 rounded-btn bg-surface-card p-1 border border-ink/15"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'list'}
            onClick={() => setViewMode('list')}
            className={`min-h-touch rounded-lg font-semibold text-body ${
              viewMode === 'list' ? 'bg-brand-red text-white' : 'text-ink hover:bg-black/5'
            }`}
          >
            📋 {t('banks.listView')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'map'}
            onClick={() => setViewMode('map')}
            className={`min-h-touch rounded-lg font-semibold text-body ${
              viewMode === 'map' ? 'bg-brand-red text-white' : 'text-ink hover:bg-black/5'
            }`}
          >
            🗺️ {t('banks.mapView')}
          </button>
        </div>
      )}

      {banks.length === 0 ? (
        <EmptyState
          icon="🏥"
          message={t('banks.emptyMessage')}
          actionLabel={onRetry ? t('common.retry') : undefined}
          onAction={onRetry}
        />
      ) : viewMode === 'map' ? (
        <Suspense
          fallback={
            <div className="rounded-btn bg-surface-card p-6 text-center text-body">
              {t('common.loading')}
            </div>
          }
        >
          <LazyBloodBankMap banks={banks} centerLat={centerLat} centerLng={centerLng} />
        </Suspense>
      ) : (
        <ul className="space-y-3">
          {banks.map((bank) => {
            const lat = bank.directions?.lat ?? bank.location?.coordinates?.[1];
            const lng = bank.directions?.lng ?? bank.location?.coordinates?.[0];
            const directionsUrl =
              typeof lat === 'number' && typeof lng === 'number'
                ? `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`
                : null;

            return (
              <li
                key={bank.bloodBankId || bank.name}
                className="rounded-btn border border-ink/15 bg-surface-card p-4 space-y-3"
              >
                <div className="space-y-1">
                  <h3 className="text-btn text-ink">🏥 {bank.name}</h3>
                  {typeof bank.distanceKm === 'number' && (
                    <p className="text-helper text-ink-secondary">
                      📍 {t('banks.distanceKm', { distance: bank.distanceKm.toFixed(1) })}
                    </p>
                  )}
                </div>

                <StockBadge
                  badge={bank.stockBadge}
                  reportedUnits={bank.reportedUnits}
                  lastUpdated={bank.lastUpdated}
                />

                <div className="grid grid-cols-2 gap-2 pt-1">
                  {bank.phone ? (
                    <a
                      href={`tel:${bank.phone}`}
                      className="min-h-btn rounded-btn bg-brand-red hover:bg-brand-red-dark text-white font-bold text-helper flex items-center justify-center gap-2 px-3 no-underline"
                    >
                      <span aria-hidden="true">📞</span>
                      <span>{t('banks.callBank')}</span>
                    </a>
                  ) : (
                    <span className="min-h-btn rounded-btn bg-surface border border-ink/15 text-ink-secondary text-helper flex items-center justify-center px-3">
                      {t('banks.noPhone')}
                    </span>
                  )}

                  {directionsUrl && (
                    <a
                      href={directionsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-btn rounded-btn bg-surface hover:bg-black/5 text-ink font-bold text-helper border border-ink/20 flex items-center justify-center gap-2 px-3 no-underline"
                    >
                      <span aria-hidden="true">🧭</span>
                      <span>{t('banks.directions')}</span>
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {onFindDonors && (
        <div className="pt-2">
          <BigButton
            icon="❤️"
            label={t('banks.findDonorsCta')}
            variant={hasGreenBank ? 'secondary' : 'primary'}
            onClick={onFindDonors}
          />
        </div>
      )}
    </div>
  );
}

export default BloodBankResultsView;
