import React, { useMemo, useState } from 'react';
import {
  Calculator,
  Download,
  FileSpreadsheet,
  FileText,
  Package,
  PieChart,
  Receipt,
  RotateCcw,
  Scale,
  Search,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import { TODAY_ISO } from '../../data/seedData';
import type { ProductDistribution } from '../../types/isp';
import {
  calculateCostLedgerMetrics,
  formatBdt,
  formatSignedBdt,
} from '../../utils/calculations';
import {
  exportToCsv,
  generateFinancialProfitInvoicePdf,
  generateProductInvoicePdf,
} from '../../utils/pdfGenerator';
import { formatDisplayDate } from '../../utils/dateFormat';
import { GlassDateInput } from '../common/GlassDateInput';
import { InvoicePreviewModal } from './InvoicePreviewModal';

type QuickFilter = 'all' | 'profit' | 'deficit' | 'month';

function renderNetSettlement(amount: number, positiveLabel: string) {
  const isPositive = amount >= 0;
  return (
    <div className="inline-flex items-center justify-end gap-2 whitespace-nowrap">
      <span
        className={`font-mono text-xs font-bold tabular-nums whitespace-nowrap ${
          isPositive ? 'text-emerald-700' : 'text-rose-700'
        }`}
      >
        {formatSignedBdt(amount, true)}
      </span>
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold leading-none whitespace-nowrap ${
          isPositive
            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
            : 'bg-rose-50 text-rose-700 border border-rose-200/70'
        }`}
      >
        {isPositive ? positiveLabel : 'Deficit'}
      </span>
    </div>
  );
}

export const CostLedgerReports: React.FC = () => {
  const { distributions, customers } = useIspStore();

  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [showFormula, setShowFormula] = useState(false);

  const [modalState, setModalState] = useState<{
    dist: ProductDistribution;
    tab: 'product' | 'financial';
  } | null>(null);

  const filtered = useMemo(() => {
    return distributions.filter((d) => {
      if (quickFilter === 'profit' && d.netProfitLoss < 0) return false;
      if (quickFilter === 'deficit' && d.netProfitLoss >= 0) return false;
      if (
        quickFilter === 'month' &&
        !d.distributedAt.startsWith(TODAY_ISO.slice(0, 7))
      ) {
        return false;
      }
      if (fromDate && d.distributedAt < fromDate) return false;
      if (toDate && d.distributedAt > toDate) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          d.customerName.toLowerCase().includes(q) ||
          d.workOrderId.toLowerCase().includes(q) ||
          d.tjName.toLowerCase().includes(q) ||
          d.patchCordName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [distributions, quickFilter, search, fromDate, toDate]);

  const metrics = useMemo(() => calculateCostLedgerMetrics(filtered), [filtered]);

  const handleExportCsv = () => {
    exportToCsv(
      `SpeedNet-Cost-Ledger-${TODAY_ISO}.csv`,
      [
        'Work Order',
        'Customer Name',
        'Date',
        'Fiber (m)',
        'Cable Cost (BDT)',
        'TJ Box',
        'Patch Cord',
        'Accessories Cost (BDT)',
        'Gross Material Cost (BDT)',
        'Service Charge (BDT)',
        'Net Profit/Loss (BDT)',
      ],
      filtered.map((d) => [
        d.workOrderId,
        d.customerName,
        formatDisplayDate(d.distributedAt),
        d.fiberMeters,
        d.cableCost,
        `${d.tjName} x${d.tjQty}`,
        `${d.patchCordName} x${d.patchCordQty}`,
        d.accessoriesCost,
        d.totalMaterialCost,
        d.serviceChargeCollected,
        d.netProfitLoss,
      ]),
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Row (Matches Reference Image 5) */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-700 tracking-wide">
            SpeedNet Rupsha · Financial Reporting
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
            Cost Ledger &amp; Financial Reports
          </h1>
          <p className="font-bengali text-xs text-slate-500 mt-1">
            প্রতিটি কাস্টমারের প্রোডাক্ট ইনভয়েস এবং লাভ-ক্ষতির ফাইনান্সিয়াল
            ইনভয়েস আলাদাভাবে PDF ডাউনলোড করুন
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setShowFormula((v) => !v)}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[40px] text-xs font-semibold text-slate-700 glass-btn-secondary rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
            Audit Formula
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[40px] text-xs font-semibold text-white glass-btn-primary rounded-xl cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </div>

      {showFormula && (
        <div className="rounded-2xl glass-sidebar text-slate-100 p-4 text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 font-mono">
            <p>
              Gross Material Cost = (Fiber Meters × Rate/m) + (TJ Qty × TJ Rate)
              + (Patch Cord Qty × Patch Rate)
            </p>
            <p>
              Net Profit / Loss = Service Fee Collected − Gross Material Cost ·
              Recovery Ratio = (Service Fee ÷ Gross Material Cost) × 100%
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowFormula(false)}
            className="text-slate-400 hover:text-white underline cursor-pointer"
          >
            Hide
          </button>
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="glass-panel rounded-2xl p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] sm:text-xs font-semibold text-slate-600">
              Gross Material Cost
            </p>
            <Package className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
          </div>
          <p className="text-base sm:text-2xl font-bold font-mono text-slate-900 mt-1.5 sm:mt-2 tabular-nums">
            {formatBdt(metrics.grossMaterialCost, true)}
          </p>
          <p className="text-[10.5px] sm:text-[11px] text-amber-700 mt-1 hidden sm:block">
            Fiber, patch cords &amp; TJ hardware
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] sm:text-xs font-semibold text-slate-600">
              Service Fee Collected
            </p>
            <Wallet className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          </div>
          <p className="text-base sm:text-2xl font-bold font-mono text-emerald-700 mt-1.5 sm:mt-2 tabular-nums">
            {formatBdt(metrics.serviceFeeCollected, true)}
          </p>
          <p className="text-[10.5px] sm:text-[11px] text-emerald-700 mt-1 hidden sm:block">
            Installation &amp; connection fees received
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] sm:text-xs font-semibold text-slate-600">
              Unrecovered Deficit
            </p>
            <TrendingDown className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
          </div>
          <p className="text-base sm:text-2xl font-bold font-mono text-rose-700 mt-1.5 sm:mt-2 tabular-nums">
            {formatBdt(metrics.unrecoveredDeficit, true)}
          </p>
          <p className="text-[10.5px] sm:text-[11px] text-rose-700 mt-1 hidden sm:block">
            Material subsidies not covered by fee
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] sm:text-xs font-semibold text-slate-600">
              Net Balance / Surplus
            </p>
            <Scale className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
          </div>
          <p
            className={`text-base sm:text-2xl font-bold font-mono mt-1.5 sm:mt-2 tabular-nums ${
              metrics.netBalance >= 0 ? 'text-blue-700' : 'text-rose-700'
            }`}
          >
            {formatSignedBdt(metrics.netBalance, true)}
          </p>
          <p className="text-[10.5px] sm:text-[11px] text-slate-500 mt-1 tabular-nums">
            {metrics.settledCount} settled · {metrics.deficitCount} deficit ·{' '}
            {metrics.totalCount} total
          </p>
        </div>
      </div>

      {/* Installation Cost Recovery Analytics Bar */}
      <section className="glass-panel rounded-2xl p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex-1">
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                <PieChart
                  className="w-4 h-4 text-blue-600"
                  aria-hidden="true"
                />
                Installation Cost Recovery Analytics
              </span>
              <span className="font-mono text-xs font-bold text-blue-700 tabular-nums">
                Recovery Ratio: {metrics.recoveryRatio.toFixed(1)}%
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-blue-600 rounded-full transition-all"
                style={{
                  width: `${Math.min(100, metrics.recoveryRatio)}%`,
                }}
              />
            </div>
            <p className="text-xs text-slate-500 mt-2 font-mono tabular-nums">
              {formatBdt(metrics.serviceFeeCollected, true)} collected against{' '}
              {formatBdt(metrics.grossMaterialCost, true)} gross material cost (
              {metrics.recoveryRatio.toFixed(1)}% recovery); unrecovered
              deficit: {formatBdt(metrics.unrecoveredDeficit, true)}.
            </p>
          </div>

          <div className="flex items-center gap-6 shrink-0 border-t md:border-t-0 md:border-l border-slate-100 pt-3 md:pt-0 md:pl-6 text-center">
            <div>
              <p className="text-[11px] font-semibold text-slate-500">Settled</p>
              <p className="font-mono text-lg font-bold text-emerald-700 tabular-nums">
                {metrics.settledCount}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500">Deficit</p>
              <p className="font-mono text-lg font-bold text-rose-700 tabular-nums">
                {metrics.deficitCount}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500">
                Total WO
              </p>
              <p className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                {metrics.totalCount}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Filters & Reconciliation Criteria */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5 space-y-3.5 sm:space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
          <p className="text-xs font-bold text-slate-700">
            Filters &amp; Reconciliation Criteria
          </p>
          <div className="flex flex-nowrap items-center gap-1 p-1 glass-segment rounded-xl overflow-x-auto no-scrollbar max-w-full">
            {(
              [
                { id: 'all', label: 'All Records' },
                { id: 'profit', label: 'Settled / Profit' },
                { id: 'deficit', label: 'In Deficit' },
                { id: 'month', label: 'This Month' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setQuickFilter(btn.id)}
                className={`px-3 py-2 sm:py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  quickFilter === btn.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Search cost ledger records"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Customer name, work order ID..."
              className="w-full pl-9 pr-3 py-2.5 sm:py-2 min-h-[40px] text-xs rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <GlassDateInput
            size="sm"
            ariaLabel="From date"
            placeholder="From (dd-mm-yyyy)"
            value={fromDate}
            onChange={setFromDate}
            allowClear
            className="w-full"
          />

          <GlassDateInput
            size="sm"
            ariaLabel="To date"
            placeholder="To (dd-mm-yyyy)"
            value={toDate}
            onChange={setToDate}
            allowClear
            className="w-full"
          />

          <button
            type="button"
            onClick={() => {
              setQuickFilter('all');
              setSearch('');
              setFromDate('');
              setToDate('');
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[40px] text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Clear Filters
          </button>
        </div>
      </section>

      {/* Connection Cost Reconciliation Ledger Table */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Connection Cost Reconciliation Ledger
              </h2>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200/80 tabular-nums whitespace-nowrap">
                {filtered.length} {filtered.length === 1 ? 'record' : 'records'}
              </span>
            </div>
            <p className="font-bengali text-xs text-slate-500 mt-0.5">
              প্রতিটি কাস্টমার কানেকশনের আইটেমাইজড খরচ, সার্ভিস চার্জ ও আলাদা
              PDF ইনভয়েস
            </p>
          </div>

          {filtered.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50/80 border border-amber-200/70 text-amber-800 font-mono font-semibold tabular-nums whitespace-nowrap">
                <span className="font-sans text-[11px] font-medium text-amber-700">
                  Gross:
                </span>
                {formatBdt(metrics.grossMaterialCost, true)}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100/90 border border-slate-200/80 text-slate-800 font-mono font-semibold tabular-nums whitespace-nowrap">
                <span className="font-sans text-[11px] font-medium text-slate-600">
                  Fee:
                </span>
                {formatBdt(metrics.serviceFeeCollected, true)}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono font-bold tabular-nums whitespace-nowrap ${
                  metrics.netBalance >= 0
                    ? 'bg-emerald-50/90 border-emerald-200/80 text-emerald-700'
                    : 'bg-rose-50/90 border-rose-200/80 text-rose-700'
                }`}
              >
                <span className="font-sans text-[11px] font-semibold">
                  Net:
                </span>
                {formatSignedBdt(metrics.netBalance, true)}
              </span>
            </div>
          )}
        </div>

        <div className="md:overflow-x-auto md:rounded-xl md:border md:border-slate-200/80 md:bg-white/60">
          <table className="w-full text-left border-collapse text-sm block md:table">
            <thead className="hidden md:table-header-group">
              <tr className="bg-slate-50/90 border-b border-slate-200 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="pl-3.5 pr-2.5 py-2.5">
                  Customer &amp; Work Order
                </th>
                <th className="px-2.5 py-2.5">
                  Fiber Calculation
                </th>
                <th className="px-2.5 py-2.5">Accessories</th>
                <th className="px-2.5 py-2.5 text-right whitespace-nowrap">
                  Gross Cost
                </th>
                <th className="px-2.5 py-2.5 text-right whitespace-nowrap">
                  Service Fee
                </th>
                <th className="px-2.5 py-2.5 text-right whitespace-nowrap">
                  Net Settlement
                </th>
                <th className="pl-2.5 pr-3.5 py-2.5 text-right whitespace-nowrap">
                  Invoices (PDF)
                </th>
              </tr>
            </thead>
            <tbody className="block md:table-row-group space-y-3 md:space-y-0 md:divide-y md:divide-slate-100">
              {filtered.length === 0 ? (
                <tr className="block md:table-row">
                  <td
                    colSpan={7}
                    className="block md:table-cell px-4 py-10 text-center text-xs text-slate-500"
                  >
                    No connection cost records match your filters.
                  </td>
                </tr>
              ) : (
                filtered.map((d) => {
                  const cust = customers.find((c) => c.id === d.customerId);
                  return (
                    <tr
                      key={d.id}
                      className="block md:table-row rounded-2xl md:rounded-none border border-slate-200/80 md:border-0 bg-white/85 md:bg-transparent p-3.5 md:p-0 shadow-xs md:shadow-none md:hover:bg-blue-50/35 transition-colors align-middle"
                    >
                      <td className="flex items-start justify-between gap-2 md:table-cell pb-2.5 mb-2 border-b border-slate-100 md:border-0 md:mb-0 md:pl-3.5 md:pr-2.5 md:py-3 align-middle">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 leading-snug">
                            {d.customerName}
                          </p>
                          <p className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap mt-0.5">
                            <span className="font-mono">{d.workOrderId}</span> ·{' '}
                            {formatDisplayDate(d.distributedAt)}
                          </p>
                        </div>
                        <div className="md:hidden shrink-0">
                          {renderNetSettlement(d.netProfitLoss, 'Profit')}
                        </div>
                      </td>
                      <td className="flex items-center justify-between gap-2 md:table-cell py-1 md:px-2.5 md:py-3 text-xs font-mono tabular-nums align-middle">
                        <span className="font-sans text-[11px] font-semibold text-slate-500 md:hidden">
                          Fiber
                        </span>
                        <div className="text-right md:text-left">
                          <p className="text-slate-900 font-semibold whitespace-nowrap">
                            {d.fiberMeters}m × ৳{d.fiberRatePerMeter} ={' '}
                            {formatBdt(d.cableCost)}
                          </p>
                          <p className="text-[11px] text-slate-500 font-sans mt-0.5 leading-snug">
                            {d.fiberTypeName}
                          </p>
                        </div>
                      </td>
                      <td className="flex items-center justify-between gap-2 md:table-cell py-1 md:px-2.5 md:py-3 text-xs align-middle leading-snug">
                        <span className="text-[11px] font-semibold text-slate-500 md:hidden">
                          Accessories
                        </span>
                        <div className="text-right md:text-left">
                          <p className="text-slate-800">
                            <span className="text-slate-500 font-medium">TJ:</span>{' '}
                            {d.tjQty > 0 ? `${d.tjName} (×${d.tjQty})` : 'None'}
                          </p>
                          <p className="text-slate-600 mt-0.5">
                            <span className="text-slate-500 font-medium">
                              Patch:
                            </span>{' '}
                            {d.patchCordQty > 0
                              ? `${d.patchCordName} (×${d.patchCordQty})`
                              : 'None'}
                          </p>
                        </div>
                      </td>
                      <td className="flex items-center justify-between gap-2 md:table-cell py-1 md:px-2.5 md:py-3 text-right font-mono text-xs font-semibold text-amber-800 tabular-nums whitespace-nowrap align-middle">
                        <span className="font-sans text-[11px] font-semibold text-slate-500 md:hidden">
                          Gross Cost
                        </span>
                        <span>{formatBdt(d.totalMaterialCost, true)}</span>
                      </td>
                      <td className="flex items-center justify-between gap-2 md:table-cell py-1 md:px-2.5 md:py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap align-middle">
                        <span className="font-sans text-[11px] font-semibold text-slate-500 md:hidden">
                          Service Fee
                        </span>
                        <span>{formatBdt(d.serviceChargeCollected, true)}</span>
                      </td>
                      <td className="hidden md:table-cell px-2.5 py-3 text-right whitespace-nowrap align-middle">
                        {renderNetSettlement(d.netProfitLoss, 'Profit')}
                      </td>
                      <td className="block md:table-cell pt-2.5 mt-2 border-t border-slate-100 md:border-0 md:mt-0 md:pl-2.5 md:pr-3.5 md:py-3 text-right whitespace-nowrap align-middle">
                        <div className="flex md:inline-flex items-center justify-end gap-1.5 md:gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setModalState({ dist: d, tab: 'product' })
                            }
                            className="flex-1 md:flex-none inline-flex items-center justify-center gap-1 px-2.5 py-2 md:px-2 md:py-1 min-h-[40px] md:min-h-0 text-xs md:text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer whitespace-nowrap"
                            title="Preview & Download Separate Product Invoice PDF"
                          >
                            <FileText className="w-3.5 h-3.5 md:w-3 md:h-3" aria-hidden="true" />
                            Product
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setModalState({ dist: d, tab: 'financial' })
                            }
                            className="flex-1 md:flex-none inline-flex items-center justify-center gap-1 px-2.5 py-2 md:px-2 md:py-1 min-h-[40px] md:min-h-0 text-xs md:text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg cursor-pointer whitespace-nowrap"
                            title="Preview & Download Financial Profit/Loss Invoice PDF"
                          >
                            <Receipt className="w-3.5 h-3.5 md:w-3 md:h-3" aria-hidden="true" />
                            Profit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              generateProductInvoicePdf(d, cust);
                              generateFinancialProfitInvoicePdf(d, cust);
                            }}
                            aria-label={`Download both PDF invoices for ${d.customerName}`}
                            className="inline-flex items-center justify-center p-2.5 md:p-1.5 min-w-[40px] min-h-[40px] md:min-w-0 md:min-h-0 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                            title="Download both PDFs immediately"
                          >
                            <Download className="w-4 h-4 md:w-3.5 md:h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {filtered.length > 0 && (
              <tfoot className="block md:table-footer-group mt-3 md:mt-0">
                <tr className="block md:table-row rounded-2xl md:rounded-none bg-slate-100/90 md:bg-slate-50/95 border border-slate-200 md:border-0 md:border-t md:border-slate-200 p-3.5 md:p-0 text-xs font-semibold">
                  <td
                    colSpan={3}
                    className="block md:table-cell pb-2 md:pb-3 md:pl-3.5 md:pr-2.5 md:py-3 text-slate-800 whitespace-nowrap"
                  >
                    Reconciled Total ({filtered.length}{' '}
                    {filtered.length === 1 ? 'record' : 'records'})
                  </td>
                  <td className="flex items-center justify-between md:table-cell py-1 md:px-2.5 md:py-3 text-right font-mono font-bold text-amber-800 tabular-nums whitespace-nowrap">
                    <span className="font-sans text-[11px] text-slate-500 md:hidden">
                      Gross Material Cost
                    </span>
                    <span>{formatBdt(metrics.grossMaterialCost, true)}</span>
                  </td>
                  <td className="flex items-center justify-between md:table-cell py-1 md:px-2.5 md:py-3 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                    <span className="font-sans text-[11px] text-slate-500 md:hidden">
                      Service Fee Collected
                    </span>
                    <span>{formatBdt(metrics.serviceFeeCollected, true)}</span>
                  </td>
                  <td className="flex items-center justify-between md:table-cell pt-2 mt-1 border-t border-slate-200 md:border-0 md:mt-0 md:px-2.5 md:py-3 text-right whitespace-nowrap">
                    <span className="font-sans text-[11px] text-slate-600 md:hidden">
                      Net Settlement
                    </span>
                    {renderNetSettlement(metrics.netBalance, 'Surplus')}
                  </td>
                  <td className="hidden md:table-cell pl-2.5 pr-3.5 py-3" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {modalState && (
        <InvoicePreviewModal
          distribution={modalState.dist}
          customer={customers.find((c) => c.id === modalState.dist.customerId)}
          initialTab={modalState.tab}
          onClose={() => setModalState(null)}
        />
      )}
    </div>
  );
};
