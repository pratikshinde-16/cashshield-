import type {
  ComplianceAnalysisResult,
  ForecastResult,
  ManualLeverChoice,
  RescuePlanResult,
} from '../engine/types.ts';
import { ComplianceShieldPanel } from './rescue/ComplianceShieldPanel.tsx';
import { RescueHeroBar } from './rescue/RescueHeroBar.tsx';
import { RescueLeversPanel } from './rescue/RescueLeversPanel.tsx';
import { RoiComparisonCards } from './rescue/RoiComparisonCards.tsx';

export function RescuePlannerTab({
  forecast,
  safetyBuffer,
  rescuePlan,
  isManualMode,
  manualChoices,
  compliance,
  onComputeAutoRescue,
  onResetRescue,
  onUpdateManualChoice,
  onExportForecastCsv,
  onPrintReport,
  onNotify,
}: {
  forecast: ForecastResult;
  safetyBuffer: number;
  rescuePlan: RescuePlanResult;
  isManualMode: boolean;
  manualChoices: ManualLeverChoice[];
  compliance: ComplianceAnalysisResult;
  onComputeAutoRescue: () => void;
  onResetRescue: () => void;
  onUpdateManualChoice: (choice: ManualLeverChoice) => void;
  onExportForecastCsv: () => void;
  onPrintReport: () => void;
  onNotify: (msg: string, tone?: 'emerald' | 'amber' | 'rose') => void;
}) {
  return (
    <div className="space-y-6">
      <RescueHeroBar
        rescuePlan={rescuePlan}
        isManualMode={isManualMode}
        onComputeAutoRescue={onComputeAutoRescue}
        onResetRescue={onResetRescue}
        onExportForecastCsv={onExportForecastCsv}
        onPrintReport={onPrintReport}
      />

      <RoiComparisonCards
        rescuePlan={rescuePlan}
        safetyBuffer={safetyBuffer}
      />

      <RescueLeversPanel
        forecast={forecast}
        safetyBuffer={safetyBuffer}
        rescuePlan={rescuePlan}
        manualChoices={manualChoices}
        onUpdateManualChoice={onUpdateManualChoice}
      />

      <ComplianceShieldPanel compliance={compliance} onNotify={onNotify} />
    </div>
  );
}
