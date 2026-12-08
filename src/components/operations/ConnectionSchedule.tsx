import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CalendarX,
  CheckCircle2,
  MapPin,
  Phone,
  Search,
  Truck,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import { TODAY_ISO } from '../../data/seedData';
import { hasPreAssignedMaterials } from '../../utils/calculations';
import { formatDisplayDate, formatMonthYear } from '../../utils/dateFormat';
import { GlassDateInput } from '../common/GlassDateInput';

export const ConnectionSchedule: React.FC = () => {
  const {
    customers,
    distributions,
    updateCustomerStatusAndDate,
    jumpToProductDistribution,
    appsScriptConfig,
    pushChangesNow,
  } = useIspStore();

  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>('');

  const processingCustomers = useMemo(
    () => customers.filter((c) => c.status === 'Processing'),
    [customers],
  );

  const distributedIds = useMemo(
    () => new Set(distributions.map((d) => d.customerId)),
    [distributions],
  );

  const filtered = useMemo(() => {
    return processingCustomers.filter((c) => {
      if (search.trim()) {
        const q = search.toLowerCase();
        const match =
          c.fullName.toLowerCase().includes(q) ||
          c.whatsappNumber.toLowerCase().includes(q) ||
          c.address.toLowerCase().includes(q);
        if (!match) return false;
      }
      if (monthFilter !== 'all') {
        if (!c.connectionDate || !c.connectionDate.startsWith(monthFilter)) {
          return false;
        }
      }
      if (dateFilter) {
        if (c.connectionDate !== dateFilter) return false;
      }
      return true;
    });
  }, [processingCustomers, search, monthFilter, dateFilter]);

  const unscheduledCount = processingCustomers.filter(
    (c) => !c.connectionDate,
  ).length;

  const upcomingDate = useMemo(() => {
    const dated = processingCustomers
      .map((c) => c.connectionDate)
      .filter((d) => Boolean(d) && d >= TODAY_ISO)
      .sort();
    return dated[0] || null;
  }, [processingCustomers]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    processingCustomers.forEach((c) => {
      if (c.connectionDate) set.add(c.connectionDate.slice(0, 7));
    });
    return Array.from(set).sort();
  }, [processingCustomers]);

  const handleSaveReschedule = (customerId: string) => {
    updateCustomerStatusAndDate(customerId, 'Processing', rescheduleDate);
    if (appsScriptConfig.webAppUrl) {
      void pushChangesNow({
        onlyTabs: ['Customers', 'Connection_Schedule', 'Completed_Connections'],
      });
    }
    setRescheduleId(null);
    setRescheduleDate('');
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold text-blue-700 tracking-wide">
          SpeedNet Rupsha · Operations
        </p>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
          Connection Schedule
        </h1>
      </div>

      {/* 3 Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="glass-panel rounded-2xl p-4 sm:p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold text-blue-700">
              Total in Processing
            </p>
            <p
              data-testid="kpi-processing-total"
              className="text-2xl font-bold font-mono text-slate-900 mt-1.5 tabular-nums"
            >
              {processingCustomers.length}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Connections in pipeline
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-blue-500/12 border border-blue-200/60 text-blue-600 flex items-center justify-center shrink-0">
            <Truck className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="glass-panel rounded-2xl p-4 sm:p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold text-amber-700">
              Upcoming Connection Date
            </p>
            <p className="text-xl font-bold text-slate-900 mt-1.5 tabular-nums">
              {formatDisplayDate(upcomingDate, 'No Dates Set')}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {upcomingDate
                ? 'Next scheduled field install'
                : 'No upcoming connections'}
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-amber-500/12 border border-amber-200/60 text-amber-600 flex items-center justify-center shrink-0">
            <Calendar className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="glass-panel rounded-2xl p-4 sm:p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold text-emerald-700">
              Unscheduled Processing
            </p>
            <p className="text-2xl font-bold font-mono text-slate-900 mt-1.5 tabular-nums">
              {unscheduledCount}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Needs connection date set
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-emerald-500/12 border border-emerald-200/60 text-emerald-600 flex items-center justify-center shrink-0">
            <CalendarX className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>
      </div>

      {/* Filter Card */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Connection Calendar &amp; Schedule
          </h2>
          <p className="font-bengali text-xs text-slate-500 mt-0.5">
            মাস ও নির্দিষ্ট তারিখ অনুযায়ী গ্রাহক সংযোগের শিডিউল ফিল্টার করুন
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label
              htmlFor="sched-search"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Search connections
            </label>
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="sched-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Customer name or phone"
                className="w-full pl-9 pr-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="sched-month"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Month
            </label>
            <select
              id="sched-month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              <option value="all">All months</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthYear(m)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="sched-date"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Connection date
            </label>
            <GlassDateInput
              id="sched-date"
              value={dateFilter}
              onChange={setDateFilter}
              placeholder="dd-mm-yyyy"
              allowClear
              className="w-full"
            />
          </div>

          <div>
            <label
              htmlFor="sched-view"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              View
            </label>
            <select
              id="sched-view"
              value={viewMode}
              onChange={(e) => setViewMode(e.target.value as 'cards' | 'table')}
              className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              <option value="cards">Cards View</option>
              <option value="table">Table View</option>
            </select>
          </div>
        </div>
      </section>

      {/* Processing Queue */}
      {filtered.length === 0 ? (
        <div className="glass-panel rounded-2xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-800">
            No connections in Processing schedule.
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Update a Pending customer to Processing in Customer Overview to
            schedule installation.
          </p>
        </div>
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((c) => {
            const hasAutoMaterials = hasPreAssignedMaterials(
              c.preAssignedMaterials,
            );
            const alreadyDistributed = distributedIds.has(c.id);
            const isRescheduling = rescheduleId === c.id;

            return (
              <article
                key={c.id}
                className="glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs pb-3 border-b border-slate-100">
                    <span className="font-semibold text-amber-700">
                      Processing · {c.workOrderId}
                    </span>
                    <span className="font-semibold text-blue-700 tabular-nums whitespace-nowrap">
                      {formatDisplayDate(c.connectionDate, 'Date Not Set')}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 mt-3">
                    {c.fullName}
                  </h3>

                  <div className="mt-2 space-y-1.5 text-xs text-slate-600">
                    <p className="flex items-center gap-2 font-mono tabular-nums">
                      <Phone
                        className="w-3.5 h-3.5 text-slate-400 shrink-0"
                        aria-hidden="true"
                      />
                      {c.whatsappNumber}
                    </p>
                    <p className="flex items-start gap-2">
                      <MapPin
                        className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{c.address}</span>
                    </p>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-blue-700">
                      Pkg: {c.packageName}
                    </span>
                    <span className="text-slate-500">
                      {alreadyDistributed
                        ? 'Materials logged'
                        : hasAutoMaterials
                          ? `Auto-fill: ${c.preAssignedMaterials?.fiberMeters}m fiber`
                          : 'Manual material entry'}
                    </span>
                  </div>

                  {isRescheduling && (
                    <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                      <label
                        htmlFor={`resched-${c.id}`}
                        className="block text-xs font-semibold text-slate-700"
                      >
                        New Connection Date
                      </label>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <GlassDateInput
                          id={`resched-${c.id}`}
                          size="sm"
                          value={rescheduleDate}
                          onChange={setRescheduleDate}
                          className="w-full sm:flex-1"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSaveReschedule(c.id)}
                            className="flex-1 sm:flex-none px-3 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setRescheduleId(null)}
                            className="flex-1 sm:flex-none px-2.5 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => jumpToProductDistribution(c.id)}
                    className="w-full py-2.5 min-h-[44px] px-4 rounded-xl glass-btn-primary text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <span>
                      Distribute Product ({c.fullName.split(' ')[0]})
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        updateCustomerStatusAndDate(
                          c.id,
                          'Completed',
                          c.connectionDate || TODAY_ISO,
                        );
                        if (appsScriptConfig.webAppUrl) {
                          void pushChangesNow({
                            onlyTabs: ['Customers', 'Connection_Schedule', 'Completed_Connections'],
                          });
                        }
                      }}
                      className="py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 px-2.5 rounded-xl border border-emerald-300/70 bg-emerald-50/75 hover:bg-emerald-100/80 text-emerald-800 text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer text-center leading-tight"
                    >
                      <CheckCircle2
                        className="w-3.5 h-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Mark Complete</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRescheduleId(c.id);
                        setRescheduleDate(c.connectionDate || TODAY_ISO);
                      }}
                      className="py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 px-2.5 rounded-xl glass-btn-secondary text-slate-700 text-xs font-semibold cursor-pointer text-center leading-tight"
                    >
                      Reschedule Date
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="glass-panel rounded-2xl p-3.5 sm:p-4 md:p-0 md:overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm block md:table">
            <thead className="hidden md:table-header-group">
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Package</th>
                <th className="py-3 px-4">Scheduled Date</th>
                <th className="py-3 px-4">Material Mode</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="block md:table-row-group space-y-3 md:space-y-0 md:divide-y md:divide-slate-100">
              {filtered.map((c) => (
                <tr
                  key={c.id}
                  className="block md:table-row rounded-2xl md:rounded-none border border-slate-200/80 md:border-0 bg-white/80 md:bg-transparent p-3.5 md:p-0 md:hover:bg-slate-50/70"
                >
                  <td className="block md:table-cell pb-2.5 mb-2 border-b border-slate-100 md:border-0 md:mb-0 md:py-3 md:px-4">
                    <p className="font-semibold text-slate-900">{c.fullName}</p>
                    <p className="text-xs font-mono text-slate-500">
                      {c.whatsappNumber} · {c.address}
                    </p>
                  </td>
                  <td className="flex items-center justify-between gap-2 md:table-cell py-1 md:py-3 md:px-4 text-xs font-semibold text-blue-700">
                    <span className="font-normal text-xs text-slate-500 md:hidden">
                      Package
                    </span>
                    <span>{c.packageName}</span>
                  </td>
                  <td className="flex items-center justify-between gap-2 md:table-cell py-1 md:py-3 md:px-4 text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap">
                    <span className="font-normal text-xs text-slate-500 md:hidden">
                      Scheduled Date
                    </span>
                    <span>{formatDisplayDate(c.connectionDate, 'Date Not Set')}</span>
                  </td>
                  <td className="flex items-center justify-between gap-2 md:table-cell py-1 md:py-3 md:px-4 text-xs text-slate-600">
                    <span className="font-normal text-xs text-slate-500 md:hidden">
                      Material Mode
                    </span>
                    <span>
                      {hasPreAssignedMaterials(c.preAssignedMaterials)
                        ? `Auto (${c.preAssignedMaterials?.fiberMeters}m)`
                        : 'Manual'}
                    </span>
                  </td>
                  <td className="block md:table-cell pt-2.5 mt-2 border-t border-slate-100 md:border-0 md:mt-0 md:py-3 md:px-4 md:text-right whitespace-nowrap">
                    <div className="flex md:inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => jumpToProductDistribution(c.id)}
                        className="flex-1 md:flex-none px-3 py-2.5 md:py-1.5 min-h-[44px] md:min-h-0 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl md:rounded-lg cursor-pointer"
                      >
                        Distribute Product
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateCustomerStatusAndDate(
                            c.id,
                            'Completed',
                            c.connectionDate || TODAY_ISO,
                          );
                          if (appsScriptConfig.webAppUrl) {
                            void pushChangesNow({
                              onlyTabs: ['Customers', 'Connection_Schedule', 'Completed_Connections'],
                            });
                          }
                        }}
                        className="flex-1 md:flex-none px-3 py-2.5 md:py-1.5 min-h-[44px] md:min-h-0 text-xs font-semibold text-emerald-800 border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 rounded-xl md:rounded-lg cursor-pointer"
                      >
                        Complete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
