import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Search,
  Trash2,
  Truck,
  Wrench,
  XCircle,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import type { ConnectionStatus } from '../../types/isp';
import { formatBdt } from '../../utils/calculations';
import { GlassDateInput } from '../common/GlassDateInput';

const STATUS_TABS: ('All' | ConnectionStatus)[] = [
  'All',
  'Pending',
  'Processing',
  'Completed',
  'Cancelled',
];

export const StatusManager: React.FC = () => {
  const {
    customers,
    distributions,
    updateCustomerStatusAndDate,
    deleteCustomer,
    jumpToProductDistribution,
    canPerform,
    appsScriptConfig,
    autoSyncState,
    lastSyncError,
    pushChangesNow,
  } = useIspStore();

  const canEditStatus = canPerform('statusManager', 'edit');
  const canDeleteCustomer = canPerform('statusManager', 'delete');

  const [activeTab, setActiveTab] = useState<'All' | ConnectionStatus>('All');
  const [search, setSearch] = useState('');

  const distributedMap = useMemo(() => {
    const map = new Map<string, number>();
    distributions.forEach((d) => map.set(d.customerId, d.totalMaterialCost));
    return map;
  }, [distributions]);

  const counts = useMemo(
    () => ({
      All: customers.length,
      Pending: customers.filter((c) => c.status === 'Pending').length,
      Processing: customers.filter((c) => c.status === 'Processing').length,
      Completed: customers.filter((c) => c.status === 'Completed').length,
      Cancelled: customers.filter((c) => c.status === 'Cancelled').length,
    }),
    [customers],
  );

  const filtered = useMemo(() => {
    return customers.filter((c) => {
      if (activeTab !== 'All' && c.status !== activeTab) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          c.fullName.toLowerCase().includes(q) ||
          c.whatsappNumber.toLowerCase().includes(q) ||
          c.workOrderId.toLowerCase().includes(q) ||
          c.address.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [customers, activeTab, search]);

  const statusTextClass = (s: ConnectionStatus) => {
    if (s === 'Completed') return 'text-emerald-700 border-emerald-200 bg-emerald-50';
    if (s === 'Processing') return 'text-blue-700 border-blue-200 bg-blue-50';
    if (s === 'Pending') return 'text-amber-800 border-amber-200 bg-amber-50';
    return 'text-rose-700 border-rose-200 bg-rose-50';
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold text-blue-700 tracking-wide">
          SpeedNet Rupsha · Operations
        </p>
        <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
          Status Manager
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Overall lifecycle tracking across Pending, Processing, Completed, and
          Cancelled connections.
        </p>
      </div>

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

      {/* 4 Lifecycle KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="glass-panel rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-amber-700">Pending</p>
            <Clock className="w-4 h-4 sm:w-5 sm:h-5 text-amber-600 shrink-0" aria-hidden="true" />
          </div>
          <div>
            <p
              data-testid="status-kpi-pending"
              className="text-2xl font-bold font-mono text-slate-900 tabular-nums"
            >
              {counts.Pending}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">Awaiting review</p>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-blue-700">Processing</p>
            <Truck className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600 shrink-0" aria-hidden="true" />
          </div>
          <div>
            <p
              data-testid="status-kpi-processing"
              className="text-2xl font-bold font-mono text-slate-900 tabular-nums"
            >
              {counts.Processing}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">In schedule queue</p>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-emerald-700">Completed</p>
            <CheckCircle2
              className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600 shrink-0"
              aria-hidden="true"
            />
          </div>
          <div>
            <p
              data-testid="status-kpi-completed"
              className="text-2xl font-bold font-mono text-slate-900 tabular-nums"
            >
              {counts.Completed}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">Active online lines</p>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-rose-700">Cancelled</p>
            <XCircle className="w-4 h-4 sm:w-5 sm:h-5 text-rose-600 shrink-0" aria-hidden="true" />
          </div>
          <div>
            <p
              data-testid="status-kpi-cancelled"
              className="text-2xl font-bold font-mono text-slate-900 tabular-nums"
            >
              {counts.Cancelled}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">Closed orders</p>
          </div>
        </div>
      </div>

      {/* Filter Toolbar + Table */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Filter connections by status"
            className="flex flex-wrap items-center gap-1 p-1 glass-segment rounded-xl w-full md:w-auto"
          >
            {STATUS_TABS.map((tab) => {
              const active = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab)}
                  className={`px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 text-xs font-semibold rounded-lg sm:rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab}{' '}
                  <span className="font-mono text-xs sm:text-[11px] text-slate-400 ml-1 tabular-nums">
                    {counts[tab]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Search all customers"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, WO..."
              className="w-full pl-9 pr-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
        </div>

        <div className="md:overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm block md:table">
            <thead className="hidden md:table-header-group">
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 pr-4 whitespace-nowrap">Work Order &amp; Customer</th>
                <th className="py-2.5 pr-4 whitespace-nowrap">Package</th>
                <th className="py-2.5 pr-4 whitespace-nowrap">Connection Date</th>
                <th className="py-2.5 pr-4 text-right whitespace-nowrap">Service Fee</th>
                <th className="py-2.5 pr-4 whitespace-nowrap">Materials</th>
                <th className="py-2.5 pr-4 whitespace-nowrap">Status</th>
                <th className="py-2.5 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="block md:table-row-group space-y-3 md:space-y-0 md:divide-y md:divide-slate-100">
              {filtered.length === 0 ? (
                <tr className="block md:table-row">
                  <td
                    colSpan={7}
                    className="block md:table-cell py-10 text-center text-xs text-slate-500"
                  >
                    No connections match the selected filter.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => {
                  const matCost = distributedMap.get(c.id);
                  return (
                    <tr
                      key={c.id}
                      className="block md:table-row rounded-2xl md:rounded-none border border-slate-200/80 md:border-0 bg-white/75 md:bg-transparent p-3.5 md:p-0 space-y-2.5 md:space-y-0 hover:bg-slate-50/70"
                    >
                      <td className="block md:table-cell md:py-3 md:pr-4 md:whitespace-nowrap">
                        <p className="font-semibold text-slate-900">
                          {c.fullName}
                        </p>
                        <p className="text-xs text-slate-500 font-mono tabular-nums">
                          {c.workOrderId} · {c.whatsappNumber}
                        </p>
                      </td>
                      <td className="flex md:table-cell items-center justify-between md:py-3 md:pr-4 text-xs md:whitespace-nowrap">
                        <span className="md:hidden text-xs text-slate-500">Package</span>
                        <div className="text-right md:text-left">
                          <p className="font-semibold text-blue-700">
                            {c.packageName}
                          </p>
                          <p className="font-mono text-slate-500 tabular-nums">
                            {formatBdt(c.monthlyBill)}/mo
                          </p>
                        </div>
                      </td>
                      <td className="block md:table-cell md:py-3 md:pr-4 md:whitespace-nowrap">
                        <span className="block md:hidden text-xs font-medium text-slate-600 mb-1">
                          Connection Date
                        </span>
                        <GlassDateInput
                          size="sm"
                          disabled={!canEditStatus}
                          ariaLabel={`Edit connection date for ${c.fullName}`}
                          value={c.connectionDate}
                          onChange={(nextDate) => {
                            if (!canEditStatus) return;
                            updateCustomerStatusAndDate(
                              c.id,
                              c.status,
                              nextDate,
                            );
                            if (appsScriptConfig.webAppUrl) {
                              void pushChangesNow({
                                onlyTabs: ['Customers', 'Connection_Schedule', 'Completed_Connections'],
                              });
                            }
                          }}
                          className="w-full md:w-auto"
                        />
                      </td>
                      <td className="flex md:table-cell items-center justify-between md:py-3 md:pr-4 md:text-right font-mono text-xs font-semibold text-slate-800 tabular-nums md:whitespace-nowrap">
                        <span className="md:hidden font-sans font-normal text-xs text-slate-500">Service Fee</span>
                        <span>{formatBdt(c.serviceCharge)}</span>
                      </td>
                      <td className="flex md:table-cell items-center justify-between md:py-3 md:pr-4 text-xs md:whitespace-nowrap">
                        <span className="md:hidden text-xs text-slate-500">Materials</span>
                        {matCost !== undefined ? (
                          <span className="font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                            Issued ({formatBdt(matCost)})
                          </span>
                        ) : (
                          <span className="text-slate-500 whitespace-nowrap">Not issued</span>
                        )}
                      </td>
                      <td className="block md:table-cell md:py-3 md:pr-4 md:whitespace-nowrap">
                        <span className="block md:hidden text-xs font-medium text-slate-600 mb-1">
                          Status
                        </span>
                        <select
                          aria-label={`Change status for ${c.fullName}`}
                          disabled={!canEditStatus}
                          value={c.status}
                          onChange={(e) => {
                            if (!canEditStatus) return;
                            updateCustomerStatusAndDate(
                              c.id,
                              e.target.value as ConnectionStatus,
                              c.connectionDate,
                            );
                            if (appsScriptConfig.webAppUrl) {
                              void pushChangesNow({
                                onlyTabs: ['Customers', 'Connection_Schedule', 'Completed_Connections'],
                              });
                            }
                          }}
                          className={`w-full md:w-auto px-3 py-2.5 md:px-2.5 md:py-1 min-h-[44px] md:min-h-0 text-xs font-semibold rounded-xl md:rounded-lg border cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${statusTextClass(
                            c.status,
                          )}`}
                        >
                          <option value="Pending">Pending</option>
                          <option value="Processing">Processing</option>
                          <option value="Completed">Completed</option>
                          <option value="Cancelled">Cancelled</option>
                        </select>
                      </td>
                      <td className="block md:table-cell pt-1 md:py-3 md:text-right whitespace-nowrap">
                        <div className="flex md:inline-flex items-center gap-2 md:gap-1.5">
                          <button
                            type="button"
                            onClick={() => jumpToProductDistribution(c.id)}
                            aria-label={`Distribute products for ${c.fullName}`}
                            className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2.5 md:px-2.5 md:py-1.5 min-h-[44px] md:min-h-0 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl md:rounded-lg transition-colors cursor-pointer"
                          >
                            <Wrench className="w-4 h-4 md:w-3.5 md:h-3.5" aria-hidden="true" />
                            Materials
                          </button>
                          {canDeleteCustomer && (
                            <button
                              type="button"
                              onClick={() => {
                                deleteCustomer(c.id);
                                if (appsScriptConfig.webAppUrl) {
                                  void pushChangesNow();
                                }
                              }}
                              aria-label={`Delete customer ${c.fullName}`}
                              className="inline-flex items-center justify-center p-2.5 md:p-1.5 min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0 text-slate-600 md:text-slate-400 hover:text-rose-600 bg-rose-50/70 md:bg-transparent hover:bg-rose-50 rounded-xl md:rounded-lg border border-rose-200/70 md:border-transparent transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4 md:w-3.5 md:h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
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
