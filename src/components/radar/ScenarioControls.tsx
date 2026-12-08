import {
  MAX_SAFETY_BUFFER_INR,
  SAFETY_BUFFER_STEP_INR,
} from '../../engine/constants.ts';
import { formatCompactINR, formatINR } from '../../engine/formatters.ts';
import type { ScenarioApplication, ScenarioId } from '../../engine/types.ts';
import { Badge, Card } from '../ui/Primitives.tsx';

const SCENARIOS: Array<{ id: ScenarioId; label: string; hint: string }> = [
  { id: 'base', label: 'Base Reality', hint: 'Trailing buyer delays' },
  {
    id: 'top_buyer_delay',
    label: 'Top Buyer +15d Late',
    hint: 'Anchor customer shock',
  },
  {
    id: 'growth_order',
    label: 'Accept New ₹8L Order',
    hint: '-₹3L Day 3 / +₹8L Day 52',
  },
];

export function ScenarioControls({
  safetyBuffer,
  scenarioApp,
  activeScenario,
  onSelectScenario,
  onSafetyBufferChange,
}: {
  safetyBuffer: number;
  scenarioApp: ScenarioApplication;
  activeScenario: ScenarioId;
  onSelectScenario: (id: ScenarioId) => void;
  onSafetyBufferChange: (value: number) => void;
}) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              1-Click Stress-Test Scenarios
            </span>
            {scenarioApp.badgeText && (
              <Badge tone="amber">{scenarioApp.badgeText}</Badge>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {SCENARIOS.map((sc) => {
              const active = activeScenario === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectScenario(sc.id)}
                  className={`rounded-lg border px-3.5 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    active
                      ? 'border-blue-700 bg-blue-50 text-blue-900 ring-1 ring-blue-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-bold">{sc.label}</div>
                  <div className="text-[11px] text-slate-500">{sc.hint}</div>
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-600">{scenarioApp.description}</p>
        </div>

        <div className="w-full lg:w-80 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="safety-buffer-slider"
              className="text-xs font-semibold uppercase tracking-wider text-slate-700"
            >
              Safety Buffer Floor
            </label>
            <span className="text-sm font-bold text-amber-800 tabular-nums">
              {formatINR(safetyBuffer)}
            </span>
          </div>
          <input
            id="safety-buffer-slider"
            type="range"
            min={0}
            max={MAX_SAFETY_BUFFER_INR}
            step={SAFETY_BUFFER_STEP_INR}
            value={safetyBuffer}
            aria-valuetext={formatINR(safetyBuffer)}
            onChange={(e) => onSafetyBufferChange(Number(e.target.value))}
            className="w-full accent-amber-600 cursor-pointer"
          />
          <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
            <span>₹0</span>
            <span>{formatCompactINR(MAX_SAFETY_BUFFER_INR / 2)}</span>
            <span>{formatCompactINR(MAX_SAFETY_BUFFER_INR)}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}
