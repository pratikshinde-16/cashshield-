import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AppTabId } from '../components/HeaderNav.tsx';
import { createSampleBusinessState } from '../data/sampleBusiness.ts';
import { analyzeCompliance43bh } from '../engine/compliance43bh.ts';
import { MAX_SAFETY_BUFFER_INR, STORAGE_KEY } from '../engine/constants.ts';
import { runCashForecast } from '../engine/forecast.ts';
import {
  applyManualRescueChoices,
  optimizeRescuePlan,
} from '../engine/rescue.ts';
import {
  analyzeBuyerRisk,
  generatePlainEnglishSummary,
} from '../engine/risk.ts';
import { applyScenario } from '../engine/scenarios.ts';
import type {
  LedgerState,
  ManualLeverChoice,
  ScenarioId,
} from '../engine/types.ts';
import {
  exportForecastToCsv,
  parseAndValidateLedgerJson,
} from '../engine/validation.ts';
import { triggerCsvDownload } from '../utils/download.ts';

function loadInitialLedger(): { state: LedgerState; recoveredNotice: string | null } {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { state: createSampleBusinessState(), recoveredNotice: null };
    }
    const validated = parseAndValidateLedgerJson(raw);
    if (!validated) {
      return {
        state: createSampleBusinessState(),
        recoveredNotice:
          'Saved browser data was corrupted or outdated; restored sample dataset safely.',
      };
    }
    return { state: validated, recoveredNotice: null };
  } catch {
    return { state: createSampleBusinessState(), recoveredNotice: null };
  }
}

/**
 * Safely clears persisted CashShield ledger state from browser localStorage.
 */
export function clearPersistedLedger(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore private browsing or storage access blocks
  }
}

/**
 * Central state & calculation hook for CashShield. Manages localStorage sync,
 * stress-test scenario selection, rescue optimizer state, and memoized derivations.
 */
export function useCashShield() {
  const [initial] = useState(loadInitialLedger);
  const [ledgerState, setLedgerState] = useState<LedgerState>(initial.state);
  const [activeTab, setActiveTab] = useState<AppTabId>('radar');
  const [activeScenario, setActiveScenario] = useState<ScenarioId>('base');
  const [isRescueOverlayActive, setIsRescueOverlayActive] = useState(false);
  const [isManualRescueMode, setIsManualRescueMode] = useState(false);
  const [manualChoices, setManualChoices] = useState<ManualLeverChoice[]>([]);
  const [toast, setToast] = useState<{
    message: string | null;
    tone: 'emerald' | 'amber' | 'rose';
  }>({
    message: initial.recoveredNotice,
    tone: 'amber',
  });

  const notify = useCallback(
    (message: string, tone: 'emerald' | 'amber' | 'rose' = 'emerald') => {
      setToast({ message, tone });
    },
    []
  );

  const dismissToast = useCallback(() => {
    setToast((prev) => ({ ...prev, message: null }));
  }, []);

  useEffect(() => {
    if (!toast.message) return;
    const timer = window.setTimeout(() => {
      setToast((prev) => ({ ...prev, message: null }));
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [toast.message]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ledgerState));
    } catch {
      // Ignore QuotaExceededError / private-browsing storage blocks safely
    }
  }, [ledgerState]);

  const scenarioApp = useMemo(
    () => applyScenario(ledgerState, activeScenario),
    [ledgerState, activeScenario]
  );

  const forecast = useMemo(
    () => runCashForecast(scenarioApp.state),
    [scenarioApp.state]
  );

  const autoRescuePlan = useMemo(
    () => optimizeRescuePlan(scenarioApp.state, forecast),
    [scenarioApp.state, forecast]
  );

  const activeRescuePlan = useMemo(() => {
    if (isManualRescueMode) {
      return applyManualRescueChoices(scenarioApp.state, forecast, manualChoices);
    }
    return autoRescuePlan;
  }, [isManualRescueMode, manualChoices, scenarioApp.state, forecast, autoRescuePlan]);

  const riskAnalysis = useMemo(
    () => analyzeBuyerRisk(scenarioApp.state, forecast),
    [scenarioApp.state, forecast]
  );

  const complianceAnalysis = useMemo(
    () => analyzeCompliance43bh(scenarioApp.state),
    [scenarioApp.state]
  );

  const enrichedSummary = useMemo(
    () =>
      generatePlainEnglishSummary(
        forecast,
        scenarioApp.state.business.safetyBuffer,
        riskAnalysis.topBuyer,
        riskAnalysis.topDelayedBuyer,
        autoRescuePlan.netSavings
      ),
    [
      forecast,
      scenarioApp.state.business.safetyBuffer,
      riskAnalysis.topBuyer,
      riskAnalysis.topDelayedBuyer,
      autoRescuePlan.netSavings,
    ]
  );

  const handleComputeAutoRescue = useCallback(() => {
    const autoChoices: ManualLeverChoice[] = autoRescuePlan.actions.map((a) => ({
      targetKey: a.targetKey,
      enabled: true,
      discountRatePercent: a.discountRatePercent,
      splitPercent: a.splitPercent,
    }));
    setManualChoices(autoChoices);
    setIsManualRescueMode(false);
    setIsRescueOverlayActive(true);
    setActiveTab('rescue');
    notify(
      autoRescuePlan.outcome === 'not_needed'
        ? 'No rescue needed — already above safety buffer.'
        : `Cheapest rescue plan computed (Net savings: ₹${autoRescuePlan.netSavings.toLocaleString('en-IN')}).`
    );
  }, [autoRescuePlan, notify]);

  const handleResetRescue = useCallback(() => {
    setIsManualRescueMode(false);
    setManualChoices([]);
    setIsRescueOverlayActive(false);
    notify('Rescue plan overlay cleared.', 'amber');
  }, [notify]);

  const handleUpdateManualChoice = useCallback((choice: ManualLeverChoice) => {
    setIsManualRescueMode(true);
    setIsRescueOverlayActive(true);
    setManualChoices((prev) => {
      const idx = prev.findIndex((c) => c.targetKey === choice.targetKey);
      if (idx === -1) return [...prev, choice];
      const next = [...prev];
      next[idx] = choice;
      return next;
    });
  }, []);

  const handleSafetyBufferChange = useCallback((value: number) => {
    const clamped = Math.max(
      0,
      Math.min(MAX_SAFETY_BUFFER_INR, Math.round(value))
    );
    setLedgerState((prev) => ({
      ...prev,
      business: { ...prev.business, safetyBuffer: clamped },
    }));
  }, []);

  const handleResetSampleData = useCallback(() => {
    const fresh = createSampleBusinessState();
    setLedgerState(fresh);
    setActiveScenario('base');
    setIsManualRescueMode(false);
    setManualChoices([]);
    setIsRescueOverlayActive(false);
    notify('Restored Sahyadri Precision Packaging Pvt. Ltd. sample dataset.');
  }, [notify]);

  const handleUpdateLedgerState = useCallback((next: LedgerState) => {
    setLedgerState(next);
    setIsManualRescueMode(false);
  }, []);

  const handleExportForecastCsv = useCallback(() => {
    const csv = exportForecastToCsv(forecast);
    triggerCsvDownload('cashshield_60day_forecast.csv', csv);
    notify('Downloaded sanitized 60-day forecast CSV.');
  }, [forecast, notify]);

  const handlePrintReport = useCallback(() => {
    window.print();
  }, []);

  return {
    ledgerState,
    activeTab,
    setActiveTab,
    activeScenario,
    setActiveScenario,
    isRescueOverlayActive,
    setIsRescueOverlayActive,
    isManualRescueMode,
    manualChoices,
    toast,
    notify,
    dismissToast,
    scenarioApp,
    forecast,
    activeRescuePlan,
    riskAnalysis,
    complianceAnalysis,
    enrichedSummary,
    handleComputeAutoRescue,
    handleResetRescue,
    handleUpdateManualChoice,
    handleSafetyBufferChange,
    handleResetSampleData,
    handleUpdateLedgerState,
    handleExportForecastCsv,
    handlePrintReport,
  };
}
