import { useCallback, useEffect, useMemo, useState } from 'react';
import { CashRadarTab } from './components/CashRadarTab.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { ExecutiveBanner } from './components/ExecutiveBanner.tsx';
import { HeaderNav, type AppTabId } from './components/HeaderNav.tsx';
import { LedgerTab } from './components/LedgerTab.tsx';
import { PrintableReport } from './components/PrintableReport.tsx';
import { RescuePlannerTab } from './components/RescuePlannerTab.tsx';
import { Toast } from './components/ui/Primitives.tsx';
import { createSampleBusinessState } from './data/sampleBusiness.ts';
import { analyzeCompliance43bh } from './engine/compliance43bh.ts';
import { runCashForecast } from './engine/forecast.ts';
import {
  applyManualRescueChoices,
  optimizeRescuePlan,
} from './engine/rescue.ts';
import {
  analyzeBuyerRisk,
  generatePlainEnglishSummary,
} from './engine/risk.ts';
import { applyScenario } from './engine/scenarios.ts';
import type {
  LedgerState,
  ManualLeverChoice,
  ScenarioId,
} from './engine/types.ts';
import {
  exportForecastToCsv,
  parseAndValidateLedgerJson,
} from './engine/validation.ts';

const STORAGE_KEY = 'cashshield_state_v1';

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

function CashShieldWorkspace() {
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

  useEffect(() => {
    if (!toast.message) return;
    const timer = window.setTimeout(() => {
      setToast((prev) => ({ ...prev, message: null }));
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [toast.message]);

  // Persist ledger state safely
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ledgerState));
    } catch {
      // Ignore storage quota errors silently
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
    const clamped = Math.max(0, Math.min(500000, Math.round(value)));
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

  const handleExportForecastCsv = useCallback(() => {
    const csv = exportForecastToCsv(forecast);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cashshield_60day_forecast.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notify('Downloaded sanitized 60-day forecast CSV.');
  }, [forecast, notify]);

  const handlePrintReport = useCallback(() => {
    window.print();
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <HeaderNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        business={ledgerState.business}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6 no-print">
        <ExecutiveBanner
          forecast={forecast}
          safetyBuffer={scenarioApp.state.business.safetyBuffer}
          summaryText={enrichedSummary}
          rescuePlan={activeRescuePlan}
          isRescueActive={isRescueOverlayActive}
          onRunCheapestRescue={handleComputeAutoRescue}
        />

        {activeTab === 'radar' && (
          <div
            id="panel-radar"
            role="tabpanel"
            aria-labelledby="tab-radar"
          >
            <CashRadarTab
              startingCash={scenarioApp.state.business.startingCash}
              safetyBuffer={scenarioApp.state.business.safetyBuffer}
              forecast={forecast}
              risk={riskAnalysis}
              scenarioApp={scenarioApp}
              activeScenario={activeScenario}
              onSelectScenario={setActiveScenario}
              onSafetyBufferChange={handleSafetyBufferChange}
              onEditStartingCash={() => setActiveTab('ledger')}
              rescuePlan={activeRescuePlan}
              isRescueOverlayActive={isRescueOverlayActive}
              onClearRescueOverlay={() => setIsRescueOverlayActive(false)}
            />
          </div>
        )}

        {activeTab === 'rescue' && (
          <div
            id="panel-rescue"
            role="tabpanel"
            aria-labelledby="tab-rescue"
          >
            <RescuePlannerTab
              forecast={forecast}
              safetyBuffer={scenarioApp.state.business.safetyBuffer}
              rescuePlan={activeRescuePlan}
              isManualMode={isManualRescueMode}
              manualChoices={manualChoices}
              compliance={complianceAnalysis}
              onComputeAutoRescue={handleComputeAutoRescue}
              onResetRescue={handleResetRescue}
              onUpdateManualChoice={handleUpdateManualChoice}
              onExportForecastCsv={handleExportForecastCsv}
              onPrintReport={handlePrintReport}
              onNotify={notify}
            />
          </div>
        )}

        {activeTab === 'ledger' && (
          <div
            id="panel-ledger"
            role="tabpanel"
            aria-labelledby="tab-ledger"
          >
            <LedgerTab
              state={ledgerState}
              forecast={forecast}
              onUpdateState={(next) => {
                setLedgerState(next);
                setIsManualRescueMode(false);
              }}
              onResetSampleData={handleResetSampleData}
              onNotify={notify}
            />
          </div>
        )}
      </main>

      <PrintableReport
        state={scenarioApp.state}
        forecast={forecast}
        rescuePlan={activeRescuePlan}
        risk={riskAnalysis}
        compliance={complianceAnalysis}
      />

      <Toast
        message={toast.message}
        tone={toast.tone}
        onDismiss={() => setToast((prev) => ({ ...prev, message: null }))}
      />
    </div>
  );
}

export default function App() {
  const handleHardReset = () => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
    window.location.reload();
  };

  return (
    <ErrorBoundary onResetAppData={handleHardReset}>
      <CashShieldWorkspace />
    </ErrorBoundary>
  );
}
