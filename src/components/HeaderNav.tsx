import React, { useRef } from 'react';
import {
  Activity,
  Database,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { BusinessProfile } from '../engine/types.ts';
import { Badge } from './ui/Primitives.tsx';

export type AppTabId = 'radar' | 'rescue' | 'ledger';

const TABS: Array<{
  id: AppTabId;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'radar',
    label: 'Cash Radar',
    shortLabel: 'Cash Radar',
    icon: <Activity className="h-4 w-4" aria-hidden="true" />,
  },
  {
    id: 'rescue',
    label: 'Rescue Planner & 43B(h) Shield',
    shortLabel: 'Rescue & 43B(h)',
    icon: <Sparkles className="h-4 w-4" aria-hidden="true" />,
  },
  {
    id: 'ledger',
    label: 'Ledger & Data Manager',
    shortLabel: 'Ledger & CSV',
    icon: <Database className="h-4 w-4" aria-hidden="true" />,
  },
];

const UDYAM_LABELS: Record<BusinessProfile['udyamCategory'], string> = {
  micro: 'Udyam Micro (43B(h) Active)',
  small: 'Udyam Small (43B(h) Active)',
  medium: 'Udyam Medium (43B(h) N/A)',
  unregistered: 'Unregistered (43B(h) N/A)',
};

export function HeaderNav({
  activeTab,
  onTabChange,
  business,
}: {
  activeTab: AppTabId;
  onTabChange: (tab: AppTabId) => void;
  business: BusinessProfile;
}) {
  const tabRefs = useRef<Partial<Record<AppTabId, HTMLButtonElement | null>>>({});

  const focusAndSelectTab = (tabId: AppTabId) => {
    onTabChange(tabId);
    window.requestAnimationFrame(() => {
      tabRefs.current[tabId]?.focus();
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = TABS[(idx + 1) % TABS.length];
      if (next) focusAndSelectTab(next.id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = TABS[(idx - 1 + TABS.length) % TABS.length];
      if (prev) focusAndSelectTab(prev.id);
    } else if (e.key === 'Home') {
      e.preventDefault();
      const first = TABS[0];
      if (first) focusAndSelectTab(first.id);
    } else if (e.key === 'End') {
      e.preventDefault();
      const last = TABS[TABS.length - 1];
      if (last) focusAndSelectTab(last.id);
    }
  };

  const is43bhActive =
    business.udyamCategory === 'micro' || business.udyamCategory === 'small';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur no-print">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 py-3.5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
              <ShieldCheck className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-lg font-bold tracking-tight text-slate-900">
                  CashShield
                </span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  60-Day Survival Engine
                </span>
              </div>
              <p className="text-xs text-slate-600">
                <span className="font-medium text-slate-800">
                  {business.name}
                </span>{' '}
                · {business.location}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={is43bhActive ? 'emerald' : 'amber'}>
              {UDYAM_LABELS[business.udyamCategory]}
            </Badge>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600 tabular-nums">
              Ref: {business.referenceDate}
            </span>
          </div>
        </div>

        <nav
          aria-label="Main navigation"
          className="-mb-px flex gap-1 overflow-x-auto"
        >
          <div role="tablist" aria-label="CashShield views" className="flex gap-1">
            {TABS.map((tab, idx) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  id={`tab-${tab.id}`}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  aria-controls={`panel-${tab.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => onTabChange(tab.id)}
                  onKeyDown={(e) => handleKeyDown(e, idx)}
                  className={`inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    selected
                      ? 'border-blue-700 text-blue-700'
                      : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900'
                  }`}
                >
                  {tab.icon}
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className="sm:hidden">{tab.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </header>
  );
}
