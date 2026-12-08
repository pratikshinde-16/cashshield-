import { useState } from 'react';
import type { ForecastResult, LedgerState } from '../engine/types.ts';
import { BillsTableCard } from './ledger/BillsTableCard.tsx';
import { BusinessParamsForm } from './ledger/BusinessParamsForm.tsx';
import { BuyersTableCard } from './ledger/BuyersTableCard.tsx';
import { CsvManagerPanel } from './ledger/CsvManagerPanel.tsx';
import { InvoicesTableCard } from './ledger/InvoicesTableCard.tsx';
import { Modal } from './ui/Primitives.tsx';

export function LedgerTab({
  state,
  forecast,
  onUpdateState,
  onResetSampleData,
  onNotify,
}: {
  state: LedgerState;
  forecast: ForecastResult;
  onUpdateState: (next: LedgerState) => void;
  onResetSampleData: () => void;
  onNotify: (msg: string, tone?: 'emerald' | 'amber' | 'rose') => void;
}) {
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [selectedBuyerId, setSelectedBuyerId] = useState(
    () => state.buyers[0]?.id ?? ''
  );

  const businessFormKey = JSON.stringify(state.business);

  return (
    <div className="space-y-6">
      <BusinessParamsForm
        key={businessFormKey}
        business={state.business}
        onSaveBusiness={(business) => {
          onUpdateState({ ...state, business });
          onNotify('Business & financial parameters updated.');
        }}
        onRequestReset={() => setResetModalOpen(true)}
      />

      <CsvManagerPanel
        state={state}
        forecast={forecast}
        onUpdateState={onUpdateState}
        onNotify={onNotify}
      />

      <BuyersTableCard
        buyers={state.buyers}
        onChangeBuyers={(buyers) => onUpdateState({ ...state, buyers })}
        onBuyerAdded={(id) => {
          if (!selectedBuyerId) setSelectedBuyerId(id);
        }}
        onNotify={onNotify}
      />

      <InvoicesTableCard
        invoices={state.invoices}
        buyers={state.buyers}
        referenceDate={state.business.referenceDate}
        selectedBuyerId={selectedBuyerId || state.buyers[0]?.id || ''}
        onSelectBuyerId={setSelectedBuyerId}
        onChangeInvoices={(invoices) => onUpdateState({ ...state, invoices })}
        onNotify={onNotify}
      />

      <BillsTableCard
        bills={state.bills}
        referenceDate={state.business.referenceDate}
        onChangeBills={(bills) => onUpdateState({ ...state, bills })}
        onNotify={onNotify}
      />

      <Modal
        open={resetModalOpen}
        title="Reset to Sample Business Data?"
        onClose={() => setResetModalOpen(false)}
      >
        <p className="text-sm text-slate-600 mb-5">
          This will replace your current edits with the pre-loaded{' '}
          <strong>Sahyadri Precision Packaging Pvt. Ltd.</strong> dataset.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setResetModalOpen(false)}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onResetSampleData();
              setResetModalOpen(false);
            }}
            className="rounded-lg bg-rose-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            Confirm Reset
          </button>
        </div>
      </Modal>
    </div>
  );
}
