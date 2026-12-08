import { formatDisplayDate, formatINR } from '../../engine/formatters.ts';

export interface SurvivalChartPoint {
  dayIndex: number;
  date: string;
  shortDate: string;
  expectedBalance: number;
  realisticBalance: number;
  rescuedBalance?: number;
  gstPayable: number;
  outputGst: number;
  itcApplied: number;
  expectedInflow: number;
  realisticInflow: number;
  realisticOutflow: number;
  eventsSummary: Array<{
    label: string;
    amount: number;
    direction: 'inflow' | 'outflow';
  }>;
}

export function SurvivalChartTooltip({
  active,
  payload,
  showRescue,
}: {
  active?: boolean;
  payload?: Array<{ payload: SurvivalChartPoint }>;
  showRescue: boolean;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="w-72 rounded-xl border border-slate-200 bg-white p-3.5 text-xs shadow-xl">
      <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-1.5">
        <span className="font-bold text-slate-900">
          {formatDisplayDate(pt.date)}
        </span>
        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600 tabular-nums">
          Day {pt.dayIndex}
        </span>
      </div>

      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-emerald-700 font-medium">
            <span className="inline-block h-0.5 w-3 border-t-2 border-dashed border-emerald-600" />
            Expected (Due Date)
          </span>
          <span className="font-semibold text-emerald-800">
            {formatINR(pt.expectedBalance)}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-rose-700 font-medium">
            <span className="inline-block h-0.5 w-3 bg-rose-600" />
            Realistic (Delayed)
          </span>
          <span
            className={`font-bold ${pt.realisticBalance < 0 ? 'text-rose-700' : 'text-slate-900'}`}
          >
            {formatINR(pt.realisticBalance)}
          </span>
        </div>

        {showRescue && pt.rescuedBalance !== undefined && (
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-blue-700 font-medium">
              <span className="inline-block h-1 w-3 rounded bg-blue-700" />
              Post-Rescue
            </span>
            <span className="font-bold text-blue-800">
              {formatINR(pt.rescuedBalance)}
            </span>
          </div>
        )}
      </div>

      {pt.gstPayable > 0 && (
        <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900 tabular-nums">
          <div className="font-semibold">GST Due (20th GSTR-3B)</div>
          <div>
            Output {formatINR(pt.outputGst)} − ITC {formatINR(pt.itcApplied)} ={' '}
            <span className="font-bold">{formatINR(pt.gstPayable)}</span>
          </div>
        </div>
      )}

      {pt.eventsSummary.length > 0 && (
        <div className="mt-2 border-t border-slate-100 pt-2 space-y-1">
          <div className="font-semibold text-slate-600 uppercase tracking-wider text-[10px]">
            Cash Movements Today
          </div>
          {pt.eventsSummary.slice(0, 5).map((ev, i) => (
            <div
              key={`${ev.label}-${i}`}
              className="flex items-center justify-between gap-2 tabular-nums"
            >
              <span className="truncate text-slate-700">{ev.label}</span>
              <span
                className={
                  ev.direction === 'inflow'
                    ? 'font-semibold text-emerald-700'
                    : 'font-semibold text-rose-700'
                }
              >
                {ev.direction === 'inflow' ? '+' : '-'}
                {formatINR(ev.amount)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
