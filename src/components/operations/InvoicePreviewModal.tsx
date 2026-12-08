import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Printer,
  Receipt,
  User,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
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
  const recoveryRatio =
    distribution.totalMaterialCost > 0
      ? (
          (distribution.serviceChargeCollected /
            distribution.totalMaterialCost) *
          100
        ).toFixed(1)
      : '100.0';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-md flex items-start sm:items-center justify-center p-2 sm:p-5 overflow-y-auto print:static print:bg-white print:p-0"
    >
      <div className="glass-modal rounded-2xl sm:rounded-3xl w-full max-w-[850px] overflow-hidden my-auto max-h-[94dvh] overflow-y-auto print:max-w-none print:max-h-none print:overflow-visible print:rounded-none print:shadow-none print:border-0 print:bg-white">
        {/* Top Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 glass-sidebar text-white flex items-center justify-between gap-3 no-print">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="invoice-modal-title" className="text-sm sm:text-base font-bold">
                Dual Invoice Center · {distribution.workOrderId}
              </h2>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs sm:text-[10px] font-mono font-semibold bg-sky-500/20 text-sky-200 border border-sky-400/30">
                A5 Landscape · 210 × 148 mm
              </span>
            </div>
            <p className="text-xs sm:text-[11px] text-sky-200/80 mt-0.5">
              Separate Product Material Invoice &amp; Financial Profit/Loss
              Invoice
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invoice modal"
            className="p-2 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Invoice Type Tabs & Actions */}
        <div className="px-4 sm:px-5 py-3 border-b border-white/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white/45 no-print">
          <div className="flex flex-wrap items-center gap-1 p-1 glass-segment rounded-xl w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setTab('product')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'product'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              1. Product Material
            </button>
            <button
              type="button"
              onClick={() => setTab('financial')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'financial'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
              2. Cost &amp; Profit
            </button>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-700 glass-btn-secondary rounded-xl cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              Print A5
            </button>
            <button
              type="button"
              onClick={() =>
                tab === 'product'
                  ? generateProductInvoicePdf(distribution, customer)
                  : generateFinancialProfitInvoicePdf(distribution, customer)
              }
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white glass-btn-primary rounded-xl cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download A5 PDF
            </button>
          </div>
        </div>

        {/* Printable A5 Landscape Executive Sheet (210mm ≈ 794px) */}
        <div className="p-3 sm:p-5 bg-slate-100/80 overflow-x-auto print:p-0 print:bg-white print:overflow-visible">
          <article className="print-a5-sheet w-full max-w-[794px] mx-auto bg-white border border-slate-200/90 rounded-2xl shadow-lg overflow-hidden text-slate-900">
            {/* Executive Navy Gradient Header (strictly 2-column side-by-side) */}
            <header className="relative bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 text-white px-4 sm:px-5 py-3.5 border-b-[3px] border-sky-500 flex max-[480px]:flex-col max-[480px]:items-start items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500 to-sky-400 text-white flex items-center justify-center shadow-sm shrink-0">
                  <Zap className="w-4 h-4 fill-current" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm sm:text-[15px] font-extrabold tracking-tight leading-tight">
                    SPEEDNET RUPSHA
                  </p>
                  <p className="text-xs sm:text-[10px] print:text-[10px] text-sky-200 mt-0.5">
                    100% Optical Fiber · Hotline: 09639227045
                  </p>
                  <p className="text-xs sm:text-[9.5px] print:text-[9.5px] text-slate-300 mt-0.5">
                    WhatsApp: 01986068012 · Rupsha, Khulna
                  </p>
                </div>
              </div>

              <div className="w-full min-[481px]:w-auto rounded-xl bg-white/[0.07] border border-white/15 px-3 py-2 text-left min-[481px]:text-right shrink-0">
                <div className="flex items-center justify-start min-[481px]:justify-end gap-1.5">
                  <span
                    className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] sm:text-[8.5px] print:text-[8.5px] font-bold uppercase tracking-wider ${
                      tab === 'product'
                        ? 'bg-sky-500/20 text-sky-200 border border-sky-400/30'
                        : isProfit
                          ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                          : 'bg-rose-500/20 text-rose-200 border border-rose-400/30'
                    }`}
                  >
                    {tab === 'product'
                      ? 'Issued'
                      : isProfit
                        ? 'Surplus'
                        : 'Deficit'}
                  </span>
                  <p className="text-xs sm:text-[10px] print:text-[10px] font-bold uppercase tracking-wider text-white whitespace-nowrap">
                    {tab === 'product'
                      ? 'Product Invoice'
                      : 'Profit & Loss'}
                  </p>
                </div>
                <p className="text-xs sm:text-[9.5px] print:text-[9.5px] text-sky-300 mt-0.5 whitespace-nowrap">
                  {tab === 'product'
                    ? 'Field Cable & Hardware Slip'
                    : 'Cost Reconciliation Statement'}
                </p>
                <p className="text-xs sm:text-[9.5px] print:text-[9.5px] font-mono text-slate-300 mt-0.5 tabular-nums whitespace-nowrap">
                  {tab === 'product' ? 'PROD-' : 'FIN-'}
                  {distribution.workOrderId} ·{' '}
                  {formatDisplayDate(distribution.distributedAt)}
                </p>
              </div>
            </header>

            <div className="p-4 sm:p-5 space-y-3.5">
              {/* Dual Subscriber / Connection Info Cards (consistent left-aligned layout) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-slate-50/90 border border-slate-200/90 overflow-hidden">
                  <div className="h-1 w-full bg-gradient-to-r from-blue-600 to-sky-500" />
                  <div className="p-3 space-y-1">
                    <p className="inline-flex items-center gap-1 text-xs sm:text-[10px] print:text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <User className="w-3 h-3 text-blue-600" aria-hidden="true" />
                      Subscriber
                    </p>
                    <p className="text-sm font-bold text-slate-900 leading-snug">
                      {distribution.customerName}
                    </p>
                    <p className="font-mono text-xs sm:text-[11px] print:text-[11px] text-slate-600">
                      {distribution.customerPhone}
                    </p>
                    <p className="text-xs sm:text-[11px] print:text-[11px] text-slate-500 leading-snug">
                      {distribution.customerAddress}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50/90 border border-slate-200/90 overflow-hidden">
                  <div
                    className={`h-1 w-full bg-gradient-to-r ${
                      tab === 'product'
                        ? 'from-sky-500 to-indigo-500'
                        : 'from-emerald-500 to-teal-500'
                    }`}
                  />
                  <div className="p-3 space-y-1">
                    <p className="inline-flex items-center gap-1 text-xs sm:text-[10px] print:text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <Wifi className="w-3 h-3 text-sky-600" aria-hidden="true" />
                      {tab === 'product'
                        ? 'Connection Details'
                        : 'Settlement Account'}
                    </p>
                    <p className="text-sm font-bold text-blue-700 leading-snug">
                      {distribution.packageName}
                    </p>
                    <p className="font-mono text-xs sm:text-[11px] print:text-[11px] text-slate-600">
                      Work Order: {distribution.workOrderId}
                    </p>
                    <p className="text-xs sm:text-[11px] print:text-[11px] text-slate-500">
                      {tab === 'product'
                        ? `Source: ${
                            distribution.source === 'auto'
                              ? 'Auto (Registration)'
                              : 'Manual Field Entry'
                          }`
                        : `Cost Recovery: ${recoveryRatio}%`}
                    </p>
                  </div>
                </div>
              </div>

              {tab === 'product' ? (
                <div className="space-y-3.5">
                  <div className="overflow-x-auto rounded-xl border border-slate-200/90">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-900 text-white text-[10px] font-semibold uppercase tracking-wider">
                          <th className="py-2.5 pl-3 pr-1.5 w-8 text-slate-300">
                            #
                          </th>
                          <th className="py-2.5 px-2">Material Item</th>
                          <th className="py-2.5 px-2 text-right whitespace-nowrap">
                            Qty
                          </th>
                          <th className="py-2.5 px-2 text-right whitespace-nowrap">
                            Rate
                          </th>
                          <th className="py-2.5 pl-2 pr-3 text-right whitespace-nowrap">
                            Amount
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        <tr className="bg-white">
                          <td className="py-2.5 pl-3 pr-1.5 font-mono text-[11px] text-slate-400 align-top">
                            01
                          </td>
                          <td className="py-2.5 px-2">
                            <p className="font-semibold text-slate-900">
                              {distribution.fiberTypeName}
                            </p>
                            {distribution.startReading != null &&
                              distribution.endReading != null && (
                                <p className="font-mono text-[10.5px] text-slate-500 mt-0.5">
                                  Reading: {distribution.startReading}m →{' '}
                                  {distribution.endReading}m
                                </p>
                              )}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                            {distribution.fiberMeters} m
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                            {formatBdt(distribution.fiberRatePerMeter)}/m
                          </td>
                          <td className="py-2.5 pl-2 pr-3 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatBdt(distribution.cableCost, true)}
                          </td>
                        </tr>
                        <tr className="bg-slate-50/75">
                          <td className="py-2.5 pl-3 pr-1.5 font-mono text-[11px] text-slate-400">
                            02
                          </td>
                          <td className="py-2.5 px-2 font-semibold text-slate-900">
                            TJ Box — {distribution.tjName}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                            {distribution.tjQty} pcs
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                            {formatBdt(distribution.tjUnitCost)}
                          </td>
                          <td className="py-2.5 pl-2 pr-3 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatBdt(
                              distribution.tjQty * distribution.tjUnitCost,
                              true,
                            )}
                          </td>
                        </tr>
                        <tr className="bg-white">
                          <td className="py-2.5 pl-3 pr-1.5 font-mono text-[11px] text-slate-400">
                            03
                          </td>
                          <td className="py-2.5 px-2 font-semibold text-slate-900">
                            Patch Cord — {distribution.patchCordName}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                            {distribution.patchCordQty} pcs
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                            {formatBdt(distribution.patchCordUnitCost)}
                          </td>
                          <td className="py-2.5 pl-2 pr-3 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatBdt(
                              distribution.patchCordQty *
                                distribution.patchCordUnitCost,
                              true,
                            )}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Notes & Verification + Cost Summary */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
                    <div className="rounded-xl bg-slate-50/90 border border-slate-200/90 p-3 flex flex-col justify-between gap-2.5 text-xs">
                      <div>
                        <p className="text-xs sm:text-[10px] print:text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Allocation Notes
                        </p>
                        <p className="text-xs sm:text-[11px] print:text-[11px] text-slate-600 mt-1 leading-relaxed">
                          {distribution.notes ||
                            (customer?.reference
                              ? `Reference: ${customer.reference}`
                              : 'Standard field material issuance.')}
                        </p>
                      </div>
                      <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between text-xs sm:text-[10.5px] print:text-[10.5px]">
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Verified Stock Issue
                        </span>
                        <span className="font-mono text-slate-500">
                          3 Items
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-50/90 border border-slate-200/90 p-3 flex flex-col justify-between gap-2 text-xs">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-slate-600">
                          <span>Fiber Cable Cost</span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatBdt(distribution.cableCost, true)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600">
                          <span>Accessories (TJ + Patch)</span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatBdt(distribution.accessoriesCost, true)}
                          </span>
                        </div>
                      </div>
                      <div className="rounded-lg bg-gradient-to-r from-slate-900 to-blue-800 text-white px-3 py-2 flex items-center justify-between gap-3 shadow-xs">
                        <span className="text-xs sm:text-[10px] print:text-[10px] font-bold uppercase tracking-wider text-sky-200 whitespace-nowrap">
                          Total Cost
                        </span>
                        <span className="font-mono text-sm font-extrabold tabular-nums whitespace-nowrap">
                          {formatBdt(distribution.totalMaterialCost, true)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-stretch">
                  <div className="md:col-span-7 overflow-x-auto rounded-xl border border-slate-200/90">
                    <table className="w-full text-left border-collapse text-xs h-full">
                      <thead>
                        <tr className="bg-slate-900 text-white text-[10px] font-semibold uppercase tracking-wider">
                          <th className="py-2.5 pl-3 pr-2">
                            Financial Component
                          </th>
                          <th className="py-2.5 px-2 hidden sm:table-cell">
                            Details
                          </th>
                          <th className="py-2.5 pl-2 pr-3 text-right whitespace-nowrap">
                            Amount
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        <tr className="bg-white">
                          <td className="py-2.5 pl-3 pr-2 font-semibold text-slate-900">
                            Service / Installation Fee
                          </td>
                          <td className="py-2.5 px-2 text-[10.5px] text-slate-500 hidden sm:table-cell">
                            Collected from subscriber
                          </td>
                          <td className="py-2.5 pl-2 pr-3 text-right font-mono font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                            {formatBdt(distribution.serviceChargeCollected, true)}
                          </td>
                        </tr>
                        <tr className="bg-slate-50/75">
                          <td className="py-2.5 pl-3 pr-2 text-slate-800 font-medium">
                            Optical Fiber Cable Cost
                          </td>
                          <td className="py-2.5 px-2 text-[10.5px] text-slate-500 font-mono hidden sm:table-cell whitespace-nowrap">
                            {distribution.fiberMeters}m ×{' '}
                            {formatBdt(distribution.fiberRatePerMeter)}/m
                          </td>
                          <td className="py-2.5 pl-2 pr-3 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                            - {formatBdt(distribution.cableCost, true)}
                          </td>
                        </tr>
                        <tr className="bg-white">
                          <td className="py-2.5 pl-3 pr-2 text-slate-800 font-medium">
                            TJ Box &amp; Patch Cord
                          </td>
                          <td className="py-2.5 px-2 text-[10.5px] text-slate-500 hidden sm:table-cell">
                            {distribution.tjName} (×{distribution.tjQty}) ·{' '}
                            {distribution.patchCordName} (×
                            {distribution.patchCordQty})
                          </td>
                          <td className="py-2.5 pl-2 pr-3 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                            - {formatBdt(distribution.accessoriesCost, true)}
                          </td>
                        </tr>
                        <tr className="bg-slate-50/75">
                          <td className="py-2.5 pl-3 pr-2 font-semibold text-slate-900">
                            Total Material Cost
                          </td>
                          <td className="py-2.5 px-2 text-[10.5px] text-slate-500 hidden sm:table-cell">
                            Fiber + TJ + Patch Cord
                          </td>
                          <td className="py-2.5 pl-2 pr-3 text-right font-mono font-bold text-amber-800 tabular-nums whitespace-nowrap">
                            {formatBdt(distribution.totalMaterialCost, true)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Right Column: Net Profit/Loss + Customer Package Billing */}
                  <div className="md:col-span-5 flex flex-col justify-between gap-3">
                    <div
                      className={`rounded-xl border px-4 py-3.5 flex-1 flex flex-col justify-center ${
                        isProfit
                          ? 'bg-emerald-50/90 border-emerald-200'
                          : 'bg-rose-50/90 border-rose-200'
                      }`}
                    >
                      <p
                        className={`text-[11px] font-extrabold uppercase tracking-wide ${
                          isProfit ? 'text-emerald-900' : 'text-rose-900'
                        }`}
                      >
                        {isProfit
                          ? 'Net Installation Profit'
                          : 'Net Installation Deficit'}
                      </p>
                      <p
                        className={`font-mono text-2xl font-extrabold tabular-nums whitespace-nowrap mt-1 ${
                          isProfit ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {formatSignedBdt(distribution.netProfitLoss, true)}
                      </p>
                      <p className="text-[11px] text-slate-600 mt-1">
                        Service Fee − Material Cost · Recovery {recoveryRatio}%
                      </p>
                    </div>

                    {customer && (
                      <div className="rounded-xl bg-slate-50 border border-slate-200/90 px-4 py-3 text-xs space-y-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Customer Package Billing ({customer.billingMonths} mo)
                        </p>
                        <div className="flex items-center justify-between text-slate-600">
                          <span>{customer.packageName}</span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatBdt(packageTotal)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600">
                          <span>Service Fee</span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatBdt(distribution.serviceChargeCollected)}
                          </span>
                        </div>
                        <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between font-bold text-blue-700">
                          <span>Grand Payable</span>
                          <span className="font-mono text-sm tabular-nums whitespace-nowrap">
                            {formatBdt(
                              packageTotal + distribution.serviceChargeCollected,
                            )}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Executive Signature Block */}
              <div className="pt-2 grid grid-cols-1 min-[400px]:grid-cols-2 print:grid-cols-2 gap-6 sm:gap-12 text-center text-xs sm:text-[10.5px] print:text-[10.5px] text-slate-600">
                <div className="pt-4">
                  <div className="border-t border-dashed border-slate-300 pt-1.5 font-medium">
                    Technician / Storekeeper
                  </div>
                </div>
                <div className="pt-4">
                  <div className="border-t border-dashed border-slate-300 pt-1.5 font-medium">
                    Authorized Manager
                  </div>
                </div>
              </div>
            </div>

            {/* Clean A5 Landscape Document Footer Strip */}
            <footer className="bg-slate-50 border-t border-slate-200/80 px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-[10px] print:text-[10px] text-slate-500">
              <span>SpeedNet Rupsha · Rupsha, Khulna</span>
              <span className="font-mono">
                Official A5 Landscape Invoice (210 × 148 mm)
              </span>
            </footer>
          </article>
        </div>
      </div>
    </div>
  );
};
