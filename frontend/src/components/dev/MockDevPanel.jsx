import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { checkHealth } from '../../services/api';
import { resetMockData, simulateMockDonorResponse } from '../../services/dev.service';
import { getErrorMessage } from '../../utils/errorHandler';

/**
 * Compact developer control panel rendered ONLY when backend /health reports mockMode=true (CR1.12).
 * Allows simulating a donor reply, resetting mock records, and switching demo scenarios.
 */
export function MockDevPanel({ requestId = '', onDataChanged }) {
  const { t } = useTranslation();

  const [mockMode, setMockMode] = useState(false);
  const [scenario, setScenario] = useState('no_stock');
  const [donorIdInput, setDonorIdInput] = useState('d_01');
  const [targetRequestId, setTargetRequestId] = useState(requestId);
  const [sharePhone, setSharePhone] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    setTargetRequestId(requestId);
  }, [requestId]);

  useEffect(() => {
    let active = true;
    checkHealth()
      .then((data) => {
        if (!active) return;
        if (data?.mockMode === true) {
          setMockMode(true);
          if (data?.mockScenario) {
            setScenario(data.mockScenario);
          }
        }
      })
      .catch(() => {
        // Silently ignore when offline or health mock omitted
      });
    return () => {
      active = false;
    };
  }, []);

  if (!mockMode) {
    return null;
  }

  const handleSimulate = async (response) => {
    const cleanReqId = String(targetRequestId || '').trim();
    if (!cleanReqId || busy) return;
    setBusy(true);
    setFeedback('');
    try {
      await simulateMockDonorResponse({
        requestId: cleanReqId,
        donorId: donorIdInput.trim() || undefined,
        response,
        sharePhone,
      });
      setFeedback(t('devPanel.simulatedSuccess'));
      if (onDataChanged) await onDataChanged();
    } catch (err) {
      setFeedback(getErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (nextScenario = scenario) => {
    if (busy) return;
    setBusy(true);
    setFeedback('');
    try {
      await resetMockData({ scenario: nextScenario });
      setScenario(nextScenario);
      setFeedback(t('devPanel.resetSuccess', { scenario: nextScenario }));
      if (onDataChanged) await onDataChanged();
    } catch (err) {
      setFeedback(getErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside
      aria-label={t('devPanel.title')}
      className="rounded-btn border-2 border-dashed border-status-info/50 bg-status-info/5 p-4 space-y-3 text-left"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-helper font-bold text-status-info">🛠️ {t('devPanel.title')}</p>
        <span className="rounded-full bg-status-info/15 px-2.5 py-0.5 text-sm font-semibold text-status-info">
          {scenario}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="dev-scenario-select" className="text-helper font-semibold text-ink">
          {t('devPanel.scenarioLabel')}
        </label>
        <select
          id="dev-scenario-select"
          value={scenario}
          disabled={busy}
          onChange={(e) => handleReset(e.target.value)}
          className="min-h-touch rounded-btn border border-ink/25 bg-surface px-3 text-helper text-ink"
        >
          <option value="no_stock">{t('devPanel.scenarioNoStock')}</option>
          <option value="stock_available">{t('devPanel.scenarioStockAvailable')}</option>
        </select>
        <button
          type="button"
          disabled={busy}
          onClick={() => handleReset(scenario)}
          className="min-h-touch px-3 rounded-btn border border-ink/25 bg-surface hover:bg-black/5 text-ink font-semibold text-helper"
        >
          🔄 {t('devPanel.resetData')}
        </button>
      </div>

      <div className="space-y-2 border-t border-ink/10 pt-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label htmlFor="dev-req-id" className="block text-sm font-semibold text-ink mb-1">
              {t('devPanel.requestIdLabel')}
            </label>
            <input
              id="dev-req-id"
              type="text"
              value={targetRequestId}
              onChange={(e) => setTargetRequestId(e.target.value)}
              placeholder="requestId"
              className="w-full min-h-touch rounded-btn border border-ink/25 bg-surface px-3 text-helper text-ink"
            />
          </div>
          <div>
            <label htmlFor="dev-donor-id" className="block text-sm font-semibold text-ink mb-1">
              {t('devPanel.donorIdLabel')}
            </label>
            <input
              id="dev-donor-id"
              type="text"
              value={donorIdInput}
              onChange={(e) => setDonorIdInput(e.target.value)}
              placeholder="d_01"
              className="w-full min-h-touch rounded-btn border border-ink/25 bg-surface px-3 text-helper text-ink"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-helper text-ink cursor-pointer">
          <input
            type="checkbox"
            checked={sharePhone}
            onChange={(e) => setSharePhone(e.target.checked)}
            className="h-5 w-5 accent-brand-red"
          />
          <span>{t('devPanel.sharePhoneLabel')}</span>
        </label>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || !String(targetRequestId || '').trim()}
            onClick={() => handleSimulate('willing')}
            className="min-h-touch px-3 rounded-btn bg-status-success hover:opacity-95 disabled:opacity-50 text-white font-semibold text-helper"
          >
            ✅ {t('devPanel.simulateWilling')}
          </button>
          <button
            type="button"
            disabled={busy || !String(targetRequestId || '').trim()}
            onClick={() => handleSimulate('unavailable')}
            className="min-h-touch px-3 rounded-btn border border-ink/25 bg-surface hover:bg-black/5 disabled:opacity-50 text-ink font-semibold text-helper"
          >
            ✖ {t('devPanel.simulateUnavailable')}
          </button>
        </div>
      </div>

      {feedback && (
        <p role="status" className="text-helper font-semibold text-ink">
          {feedback}
        </p>
      )}
    </aside>
  );
}

export default MockDevPanel;
