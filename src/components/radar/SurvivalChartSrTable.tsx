import { formatDisplayDate, formatINR } from '../../engine/formatters.ts';
import type { ForecastResult, RescuePlanResult } from '../../engine/types.ts';

export function SurvivalChartSrTable({
  startingCash,
  safetyBuffer,
  forecast,
  rescuePlan,
  showRescue,
}: {
  startingCash: number;
  safetyBuffer: number;
  forecast: ForecastResult;
  rescuePlan: RescuePlanResult | null;
  showRescue: boolean;
}) {
  const startPoint = forecast.daily[0];
  const day60Point = forecast.daily[forecast.daily.length - 1];
  const lowestDayPoint =
    forecast.daily[forecast.crunch.lowestRealisticPoint.dayIndex];
  const gstDayPoint = forecast.nextGstHit
    ? forecast.daily[forecast.nextGstHit.dayIndex]
    : undefined;

  return (
    <table className="sr-only">
      <caption>Key 60-day cash flow milestones</caption>
      <thead>
        <tr>
          <th scope="col">Milestone</th>
          <th scope="col">Date</th>
          <th scope="col">Expected Balance</th>
          <th scope="col">Realistic Balance</th>
          <th scope="col">Notes</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Start (Day 0)</td>
          <td>{formatDisplayDate(forecast.referenceDate)}</td>
          <td>{formatINR(startPoint?.expectedBalance ?? startingCash)}</td>
          <td>{formatINR(startPoint?.realisticBalance ?? startingCash)}</td>
          <td>Opening bank balance: {formatINR(startingCash)}</td>
        </tr>
        <tr>
          <td>Lowest Point</td>
          <td>{formatDisplayDate(forecast.crunch.lowestRealisticPoint.date)}</td>
          <td>{formatINR(lowestDayPoint?.expectedBalance ?? 0)}</td>
          <td>{formatINR(forecast.crunch.lowestRealisticPoint.balance)}</td>
          <td>
            Day {forecast.crunch.lowestRealisticPoint.dayIndex}; Buffer:{' '}
            {formatINR(safetyBuffer)}
          </td>
        </tr>
        <tr>
          <td>Net GST Hit</td>
          <td>
            {forecast.nextGstHit
              ? formatDisplayDate(forecast.nextGstHit.date)
              : 'None in 60d window'}
          </td>
          <td>{formatINR(gstDayPoint?.expectedBalance ?? 0)}</td>
          <td>{formatINR(gstDayPoint?.realisticBalance ?? 0)}</td>
          <td>
            Net GST payable:{' '}
            {formatINR(forecast.nextGstHit?.netGstPayable ?? 0)}
          </td>
        </tr>
        <tr>
          <td>Day 60</td>
          <td>{formatDisplayDate(forecast.horizonEndDate)}</td>
          <td>{formatINR(day60Point?.expectedBalance ?? 0)}</td>
          <td>{formatINR(day60Point?.realisticBalance ?? 0)}</td>
          <td>
            {showRescue && rescuePlan
              ? `Post-rescue minimum: ${formatINR(rescuePlan.afterMinBalance)}`
              : 'End of 60-day horizon'}
          </td>
        </tr>
      </tbody>
    </table>
  );
}
