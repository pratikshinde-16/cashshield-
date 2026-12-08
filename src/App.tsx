import { CashRadarTab } from './components/CashRadarTab.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { ExecutiveBanner } from './components/ExecutiveBanner.tsx';
import { HeaderNav } from './components/HeaderNav.tsx';
import { LedgerTab } from './components/LedgerTab.tsx';
import { PrintableReport } from './components/PrintableReport.tsx';
import { RescuePlannerTab } from './components/RescuePlannerTab.tsx';
import { Toast } from './components/ui/Primitives.tsx';
import { clearPersistedLedger, useCashShield } from './hooks/useCashShield.ts';

function CashShieldWorkspace() {
  const {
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
  } = useCashShield();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-blue-700 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-blue-400 no-print"
      >
        Skip to main content
      </a>

      <HeaderNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        business={ledgerState.business}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6 no-print focus:outline-none"
      >
        <ExecutiveBanner
          forecast={forecast}
          safetyBuffer={scenarioApp.state.business.safetyBuffer}
          summaryText={enrichedSummary}
          rescuePlan={activeRescuePlan}
          isRescueActive={isRescueOverlayActive}
          onRunCheapestRescue={handleComputeAutoRescue}
        />

        {activeTab === 'radar' && (
          <div id="panel-radar" role="tabpanel" aria-labelledby="tab-radar">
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
          <div id="panel-rescue" role="tabpanel" aria-labelledby="tab-rescue">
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
          <div id="panel-ledger" role="tabpanel" aria-labelledby="tab-ledger">
            <LedgerTab
              state={ledgerState}
              forecast={forecast}
              onUpdateState={handleUpdateLedgerState}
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
        onDismiss={dismissToast}
      />
    </div>
  );
}

export default function App() {
  const handleHardReset = () => {
    clearPersistedLedger();
    window.location.reload();
  };

  return (
    <ErrorBoundary onResetAppData={handleHardReset}>
      <CashShieldWorkspace />
    </ErrorBoundary>
  );
}
