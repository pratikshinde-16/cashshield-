import type {
  ForecastResult,
  RescuePlanResult,
  RiskAnalysisResult,
  ScenarioApplication,
  ScenarioId,
} from '../engine/types.ts';
import { BuyerScorecard } from './radar/BuyerScorecard.tsx';
import { KpiStrip } from './radar/KpiStrip.tsx';
import { ScenarioControls } from './radar/ScenarioControls.tsx';
import { SurvivalChart } from './radar/SurvivalChart.tsx';

export function CashRadarTab({
  startingCash,
  safetyBuffer,
  forecast,
  risk,
  scenarioApp,
  activeScenario,
  onSelectScenario,
  onSafetyBufferChange,
  onEditStartingCash,
  rescuePlan,
  isRescueOverlayActive,
  onClearRescueOverlay,
}: {
  startingCash: number;
  safetyBuffer: number;
  forecast: ForecastResult;
  risk: RiskAnalysisResult;
  scenarioApp: ScenarioApplication;
  activeScenario: ScenarioId;
  onSelectScenario: (id: ScenarioId) => void;
  onSafetyBufferChange: (value: number) => void;
  onEditStartingCash: () => void;
  rescuePlan: RescuePlanResult | null;
  isRescueOverlayActive: boolean;
  onClearRescueOverlay: () => void;
}) {
  return (
    <div className="space-y-6">
      <KpiStrip
        startingCash={startingCash}
        safetyBuffer={safetyBuffer}
        forecast={forecast}
        risk={risk}
        onEditStartingCash={onEditStartingCash}
      />

      <ScenarioControls
        safetyBuffer={safetyBuffer}
        scenarioApp={scenarioApp}
        activeScenario={activeScenario}
        onSelectScenario={onSelectScenario}
        onSafetyBufferChange={onSafetyBufferChange}
      />

      <SurvivalChart
        startingCash={startingCash}
        safetyBuffer={safetyBuffer}
        forecast={forecast}
        rescuePlan={rescuePlan}
        isRescueOverlayActive={isRescueOverlayActive}
        onClearRescueOverlay={onClearRescueOverlay}
      />

      <BuyerScorecard risk={risk} />
    </div>
  );
}
