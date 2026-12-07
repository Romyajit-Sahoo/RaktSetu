import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BloodBankResultsView from '../features/patient/BloodBankResultsView';
import LocationPicker from '../features/patient/LocationPicker';
import { usePatientFrame } from '../hooks/usePatientFrame';
import { searchBloodBanks } from '../services/request.service';
import { BLOOD_GROUPS } from '../utils/constants';
import { getErrorMessage } from '../utils/errorHandler';
import { DEFAULT_ODISHA_POINT } from '../utils/odishaLocations';

/**
 * Public blood-bank search page (/banks) with optional blood group filter and location picker.
 */
export function BanksPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { openHelp } = usePatientFrame(t('routes.banks.subtitle'));

  const [bloodGroup, setBloodGroup] = useState('');
  const [location, setLocation] = useState({
    label: t('location.districts.khordha'),
    point: DEFAULT_ODISHA_POINT,
  });
  const [banks, setBanks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchBanks = async () => {
    const coords = location?.point?.coordinates || DEFAULT_ODISHA_POINT.coordinates;
    setLoading(true);
    setError('');
    try {
      const list = await searchBloodBanks({
        bloodGroup: bloodGroup || undefined,
        lng: coords[0],
        lat: coords[1],
      });
      setBanks(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(getErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBanks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bloodGroup, location]);

  const coords = location?.point?.coordinates || DEFAULT_ODISHA_POINT.coordinates;

  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <h1 className="text-title text-ink">{t('routes.banks.title')}</h1>
        <p className="text-body text-ink-secondary">{t('routes.banks.subtitle')}</p>
      </div>

      <div className="space-y-2">
        <label htmlFor="banks-group-filter" className="block text-helper font-semibold text-ink">
          {t('banks.filterBloodGroup')}
        </label>
        <select
          id="banks-group-filter"
          value={bloodGroup}
          onChange={(e) => setBloodGroup(e.target.value)}
          className="w-full min-h-btn rounded-btn border border-ink/25 bg-surface px-4 text-body text-ink"
        >
          <option value="">{t('banks.allBloodGroups')}</option>
          {BLOOD_GROUPS.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </div>

      <LocationPicker
        idPrefix="banks-loc"
        title={t('location.searchNearTitle')}
        value={location}
        onChange={setLocation}
      />

      <BloodBankResultsView
        banks={banks}
        loading={loading}
        error={error}
        centerLat={coords[1]}
        centerLng={coords[0]}
        onRetry={fetchBanks}
        onHelp={openHelp}
        onFindDonors={() => navigate('/request')}
      />
    </section>
  );
}

export default BanksPage;
