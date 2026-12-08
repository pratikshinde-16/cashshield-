import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SAMPLE_REFERENCE_DATE,
  createSampleBusinessState,
} from '../data/sampleBusiness.ts';
import { runCashForecast } from '../engine/forecast.ts';
import { optimizeRescuePlan } from '../engine/rescue.ts';
import { analyzeBuyerRisk } from '../engine/risk.ts';
import { applyScenario } from '../engine/scenarios.ts';

describe('Sample Dataset Mathematical Invariants (Sahyadri Precision Packaging)', () => {
  it('stays >= safetyBuffer on Expected line, crashes between -1.5L and -3.0L on Realistic line, and rescues cleanly above safetyBuffer', () => {
    const state = createSampleBusinessState(DEFAULT_SAMPLE_REFERENCE_DATE);
    const forecast = runCashForecast(state);

    // 1. Expected (Due-Date) line remains >= safetyBuffer across all 60 days
    expect(forecast.crunch.lowestExpectedPoint.balance).toBeGreaterThanOrEqual(
      state.business.safetyBuffer
    );

    // 2. Realistic (Actual-Delay) line hits a clear Cash Crunch (-1.5L to -3.0L) in Days 10..30
    expect(forecast.crunch.status).toBe('crunch');
    expect(forecast.crunch.lowestRealisticPoint.dayIndex).toBeGreaterThanOrEqual(10);
    expect(forecast.crunch.lowestRealisticPoint.dayIndex).toBeLessThanOrEqual(30);
    expect(forecast.crunch.lowestRealisticPoint.balance).toBeLessThanOrEqual(-150000);
    expect(forecast.crunch.lowestRealisticPoint.balance).toBeGreaterThanOrEqual(-300000);

    // 3. Cheapest Rescue Plan lifts entire 60-day curve >= safetyBuffer with positive Net Savings
    const rescue = optimizeRescuePlan(state, forecast);
    expect(rescue.outcome).toBe('full_buffer');
    expect(rescue.afterMinBalance).toBeGreaterThanOrEqual(state.business.safetyBuffer);
    expect(rescue.netSavings).toBeGreaterThan(0);

    // 4. Concentration risk flagged for Apex Auto Components Ltd. (>= 40%)
    const risk = analyzeBuyerRisk(state, forecast);
    expect(risk.topBuyer?.buyerName).toBe('Apex Auto Components Ltd.');
    expect(risk.topBuyer?.sharePercent).toBeGreaterThanOrEqual(40);
    expect(risk.concentrationLevel).toBe('critical');

    // 5. Both stress-test scenarios visibly worsen the deficit
    const topBuyerDelay = applyScenario(state, 'top_buyer_delay');
    const delayForecast = runCashForecast(topBuyerDelay.state);
    expect(delayForecast.crunch.daysInDeficit).toBeGreaterThanOrEqual(
      forecast.crunch.daysInDeficit
    );
    expect(delayForecast.totalRealisticInflow).toBeLessThan(
      forecast.totalRealisticInflow
    );

    const growthOrder = applyScenario(state, 'growth_order');
    const growthForecast = runCashForecast(growthOrder.state);
    expect(growthForecast.crunch.lowestRealisticPoint.balance).toBeLessThan(
      forecast.crunch.lowestRealisticPoint.balance
    );
  });
});
