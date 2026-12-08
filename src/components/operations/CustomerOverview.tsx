import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  RefreshCw,
  Trash2,
  Users,
  Wallet,
  Wifi,
  X,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import { INTERNET_PACKAGES, TODAY_ISO } from '../../data/seedData';
import type { ConnectionStatus, Customer } from '../../types/isp';
import {
  calculateCustomerOverviewMetrics,
  formatBdt,
  hasPreAssignedMaterials,
} from '../../utils/calculations';
import { formatDisplayDate } from '../../utils/dateFormat';
import { GlassDateInput } from '../common/GlassDateInput';

export const CustomerOverview: React.FC = () => {
  const {
    customers,
    updateCustomerStatusAndDate,
    deleteCustomer,
    deleteCustomers,
    canPerform,
    setUserSection,
    appsScriptConfig,
    autoSyncState,
    lastSyncError,
    pushChangesNow,
  } = useIspStore();

  const canDeleteCustomer =
    canPerform('customerOverview', 'delete') ||
    canPerform('statusManager', 'delete');

  // Local draft edits for Pending rows before clicking Update
  const [drafts, setDrafts] = useState<
    Record<string, { status: ConnectionStatus; date: string }>
  >({});
  const [dateViewMode, setDateViewMode] = useState<'chart' | 'table'>('chart');
  const [notice, setNotice] = useState<{ text: string; showScheduleLink?: boolean } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);

  const metrics = useMemo(
    () => calculateCustomerOverviewMetrics(customers, TODAY_ISO),
    [customers],
  );

  const pendingCustomers = useMemo(
    () => customers.filter((c) => c.status === 'Pending'),
    [customers],
  );

  const pendingAndCancelled = useMemo(
    () =>
      customers.filter(
        (c) => c.status === 'Pending' || c.status === 'Cancelled',
      ),
    [customers],
  );

  // Date-wise completed connection count for Nov 2026
  const dateWiseData = useMemo(() => {
    const map = new Map<string, number>();
    const days = ['20', '21', '22', '23', '24', '25', '26', '27', '28'];
    days.forEach((d) => map.set(`2026-11-${d}`, 0));
    for (const c of customers) {
      if (c.status === 'Completed') {
        const dt = c.completedAt || c.connectionDate;
        if (dt && map.has(dt)) {
          map.set(dt, (map.get(dt) ?? 0) + 1);
        } else if (dt) {
          map.set(dt, (map.get(dt) ?? 0) + 1);
        }
      }
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({
        date,
        day: date.slice(8, 10),
        count,
      }));
  }, [customers]);

  const maxDayCount = Math.max(1, ...dateWiseData.map((d) => d.count));

  // Package performance breakdown
  const packageStats = useMemo(() => {
    return INTERNET_PACKAGES.map((pkg) => {
      const registered = customers.filter((c) => c.packageId === pkg.id).length;
      const completed = customers.filter(
        (c) => c.packageId === pkg.id && c.status === 'Completed',
      );
      const activeMonthlyBill = completed.reduce(
        (sum, c) => sum + c.monthlyBill,
        0,
      );
      const rate =
        registered > 0 ? Math.round((completed.length / registered) * 100) : 0;
      return {
        id: pkg.id,
        name: pkg.name,
        registered,
        completedCount: completed.length,
        activeMonthlyBill,
        rate,
      };
    });
  }, [customers]);

  const handleUpdateRow = (customerId: string, customerName: string) => {
    const current = customers.find((c) => c.id === customerId);
    if (!current) return;
    const draft = drafts[customerId] ?? {
      status: current.status,
      date: current.connectionDate,
    };

    updateCustomerStatusAndDate(customerId, draft.status, draft.date);
    setDrafts((prev) => {
      if (!(customerId in prev)) return prev;
      const next = { ...prev };
      delete next[customerId];
      return next;
    });

    if (draft.status === 'Processing') {
      setNotice({
        text: `${customerName} moved to Connection Schedule (${formatDisplayDate(draft.date, 'Date not set')}).`,
        showScheduleLink: true,
      });
    } else {
      setNotice({ text: `${customerName} updated to ${draft.status}.` });
    }

    if (appsScriptConfig.webAppUrl) {
      void pushChangesNow({
        onlyTabs: ['Customers', 'Connection_Schedule', 'Completed_Connections'],
      }).then((res) => {
        if (!res.ok) {
          setNotice({
            text: `${customerName} updated locally, but Google Sheet sync failed (${res.message}). Click Retry Sync above before refreshing.`,
          });
        }
      });
    }
  };

  const duplicateMatches = useMemo(() => {
    if (!deleteTarget) return [];
    const targetName = deleteTarget.fullName.trim().toLowerCase();
    const targetPhone = deleteTarget.whatsappNumber.trim();
    return customers.filter((c) => {
      if (c.id === deleteTarget.id) return false;
      if (c.fullName.trim().toLowerCase() !== targetName) return false;
      const otherPhone = c.whatsappNumber.trim();
      return !targetPhone || !otherPhone || otherPhone === targetPhone;
    });
  }, [customers, deleteTarget]);

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const removed = deleteTarget;
    deleteCustomer(removed.id);
    setDeleteTarget(null);
    if (appsScriptConfig.webAppUrl) {
      void pushChangesNow();
    }
    setNotice({
      text: `${removed.fullName} (${removed.workOrderId}) deleted from registrations.`,
    });
  };

  const handleConfirmDeleteAll = () => {
    if (!deleteTarget) return;
    const idsToRemove = [
      deleteTarget.id,
      ...duplicateMatches.map((d) => d.id),
    ];
    const targetName = deleteTarget.fullName;
    deleteCustomers(idsToRemove);
    setDeleteTarget(null);
    if (appsScriptConfig.webAppUrl) {
      void pushChangesNow();
    }
    setNotice({
      text: `Deleted ${idsToRemove.length} duplicate "${targetName}" registrations permanently.`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-700 tracking-wide">
            SpeedNet Rupsha · Operations
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
            Customer Overview
          </h1>
        </div>
        {notice && (
          <div
            role="status"
            className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs font-medium text-blue-900 w-full sm:w-auto"
          >
            <span>{notice.text}</span>
            {notice.showScheduleLink && (
              <button
                type="button"
                onClick={() => setUserSection('schedule')}
                className="font-semibold text-blue-700 underline underline-offset-2 cursor-pointer whitespace-nowrap"
              >
                Open Schedule
              </button>
            )}
          </div>
        )}
      </div>

      {appsScriptConfig.webAppUrl && autoSyncState === 'syncing' && (
        <div
          role="status"
          className="rounded-xl px-4 py-2.5 bg-blue-50/90 border border-blue-200 text-xs font-medium text-blue-900 flex items-center gap-2"
        >
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-600 shrink-0" />
          <span>Google Sheet-এ ডেটা সিঙ্ক হচ্ছে… (Syncing with Google Sheet)</span>
        </div>
      )}

      {appsScriptConfig.webAppUrl && autoSyncState === 'error' && lastSyncError && (
        <div
          role="alert"
          className="rounded-xl px-4 py-2.5 bg-rose-50/95 border border-rose-200 text-xs font-medium text-rose-800 flex flex-wrap items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Google Sheet Sync Error: {lastSyncError}</span>
          </span>
          <button
            type="button"
            onClick={() => void pushChangesNow()}
            className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
          >
            Retry Sync
          </button>
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="glass-panel rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-700">
              Total Customers
            </p>
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-blue-500/12 border border-blue-200/60 text-blue-600 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <div>
            <p
              data-testid="kpi-total-customers"
              className="text-xl sm:text-2xl font-bold font-mono text-slate-900 tabular-nums"
            >
              {metrics.totalCustomers}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">All registered users</p>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-amber-700">
              Pending Action
            </p>
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-amber-500/12 border border-amber-200/60 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <div>
            <p
              data-testid="kpi-pending-count"
              className="text-xl sm:text-2xl font-bold font-mono text-slate-900 tabular-nums"
            >
              {metrics.pendingCount}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">Needs status review</p>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-violet-700">
              Total Monthly Bill
            </p>
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-violet-500/12 border border-violet-200/60 text-violet-600 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <div>
            <p className="text-lg sm:text-2xl font-bold font-mono text-slate-900 tabular-nums">
              {formatBdt(metrics.totalMonthlyBill)}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Gross recurring revenue
            </p>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-emerald-700">
              Today&apos;s Completed
            </p>
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-500/12 border border-emerald-200/60 text-emerald-600 flex items-center justify-center shrink-0">
              <Wifi className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <div>
            <p className="text-xl sm:text-2xl font-bold font-mono text-slate-900 tabular-nums">
              {metrics.todaysCompleted} Lines
            </p>
            <p className="text-xs text-slate-500 mt-0.5">Ready &amp; Online</p>
          </div>
        </div>
      </div>

      {/* Middle Grid: Status & Connection Update + Connection Status Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 sm:gap-6">
        <section className="xl:col-span-2 glass-panel rounded-2xl p-4 sm:p-5">
          <div className="mb-4">
            <h2 className="text-base font-bold text-slate-900">
              Status &amp; Connection Update
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pending customers only. Updating status to{' '}
              <strong className="text-slate-700">Processing</strong> with a
              connection date automatically moves the customer to Connection
              Schedule.
            </p>
          </div>

          {pendingCustomers.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-slate-200 rounded-lg">
              <p className="text-sm font-medium text-slate-700">
                All pending registrations have been processed.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                New registrations submitted from the form will appear here.
              </p>
            </div>
          ) : (
            <div className="md:overflow-x-auto">
              <table className="w-full text-left border-collapse block md:table">
                <thead className="hidden md:table-header-group">
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                    <th className="py-2.5 pr-3 whitespace-nowrap">#</th>
                    <th className="py-2.5 pr-3 whitespace-nowrap">Customer</th>
                    <th className="py-2.5 pr-3 whitespace-nowrap">Package</th>
                    <th className="py-2.5 pr-3 whitespace-nowrap">Status</th>
                    <th className="py-2.5 pr-3 whitespace-nowrap">Connection Date</th>
                    <th className="py-2.5 text-right whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="block md:table-row-group space-y-3 md:space-y-0 md:divide-y md:divide-slate-100 text-sm">
                  {pendingCustomers.map((c, idx) => {
                    const draft = drafts[c.id] ?? {
                      status: c.status,
                      date: c.connectionDate,
                    };
                    return (
                      <tr
                        key={c.id}
                        className="block md:table-row rounded-2xl md:rounded-none border border-slate-200/80 md:border-0 bg-white/75 md:bg-transparent p-3.5 md:p-0 space-y-2.5 md:space-y-0 hover:bg-slate-50/70"
                      >
                        <td className="hidden md:table-cell py-3 pr-3 font-mono text-xs text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="block md:table-cell md:py-3 md:pr-3 md:whitespace-nowrap">
                          <div className="flex items-start justify-between gap-2 md:block">
                            <div>
                              <p className="font-semibold text-slate-900">
                                {c.fullName}
                              </p>
                              <p className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
                                {c.whatsappNumber}
                              </p>
                            </div>
                            <span className="md:hidden text-xs font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200/70 shrink-0">
                              {c.packageName}
                            </span>
                          </div>
                          {hasPreAssignedMaterials(c.preAssignedMaterials) && (
                            <p className="text-xs font-medium text-blue-700 whitespace-nowrap mt-1">
                              Materials pre-set
                            </p>
                          )}
                        </td>
                        <td className="hidden md:table-cell py-3 pr-3 text-xs font-medium text-slate-700 whitespace-nowrap">
                          {c.packageName}
                        </td>
                        <td className="block md:table-cell md:py-3 md:pr-3">
                          <span className="block md:hidden text-xs font-semibold text-slate-600 mb-1">
                            Status
                          </span>
                          <select
                            aria-label={`Status for ${c.fullName}`}
                            value={draft.status}
                            onChange={(e) => {
                              const nextStatus = e.target.value as ConnectionStatus;
                              setDrafts((prev) => {
                                const base = prev[c.id] ?? {
                                  status: c.status,
                                  date: c.connectionDate,
                                };
                                return {
                                  ...prev,
                                  [c.id]: {
                                    ...base,
                                    status: nextStatus,
                                  },
                                };
                              });
                            }}
                            className="w-full md:w-auto px-3 py-2.5 md:px-2.5 md:py-1.5 min-h-[44px] md:min-h-0 text-xs font-semibold rounded-xl md:rounded-lg border border-amber-300 bg-amber-50 text-amber-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          >
                            <option value="Pending">Pending</option>
                            <option value="Processing">Processing</option>
                            <option value="Completed">Completed</option>
                            <option value="Cancelled">Cancelled</option>
                          </select>
                        </td>
                        <td className="block md:table-cell md:py-3 md:pr-3">
                          <span className="block md:hidden text-xs font-semibold text-slate-600 mb-1">
                            Connection Date
                          </span>
                          <GlassDateInput
                            size="sm"
                            ariaLabel={`Connection date for ${c.fullName}`}
                            value={draft.date}
                            onChange={(nextDate) =>
                              setDrafts((prev) => {
                                const base = prev[c.id] ?? {
                                  status: c.status,
                                  date: c.connectionDate,
                                };
                                return {
                                  ...prev,
                                  [c.id]: { ...base, date: nextDate },
                                };
                              })
                            }
                            className="w-full md:w-auto"
                          />
                        </td>
                        <td className="block md:table-cell md:py-3 md:text-right whitespace-nowrap pt-1 md:pt-3">
                          <div className="flex md:inline-flex items-center justify-end gap-2 md:gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleUpdateRow(c.id, c.fullName)}
                              className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 md:py-1.5 min-h-[44px] md:min-h-0 text-xs font-semibold text-white glass-btn-primary rounded-xl md:rounded-lg whitespace-nowrap cursor-pointer"
                            >
                              <Check className="w-4 h-4 md:w-3.5 md:h-3.5" aria-hidden="true" />
                              Update
                            </button>
                            {canDeleteCustomer && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(c)}
                                aria-label={`Delete customer ${c.fullName}`}
                                title="Delete accidental registration"
                                className="inline-flex items-center justify-center p-2.5 md:p-1.5 min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0 text-slate-600 md:text-slate-400 hover:text-rose-600 bg-rose-50/70 md:bg-transparent hover:bg-rose-50 rounded-xl md:rounded-lg border border-rose-200/70 md:border-transparent hover:border-rose-200 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Connection Status Summary */}
        <section className="glass-panel rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Connection Status Summary
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live count of customer connections by status.
            </p>

            <div className="mt-5 space-y-2.5">
              <div className="flex items-center justify-between px-4 py-3 rounded-lg bg-emerald-50/70 border border-emerald-100">
                <span className="text-sm font-semibold text-emerald-800">
                  Complete
                </span>
                <span className="font-mono text-base font-bold text-emerald-900 tabular-nums">
                  {metrics.completedCount}
                </span>
              </div>
              <div className="flex items-center justify-between px-4 py-3 rounded-lg bg-amber-50/70 border border-amber-100">
                <span className="text-sm font-semibold text-amber-800">
                  Pending
                </span>
                <span className="font-mono text-base font-bold text-amber-900 tabular-nums">
                  {metrics.pendingCount}
                </span>
              </div>
              <div className="flex items-center justify-between px-4 py-3 rounded-lg bg-blue-50/70 border border-blue-100">
                <span className="text-sm font-semibold text-blue-800">
                  Processing
                </span>
                <span className="font-mono text-base font-bold text-blue-900 tabular-nums">
                  {metrics.processingCount}
                </span>
              </div>
              <div className="flex items-center justify-between px-4 py-3 rounded-lg bg-rose-50/70 border border-rose-100">
                <span className="text-sm font-semibold text-rose-800">
                  Cancelled
                </span>
                <span className="font-mono text-base font-bold text-rose-900 tabular-nums">
                  {metrics.cancelledCount}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-medium text-slate-600">Fulfillment</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {metrics.fulfillmentPercent}% complete
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-blue-600 rounded-full transition-all"
                style={{ width: `${metrics.fulfillmentPercent}%` }}
              />
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Analytics Grid: Date-wise Connection Count + Package Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        <section className="glass-panel rounded-2xl p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Date-wise Connection Count
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Daily completed connections for Nov 2026
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
                <button
                  type="button"
                  onClick={() => setDateViewMode('chart')}
                  className={`px-3 py-2 sm:py-1 text-xs font-semibold rounded-lg sm:rounded-md transition-colors cursor-pointer ${
                    dateViewMode === 'chart'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Chart
                </button>
                <button
                  type="button"
                  onClick={() => setDateViewMode('table')}
                  className={`px-3 py-2 sm:py-1 text-xs font-semibold rounded-lg sm:rounded-md transition-colors cursor-pointer ${
                    dateViewMode === 'table'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Date table
                </button>
              </div>
            </div>

          {dateViewMode === 'chart' ? (
            <div className="pt-4">
              <div className="h-40 flex items-end gap-1.5 sm:gap-3 px-0 sm:px-2 border-b border-slate-100 pb-2">
                {dateWiseData.map((d) => {
                  const pct = Math.max(8, Math.round((d.count / maxDayCount) * 100));
                  return (
                    <div
                      key={d.date}
                      className="flex-1 flex flex-col items-center justify-end h-full gap-1.5 min-w-0"
                    >
                      <span className="font-mono text-xs sm:text-[11px] font-semibold text-slate-700 tabular-nums">
                        {d.count > 0 ? d.count : ''}
                      </span>
                      <div
                        className={`w-full max-w-[34px] rounded-t-md transition-all ${
                          d.count > 0 ? 'bg-blue-600' : 'bg-slate-100'
                        }`}
                        style={{ height: d.count > 0 ? `${pct}%` : '6px' }}
                        title={`${formatDisplayDate(d.date)}: ${d.count} completed`}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center gap-1.5 sm:gap-3 px-0 sm:px-2 pt-2">
                {dateWiseData.map((d) => (
                  <div
                    key={d.date}
                    className="flex-1 text-center font-mono text-xs sm:text-[11px] text-slate-600 tabular-nums min-w-0"
                  >
                    <span className="sm:hidden">{Number(d.day)}</span>
                    <span className="hidden sm:inline">{Number(d.day)} Nov</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2">Date</th>
                    <th className="py-2 text-right">Completed Lines</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {dateWiseData.map((d) => (
                    <tr key={d.date}>
                      <td className="py-2.5 text-slate-700 font-medium whitespace-nowrap">
                        {formatDisplayDate(d.date)}
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold text-slate-900">
                        {d.count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Package Performance */}
        <section className="glass-panel rounded-2xl p-4 sm:p-5">
          <h2 className="text-base font-bold text-slate-900">
            Package Performance
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Registrations, completed connections, and active monthly bill by
            package.
          </p>
          <div className="md:overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs block md:table">
              <thead className="hidden md:table-header-group">
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-2">Package</th>
                  <th className="py-2 pr-2 text-right">Registered</th>
                  <th className="py-2 pr-2 text-right">Complete</th>
                  <th className="py-2 pr-2 text-right">Active Monthly</th>
                  <th className="py-2 text-right">Rate</th>
                </tr>
              </thead>
              <tbody className="block md:table-row-group space-y-2.5 md:space-y-0 md:divide-y md:divide-slate-100">
                {packageStats.map((row) => (
                  <tr
                    key={row.id}
                    className="block md:table-row rounded-xl md:rounded-none border border-slate-200/80 md:border-0 bg-white/75 md:bg-transparent p-3 md:p-0 md:hover:bg-slate-50/70"
                  >
                    <td className="flex items-center justify-between md:table-cell pb-1.5 md:pb-2.5 md:py-2.5 md:pr-2 font-semibold text-slate-900">
                      <span>{row.name}</span>
                      <span className="md:hidden font-mono text-xs font-bold text-emerald-700 tabular-nums">
                        {formatBdt(row.activeMonthlyBill)}
                      </span>
                    </td>
                    <td className="flex items-center justify-between md:table-cell py-0.5 md:py-2.5 md:pr-2 md:text-right font-mono tabular-nums text-slate-700">
                      <span className="md:hidden font-sans text-slate-500">Registered / Complete</span>
                      <span>
                        <span className="md:hidden">{row.registered} reg · {row.completedCount} done · {row.rate}%</span>
                        <span className="hidden md:inline">{row.registered}</span>
                      </span>
                    </td>
                    <td className="hidden md:table-cell py-2.5 pr-2 text-right font-mono tabular-nums text-slate-700">
                      {row.completedCount}
                    </td>
                    <td className="hidden md:table-cell py-2.5 pr-2 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {formatBdt(row.activeMonthlyBill)}
                    </td>
                    <td className="hidden md:table-cell py-2.5 text-right font-mono tabular-nums text-slate-600">
                      {row.rate}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Customer Records Table (Pending & Cancelled Registrations) */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Customer Records
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pending and cancelled registrations. Processing and completed
              connections are shown in Schedule and Status Manager.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setUserSection('status')}
            className="text-xs font-semibold text-blue-700 hover:text-blue-800 underline underline-offset-2 cursor-pointer"
          >
            View All Statuses
          </button>
        </div>

        <div className="md:overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm block md:table">
            <thead className="hidden md:table-header-group">
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 pr-4 whitespace-nowrap">Customer Name</th>
                <th className="py-2.5 pr-4 whitespace-nowrap">WhatsApp Number</th>
                <th className="py-2.5 pr-4 whitespace-nowrap">Selected Package</th>
                <th className="py-2.5 pr-4 whitespace-nowrap">Connection Date</th>
                <th className="py-2.5 pr-4 text-right whitespace-nowrap">Monthly Bill</th>
                <th className="py-2.5 pr-4 text-right whitespace-nowrap">Service Charge</th>
                <th className="py-2.5 text-right whitespace-nowrap">Status</th>
                {canDeleteCustomer && (
                  <th className="py-2.5 pl-4 text-right whitespace-nowrap">Action</th>
                )}
              </tr>
            </thead>
            <tbody className="block md:table-row-group space-y-2.5 md:space-y-0 md:divide-y md:divide-slate-100">
              {pendingAndCancelled.length === 0 ? (
                <tr className="block md:table-row">
                  <td
                    colSpan={canDeleteCustomer ? 8 : 7}
                    className="block md:table-cell py-8 text-center text-xs text-slate-500"
                  >
                    No pending or cancelled registrations.
                  </td>
                </tr>
              ) : (
                pendingAndCancelled.map((c) => (
                  <tr
                    key={c.id}
                    className="block md:table-row rounded-2xl md:rounded-none border border-slate-200/80 md:border-0 bg-white/75 md:bg-transparent p-3.5 md:p-0 space-y-2 md:space-y-0 hover:bg-slate-50/70"
                  >
                    <td className="block md:table-cell md:py-3 md:pr-4 font-semibold text-slate-900 md:whitespace-nowrap">
                      <div className="flex items-start justify-between gap-2 md:block">
                        <span>{c.fullName}</span>
                        <span
                          className={`md:hidden text-xs font-semibold px-2 py-0.5 rounded-lg border ${
                            c.status === 'Pending'
                              ? 'text-amber-700 bg-amber-50 border-amber-200'
                              : 'text-rose-700 bg-rose-50 border-rose-200'
                          }`}
                        >
                          {c.status}
                        </span>
                      </div>
                    </td>
                    <td className="flex md:table-cell items-center justify-between md:py-3 md:pr-4 font-mono text-xs text-slate-600 tabular-nums md:whitespace-nowrap">
                      <span className="md:hidden font-sans text-xs text-slate-500">WhatsApp</span>
                      <span>{c.whatsappNumber}</span>
                    </td>
                    <td className="flex md:table-cell items-center justify-between md:py-3 md:pr-4 text-xs font-semibold text-blue-700 md:whitespace-nowrap">
                      <span className="md:hidden font-sans font-normal text-xs text-slate-500">Package</span>
                      <span>{c.packageName}</span>
                    </td>
                    <td className="flex md:table-cell items-center justify-between md:py-3 md:pr-4 text-xs text-slate-700 font-medium tabular-nums md:whitespace-nowrap">
                      <span className="md:hidden font-normal text-xs text-slate-500">Connection Date</span>
                      <span>{formatDisplayDate(c.connectionDate)}</span>
                    </td>
                    <td className="flex md:table-cell items-center justify-between md:py-3 md:pr-4 md:text-right font-mono text-xs font-semibold text-slate-900 tabular-nums md:whitespace-nowrap">
                      <span className="md:hidden font-sans font-normal text-xs text-slate-500">Monthly Bill</span>
                      <span>{formatBdt(c.monthlyBill)}</span>
                    </td>
                    <td className="flex md:table-cell items-center justify-between md:py-3 md:pr-4 md:text-right font-mono text-xs text-slate-700 tabular-nums md:whitespace-nowrap">
                      <span className="md:hidden font-sans font-normal text-xs text-slate-500">Service Charge</span>
                      <span>{formatBdt(c.serviceCharge)}</span>
                    </td>
                    <td className="hidden md:table-cell py-3 text-right text-xs font-semibold whitespace-nowrap">
                      <span
                        className={
                          c.status === 'Pending'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                        }
                      >
                        {c.status}
                      </span>
                    </td>
                    {canDeleteCustomer && (
                      <td className="block md:table-cell pt-1.5 md:py-3 md:pl-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(c)}
                          aria-label={`Delete customer ${c.fullName}`}
                          title="Delete registration"
                          className="w-full md:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2.5 md:px-2.5 md:py-1 min-h-[44px] md:min-h-0 text-xs font-semibold text-rose-600 bg-rose-50/80 hover:bg-rose-100 rounded-xl md:rounded-lg border border-rose-200/70 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 md:w-3.5 md:h-3.5" aria-hidden="true" />
                          Delete
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Delete Customer Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-customer-title"
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto p-3 sm:p-4 bg-slate-900/45 backdrop-blur-sm"
        >
          <div className="w-full max-w-md my-auto max-h-[90dvh] overflow-y-auto rounded-2xl glass-panel bg-white/95 border border-rose-200/80 p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <h3
                    id="delete-customer-title"
                    className="text-base font-bold text-slate-900"
                  >
                    Delete Customer Registration?
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 font-bengali leading-relaxed">
                    ভুলবশত রেজিস্ট্রেশন হয়ে থাকলে এটি সিস্টেম ও Google Sheet থেকে স্থায়ীভাবে মুছে যাবে।
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                aria-label="Close delete confirmation"
                className="p-2 sm:p-1 min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">
                  {deleteTarget.fullName}
                </span>
                <span className="font-mono font-semibold text-blue-700">
                  {deleteTarget.workOrderId}
                </span>
              </div>
              <p className="font-mono text-slate-600">
                {deleteTarget.whatsappNumber} · {deleteTarget.packageName}
              </p>
              <p className="text-slate-500 break-words">{deleteTarget.address}</p>
            </div>

            {duplicateMatches.length > 0 && (
              <div className="rounded-xl bg-amber-50/90 border border-amber-200 p-3 text-xs text-amber-900 space-y-1">
                <p className="font-semibold">
                  Found {duplicateMatches.length + 1} total entries for &ldquo;
                  {deleteTarget.fullName}&rdquo;
                </p>
                <p className="text-xs text-amber-800 leading-relaxed">
                  Remove just this work order ({deleteTarget.workOrderId}) or delete all{' '}
                  {duplicateMatches.length + 1} matching entries permanently.
                </p>
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl sm:rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              {duplicateMatches.length > 0 && (
                <button
                  type="button"
                  onClick={handleConfirmDeleteAll}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-300 hover:bg-rose-100 rounded-xl sm:rounded-lg cursor-pointer"
                >
                  Delete All ({duplicateMatches.length + 1})
                </button>
              )}
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl sm:rounded-lg cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
