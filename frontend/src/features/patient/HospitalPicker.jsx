import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchHospitals } from '../../services/request.service';
import OptionCard from '../../components/ui/OptionCard';
import BigButton from '../../components/ui/BigButton';

/**
 * Hospital selection step (A5.4): searches backend hospitals and allows "Not listed" custom entry.
 */
export function HospitalPicker({ selectedHospital, onSelectHospital }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [hospitals, setHospitals] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const [customName, setCustomName] = useState(
    selectedHospital && !selectedHospital.hospitalId ? selectedHospital.name || '' : ''
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    searchHospitals({ q: query })
      .then((list) => {
        if (active) {
          setHospitals(Array.isArray(list) ? list : []);
        }
      })
      .catch(() => {
        if (active) setHospitals([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query]);

  const handleCustomSubmit = (e) => {
    e.preventDefault();
    const trimmed = customName.trim();
    if (!trimmed) return;
    onSelectHospital({
      hospitalId: null,
      name: trimmed,
      location: null,
    });
  };

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="hospital-search" className="block text-body font-semibold text-ink mb-1.5">
          {t('request.hospitalSearchLabel')}
        </label>
        <input
          id="hospital-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('request.hospitalSearchPlaceholder')}
          className="w-full min-h-btn rounded-btn border border-ink/25 bg-surface px-4 text-body text-ink"
        />
      </div>

      {loading && (
        <p role="status" className="text-helper text-ink-secondary">
          {t('common.loading')}
        </p>
      )}

      {!loading && hospitals.length > 0 && (
        <div className="space-y-2">
          {hospitals.map((hosp) => {
            const id = hosp.hospitalId || hosp._id || hosp.id;
            return (
              <OptionCard
                key={id || hosp.name}
                icon="🏥"
                label={hosp.name}
                description={hosp.city || hosp.address}
                selected={selectedHospital?.hospitalId === id}
                onClick={() =>
                  onSelectHospital({
                    hospitalId: id,
                    name: hosp.name,
                    location: hosp.location || null,
                  })
                }
              />
            );
          })}
        </div>
      )}

      <OptionCard
        icon="✏️"
        label={t('request.hospitalNotListed')}
        description={t('request.hospitalNotListedDesc')}
        selected={showCustom}
        onClick={() => setShowCustom((prev) => !prev)}
      />

      {showCustom && (
        <form
          onSubmit={handleCustomSubmit}
          className="space-y-3 rounded-btn bg-surface-card p-4 border border-ink/15"
        >
          <label
            htmlFor="custom-hospital-name"
            className="block text-helper font-semibold text-ink"
          >
            {t('request.customHospitalLabel')}
          </label>
          <input
            id="custom-hospital-name"
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder={t('request.customHospitalPlaceholder')}
            className="w-full min-h-btn rounded-btn border border-ink/25 bg-surface px-4 text-body text-ink"
          />
          <BigButton type="submit" label={t('common.continue')} disabled={!customName.trim()} />
        </form>
      )}
    </div>
  );
}

export default HospitalPicker;
