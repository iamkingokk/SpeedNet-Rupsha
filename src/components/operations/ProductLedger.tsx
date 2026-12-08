import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Check,
  FileText,
  Package,
  Sliders,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import { TODAY_ISO } from '../../data/seedData';
import type { MaterialCatalog, ProductDistribution } from '../../types/isp';
import {
  calculateCostLedgerMetrics,
  calculateFiberMeters,
  calculateProductDistributionCosts,
  formatBdt,
  formatSignedBdt,
  formatUnitPrice,
  hasPreAssignedMaterials,
} from '../../utils/calculations';
import { formatDisplayDate } from '../../utils/dateFormat';
import { GlassDateInput } from '../common/GlassDateInput';
import { InvoicePreviewModal } from './InvoicePreviewModal';

export const ProductLedger: React.FC = () => {
  const {
    customers,
    distributions,
    catalog,
    selectedCustomerForDistribution,
    clearSelectedDistributionCustomer,
    saveProductDistribution,
    deleteProductDistribution,
    updateMaterialCatalog,
  } = useIspStore();

  const [customerId, setCustomerId] = useState<string>('');
  const [fiberTypeId, setFiberTypeId] = useState<string>(
    catalog.fiberOptions[0]?.id ?? '',
  );
  const [directMeters, setDirectMeters] = useState<string>('');
  const [startReading, setStartReading] = useState<string>('');
  const [endReading, setEndReading] = useState<string>('');
  const [patchCordTypeId, setPatchCordTypeId] = useState<string>('none');
  const [patchCordQty, setPatchCordQty] = useState<string>('1');
  const [tjTypeId, setTjTypeId] = useState<string>('none');
  const [tjQty, setTjQty] = useState<string>('1');
  const [serviceCharge, setServiceCharge] = useState<string>('0');
  const [distributedAt, setDistributedAt] = useState<string>(TODAY_ISO);
  const [markCompleted, setMarkCompleted] = useState<boolean>(true);
  const [allocationSource, setAllocationSource] = useState<'auto' | 'manual'>(
    'manual',
  );
  const [notes, setNotes] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const [showRatesModal, setShowRatesModal] = useState(false);
  const [draftCatalog, setDraftCatalog] = useState<MaterialCatalog>(catalog);
  const [invoiceTarget, setInvoiceTarget] =
    useState<ProductDistribution | null>(null);

  const applyCustomerSelection = (id: string) => {
    setCustomerId(id);
    setFormError(null);
    setSaveSuccess(null);

    const cust = customers.find((c) => c.id === id);
    if (!cust) return;

    setServiceCharge(String(cust.serviceCharge));
    setDistributedAt(cust.connectionDate || TODAY_ISO);

    // Check if an existing distribution exists first, else auto-populate from registration preAssignedMaterials!
    const existingDist = distributions.find((d) => d.customerId === id);
    if (existingDist) {
      setFiberTypeId(existingDist.fiberTypeId);
      setDirectMeters(String(existingDist.fiberMeters));
      setStartReading(
        existingDist.startReading != null
          ? String(existingDist.startReading)
          : '',
      );
      setEndReading(
        existingDist.endReading != null ? String(existingDist.endReading) : '',
      );
      setTjTypeId(existingDist.tjTypeId);
      setTjQty(String(existingDist.tjQty || 1));
      setPatchCordTypeId(existingDist.patchCordTypeId);
      setPatchCordQty(String(existingDist.patchCordQty || 1));
      setServiceCharge(String(existingDist.serviceChargeCollected));
      setAllocationSource(existingDist.source);
      setNotes(existingDist.notes || '');
      return;
    }

    if (hasPreAssignedMaterials(cust.preAssignedMaterials)) {
      const m = cust.preAssignedMaterials!;
      setFiberTypeId(m.fiberTypeId || catalog.fiberOptions[0]?.id || '');
      setDirectMeters(m.fiberMeters ? String(m.fiberMeters) : '');
      setStartReading(m.startReading != null ? String(m.startReading) : '');
      setEndReading(m.endReading != null ? String(m.endReading) : '');
      setTjTypeId(m.tjTypeId || 'none');
      setTjQty(String(m.tjQty || 1));
      setPatchCordTypeId(m.patchCordTypeId || 'none');
      setPatchCordQty(String(m.patchCordQty || 1));
      setAllocationSource('auto');
      setNotes('Auto-loaded from registration form');
    } else {
      setFiberTypeId(catalog.fiberOptions[0]?.id ?? '');
      setDirectMeters('');
      setStartReading('');
      setEndReading('');
      setTjTypeId('none');
      setTjQty('1');
      setPatchCordTypeId('none');
      setPatchCordQty('1');
      setAllocationSource('manual');
      setNotes('');
    }
  };

  useEffect(() => {
    if (selectedCustomerForDistribution) {
      applyCustomerSelection(selectedCustomerForDistribution);
      clearSelectedDistributionCustomer();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCustomerForDistribution]);

  const computedMeters = useMemo(() => {
    const s = startReading.trim() !== '' ? Number(startReading) : null;
    const e = endReading.trim() !== '' ? Number(endReading) : null;
    const d = directMeters.trim() !== '' ? Number(directMeters) : 0;
    return calculateFiberMeters(d, s, e);
  }, [directMeters, startReading, endReading]);

  const liveCalc = useMemo(
    () =>
      calculateProductDistributionCosts(
        {
          fiberTypeId,
          fiberMeters: computedMeters,
          tjTypeId,
          tjQty: tjTypeId === 'none' ? 0 : Math.max(1, Number(tjQty) || 1),
          patchCordTypeId,
          patchCordQty:
            patchCordTypeId === 'none'
              ? 0
              : Math.max(1, Number(patchCordQty) || 1),
          serviceChargeCollected: Math.max(0, Number(serviceCharge) || 0),
        },
        catalog,
      ),
    [
      fiberTypeId,
      computedMeters,
      tjTypeId,
      tjQty,
      patchCordTypeId,
      patchCordQty,
      serviceCharge,
      catalog,
    ],
  );

  const ledgerMetrics = useMemo(
    () => calculateCostLedgerMetrics(distributions),
    [distributions],
  );

  const handleConfirmDistribution = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) {
      setFormError('Please select a subscriber / customer first.');
      return;
    }
    if (
      computedMeters <= 0 &&
      tjTypeId === 'none' &&
      patchCordTypeId === 'none'
    ) {
      setFormError(
        'Enter fiber meters or select at least one accessory (TJ / Patch Cord).',
      );
      return;
    }

    setFormError(null);
    const saved = saveProductDistribution({
      customerId,
      fiberTypeId,
      fiberMeters: computedMeters,
      startReading: startReading.trim() !== '' ? Number(startReading) : null,
      endReading: endReading.trim() !== '' ? Number(endReading) : null,
      patchCordTypeId,
      patchCordQty:
        patchCordTypeId === 'none' ? 0 : Math.max(1, Number(patchCordQty) || 1),
      tjTypeId,
      tjQty: tjTypeId === 'none' ? 0 : Math.max(1, Number(tjQty) || 1),
      serviceChargeCollected: Math.max(0, Number(serviceCharge) || 0),
      distributedAt: distributedAt || TODAY_ISO,
      source: allocationSource,
      markCustomerCompleted: markCompleted,
      notes: notes.trim() || undefined,
    });

    if (saved) {
      setSaveSuccess(
        `Saved product ledger for ${saved.customerName}: Product Cost ${formatBdt(
          saved.totalMaterialCost,
        )}, Net ${formatSignedBdt(saved.netProfitLoss)} (${
          saved.netProfitLoss >= 0 ? 'Profit' : 'Loss'
        }).`,
      );
      setCustomerId('');
      setDirectMeters('');
      setStartReading('');
      setEndReading('');
      setTjTypeId('none');
      setPatchCordTypeId('none');
      setServiceCharge('0');
      setNotes('');
    }
  };

  const handleSaveRates = () => {
    updateMaterialCatalog(draftCatalog);
    setShowRatesModal(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-700 tracking-wide">
            SpeedNet Rupsha · Operations
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
            Product Ledger
          </h1>
        </div>
        <button
          type="button"
          onClick={() => {
            setDraftCatalog(catalog);
            setShowRatesModal(true);
          }}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-700 glass-btn-secondary rounded-xl cursor-pointer"
        >
          <Sliders className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
          Material Unit Rates
        </button>
      </div>

      {/* 4 Top KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="glass-panel rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-700">
              Total Fiber Used
            </p>
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-blue-500/12 border border-blue-200/60 text-blue-600 flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <div>
            <p
              data-testid="pl-kpi-fiber"
              className="text-lg sm:text-xl font-bold font-mono text-slate-900 tabular-nums"
            >
              {ledgerMetrics.totalFiberUsed} m
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Optical cable consumed
            </p>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-700">
              Total Material Cost
            </p>
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-amber-500/12 border border-amber-200/60 text-amber-600 flex items-center justify-center shrink-0">
              <Package className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <div>
            <p
              data-testid="pl-kpi-material-cost"
              className="text-lg sm:text-xl font-bold font-mono text-slate-900 tabular-nums"
            >
              {formatBdt(ledgerMetrics.grossMaterialCost, true)}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Fiber, TJ &amp; patch cords
            </p>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-700">
              Service Fee Collected
            </p>
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-500/12 border border-emerald-200/60 text-emerald-600 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <div>
            <p
              data-testid="pl-kpi-service-fee"
              className="text-lg sm:text-xl font-bold font-mono text-slate-900 tabular-nums"
            >
              {formatBdt(ledgerMetrics.serviceFeeCollected, true)}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Setup &amp; service fees
            </p>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-700">
              Net Margin / Profit
            </p>
            <span
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                ledgerMetrics.netBalance >= 0
                  ? 'bg-emerald-500/12 border-emerald-200/60 text-emerald-600'
                  : 'bg-rose-500/12 border-rose-200/60 text-rose-600'
              }`}
            >
              <TrendingUp className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <div>
            <p
              data-testid="pl-kpi-net-margin"
              className={`text-lg sm:text-xl font-bold font-mono tabular-nums ${
                ledgerMetrics.netBalance >= 0
                  ? 'text-emerald-700'
                  : 'text-rose-700'
              }`}
            >
              {formatSignedBdt(ledgerMetrics.netBalance, true)}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              {ledgerMetrics.netBalance >= 0
                ? 'Overall Profit (Surplus)'
                : 'Overall Loss (Deficit)'}
            </p>
          </div>
        </div>
      </div>

      {/* Tier 1: Distribute Product Workflow */}
      <section className="glass-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <p className="text-xs font-semibold text-blue-700">
              Field Material Workflow
            </p>
            <h2 className="text-lg font-bold text-slate-900">
              Distribute Product
            </h2>
          </div>
          {customerId && (
            <span
              data-testid="allocation-source-label"
              className={`text-xs font-semibold ${
                allocationSource === 'auto'
                  ? 'text-emerald-700'
                  : 'text-slate-600'
              }`}
            >
              {allocationSource === 'auto'
                ? 'Auto-loaded from Registration Form'
                : 'Manual Material Entry'}
            </span>
          )}
        </div>

        {saveSuccess && (
          <div
            role="status"
            className="mt-4 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900"
          >
            {saveSuccess}
          </div>
        )}
        {formError && (
          <div
            role="alert"
            className="mt-4 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800"
          >
            {formError}
          </div>
        )}

        <form
          onSubmit={handleConfirmDistribution}
          className="mt-5 grid grid-cols-1 xl:grid-cols-3 gap-6"
        >
          {/* Left 2 Columns: Inputs */}
          <div className="xl:col-span-2 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="pl-customer"
                  className="block font-bengali text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Subscriber / Customer (গ্রাহক নির্বাচন) *
                </label>
                <select
                  id="pl-customer"
                  value={customerId}
                  onChange={(e) => applyCustomerSelection(e.target.value)}
                  className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  <option value="">-- Choose Customer --</option>
                  {customers
                    .filter((c) => c.status !== 'Cancelled')
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName} ({c.workOrderId} · {c.status}
                        {hasPreAssignedMaterials(c.preAssignedMaterials)
                          ? ' · Auto'
                          : ''}
                        )
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="pl-fiber-type"
                  className="block font-bengali text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Fiber Cable (ফাইবার ক্যাবল স্টক থেকে)
                </label>
                <select
                  id="pl-fiber-type"
                  value={fiberTypeId}
                  onChange={(e) => setFiberTypeId(e.target.value)}
                  className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  {catalog.fiberOptions.length === 0 ? (
                    <option value="">-- No Fiber Cable in Catalog --</option>
                  ) : (
                    catalog.fiberOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.name} (৳{opt.ratePerMeter}/m)
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            {/* Optical Fiber Deployed Box */}
            <div className="rounded-2xl glass-subpanel p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bengali font-bold text-blue-900">
                  Optical Fiber Deployed (ব্যবহৃত অপটিক্যাল ফাইবার)
                </span>
                <span className="font-mono font-semibold text-blue-700 tabular-nums">
                  {computedMeters > 0
                    ? `Deployed: ${computedMeters} m`
                    : 'Not Deployed: 0 m'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="pl-total-fiber"
                    className="block font-bengali text-xs font-semibold text-slate-700 mb-1"
                  >
                    Total Fiber Used (মিটার) *
                  </label>
                  <input
                    id="pl-total-fiber"
                    type="number"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    placeholder="e.g. 60"
                    value={
                      startReading &&
                      endReading &&
                      Number(endReading) > Number(startReading)
                        ? String(computedMeters)
                        : directMeters
                    }
                    onChange={(e) => {
                      setStartReading('');
                      setEndReading('');
                      setDirectMeters(e.target.value);
                    }}
                    className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm font-mono rounded-lg border border-slate-200 bg-white tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="pl-start-reading"
                    className="block font-bengali text-xs font-semibold text-slate-700 mb-1"
                  >
                    Start Reading (ঐচ্ছিক শুরু)
                  </label>
                  <input
                    id="pl-start-reading"
                    type="number"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    placeholder="e.g. 1415"
                    value={startReading}
                    onChange={(e) => setStartReading(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm font-mono rounded-lg border border-slate-200 bg-white tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="pl-end-reading"
                    className="block font-bengali text-xs font-semibold text-slate-700 mb-1"
                  >
                    End Reading (ঐচ্ছিক শেষ)
                  </label>
                  <input
                    id="pl-end-reading"
                    type="number"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    placeholder="e.g. 1475"
                    value={endReading}
                    onChange={(e) => setEndReading(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm font-mono rounded-lg border border-slate-200 bg-white tabular-nums"
                  />
                </div>
              </div>
              <p className="font-bengali text-xs text-slate-500 leading-relaxed">
                ড্রাম নির্বাচন করার প্রয়োজন নেই; সরাসরি ব্যবহৃত মোট মিটার অথবা
                Start ও End Reading লিখুন।
              </p>
            </div>

            {/* Accessories & Service Charge */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5 min-w-0">
                <label
                  htmlFor="pl-patch-cord"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Patch Cord &amp; Qty
                </label>
                <div className="flex items-center gap-2 min-w-0">
                  <select
                    id="pl-patch-cord"
                    value={patchCordTypeId}
                    onChange={(e) => setPatchCordTypeId(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs rounded-lg border border-slate-200 bg-white truncate"
                  >
                    {catalog.patchCordOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.name}
                        {opt.unitPrice > 0 ? ` (৳${opt.unitPrice})` : ''}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    aria-label="Patch cord quantity"
                    min="1"
                    disabled={patchCordTypeId === 'none'}
                    value={patchCordTypeId === 'none' ? '0' : patchCordQty}
                    onChange={(e) => setPatchCordQty(e.target.value)}
                    className="w-16 shrink-0 px-2.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-mono text-center rounded-lg border border-slate-200 bg-white disabled:bg-slate-100 disabled:text-slate-400 tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1.5 min-w-0">
                <label
                  htmlFor="pl-tj"
                  className="block text-xs font-semibold text-slate-700"
                >
                  TJ Enclosure &amp; Qty
                </label>
                <div className="flex items-center gap-2 min-w-0">
                  <select
                    id="pl-tj"
                    value={tjTypeId}
                    onChange={(e) => setTjTypeId(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs rounded-lg border border-slate-200 bg-white truncate"
                  >
                    {catalog.tjOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.name}
                        {opt.unitPrice > 0 ? ` (৳${opt.unitPrice})` : ''}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    aria-label="TJ box quantity"
                    min="1"
                    disabled={tjTypeId === 'none'}
                    value={tjTypeId === 'none' ? '0' : tjQty}
                    onChange={(e) => setTjQty(e.target.value)}
                    className="w-16 shrink-0 px-2.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-mono text-center rounded-lg border border-slate-200 bg-white disabled:bg-slate-100 disabled:text-slate-400 tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div>
                <label
                  htmlFor="pl-service-charge"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Service Charge Collected (৳)
                </label>
                <input
                  id="pl-service-charge"
                  type="number"
                  min="0"
                  value={serviceCharge}
                  onChange={(e) => setServiceCharge(e.target.value)}
                  className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm font-mono font-semibold rounded-lg border border-slate-200 bg-white tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="pl-date"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Distribution Date
                </label>
                <GlassDateInput
                  id="pl-date"
                  value={distributedAt}
                  onChange={setDistributedAt}
                  className="w-full"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={markCompleted}
                onChange={(e) => setMarkCompleted(e.target.checked)}
                className="w-5 h-5 sm:w-4 sm:h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              Mark customer connection as Completed on confirm
            </label>
          </div>

          {/* Right Column: Allocation Summary */}
          <div className="rounded-2xl glass-summary p-5 flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Allocation Summary
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Live cost &amp; profit/loss settlement preview
              </p>

              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">Net fiber length</dt>
                  <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                    {computedMeters} m
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">Cable subtotal</dt>
                  <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatBdt(liveCalc.cableCost, true)}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">
                    Accessories (TJ + Patch Cord)
                  </dt>
                  <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatBdt(liveCalc.accessoriesCost, true)}
                  </dd>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                  <dt className="font-semibold text-slate-800">
                    Total Product Cost
                  </dt>
                  <dd className="font-mono font-bold text-amber-800 tabular-nums">
                    {formatBdt(liveCalc.totalMaterialCost, true)}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">Service charge received</dt>
                  <dd className="font-mono font-semibold text-emerald-700 tabular-nums">
                    {formatBdt(liveCalc.serviceChargeCollected, true)}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    {liveCalc.isProfit ? 'Net Profit' : 'Net Loss'}
                  </p>
                  <p className="text-xs sm:text-[11px] text-slate-500">
                    Service Fee − Material Cost
                  </p>
                </div>
                <p
                  data-testid="allocation-net-profit"
                  className={`font-mono text-lg font-extrabold tabular-nums ${
                    liveCalc.isProfit ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {formatSignedBdt(liveCalc.netProfitLoss, true)}
                </p>
              </div>
            </div>

            <button
              type="submit"
              className="mt-5 w-full py-3 sm:py-2.5 px-4 min-h-[46px] rounded-xl glass-btn-primary text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              Confirm &amp; Deduct Stock
            </button>
          </div>
        </form>
      </section>

      {/* Tier 2: Product Ledger Table */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <p className="text-xs font-semibold text-blue-700">
              Material &amp; Cable Consumption
            </p>
            <h2 className="text-base font-bold text-slate-900">
              Product Ledger ({distributions.length} records)
            </h2>
          </div>
          <p className="text-xs text-slate-500 tabular-nums">
            Profit: {formatBdt(ledgerMetrics.totalProfitSurplus)} · Loss:{' '}
            {formatBdt(ledgerMetrics.unrecoveredDeficit)}
          </p>
        </div>

        <div className="md:overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm block md:table">
            <thead className="hidden md:table-header-group">
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 pr-4 whitespace-nowrap">Customer Profile</th>
                <th className="py-2.5 pr-4 whitespace-nowrap">Fiber / Reading</th>
                <th className="py-2.5 pr-4 whitespace-nowrap">Patch Cord &amp; TJ</th>
                <th className="py-2.5 pr-4 text-right whitespace-nowrap">Product Cost</th>
                <th className="py-2.5 pr-4 text-right whitespace-nowrap">Service Charge</th>
                <th className="py-2.5 pr-4 text-right whitespace-nowrap">Profit / Loss</th>
                <th className="py-2.5 pr-4 whitespace-nowrap">Date</th>
                <th className="py-2.5 text-right whitespace-nowrap">Slip</th>
              </tr>
            </thead>
            <tbody className="block md:table-row-group space-y-3 md:space-y-0 md:divide-y md:divide-slate-100">
              {distributions.length === 0 ? (
                <tr className="block md:table-row">
                  <td
                    colSpan={8}
                    className="block md:table-cell py-10 text-center text-xs text-slate-500"
                  >
                    No product distributions have been recorded yet.
                  </td>
                </tr>
              ) : (
                distributions.map((d) => (
                  <tr
                    key={d.id}
                    className="block md:table-row rounded-2xl md:rounded-none border border-slate-200/80 md:border-0 bg-white/80 md:bg-transparent p-3.5 md:p-0 shadow-xs md:shadow-none md:hover:bg-slate-50/70"
                  >
                    <td className="flex items-start justify-between gap-2 md:table-cell pb-2.5 mb-2 border-b border-slate-100 md:border-0 md:mb-0 md:py-3 md:pr-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">
                          {d.customerName}
                        </p>
                        <p className="text-xs text-slate-500 font-mono">
                          {d.workOrderId} · {d.source === 'auto' ? 'Auto' : 'Manual'}
                        </p>
                      </div>
                      <span className="md:hidden text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                        {formatDisplayDate(d.distributedAt)}
                      </span>
                    </td>
                    <td className="flex items-center justify-between gap-2 md:table-cell py-1 md:py-3 md:pr-3 text-xs">
                      <span className="text-xs font-semibold text-slate-500 md:hidden">
                        Fiber
                      </span>
                      <div className="text-right md:text-left">
                        <p className="font-mono font-semibold text-slate-900 tabular-nums">
                          {d.fiberMeters} m ({formatUnitPrice(d.cableCost)})
                        </p>
                        {d.startReading != null && d.endReading != null && (
                          <p className="font-mono text-xs sm:text-[11px] text-slate-500 tabular-nums">
                            {d.startReading} → {d.endReading}
                          </p>
                        )}
                      </div>
                    </td>
                    <td className="flex items-center justify-between gap-2 md:table-cell py-1 md:py-3 md:pr-3 text-xs text-slate-700">
                      <span className="text-xs font-semibold text-slate-500 md:hidden">
                        Accessories
                      </span>
                      <div className="text-right md:text-left">
                        <p>
                          TJ: {d.tjQty > 0 ? `${d.tjName} ×${d.tjQty}` : 'None'}
                        </p>
                        <p className="text-slate-500">
                          Patch:{' '}
                          {d.patchCordQty > 0
                            ? `${d.patchCordName} ×${d.patchCordQty}`
                            : 'None'}
                        </p>
                      </div>
                    </td>
                    <td className="flex items-center justify-between gap-2 md:table-cell py-1 md:py-3 md:pr-4 text-right font-mono text-xs font-semibold text-amber-800 tabular-nums whitespace-nowrap">
                      <span className="font-sans text-xs font-semibold text-slate-500 md:hidden">
                        Product Cost
                      </span>
                      <span>{formatBdt(d.totalMaterialCost, true)}</span>
                    </td>
                    <td className="flex items-center justify-between gap-2 md:table-cell py-1 md:py-3 md:pr-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      <span className="font-sans text-xs font-semibold text-slate-500 md:hidden">
                        Service Charge
                      </span>
                      <span>{formatBdt(d.serviceChargeCollected, true)}</span>
                    </td>
                    <td className="flex items-center justify-between gap-2 md:table-cell py-1 md:py-3 md:pr-4 text-right font-mono text-xs font-bold tabular-nums whitespace-nowrap">
                      <span className="font-sans text-xs font-semibold text-slate-500 md:hidden">
                        Profit / Loss
                      </span>
                      <span
                        className={
                          d.netProfitLoss >= 0
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }
                      >
                        {formatSignedBdt(d.netProfitLoss, true)}{' '}
                        {d.netProfitLoss >= 0 ? 'Profit' : 'Loss'}
                      </span>
                    </td>
                    <td className="hidden md:table-cell py-3 pr-3 text-xs font-medium text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDisplayDate(d.distributedAt)}
                    </td>
                    <td className="flex items-center justify-end gap-2 md:table-cell pt-2.5 mt-2 border-t border-slate-100 md:border-0 md:mt-0 md:py-3 text-right whitespace-nowrap md:space-x-1">
                      <button
                        type="button"
                        onClick={() => setInvoiceTarget(d)}
                        aria-label={`Open invoice for ${d.customerName}`}
                        className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2.5 md:px-2.5 md:py-1.5 min-h-[44px] md:min-h-0 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl md:rounded-lg cursor-pointer"
                      >
                        <FileText className="w-4 h-4 md:w-3.5 md:h-3.5" aria-hidden="true" />
                        Invoice
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteProductDistribution(d.id)}
                        aria-label={`Delete distribution for ${d.customerName}`}
                        className="inline-flex items-center justify-center p-2.5 md:p-1.5 min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0 text-slate-500 hover:text-rose-600 bg-slate-100 md:bg-transparent hover:bg-rose-50 rounded-xl md:rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4 md:w-3.5 md:h-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Unit Rates Editor Modal */}
      {showRatesModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rates-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-start sm:items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
        >
          <div className="glass-modal rounded-2xl w-full max-w-lg p-4 sm:p-6 my-auto max-h-[92dvh] flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2
                id="rates-modal-title"
                className="text-base font-bold text-slate-900"
              >
                Material Unit Rates (৳)
              </h2>
              <button
                type="button"
                onClick={() => setShowRatesModal(false)}
                aria-label="Close rates modal"
                className="p-2 sm:p-1.5 min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1 text-xs">
              <div>
                <p className="font-bold text-slate-700 mb-2">
                  Fiber Cable (৳ per meter)
                </p>
                <div className="space-y-2">
                  {draftCatalog.fiberOptions.map((opt, idx) => (
                    <div
                      key={opt.id}
                      className="flex items-center justify-between gap-3"
                    >
                      <span className="text-slate-700">{opt.name}</span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        inputMode="decimal"
                        value={opt.ratePerMeter}
                        onChange={(e) => {
                          const next = [...draftCatalog.fiberOptions];
                          next[idx] = {
                            ...opt,
                            ratePerMeter: Math.max(0, Number(e.target.value) || 0),
                          };
                          setDraftCatalog({ ...draftCatalog, fiberOptions: next });
                        }}
                        className="w-24 px-2.5 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 font-mono rounded-lg border border-slate-200 text-right tabular-nums"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <p className="font-bold text-slate-700 mb-2">
                  TJ Enclosure (৳ per piece)
                </p>
                <div className="space-y-2">
                  {draftCatalog.tjOptions
                    .filter((o) => o.id !== 'none')
                    .map((opt) => (
                      <div
                        key={opt.id}
                        className="flex items-center justify-between gap-3"
                      >
                        <span className="text-slate-700">{opt.name}</span>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          inputMode="decimal"
                          value={opt.unitPrice}
                          onChange={(e) => {
                            const next = draftCatalog.tjOptions.map((t) =>
                              t.id === opt.id
                                ? {
                                    ...t,
                                    unitPrice: Math.max(
                                      0,
                                      Number(e.target.value) || 0,
                                    ),
                                  }
                                : t,
                            );
                            setDraftCatalog({ ...draftCatalog, tjOptions: next });
                          }}
                          className="w-24 px-2.5 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 font-mono rounded-lg border border-slate-200 text-right tabular-nums"
                        />
                      </div>
                    ))}
                </div>
              </div>

              <div>
                <p className="font-bold text-slate-700 mb-2">
                  Patch Cord (৳ per piece)
                </p>
                <div className="space-y-2">
                  {draftCatalog.patchCordOptions
                    .filter((o) => o.id !== 'none')
                    .map((opt) => (
                      <div
                        key={opt.id}
                        className="flex items-center justify-between gap-3"
                      >
                        <span className="text-slate-700">{opt.name}</span>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          inputMode="decimal"
                          value={opt.unitPrice}
                          onChange={(e) => {
                            const next = draftCatalog.patchCordOptions.map((p) =>
                              p.id === opt.id
                                ? {
                                    ...p,
                                    unitPrice: Math.max(
                                      0,
                                      Number(e.target.value) || 0,
                                    ),
                                  }
                                : p,
                            );
                            setDraftCatalog({
                              ...draftCatalog,
                              patchCordOptions: next,
                            });
                          }}
                          className="w-24 px-2.5 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 font-mono rounded-lg border border-slate-200 text-right tabular-nums"
                        />
                      </div>
                    ))}
                </div>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowRatesModal(false)}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-200 sm:border-0 rounded-xl sm:rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveRates}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl sm:rounded-lg cursor-pointer"
              >
                Save Unit Rates
              </button>
            </div>
          </div>
        </div>
      )}

      {invoiceTarget && (
        <InvoicePreviewModal
          distribution={invoiceTarget}
          customer={customers.find((c) => c.id === invoiceTarget.customerId)}
          initialTab="product"
          onClose={() => setInvoiceTarget(null)}
        />
      )}
    </div>
  );
};
