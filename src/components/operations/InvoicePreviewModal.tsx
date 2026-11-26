import React, { useState } from 'react';
import { Download, FileText, Printer, Receipt, X } from 'lucide-react';
import type { Customer, ProductDistribution } from '../../types/isp';
import { formatBdt, formatSignedBdt } from '../../utils/calculations';
import { formatDisplayDate } from '../../utils/dateFormat';
import {
  generateFinancialProfitInvoicePdf,
  generateProductInvoicePdf,
} from '../../utils/pdfGenerator';

interface InvoicePreviewModalProps {
  distribution: ProductDistribution;
  customer?: Customer;
  initialTab?: 'product' | 'financial';
  onClose: () => void;
}

export const InvoicePreviewModal: React.FC<InvoicePreviewModalProps> = ({
  distribution,
  customer,
  initialTab = 'product',
  onClose,
}) => {
  const [tab, setTab] = useState<'product' | 'financial'>(initialTab);

  const packageTotal = customer
    ? customer.monthlyBill * customer.billingMonths
    : 0;
  const isProfit = distribution.netProfitLoss >= 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="glass-modal rounded-3xl w-full max-w-2xl overflow-hidden my-auto">
        {/* Top Modal Header */}
        <div className="px-6 py-4 glass-sidebar text-white flex items-center justify-between gap-4 no-print">
          <div>
            <h2 id="invoice-modal-title" className="text-base font-bold">
              Dual Invoice Center · {distribution.workOrderId}
            </h2>
            <p className="text-xs text-sky-200/80 mt-0.5">
              Separate Product Material Invoice &amp; Financial Profit/Loss
              Invoice
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invoice modal"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Invoice Type Tabs */}
        <div className="px-6 pt-4 pb-3 border-b border-white/60 flex flex-wrap items-center justify-between gap-3 bg-white/40 no-print">
          <div className="flex items-center gap-1 p-1 glass-segment rounded-xl">
            <button
              type="button"
              onClick={() => setTab('product')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                tab === 'product'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              1. Product Material Invoice
            </button>
            <button
              type="button"
              onClick={() => setTab('financial')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                tab === 'financial'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
              2. Financial Cost &amp; Profit Invoice
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 glass-btn-secondary rounded-xl cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              Print
            </button>
            <button
              type="button"
              onClick={() =>
                tab === 'product'
                  ? generateProductInvoicePdf(distribution, customer)
                  : generateFinancialProfitInvoicePdf(distribution, customer)
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white glass-btn-primary rounded-xl cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download PDF
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="p-6 space-y-5">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <p className="text-lg font-extrabold text-slate-900">
                SpeedNet Rupsha
              </p>
              <p className="text-xs text-slate-500">
                100% Optical Fiber ISP · Hotline: 09639227045 · Rupsha, Khulna
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs font-bold text-blue-700 uppercase tracking-wide">
                {tab === 'product'
                  ? 'Product Material Invoice'
                  : 'Financial Profit & Loss Invoice'}
              </p>
              <p className="text-xs font-mono text-slate-600 mt-0.5 tabular-nums">
                {tab === 'product' ? 'PROD-' : 'FIN-'}
                {distribution.workOrderId} ·{' '}
                {formatDisplayDate(distribution.distributedAt)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-slate-50 rounded-xl p-4 border border-slate-200/80">
            <div>
              <p className="font-semibold text-slate-500 mb-1">Subscriber</p>
              <p className="text-sm font-bold text-slate-900">
                {distribution.customerName}
              </p>
              <p className="font-mono text-slate-600 mt-0.5">
                {distribution.customerPhone}
              </p>
              <p className="text-slate-600 mt-0.5">
                {distribution.customerAddress}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="font-semibold text-slate-500 mb-1">Connection</p>
              <p className="text-sm font-bold text-blue-700">
                {distribution.packageName}
              </p>
              <p className="font-mono text-slate-600 mt-0.5">
                Work Order: {distribution.workOrderId}
              </p>
              <p className="text-slate-600 mt-0.5">
                Source:{' '}
                {distribution.source === 'auto'
                  ? 'Auto (From Registration)'
                  : 'Manual Field Entry'}
              </p>
            </div>
          </div>

          {tab === 'product' ? (
            <div className="space-y-4">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-2">Material Item</th>
                    <th className="py-2 px-2 text-right">Qty / Length</th>
                    <th className="py-2 px-2 text-right">Unit Rate</th>
                    <th className="py-2 pl-2 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-2.5 pr-2">
                      <p className="font-semibold text-slate-900">
                        {distribution.fiberTypeName}
                      </p>
                      {distribution.startReading != null &&
                        distribution.endReading != null && (
                          <p className="font-mono text-[11px] text-slate-500">
                            Reading: {distribution.startReading}m →{' '}
                            {distribution.endReading}m
                          </p>
                        )}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                      {distribution.fiberMeters} m
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                      {formatBdt(distribution.fiberRatePerMeter)}/m
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatBdt(distribution.cableCost, true)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-2 font-semibold text-slate-900">
                      TJ Enclosure — {distribution.tjName}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                      {distribution.tjQty} pcs
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                      {formatBdt(distribution.tjUnitCost)}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatBdt(
                        distribution.tjQty * distribution.tjUnitCost,
                        true,
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-2 font-semibold text-slate-900">
                      Patch Cord — {distribution.patchCordName}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                      {distribution.patchCordQty} pcs
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                      {formatBdt(distribution.patchCordUnitCost)}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatBdt(
                        distribution.patchCordQty *
                          distribution.patchCordUnitCost,
                        true,
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-blue-900">
                    Total Product Material Cost (মালামাল বাবদ মোট খরচ)
                  </p>
                  <p className="text-[11px] text-blue-700 mt-0.5">
                    Fiber Cable ({formatBdt(distribution.cableCost)}) +
                    Accessories ({formatBdt(distribution.accessoriesCost)})
                  </p>
                </div>
                <p className="font-mono text-xl font-extrabold text-blue-900 tabular-nums">
                  {formatBdt(distribution.totalMaterialCost, true)}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-sm">
                <div className="px-4 py-3 flex items-center justify-between bg-white">
                  <span className="text-slate-700">
                    Service / Installation Charge Collected
                  </span>
                  <span className="font-mono font-bold text-emerald-700 tabular-nums">
                    {formatBdt(distribution.serviceChargeCollected, true)}
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between bg-slate-50/60">
                  <span className="text-slate-700">
                    Total Material / Product Cost (Fiber + TJ + Patch Cord)
                  </span>
                  <span className="font-mono font-bold text-amber-800 tabular-nums">
                    - {formatBdt(distribution.totalMaterialCost, true)}
                  </span>
                </div>
                <div
                  className={`px-4 py-4 flex items-center justify-between ${
                    isProfit ? 'bg-emerald-50' : 'bg-rose-50'
                  }`}
                >
                  <div>
                    <p
                      className={`font-bold ${
                        isProfit ? 'text-emerald-900' : 'text-rose-900'
                      }`}
                    >
                      {isProfit
                        ? 'Net Profit (লাভ / Surplus)'
                        : 'Net Loss (ক্ষতি / Unrecovered Deficit)'}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Service Charge Collected minus Total Product Cost
                    </p>
                  </div>
                  <p
                    className={`font-mono text-xl font-extrabold tabular-nums ${
                      isProfit ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {formatSignedBdt(distribution.netProfitLoss, true)}
                  </p>
                </div>
              </div>

              {customer && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-slate-800">
                      Customer Total Invoice Payable ({customer.packageName} ×{' '}
                      {customer.billingMonths} mo)
                    </p>
                    <p className="text-slate-500 mt-0.5">
                      Package Bill {formatBdt(packageTotal)} + Service Charge{' '}
                      {formatBdt(distribution.serviceChargeCollected)}
                    </p>
                  </div>
                  <p className="font-mono text-base font-bold text-slate-900 tabular-nums">
                    {formatBdt(packageTotal + distribution.serviceChargeCollected)}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
