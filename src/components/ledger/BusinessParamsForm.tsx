import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  MAX_SAFETY_BUFFER_INR,
  MAX_TEXT_FIELD_LENGTH,
} from '../../engine/constants.ts';
import type { BusinessProfile, UdyamCategory } from '../../engine/types.ts';
import { businessProfileSchema } from '../../engine/validation.ts';
import { Card } from '../ui/Primitives.tsx';
import { BusinessParamField } from './BusinessParamField.tsx';

export function BusinessParamsForm({
  business,
  onSaveBusiness,
  onRequestReset,
}: {
  business: BusinessProfile;
  onSaveBusiness: (next: BusinessProfile) => void;
  onRequestReset: () => void;
}) {
  const [bizDraft, setBizDraft] = useState<BusinessProfile>(business);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = businessProfileSchema.safeParse(bizDraft);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }
    setFieldErrors({});
    onSaveBusiness(parsed.data);
  };

  const errorEntries = Object.entries(fieldErrors);

  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-4 flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Business &amp; Financial Parameters
          </h2>
          <p className="text-xs text-slate-600">
            All edits persist automatically in local browser storage and
            recalculate the 60-day forecast immediately.
          </p>
        </div>
        <button
          type="button"
          onClick={onRequestReset}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset to Sample Data
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <BusinessParamField
            id="biz-name"
            label="Business Name"
            maxLength={MAX_TEXT_FIELD_LENGTH}
            value={bizDraft.name}
            error={fieldErrors.name}
            onChange={(val) => setBizDraft({ ...bizDraft, name: val })}
            className="sm:col-span-2"
          />

          <BusinessParamField
            id="biz-cash"
            label="Starting Bank Cash (₹)"
            type="number"
            value={bizDraft.startingCash}
            error={fieldErrors.startingCash}
            onChange={(val) =>
              setBizDraft({ ...bizDraft, startingCash: Number(val) })
            }
          />

          <BusinessParamField
            id="biz-buffer"
            label="Safety Buffer (₹0 – ₹5,00,000)"
            type="number"
            min={0}
            max={MAX_SAFETY_BUFFER_INR}
            step={5000}
            value={bizDraft.safetyBuffer}
            error={fieldErrors.safetyBuffer}
            onChange={(val) =>
              setBizDraft({ ...bizDraft, safetyBuffer: Number(val) })
            }
          />

          <div>
            <label
              htmlFor="biz-udyam"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Udyam Enterprise Category
            </label>
            <select
              id="biz-udyam"
              value={bizDraft.udyamCategory}
              onChange={(e) =>
                setBizDraft({
                  ...bizDraft,
                  udyamCategory: e.target.value as UdyamCategory,
                })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <option value="micro">Micro (43B(h) Active)</option>
              <option value="small">Small (43B(h) Active)</option>
              <option value="medium">Medium (Not Covered)</option>
              <option value="unregistered">Unregistered (Not Covered)</option>
            </select>
          </div>

          <BusinessParamField
            id="biz-itc"
            label="Monthly Input Tax Credit (ITC ₹)"
            type="number"
            min={0}
            value={bizDraft.monthlyInputTaxCredit}
            error={fieldErrors.monthlyInputTaxCredit}
            onChange={(val) =>
              setBizDraft({ ...bizDraft, monthlyInputTaxCredit: Number(val) })
            }
          />

          <BusinessParamField
            id="biz-rbi"
            label="RBI Bank Rate (%)"
            type="number"
            step="0.05"
            min={0}
            max={25}
            value={bizDraft.rbiBankRatePercent}
            error={fieldErrors.rbiBankRatePercent}
            onChange={(val) =>
              setBizDraft({ ...bizDraft, rbiBankRatePercent: Number(val) })
            }
          />

          <BusinessParamField
            id="biz-refdate"
            label="Forecast Start Date"
            type="date"
            value={bizDraft.referenceDate}
            error={fieldErrors.referenceDate}
            onChange={(val) =>
              setBizDraft({ ...bizDraft, referenceDate: val })
            }
          />
        </div>

        {errorEntries.length > 0 && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
          >
            {errorEntries.map(([field, msg]) => (
              <div key={field}>
                {field}: {msg}
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            Save Parameters
          </button>
        </div>
      </form>
    </Card>
  );
}
