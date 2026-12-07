import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BigButton from '../../components/ui/BigButton';
import OptionCard from '../../components/ui/OptionCard';
import InfoCard from '../../components/ui/InfoCard';
import ErrorState from '../../components/ui/ErrorState';
import AudioButton from '../../components/voice/AudioButton';
import { usePatientFrame } from '../../hooks/usePatientFrame';
import { BLOOD_COMPONENTS, BLOOD_GROUPS, QUICK_UNIT_OPTIONS } from '../../utils/constants';
import { DEFAULT_ODISHA_POINT, ODISHA_DISTRICTS } from '../../utils/odishaLocations';
import { createBloodRequest, searchBloodBanks } from '../../services/request.service';
import { getErrorMessage, normalizeApiError } from '../../utils/errorHandler';
import { saveOfflineDraft } from '../../offline/draftsDb';
import { syncPendingDrafts } from '../../offline/syncService';
import HospitalPicker from './HospitalPicker';
import LocationPicker from './LocationPicker';
import BloodBankResultsView from './BloodBankResultsView';
import SpeakScreen from './SpeakScreen';
import SlipUploadScreen from './SlipUploadScreen';
import HelperModeScreen from './HelperModeScreen';
import FindDonorsView from './FindDonorsView';

const AI_QUESTION_STEPS = new Set(['bloodGroup', 'component', 'units', 'hospital']);

/**
 * Core patient blood-request wizard (A3 -> A4/A6/A10/A5 -> A7 -> A8 -> A9 -> A11 -> A12 -> A13).
 * Never submits to the backend until user confirms A7 AND consents in A9.
 */
export function RequestFlow() {
  const { t, i18n } = useTranslation();
  const { openHelp } = usePatientFrame(t('request.methodAudio'));

  const [step, setStep] = useState('method');
  const [returnToConfirm, setReturnToConfirm] = useState(false);
  const [createdVia, setCreatedVia] = useState('form');
  const [submittedBy, setSubmittedBy] = useState(null);
  const [missingQueue, setMissingQueue] = useState([]);
  const [lowConfidenceFields, setLowConfidenceFields] = useState([]);

  const [bloodGroup, setBloodGroup] = useState('');
  const [component, setComponent] = useState('');
  const [units, setUnits] = useState(1);
  const [hospital, setHospital] = useState(null);
  const [confirmedA7, setConfirmedA7] = useState(false);

  const [hospitalLocation, setHospitalLocation] = useState(null);
  const [patientLocation, setPatientLocation] = useState(null);

  const [contactPhone, setContactPhone] = useState('');
  const [contactConsent, setContactConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const [createdResult, setCreatedResult] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [offlineSyncState, setOfflineSyncState] = useState('pending');
  const [justSyncedFromOffline, setJustSyncedFromOffline] = useState(false);

  const [banks, setBanks] = useState([]);
  const [banksLoading, setBanksLoading] = useState(false);
  const [banksError, setBanksError] = useState('');

  const formatBloodGroup = (val) => (val === 'unknown' ? t('request.dontKnow') : val || '');

  const formatComponent = (val) => {
    if (!val) return '';
    if (val === 'unknown') return t('request.dontKnowDoctor');
    return t(`request.components.${val}`);
  };

  const confirmReadBackText = t('confirm.readBack', {
    bloodGroup: formatBloodGroup(bloodGroup) || t('confirm.notProvided'),
    component: formatComponent(component) || t('confirm.notProvided'),
    units,
    hospital: hospital?.name || t('confirm.notProvided'),
  });

  usePatientFrame(
    step === 'confirm'
      ? confirmReadBackText
      : t(`request.audio.${step}`, { defaultValue: t('app.tagline') })
  );

  const jumpToQuestion = (questionStep) => {
    setConfirmedA7(false);
    setReturnToConfirm(true);
    setStep(questionStep);
  };

  const advanceAfterQuestion = (currentKey, fallbackNext) => {
    if (returnToConfirm) {
      setReturnToConfirm(false);
      setStep('confirm');
      return;
    }
    if (missingQueue.length > 0) {
      const remaining = missingQueue.filter((q) => q !== currentKey);
      setMissingQueue(remaining);
      setStep(remaining[0] || 'confirm');
      return;
    }
    setStep(fallbackNext);
  };

  const handleAiExtracted = (result) => {
    const fields = result?.fields || {};
    if (fields.bloodGroup) setBloodGroup(fields.bloodGroup);
    if (fields.component) setComponent(fields.component);
    if (typeof fields.units === 'number' && fields.units >= 1) setUnits(fields.units);
    if (fields.hospital) {
      setHospital({ name: fields.hospital });
    }
    if (fields.location && typeof fields.location === 'string') {
      const locLower = fields.location.trim().toLowerCase();
      const matchedDistrict = ODISHA_DISTRICTS.find((d) => {
        const label = String(t(d.labelKey) || '').toLowerCase();
        return (
          d.id.toLowerCase() === locLower ||
          locLower.includes(d.id.toLowerCase()) ||
          label.split('/').some((part) => part.trim() && locLower.includes(part.trim()))
        );
      });
      if (matchedDistrict) {
        const locValue = {
          label: t(matchedDistrict.labelKey),
          point: matchedDistrict.point,
        };
        setHospitalLocation((prev) => prev || locValue);
        setPatientLocation((prev) => prev || locValue);
      }
    }
    setLowConfidenceFields(
      Array.isArray(result?.lowConfidenceFields) ? result.lowConfidenceFields : []
    );
    const missing = Array.isArray(result?.missing)
      ? result.missing.filter((q) => AI_QUESTION_STEPS.has(q))
      : [];
    setMissingQueue(missing);
    setConfirmedA7(false);
    setReturnToConfirm(false);
    setStep(missing[0] || 'confirm');
  };

  const handleBloodGroupPick = (group) => {
    setBloodGroup(group);
    setLowConfidenceFields((prev) => prev.filter((f) => f !== 'bloodGroup'));
    setConfirmedA7(false);
    advanceAfterQuestion('bloodGroup', 'component');
  };

  const handleComponentPick = (comp) => {
    setComponent(comp);
    setLowConfidenceFields((prev) => prev.filter((f) => f !== 'component'));
    setConfirmedA7(false);
    advanceAfterQuestion('component', 'units');
  };

  const handleUnitsContinue = () => {
    setLowConfidenceFields((prev) => prev.filter((f) => f !== 'units'));
    setConfirmedA7(false);
    advanceAfterQuestion('units', 'hospital');
  };

  const handleHospitalSelect = (selected) => {
    setHospital(selected);
    setLowConfidenceFields((prev) => prev.filter((f) => f !== 'hospital'));
    setConfirmedA7(false);
    if (selected?.location?.coordinates) {
      setHospitalLocation({
        label: selected.name,
        point: selected.location,
      });
    }
    advanceAfterQuestion('hospital', 'confirm');
  };

  const handleConfirmYes = () => {
    if (!bloodGroup || !component || !hospital?.name || units < 1) {
      return;
    }
    setConfirmedA7(true);
    setStep('location');
  };

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    setSubmitError('');

    if (!confirmedA7) {
      setStep('confirm');
      return;
    }

    const cleanPhone = contactPhone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      setSubmitError(t('request.phoneInvalid'));
      return;
    }
    if (!contactConsent) {
      setSubmitError(t('request.consentRequired'));
      return;
    }

    setSubmitting(true);
    const payload = {
      bloodGroup,
      component,
      units,
      urgency: 'urgent',
      hospital: {
        ...(hospital?.hospitalId ? { hospitalId: hospital.hospitalId } : {}),
        name: hospital?.name || '',
      },
      patientLocation: patientLocation?.point || DEFAULT_ODISHA_POINT,
      hospitalLocation: hospitalLocation?.point || DEFAULT_ODISHA_POINT,
      contactPhone: cleanPhone,
      language: i18n.resolvedLanguage || 'en',
      createdVia,
      ...(submittedBy ? { submittedBy } : {}),
    };

    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        await saveOfflineDraft(payload);
        setOfflineSyncState('pending');
        setStep('offlineDraft');
        return;
      }

      const data = await createBloodRequest(payload);
      setCreatedResult(data);
      if (Array.isArray(data?.bankResults)) {
        setBanks(data.bankResults);
      }
      setStep('sent');
    } catch (err) {
      const normalized = normalizeApiError(err);
      if (normalized.code === 'NETWORK_ERROR' || normalized.code === 'TIMEOUT') {
        await saveOfflineDraft(payload);
        setOfflineSyncState('pending');
        setStep('offlineDraft');
      } else {
        setSubmitError(getErrorMessage(normalized, t));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryOfflineSync = async () => {
    setOfflineSyncState('syncing');
    setSubmitError('');
    const { synced } = await syncPendingDrafts();
    if (synced.length > 0) {
      const latest = synced[synced.length - 1].result;
      setCreatedResult(latest);
      if (Array.isArray(latest?.bankResults)) {
        setBanks(latest.bankResults);
      }
      setJustSyncedFromOffline(true);
      setOfflineSyncState('sent');
      setStep('sent');
    } else {
      setOfflineSyncState('pending');
      setSubmitError(t('offline.stillOffline'));
    }
  };

  useEffect(() => {
    if (step !== 'offlineDraft') return undefined;
    const onOnline = () => {
      handleRetryOfflineSync();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const loadBankResults = async () => {
    const coords =
      hospitalLocation?.point?.coordinates ||
      patientLocation?.point?.coordinates ||
      DEFAULT_ODISHA_POINT.coordinates;
    setBanksLoading(true);
    setBanksError('');
    try {
      const list = await searchBloodBanks({
        bloodGroup,
        component,
        units,
        lng: coords[0],
        lat: coords[1],
      });
      setBanks(Array.isArray(list) ? list : []);
    } catch (err) {
      setBanksError(getErrorMessage(err, t));
    } finally {
      setBanksLoading(false);
    }
  };

  useEffect(() => {
    if (step === 'results' && banks.length === 0 && !banksLoading && !banksError) {
      loadBankResults();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const handleCopyTrackingLink = async () => {
    if (!createdResult?.trackingToken) return;
    const url = `${window.location.origin}/track/${createdResult.trackingToken}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
    } catch {
      setCopiedLink(false);
    }
  };

  if (step === 'method') {
    return (
      <section className="space-y-4">
        <h1 className="text-title text-ink">{t('request.methodTitle')}</h1>

        <div className="space-y-3">
          <OptionCard
            icon="🎤"
            label={t('request.methods.speak')}
            description={t('request.methods.speakDesc')}
            highlighted
            onClick={() => {
              setCreatedVia('voice');
              setStep('speak');
            }}
          />
          <OptionCard
            icon="📷"
            label={t('request.methods.photo')}
            description={t('request.methods.photoDesc')}
            onClick={() => {
              setCreatedVia('photo');
              setStep('photo');
            }}
          />
          <OptionCard
            icon="👆"
            label={t('request.methods.buttons')}
            description={t('request.methods.buttonsDesc')}
            onClick={() => {
              setCreatedVia('form');
              setMissingQueue([]);
              setStep('bloodGroup');
            }}
          />
          <OptionCard
            icon="🤝"
            label={t('request.methods.helper')}
            description={t('request.methods.helperDesc')}
            onClick={() => {
              setCreatedVia('helper');
              setStep('helper');
            }}
          />
        </div>
      </section>
    );
  }

  if (step === 'speak') {
    return (
      <SpeakScreen
        onExtracted={handleAiExtracted}
        onUseButtons={() => {
          setCreatedVia('form');
          setMissingQueue([]);
          setStep('bloodGroup');
        }}
      />
    );
  }

  if (step === 'photo') {
    return (
      <SlipUploadScreen
        onExtracted={handleAiExtracted}
        onFallbackSpeak={() => {
          setCreatedVia('voice');
          setStep('speak');
        }}
        onUseButtons={() => {
          setCreatedVia('form');
          setMissingQueue([]);
          setStep('bloodGroup');
        }}
      />
    );
  }

  if (step === 'helper') {
    return (
      <HelperModeScreen
        initialValue={submittedBy}
        onContinue={(helperPayload) => {
          setSubmittedBy(helperPayload);
          setCreatedVia('helper');
          setMissingQueue([]);
          setStep('bloodGroup');
        }}
      />
    );
  }

  if (step === 'bloodGroup') {
    return (
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-title text-ink">{t('request.whichBloodGroup')}</h1>
          <span className="text-helper font-semibold text-ink-secondary">
            {t('request.stepOf', { current: 1, total: 4 })}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {BLOOD_GROUPS.map((group) => (
            <button
              key={group}
              type="button"
              onClick={() => handleBloodGroupPick(group)}
              className={`min-h-[64px] rounded-btn border text-btn font-bold transition-colors ${
                bloodGroup === group
                  ? 'border-brand-red bg-brand-red text-white'
                  : 'border-ink/20 bg-surface-card hover:bg-black/5 text-ink'
              }`}
            >
              🩸 {group}
            </button>
          ))}
        </div>

        <BigButton
          label={t('request.dontKnow')}
          variant="secondary"
          onClick={() => handleBloodGroupPick('unknown')}
        />
      </section>
    );
  }

  if (step === 'component') {
    return (
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-title text-ink">{t('request.whichComponent')}</h1>
          <span className="text-helper font-semibold text-ink-secondary">
            {t('request.stepOf', { current: 2, total: 4 })}
          </span>
        </div>

        <div className="space-y-3">
          {BLOOD_COMPONENTS.map((comp) => (
            <OptionCard
              key={comp.value}
              icon={comp.icon}
              label={t(`request.components.${comp.value}`)}
              description={t(`request.componentsDesc.${comp.value}`)}
              selected={component === comp.value}
              onClick={() => handleComponentPick(comp.value)}
            />
          ))}
          <OptionCard
            icon="❓"
            label={t('request.dontKnowDoctor')}
            selected={component === 'unknown'}
            onClick={() => handleComponentPick('unknown')}
          />
        </div>
      </section>
    );
  }

  if (step === 'units') {
    return (
      <section className="space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-title text-ink">{t('request.howManyUnits')}</h1>
          <span className="text-helper font-semibold text-ink-secondary">
            {t('request.stepOf', { current: 3, total: 4 })}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {QUICK_UNIT_OPTIONS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setUnits(n)}
              className={`min-h-[64px] rounded-btn border text-btn font-bold transition-colors ${
                units === n
                  ? 'border-brand-red bg-brand-red text-white'
                  : 'border-ink/20 bg-surface-card hover:bg-black/5 text-ink'
              }`}
            >
              {n}
            </button>
          ))}
        </div>

        <div className="rounded-btn bg-surface-card border border-ink/15 p-4 flex items-center justify-between">
          <button
            type="button"
            aria-label={t('request.decreaseUnits')}
            onClick={() => setUnits((u) => Math.max(1, u - 1))}
            className="min-h-btn min-w-[56px] rounded-btn border border-ink/25 bg-surface text-title font-bold text-ink"
          >
            −
          </button>
          <span className="text-title text-ink font-bold">
            {t('banks.unitsCount', { count: units })}
          </span>
          <button
            type="button"
            aria-label={t('request.increaseUnits')}
            onClick={() => setUnits((u) => Math.min(20, u + 1))}
            className="min-h-btn min-w-[56px] rounded-btn border border-ink/25 bg-surface text-title font-bold text-ink"
          >
            +
          </button>
        </div>

        <BigButton label={t('common.continue')} onClick={handleUnitsContinue} />
      </section>
    );
  }

  if (step === 'hospital') {
    return (
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-title text-ink">{t('request.whichHospital')}</h1>
          <span className="text-helper font-semibold text-ink-secondary">
            {t('request.stepOf', { current: 4, total: 4 })}
          </span>
        </div>

        <HospitalPicker selectedHospital={hospital} onSelectHospital={handleHospitalSelect} />
      </section>
    );
  }

  if (step === 'confirm') {
    const canConfirm = Boolean(bloodGroup && component && hospital?.name && units >= 1);

    return (
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-title text-ink">{t('confirm.title')}</h1>
          <AudioButton text={confirmReadBackText} label={t('nav.listen')} />
        </div>

        <div className="space-y-3">
          <InfoCard
            icon="🩸"
            label={t('confirm.bloodGroup')}
            value={formatBloodGroup(bloodGroup)}
            isMissing={!bloodGroup}
            lowConfidence={lowConfidenceFields.includes('bloodGroup')}
            onChange={() => jumpToQuestion('bloodGroup')}
          />
          <InfoCard
            icon="🧪"
            label={t('confirm.component')}
            value={formatComponent(component)}
            isMissing={!component}
            lowConfidence={lowConfidenceFields.includes('component')}
            onChange={() => jumpToQuestion('component')}
          />
          <InfoCard
            icon="🔢"
            label={t('confirm.units')}
            value={t('banks.unitsCount', { count: units })}
            isMissing={!units || units < 1}
            lowConfidence={lowConfidenceFields.includes('units')}
            onChange={() => jumpToQuestion('units')}
          />
          <InfoCard
            icon="🏥"
            label={t('confirm.hospital')}
            value={hospital?.name || ''}
            isMissing={!hospital?.name}
            lowConfidence={lowConfidenceFields.includes('hospital')}
            onChange={() => jumpToQuestion('hospital')}
          />
        </div>

        <div className="pt-2 space-y-3">
          <BigButton
            icon="✅"
            label={t('common.confirmYes')}
            disabled={!canConfirm}
            onClick={handleConfirmYes}
          />
          <BigButton
            icon="✏️"
            label={t('confirm.fixIt')}
            variant="secondary"
            onClick={() => {
              setConfirmedA7(false);
              setReturnToConfirm(false);
              setStep('bloodGroup');
            }}
          />
        </div>
      </section>
    );
  }

  if (step === 'location') {
    const bothLocationsChosen = Boolean(hospitalLocation?.point && patientLocation?.point);

    return (
      <section className="space-y-4">
        <h1 className="text-title text-ink">{t('location.title')}</h1>
        <p className="text-helper text-ink-secondary">{t('location.privacyNote')}</p>

        <LocationPicker
          idPrefix="hospital-loc"
          title={t('location.hospitalTitle')}
          subtitle={t('location.hospitalSubtitle')}
          value={hospitalLocation}
          onChange={setHospitalLocation}
        />

        <LocationPicker
          idPrefix="patient-loc"
          title={t('location.patientTitle')}
          subtitle={t('location.patientSubtitle')}
          value={patientLocation}
          onChange={setPatientLocation}
        />

        <BigButton
          label={t('common.continue')}
          disabled={!bothLocationsChosen}
          onClick={() => setStep('phone')}
        />
      </section>
    );
  }

  if (step === 'phone') {
    return (
      <section className="space-y-4">
        <h1 className="text-title text-ink">{t('request.phoneTitle')}</h1>
        <p className="text-body text-ink-secondary">{t('request.phoneSubtitle')}</p>

        {submitError && (
          <ErrorState message={submitError} onRetry={() => setSubmitError('')} onHelp={openHelp} />
        )}

        <form onSubmit={handleSubmitRequest} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="patient-contact-phone"
              className="block text-body font-semibold text-ink"
            >
              {t('auth.phoneLabel')}
            </label>
            <input
              id="patient-contact-phone"
              type="tel"
              inputMode="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder={t('auth.phonePlaceholder')}
              className="w-full min-h-btn rounded-btn border border-ink/25 bg-surface px-4 text-body text-ink"
            />
          </div>

          <label className="flex items-start gap-3 rounded-btn border border-ink/20 bg-surface-card p-4 cursor-pointer">
            <input
              type="checkbox"
              checked={contactConsent}
              onChange={(e) => setContactConsent(e.target.checked)}
              className="mt-1 h-6 w-6 accent-brand-red shrink-0"
            />
            <span className="text-body text-ink">{t('request.contactConsentLabel')}</span>
          </label>

          <BigButton
            type="submit"
            icon="📨"
            label={submitting ? t('common.loading') : t('request.sendRequest')}
            disabled={submitting || !contactConsent}
          />
        </form>
      </section>
    );
  }

  if (step === 'offlineDraft') {
    return (
      <section className="space-y-5 text-center">
        <div
          role="status"
          className="rounded-btn border-2 border-status-offline bg-status-offline/15 p-5 space-y-3"
        >
          <span className="inline-flex items-center gap-2 rounded-full bg-status-offline text-white px-4 py-1 text-helper font-bold">
            🟠 {t('common.notSent')}
          </span>
          <h1 className="text-title text-ink">{t('offline.savedTitle')}</h1>
          <p className="text-body text-ink">
            {offlineSyncState === 'syncing' ? t('offline.sending') : t('offline.savedMessage')}
          </p>
        </div>

        {submitError && (
          <p role="alert" className="text-helper font-semibold text-status-danger">
            {submitError}
          </p>
        )}

        <div className="space-y-3">
          <BigButton
            icon={offlineSyncState === 'syncing' ? '⏳' : '🔄'}
            label={offlineSyncState === 'syncing' ? t('offline.sending') : t('offline.retrySend')}
            disabled={offlineSyncState === 'syncing'}
            onClick={handleRetryOfflineSync}
          />
          <BigButton
            icon="📞"
            label={t('findDonors.talkToHospital')}
            variant="outline"
            onClick={openHelp}
          />
        </div>
      </section>
    );
  }

  if (step === 'sent' && createdResult?.trackingToken) {
    const token = createdResult.trackingToken;
    return (
      <section className="space-y-5 text-center">
        <div className="rounded-btn border border-status-success bg-status-success/10 p-5 space-y-2">
          <p className="text-3xl" aria-hidden="true">
            ✅
          </p>
          <h1 className="text-title text-status-success">{t('sent.title')}</h1>
          {justSyncedFromOffline && (
            <p className="text-helper font-bold text-status-success">✅ {t('offline.syncDone')}</p>
          )}
          <p className="text-body text-ink">{t('sent.saveReminder')}</p>
        </div>

        <div className="rounded-btn border border-ink/20 bg-surface-card p-4 space-y-2">
          <p className="text-helper text-ink-secondary">{t('sent.codeLabel')}</p>
          <p className="text-body font-bold text-ink break-all" data-testid="tracking-token">
            {token}
          </p>
        </div>

        <div className="space-y-3">
          <BigButton
            icon="📋"
            label={copiedLink ? t('sent.copied') : t('sent.copyLink')}
            variant="secondary"
            onClick={handleCopyTrackingLink}
          />
          <BigButton icon="🔎" label={t('sent.seeBloodBanks')} onClick={() => setStep('results')} />
          <Link
            to={`/track/${token}`}
            className="w-full min-h-btn rounded-btn border border-ink/20 bg-surface hover:bg-surface-card text-ink text-btn inline-flex items-center justify-center gap-2 px-4 no-underline"
          >
            <span aria-hidden="true">📍</span>
            <span>{t('home.trackRequest')}</span>
          </Link>
        </div>
      </section>
    );
  }

  if (step === 'results') {
    const coords =
      hospitalLocation?.point?.coordinates ||
      patientLocation?.point?.coordinates ||
      DEFAULT_ODISHA_POINT.coordinates;

    return (
      <section className="space-y-4">
        <h1 className="text-title text-ink">{t('banks.resultsTitle')}</h1>
        <BloodBankResultsView
          banks={banks}
          loading={banksLoading}
          error={banksError}
          centerLat={coords[1]}
          centerLng={coords[0]}
          onRetry={loadBankResults}
          onHelp={openHelp}
          onFindDonors={() => setStep('findDonors')}
        />
      </section>
    );
  }

  if (step === 'findDonors') {
    return (
      <FindDonorsView
        trackingToken={createdResult?.trackingToken || ''}
        requestId={createdResult?.requestId || ''}
        fallbackBanks={banks}
        onSearchMoreBanks={() => setStep('results')}
        onHelp={openHelp}
      />
    );
  }

  return null;
}

export default RequestFlow;
