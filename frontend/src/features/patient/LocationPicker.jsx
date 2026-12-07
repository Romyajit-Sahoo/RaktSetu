import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ODISHA_DISTRICTS, resolveOdishaPin } from '../../utils/odishaLocations';

/**
 * Captures a GeoJSON Point via GPS, Odisha PIN code, or district selector.
 */
export function LocationPicker({ idPrefix, title, subtitle, value, onChange }) {
  const { t } = useTranslation();
  const [pinInput, setPinInput] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [localError, setLocalError] = useState('');

  const handleUseGps = () => {
    setLocalError('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocalError(t('location.gpsUnavailable'));
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        onChange({
          label: t('location.gpsCaptured'),
          point: {
            type: 'Point',
            coordinates: [pos.coords.longitude, pos.coords.latitude],
          },
        });
      },
      () => {
        setGpsLoading(false);
        setLocalError(t('location.gpsDenied'));
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handlePinLookup = () => {
    setLocalError('');
    const resolved = resolveOdishaPin(pinInput);
    if (!resolved) {
      setLocalError(t('location.pinInvalid'));
      return;
    }
    onChange(resolved);
  };

  const handleDistrictChange = (districtId) => {
    setLocalError('');
    setSelectedDistrict(districtId);
    const match = ODISHA_DISTRICTS.find((d) => d.id === districtId);
    if (match) {
      onChange({
        label: t(match.labelKey),
        point: match.point,
      });
    }
  };

  return (
    <div className="rounded-btn border border-ink/15 bg-surface-card p-4 space-y-3">
      <div>
        <h2 className="text-body font-bold text-ink">{title}</h2>
        {subtitle && <p className="text-helper text-ink-secondary">{subtitle}</p>}
      </div>

      {value?.label && (
        <div
          role="status"
          className="rounded-btn bg-status-success/10 border border-status-success/40 px-3 py-2 text-helper font-semibold text-status-success"
        >
          📍 {t('location.selectedLabel')}: {value.label}
        </div>
      )}

      {localError && (
        <p role="alert" className="text-helper font-semibold text-status-danger">
          {localError}
        </p>
      )}

      <button
        type="button"
        onClick={handleUseGps}
        disabled={gpsLoading}
        className="w-full min-h-btn rounded-btn border border-ink/20 bg-surface hover:bg-black/5 text-ink font-semibold text-body px-4 flex items-center justify-center gap-2 disabled:opacity-60"
      >
        <span aria-hidden="true">📍</span>
        <span>{gpsLoading ? t('common.loading') : t('location.useGps')}</span>
      </button>

      <div className="flex gap-2">
        <label htmlFor={`${idPrefix}-pin`} className="sr-only">
          {t('location.pinLabel')}
        </label>
        <input
          id={`${idPrefix}-pin`}
          type="text"
          inputMode="numeric"
          maxLength={6}
          value={pinInput}
          onChange={(e) => setPinInput(e.target.value)}
          placeholder={t('location.pinPlaceholder')}
          className="flex-1 min-h-btn rounded-btn border border-ink/25 bg-surface px-3 text-body text-ink"
        />
        <button
          type="button"
          onClick={handlePinLookup}
          className="min-h-btn px-4 rounded-btn bg-brand-red hover:bg-brand-red-dark text-white font-semibold text-helper"
        >
          {t('location.applyPin')}
        </button>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-district`}
          className="block text-helper font-semibold text-ink mb-1"
        >
          {t('location.chooseDistrict')}
        </label>
        <select
          id={`${idPrefix}-district`}
          value={selectedDistrict}
          onChange={(e) => handleDistrictChange(e.target.value)}
          className="w-full min-h-btn rounded-btn border border-ink/25 bg-surface px-3 text-body text-ink"
        >
          <option value="">{t('location.districtPlaceholder')}</option>
          {ODISHA_DISTRICTS.map((d) => (
            <option key={d.id} value={d.id}>
              {t(d.labelKey)}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export default LocationPicker;
