import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Eye,
  Printer,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import { TODAY_ISO } from '../../data/seedData';
import type {
  Customer,
  MaterialCatalog,
  ProductDistribution,
} from '../../types/isp';
import { formatBdt } from '../../utils/calculations';
import { formatDisplayDate } from '../../utils/dateFormat';
import { generateCompletedConnectionFormPdf } from '../../utils/pdfGenerator';
import { GlassDateInput } from '../common/GlassDateInput';

interface ResolvedProductRow {
  sl: number;
  name: string;
  specification: string;
  quantityLabel: string;
}

function resolveCustomerProducts(
  customer: Customer,
  distribution: ProductDistribution | null,
  catalog: MaterialCatalog,
): { rows: ResolvedProductRow[]; notes?: string; sourceLabel: string } {
  const rows: ResolvedProductRow[] = [];

  if (distribution) {
    if (distribution.fiberMeters > 0) {
      const readingText =
        distribution.startReading != null && distribution.endReading != null
          ? `Meter Reading: ${distribution.startReading} m – ${distribution.endReading} m`
          : 'Optical Fiber Drop Cable';
      rows.push({
        sl: rows.length + 1,
        name: distribution.fiberTypeName || 'Optical Fiber Cable',
        specification: readingText,
        quantityLabel: `${distribution.fiberMeters} Meter`,
      });
    }
    if (distribution.tjQty > 0 && distribution.tjName !== 'None') {
      rows.push({
        sl: rows.length + 1,
        name: distribution.tjName,
        specification: 'Fiber Termination / Junction Box',
        quantityLabel: `${distribution.tjQty} Pcs`,
      });
    }
    if (distribution.patchCordQty > 0 && distribution.patchCordName !== 'None') {
      rows.push({
        sl: rows.length + 1,
        name: distribution.patchCordName,
        specification: 'Optical Patch Cord',
        quantityLabel: `${distribution.patchCordQty} Pcs`,
      });
    }
    return {
      rows,
      notes: distribution.notes,
      sourceLabel: `Product Ledger · ${formatDisplayDate(distribution.distributedAt)}`,
    };
  }

  const pre = customer.preAssignedMaterials;
  if (pre) {
    const fiberOpt = catalog.fiberOptions.find((f) => f.id === pre.fiberTypeId);
    const tjOpt = catalog.tjOptions.find((t) => t.id === pre.tjTypeId);
    const pcOpt = catalog.patchCordOptions.find(
      (p) => p.id === pre.patchCordTypeId,
    );
    const computedMeters =
      pre.startReading != null &&
      pre.endReading != null &&
      pre.endReading >= pre.startReading
        ? pre.endReading - pre.startReading
        : pre.fiberMeters;

    if (computedMeters > 0 && fiberOpt) {
      const readingText =
        pre.startReading != null && pre.endReading != null
          ? `Meter Reading: ${pre.startReading} m – ${pre.endReading} m`
          : 'Optical Fiber Drop Cable';
      rows.push({
        sl: rows.length + 1,
        name: fiberOpt.name,
        specification: readingText,
        quantityLabel: `${computedMeters} Meter`,
      });
    }
    if (pre.tjQty > 0 && tjOpt && tjOpt.id !== 'none') {
      rows.push({
        sl: rows.length + 1,
        name: tjOpt.name,
        specification: 'Fiber Termination / Junction Box',
        quantityLabel: `${pre.tjQty} Pcs`,
      });
    }
    if (pre.patchCordQty > 0 && pcOpt && pcOpt.id !== 'none') {
      rows.push({
        sl: rows.length + 1,
        name: pcOpt.name,
        specification: 'Optical Patch Cord',
        quantityLabel: `${pre.patchCordQty} Pcs`,
      });
    }
    return {
      rows,
      sourceLabel: 'Registration Material Allocation',
    };
  }

  return {
    rows: [],
    sourceLabel: 'Standard Optical Fiber Setup',
  };
}

export const CompletedConnectionsPage: React.FC = () => {
  const { customers, distributions, catalog } = useIspStore();

  const [search, setSearch] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [previewCustomerId, setPreviewCustomerId] = useState<string | null>(
    null,
  );

  const distributionByCustomerId = useMemo(() => {
    const map = new Map<string, ProductDistribution>();
    for (const d of distributions) {
      if (!map.has(d.customerId)) {
        map.set(d.customerId, d);
      }
    }
    return map;
  }, [distributions]);

  const completedCustomers = useMemo(() => {
    return customers
      .filter((c) => c.status === 'Completed')
      .sort((a, b) => {
        const da = a.completedAt || a.connectionDate || a.applicationDate;
        const db = b.completedAt || b.connectionDate || b.applicationDate;
        return db.localeCompare(da);
      });
  }, [customers]);

  const filteredCompleted = useMemo(() => {
    return completedCustomers.filter((c) => {
      if (filterDate) {
        const dt = c.completedAt || c.connectionDate;
        if (dt !== filterDate) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          c.fullName.toLowerCase().includes(q) ||
          c.whatsappNumber.toLowerCase().includes(q) ||
          (c.alternateNumber || '').toLowerCase().includes(q) ||
          c.workOrderId.toLowerCase().includes(q) ||
          c.packageName.toLowerCase().includes(q) ||
          c.address.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [completedCustomers, filterDate, search]);

  const previewCustomer = useMemo(
    () =>
      previewCustomerId
        ? completedCustomers.find((c) => c.id === previewCustomerId) ?? null
        : null,
    [completedCustomers, previewCustomerId],
  );

  const previewDistribution = previewCustomer
    ? distributionByCustomerId.get(previewCustomer.id) ?? null
    : null;

  const previewProducts = useMemo(() => {
    if (!previewCustomer) return null;
    return resolveCustomerProducts(
      previewCustomer,
      previewDistribution,
      catalog,
    );
  }, [previewCustomer, previewDistribution, catalog]);

  const handlePrintForm = () => {
    window.print();
  };

  const handleDownloadPdf = () => {
    if (!previewCustomer) return;
    generateCompletedConnectionFormPdf(
      previewCustomer,
      previewDistribution,
      catalog,
    );
  };

  // =========================================================================
  // STAGE 2: SINGLE-PAGE A4 PRINT PREVIEW VIEW (Shown FIRST before Printing)
  // =========================================================================
  if (previewCustomer && previewProducts) {
    const completionDate =
      previewCustomer.completedAt ||
      previewCustomer.connectionDate ||
      TODAY_ISO;
    const totalInitialPayment =
      previewCustomer.monthlyBill * previewCustomer.billingMonths +
      previewCustomer.serviceCharge;

    return (
      <div className="space-y-5">
        {/* Preview Action Bar (Hidden when Printing) */}
        <section className="glass-panel rounded-2xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setPreviewCustomerId(null)}
              data-testid="completed-back-to-list"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-700 glass-btn-secondary rounded-xl cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Back to Completed Users
            </button>

            <div className="text-xs">
              <p className="font-bold text-slate-900">
                Print Preview · {previewCustomer.fullName}
              </p>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Single-page A4 form preview — review all details below, then
                click Print Form.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            {completedCustomers.length > 1 && (
              <select
                aria-label="Switch completed customer preview"
                value={previewCustomer.id}
                onChange={(e) => setPreviewCustomerId(e.target.value)}
                className="w-full sm:w-auto px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-800 cursor-pointer"
              >
                {completedCustomers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.workOrderId} · {c.fullName}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={handleDownloadPdf}
              data-testid="completed-download-pdf-btn"
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-700 glass-btn-secondary rounded-xl cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download PDF
            </button>

            <button
              type="button"
              onClick={handlePrintForm}
              data-testid="completed-print-form-btn"
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-bold text-white glass-btn-primary rounded-xl cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              Print Form
            </button>
          </div>
        </section>

        {/* Single-Page A4 Printable Handover Form Sheet */}
        <article
          id="completed-connection-print-sheet"
          data-testid="completed-form-preview-sheet"
          className="print-form-sheet max-w-[794px] mx-auto bg-white border border-slate-300/90 rounded-2xl shadow-lg overflow-hidden text-slate-900"
        >
          {/* Form Letterhead Header */}
          <header className="bg-slate-900 text-white px-4 sm:px-7 py-4 sm:py-5 flex flex-wrap items-start justify-between gap-3 sm:gap-4">
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
                SPEEDNET RUPSHA
              </h1>
              <p className="text-xs text-sky-200 mt-0.5">
                100% Optical Fiber Broadband Internet · Rupsha, Khulna
              </p>
              <p className="text-xs print:text-[11px] text-slate-300 mt-1 font-mono tabular-nums">
                Hotline: 09639227045 · WhatsApp: 01986068012
              </p>
            </div>
            <div className="text-left sm:text-right print:text-right">
              <p className="text-xs font-bold tracking-wider text-sky-300">
                CONNECTION COMPLETION FORM
              </p>
              <p className="font-bengali text-xs text-slate-200 mt-0.5">
                সংযোগ সম্পন্ন ও গ্রাহক হস্তান্তর ফর্ম
              </p>
              <p className="text-xs print:text-[11px] text-slate-300 mt-1.5 font-mono tabular-nums">
                Work Order: {previewCustomer.workOrderId} · Date:{' '}
                {formatDisplayDate(completionDate)}
              </p>
            </div>
          </header>

          {/* Form Body — Engineered to Fit Comfortably on 1 A4 Page */}
          <div className="p-4 sm:p-7 space-y-5 text-xs">
            {/* Section 1: Customer Information */}
            <section>
              <div className="flex flex-wrap items-center justify-between gap-1 border-b border-slate-300 pb-1.5 mb-2.5">
                <h2 className="text-xs font-bold text-slate-900">
                  1. Customer Information{' '}
                  <span className="font-bengali font-semibold text-slate-500">
                    (গ্রাহকের তথ্য)
                  </span>
                </h2>
                <span className="font-mono text-xs print:text-[11px] text-slate-500 tabular-nums">
                  Applied: {formatDisplayDate(previewCustomer.applicationDate)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 border border-slate-200 rounded-lg overflow-hidden divide-y sm:divide-y-0 sm:divide-x print:divide-y-0 print:divide-x divide-slate-200">
                <div className="divide-y divide-slate-200">
                  <div className="px-3.5 py-2.5 flex flex-col min-[380px]:flex-row justify-between gap-1 min-[380px]:gap-3">
                    <span className="text-slate-500 shrink-0">
                      Customer Name
                    </span>
                    <span className="font-bold text-slate-900 text-left min-[380px]:text-right break-words">
                      {previewCustomer.fullName}
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 flex flex-col min-[380px]:flex-row justify-between gap-1 min-[380px]:gap-3">
                    <span className="text-slate-500 shrink-0">
                      Mobile / WhatsApp
                    </span>
                    <span className="font-mono font-bold text-slate-900 text-left min-[380px]:text-right tabular-nums break-all">
                      {previewCustomer.whatsappNumber}
                      {previewCustomer.alternateNumber
                        ? ` / ${previewCustomer.alternateNumber}`
                        : ''}
                    </span>
                  </div>
                </div>

                <div className="divide-y divide-slate-200">
                  <div className="px-3.5 py-2.5 flex flex-col min-[380px]:flex-row justify-between gap-1 min-[380px]:gap-3">
                    <span className="text-slate-500 shrink-0">Address</span>
                    <span className="font-medium text-slate-800 text-left min-[380px]:text-right break-words">
                      {previewCustomer.address}
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 flex flex-col min-[380px]:flex-row justify-between gap-1 min-[380px]:gap-3">
                    <span className="text-slate-500 shrink-0">Reference</span>
                    <span className="font-medium text-slate-800 text-left min-[380px]:text-right break-words">
                      {previewCustomer.reference || 'Direct Registration'}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Section 2: Internet Package & Billing Summary */}
            <section>
              <div className="flex flex-wrap items-center justify-between gap-1 border-b border-slate-300 pb-1.5 mb-2.5">
                <h2 className="text-xs font-bold text-slate-900">
                  2. Package &amp; Billing Details{' '}
                  <span className="font-bengali font-semibold text-slate-500">
                    (প্যাকেজ ও চার্জ বিবরণী)
                  </span>
                </h2>
                <span className="text-xs print:text-[11px] font-semibold text-emerald-700">
                  Status: Completed &amp; Active
                </span>
              </div>

              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-4 print:grid-cols-4 border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x print:divide-y-0 print:divide-x divide-slate-200 bg-slate-50/60">
                <div className="px-3.5 py-2.5">
                  <p className="text-xs print:text-[11px] text-slate-500">Selected Package</p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {previewCustomer.packageName}
                  </p>
                  <p className="text-xs print:text-[11px] text-slate-500 font-mono tabular-nums">
                    Speed: {previewCustomer.speedMbps} Mbps
                  </p>
                </div>

                <div className="px-3.5 py-2.5">
                  <p className="text-xs print:text-[11px] text-slate-500">Monthly Bill</p>
                  <p className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                    {formatBdt(previewCustomer.monthlyBill)}
                  </p>
                  <p className="text-xs print:text-[11px] text-slate-500">
                    Cycle: {previewCustomer.billingMonths}{' '}
                    {previewCustomer.billingMonths === 1 ? 'Month' : 'Months'}
                  </p>
                </div>

                <div className="px-3.5 py-2.5">
                  <p className="text-xs print:text-[11px] text-slate-500">
                    Service Charge (One-Time)
                  </p>
                  <p className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                    {formatBdt(previewCustomer.serviceCharge)}
                  </p>
                  <p className="font-bengali text-xs print:text-[10px] font-semibold text-rose-700">
                    এককালীন · অফেরতযোগ্য
                  </p>
                </div>

                <div className="px-3.5 py-2.5">
                  <p className="text-xs print:text-[11px] text-slate-500">
                    Total Connection Payable
                  </p>
                  <p className="font-mono font-extrabold text-blue-800 mt-0.5 tabular-nums">
                    {formatBdt(totalInitialPayment)}
                  </p>
                  <p className="text-xs print:text-[11px] text-slate-500">
                    Bill + One-Time Charge
                  </p>
                </div>
              </div>
            </section>

            {/* Section 3: Installed Product & Material Details */}
            <section>
              <div className="flex flex-wrap items-center justify-between gap-1 border-b border-slate-300 pb-1.5 mb-2.5">
                <h2 className="text-xs font-bold text-slate-900">
                  3. Installed Product &amp; Material Details{' '}
                  <span className="font-bengali font-semibold text-slate-500">
                    (ব্যবহৃত প্রোডাক্ট ও মালামাল)
                  </span>
                </h2>
                <span className="text-xs print:text-[11px] text-slate-500">
                  {previewProducts.sourceLabel}
                </span>
              </div>

              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-bold text-slate-700">
                      <th className="py-2 px-3 w-10">#</th>
                      <th className="py-2 px-3">Product / Material Item</th>
                      <th className="py-2 px-3">Specification / Reading</th>
                      <th className="py-2 px-3 text-right">Qty / Length</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {previewProducts.rows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="py-4 px-3 text-center text-slate-500"
                        >
                          Standard optical fiber line setup completed (no
                          itemized cable/accessory quantities logged).
                        </td>
                      </tr>
                    ) : (
                      previewProducts.rows.map((row) => (
                        <tr key={row.sl}>
                          <td className="py-2 px-3 font-mono text-slate-500 tabular-nums">
                            {row.sl}
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-900">
                            {row.name}
                          </td>
                          <td className="py-2 px-3 text-slate-600">
                            {row.specification}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            {row.quantityLabel}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {previewProducts.notes && (
                <p className="mt-2 text-xs print:text-[11px] text-slate-600">
                  <strong className="text-slate-800">Installation Note:</strong>{' '}
                  {previewProducts.notes}
                </p>
              )}
            </section>

            {/* Section 4: Terms & Conditions (Non-Refundable One-Time Service Charge) */}
            <section
              data-testid="completed-form-condition-box"
              className="rounded-lg border border-slate-300 bg-slate-50/90 p-4 space-y-2"
            >
              <h2 className="text-xs font-bold text-slate-900">
                4. Terms &amp; Conditions{' '}
                <span className="font-bengali font-bold text-slate-700">
                  (শর্তাবলী — গুরুত্বপূর্ণ ঘোষণা)
                </span>
              </h2>

              <ol className="font-bengali text-[12px] text-slate-800 space-y-1.5 leading-relaxed">
                <li className="font-bold text-slate-950">
                  ১. কানেকশন নেওয়ার সময় গ্রাহক যদি সার্ভিস চার্জ প্রদান করে
                  থাকেন, সেটি সম্পূর্ণ অফেরতযোগ্য (Non-Refundable)। এই চার্জটি
                  এককালীন (One-Time) সংযোগ ও সেটআপ চার্জ হিসেবে প্রযোজ্য।
                </li>
                <li>
                  ২. সংযোগের সময় ব্যবহৃত অপটিক্যাল ফাইবার ক্যাবল, টিজে বক্স ও
                  প্যাচ কর্ড সঠিকভাবে বুঝে নেওয়া হয়েছে এবং সংযোগটি সচল অবস্থায়
                  হস্তান্তর করা হয়েছে।
                </li>
                <li>
                  ৩. প্রতি মাসের নির্ধারিত বিল নিয়মিত পরিশোধ সাপেক্ষে
                  নিরবচ্ছিন্ন ইন্টারনেট সেবা চালু থাকবে।
                </li>
              </ol>

              <p className="text-xs print:text-[11px] text-slate-600 pt-1.5 border-t border-slate-200 leading-relaxed">
                <strong className="text-slate-800">Condition Notice:</strong>{' '}
                Any Service Charge paid by the customer at the time of taking
                the connection is completely non-refundable. This charge is a
                one-time installation and connection setup fee.
              </p>
            </section>

            {/* Section 5: Confirmation & Signature Lines */}
            <section className="pt-6 sm:pt-8 grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-5 sm:gap-6 text-center text-xs print:text-[11px] text-slate-600">
              <div>
                <div className="border-t border-slate-400 pt-1.5">
                  <p className="font-bold text-slate-800">Customer Signature</p>
                  <p className="font-bengali text-xs print:text-[10px] text-slate-500">
                    গ্রাহকের স্বাক্ষর ও তারিখ
                  </p>
                </div>
              </div>
              <div>
                <div className="border-t border-slate-400 pt-1.5">
                  <p className="font-bold text-slate-800">
                    Technician Signature
                  </p>
                  <p className="font-bengali text-xs print:text-[10px] text-slate-500">
                    টেকনিশিয়ানের স্বাক্ষর
                  </p>
                </div>
              </div>
              <div>
                <div className="border-t border-slate-400 pt-1.5">
                  <p className="font-bold text-slate-800">
                    Authorized Authority
                  </p>
                  <p className="font-bengali text-xs print:text-[10px] text-slate-500">
                    অফিস কর্তৃপক্ষের সীল ও স্বাক্ষর
                  </p>
                </div>
              </div>
            </section>

            {/* Quiet Single-Page Footer */}
            <footer className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs print:text-[10px] text-slate-400">
              <span>
                SpeedNet Rupsha · Official Completed Connection Copy
              </span>
              <span className="font-mono tabular-nums">
                {previewCustomer.workOrderId} · Printed{' '}
                {formatDisplayDate(TODAY_ISO)}
              </span>
            </footer>
          </div>
        </article>
      </div>
    );
  }

  // =========================================================================
  // STAGE 1: COMPLETED USERS DIRECTORY (Select Any User to Preview & Print)
  // =========================================================================
  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-700 tracking-wide">
            User Operations · Handover &amp; Printable Confirmation
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
            Completed Connection
          </h1>
          <p className="font-bengali text-xs text-slate-500 mt-1">
            সম্পন্ন হওয়া সকল গ্রাহকের তালিকা — যেকোনো গ্রাহকের ফর্ম প্রিভিউ দেখে
            এক পেজে প্রিন্ট করুন
          </p>
        </div>

        <div className="text-xs text-slate-600 font-medium tabular-nums">
          Total Completed:{' '}
          <strong className="font-mono font-bold text-emerald-700">
            {completedCustomers.length} Connections
          </strong>
        </div>
      </div>

      {/* Filter Bar */}
      <section className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 w-full sm:min-w-[220px] max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Search completed connections"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, mobile, work order, package..."
            className="w-full pl-9 pr-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm sm:text-xs rounded-xl border border-slate-200 bg-white/85 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <GlassDateInput
            size="sm"
            ariaLabel="Filter by completion date"
            placeholder="Completion dd-mm-yyyy"
            value={filterDate}
            onChange={setFilterDate}
            className="flex-1 sm:flex-none"
          />
          {(search.trim() || filterDate) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setFilterDate('');
              }}
              className="inline-flex items-center gap-1 px-3 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-600 hover:text-slate-900 glass-btn-secondary rounded-lg cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
      </section>

      {/* Completed Connections Table */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <CheckCircle2
              className="w-4 h-4 text-emerald-600"
              aria-hidden="true"
            />
            Completed Subscribers ({filteredCompleted.length})
          </h2>
          <p className="text-xs text-slate-500">
            Click <strong>Preview Form</strong> to open the 1-page print preview
          </p>
        </div>

        <div className="md:overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm block md:table">
            <thead className="hidden md:table-header-group">
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 pr-3">Work Order</th>
                <th className="py-2.5 pr-3">Customer &amp; Mobile</th>
                <th className="py-2.5 pr-3">Package</th>
                <th className="py-2.5 pr-3">Product Details</th>
                <th className="py-2.5 pr-3 text-right">Service Charge</th>
                <th className="py-2.5 pr-3">Completed Date</th>
                <th className="py-2.5 text-right">Form Print View</th>
              </tr>
            </thead>
            <tbody className="block md:table-row-group space-y-3 md:space-y-0 md:divide-y md:divide-slate-100">
              {filteredCompleted.length === 0 ? (
                <tr className="block md:table-row">
                  <td
                    colSpan={7}
                    className="block md:table-cell py-10 text-center text-xs text-slate-500"
                  >
                    No completed connections match your current search filters.
                  </td>
                </tr>
              ) : (
                filteredCompleted.map((c) => {
                  const dist = distributionByCustomerId.get(c.id) ?? null;
                  const resolved = resolveCustomerProducts(c, dist, catalog);
                  const productSummary =
                    resolved.rows.length > 0
                      ? resolved.rows
                          .map((r) => `${r.name} (${r.quantityLabel})`)
                          .join(' · ')
                      : 'Standard optical setup';

                  return (
                    <tr
                      key={c.id}
                      className="block md:table-row rounded-2xl md:rounded-none border border-slate-200/80 md:border-0 bg-white/75 md:bg-transparent p-3.5 md:p-0 space-y-2 md:space-y-0 hover:bg-slate-50/70"
                    >
                      <td className="flex md:table-cell items-center justify-between md:py-3 md:pr-3 font-mono text-xs font-bold text-blue-700 whitespace-nowrap">
                        <span>{c.workOrderId}</span>
                        <span className="md:hidden font-sans font-medium text-xs text-slate-500 tabular-nums">
                          {formatDisplayDate(c.completedAt || c.connectionDate)}
                        </span>
                      </td>
                      <td className="block md:table-cell md:py-3 md:pr-3">
                        <p className="font-semibold text-slate-900">
                          {c.fullName}
                        </p>
                        <p className="text-xs font-mono text-slate-500 tabular-nums whitespace-nowrap">
                          {c.whatsappNumber}
                        </p>
                      </td>
                      <td className="flex md:table-cell items-center justify-between md:py-3 md:pr-3 text-xs md:whitespace-nowrap">
                        <span className="md:hidden text-xs text-slate-500">Package</span>
                        <div className="text-right md:text-left">
                          <p className="font-semibold text-slate-800">
                            {c.packageName}
                          </p>
                          <p className="font-mono text-xs md:text-[11px] text-slate-500 tabular-nums">
                            {formatBdt(c.monthlyBill)}/mo
                          </p>
                        </div>
                      </td>
                      <td className="block md:table-cell md:py-3 md:pr-3 text-xs text-slate-600 md:max-w-[260px]">
                        <p className="md:line-clamp-2 leading-relaxed">{productSummary}</p>
                      </td>
                      <td className="flex md:table-cell items-center justify-between md:py-3 md:pr-3 md:text-right font-mono text-xs font-bold text-slate-900 tabular-nums md:whitespace-nowrap">
                        <span className="md:hidden font-sans font-normal text-xs text-slate-500">Service Charge</span>
                        <span>{formatBdt(c.serviceCharge)}</span>
                      </td>
                      <td className="hidden md:table-cell py-3 pr-3 text-xs text-slate-600 font-medium tabular-nums whitespace-nowrap">
                        {formatDisplayDate(c.completedAt || c.connectionDate)}
                      </td>
                      <td className="block md:table-cell pt-1 md:py-3 md:text-right whitespace-nowrap">
                        <button
                          type="button"
                          data-testid={`preview-completed-form-${c.id}`}
                          onClick={() => setPreviewCustomerId(c.id)}
                          className="w-full md:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2.5 md:py-1.5 min-h-[44px] md:min-h-0 text-xs font-semibold text-white glass-btn-primary rounded-xl cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          Preview Form
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
