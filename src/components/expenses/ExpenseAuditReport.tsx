import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Download,
  FileSpreadsheet,
  Filter,
  Landmark,
  Lock,
  Package,
  Receipt,
  RotateCcw,
  Search,
  Send,
  Trash2,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import { TODAY_ISO } from '../../data/seedData';
import type { AuditFlowItem, ExpensePeriod, FundingSource } from '../../types/isp';
import {
  calculateExpenseAuditFlow,
  calculateLiveFundBalances,
  formatBdt,
  formatFundingSourceLabel,
  isOfficeFundSource,
} from '../../utils/calculations';
import {
  exportToCsv,
  generateExpenseAuditPdf,
  type AuditPdfFilterType,
} from '../../utils/pdfGenerator';
import { formatDisplayDate } from '../../utils/dateFormat';
import { GlassDateInput } from '../common/GlassDateInput';

type AuditFlowFilter = AuditPdfFilterType;
type FundingSourceFilter = 'All' | FundingSource;

export const ExpenseAuditReport: React.FC = () => {
  const {
    customers,
    distributions,
    expenses,
    transfers,
    fundDeposits,
    expenseCategories,
    addServiceChargeTransfer,
    deleteServiceChargeTransfer,
    deleteFundDeposit,
    setUserSection,
  } = useIspStore();

  const [period, setPeriod] = useState<ExpensePeriod>('All');
  const [referenceDate, setReferenceDate] = useState<string>(TODAY_ISO);
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [flowFilter, setFlowFilter] = useState<AuditFlowFilter>('SC Statement');
  const [sourceFilter, setSourceFilter] = useState<FundingSourceFilter>('All');
  const [search, setSearch] = useState<string>('');

  // Transfer modal state ("Provide Service Charge to Daily Expense")
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [trDate, setTrDate] = useState<string>(TODAY_ISO);
  const [trAmount, setTrAmount] = useState<string>('');
  const [trDestination, setTrDestination] = useState<
    'Daily Expense' | 'Product Stock'
  >('Daily Expense');
  const [trCategory, setTrCategory] = useState<string>(
    () => expenseCategories.daily[0] ?? 'Misc Field Expense',
  );
  const [trDescription, setTrDescription] = useState<string>('');
  const [trError, setTrError] = useState<string | null>(null);

  const liveBalances = useMemo(
    () =>
      calculateLiveFundBalances(
        customers,
        distributions,
        expenses,
        transfers,
        fundDeposits,
      ),
    [customers, distributions, expenses, transfers, fundDeposits],
  );

  const allTimeScBalance = liveBalances.serviceCharge.balance;
  const isScPoolLocked = allTimeScBalance <= 0;

  const audit = useMemo(
    () =>
      calculateExpenseAuditFlow(
        customers,
        distributions,
        expenses,
        transfers,
        period,
        referenceDate,
        fromDate,
        toDate,
        fundDeposits,
      ),
    [
      customers,
      distributions,
      expenses,
      transfers,
      period,
      referenceDate,
      fromDate,
      toDate,
      fundDeposits,
    ],
  );

  const isScStatementView = flowFilter === 'SC Statement';
  const isOfficeStatementView = flowFilter === 'Office Fund Statement';
  const isLoanStatementView = flowFilter === 'Loan Fund Statement';
  const isSingleFundStatementView =
    isScStatementView || isOfficeStatementView || isLoanStatementView;
  const isPureExpenseView =
    flowFilter === 'Daily Expense' || flowFilter === 'Product Expense';
  const isPureServiceChargeView = flowFilter === 'Service Charge';
  const isStatementTableView =
    isSingleFundStatementView ||
    flowFilter === 'All' ||
    flowFilter === 'Direct Transfer';

  const activeOpeningBalance = isOfficeStatementView
    ? audit.openingOfficeFundBalance
    : isLoanStatementView
      ? audit.openingLoanFundBalance
      : audit.openingServiceChargeBalance;

  const activeClosingBalance = isOfficeStatementView
    ? audit.closingOfficeFundBalance
    : isLoanStatementView
      ? audit.closingLoanFundBalance
      : audit.closingServiceChargeBalance;

  const activeFundName = isOfficeStatementView
    ? 'Office Fund'
    : isLoanStatementView
      ? 'Loan Fund'
      : 'Service Charge Pool';

  const filteredLedger = useMemo(() => {
    const baseRows = isScStatementView
      ? audit.serviceChargeStatement
      : isOfficeStatementView
        ? audit.officeFundStatement
        : isLoanStatementView
          ? audit.loanFundStatement
          : audit.ledger;

    return baseRows.filter((row) => {
      if (
        !isSingleFundStatementView &&
        flowFilter !== 'All' &&
        row.sourceType !== flowFilter
      ) {
        return false;
      }
      if (!isSingleFundStatementView && sourceFilter !== 'All') {
        if (sourceFilter === 'Office Fund' || sourceFilter === 'Business Cash') {
          if (!isOfficeFundSource(row.fundingSource)) return false;
        } else if (row.fundingSource !== sourceFilter) {
          return false;
        }
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          row.title.toLowerCase().includes(q) ||
          row.subtitle.toLowerCase().includes(q) ||
          row.sourceType.toLowerCase().includes(q) ||
          (row.personName || '').toLowerCase().includes(q) ||
          (row.fundedByName || '').toLowerCase().includes(q) ||
          (row.fundFromLabel || '').toLowerCase().includes(q) ||
          (row.fundingSource || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    audit.ledger,
    audit.serviceChargeStatement,
    audit.officeFundStatement,
    audit.loanFundStatement,
    flowFilter,
    isScStatementView,
    isOfficeStatementView,
    isLoanStatementView,
    isSingleFundStatementView,
    sourceFilter,
    search,
  ]);

  const filteredAmountSummary = useMemo(() => {
    const totalInflow = filteredLedger
      .filter((r) => r.direction === 'inflow')
      .reduce((s, r) => s + r.amount, 0);
    const totalOutflow = filteredLedger
      .filter((r) => r.direction === 'outflow')
      .reduce((s, r) => s + r.amount, 0);
    const totalScOutflow = filteredLedger
      .filter(
        (r) =>
          r.direction === 'outflow' &&
          r.fundingSource === 'Service Charge Pool',
      )
      .reduce((s, r) => s + r.amount, 0);
    return {
      totalInflow: Math.round(totalInflow * 100) / 100,
      totalOutflow: Math.round(totalOutflow * 100) / 100,
      totalScOutflow: Math.round(totalScOutflow * 100) / 100,
    };
  }, [filteredLedger]);

  const handleResetFilters = () => {
    setPeriod('All');
    setReferenceDate(TODAY_ISO);
    setFromDate('');
    setToDate('');
    setFlowFilter('SC Statement');
    setSourceFilter('All');
    setSearch('');
  };

  const handleTransferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isScPoolLocked) {
      setTrError(
        'Service Charge Pool balance is ৳ 0 — requests and transfers are locked.',
      );
      return;
    }
    const amt = Number(trAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setTrError('Enter a valid amount greater than 0.');
      return;
    }
    if (amt > allTimeScBalance) {
      setTrError(
        `Insufficient Service Charge Pool balance. Available: ${formatBdt(allTimeScBalance)}.`,
      );
      return;
    }
    if (!trDescription.trim()) {
      setTrError('Enter a short description for this audit flow entry.');
      return;
    }
    setTrError(null);
    addServiceChargeTransfer({
      date: trDate || TODAY_ISO,
      amount: amt,
      destination: trDestination,
      category: trCategory,
      description: trDescription.trim(),
    });
    setTrAmount('');
    setTrDescription('');
    setShowTransferModal(false);
  };

  const handleExportCsv = () => {
    const filePrefix =
      flowFilter === 'SC Statement'
        ? 'SpeedNet-Service-Charge-Statement'
        : flowFilter === 'Office Fund Statement'
          ? 'SpeedNet-Office-Fund-Statement'
          : flowFilter === 'Loan Fund Statement'
            ? 'SpeedNet-Loan-Fund-Statement'
            : flowFilter === 'Daily Expense'
              ? 'SpeedNet-Daily-Expense-Report'
              : flowFilter === 'Product Expense'
                ? 'SpeedNet-Product-Expense-Report'
                : flowFilter === 'Service Charge'
                  ? 'SpeedNet-Service-Charge-Report'
                  : 'SpeedNet-Expense-Audit';

    if (isPureExpenseView) {
      exportToCsv(
        `${filePrefix}-${period}-${referenceDate}.csv`,
        [
          'Date',
          'Expense Type',
          'Person',
          'Fund From',
          'Particulars',
          'Details',
          'Amount (BDT)',
        ],
        filteredLedger.map((row) => [
          formatDisplayDate(row.date),
          row.sourceType,
          row.personName || 'Office Staff',
          row.fundFromLabel ||
            formatFundingSourceLabel(row.fundingSource, row.fundedByName),
          row.title,
          row.subtitle,
          row.amount,
        ]),
      );
      return;
    }

    if (isPureServiceChargeView) {
      exportToCsv(
        `${filePrefix}-${period}-${referenceDate}.csv`,
        ['Date', 'Type', 'Person (Customer)', 'Particulars', 'Details', 'Amount (BDT)'],
        filteredLedger.map((row) => [
          formatDisplayDate(row.date),
          row.sourceType,
          row.personName || '',
          row.title,
          row.subtitle,
          row.amount,
        ]),
      );
      return;
    }

    const statementRows: (string | number)[][] = [];
    if (isSingleFundStatementView && activeOpeningBalance !== 0) {
      statementRows.push([
        'Opening',
        'Opening Balance',
        '',
        activeFundName,
        `Opening ${activeFundName} Balance (Brought Forward)`,
        '',
        '',
        '',
        activeOpeningBalance,
      ]);
    }
    for (const row of filteredLedger) {
      const hasFundBalance =
        isSingleFundStatementView ||
        row.fundingSource === 'Service Charge Pool' ||
        row.fundingSource === 'Office Fund' ||
        row.fundingSource === 'Loan Fund';
      statementRows.push([
        formatDisplayDate(row.date),
        row.sourceType,
        row.personName || 'Office Staff',
        row.fundFromLabel ||
          formatFundingSourceLabel(row.fundingSource, row.fundedByName),
        row.title,
        row.subtitle,
        row.direction === 'inflow' ? row.amount : '',
        row.direction === 'outflow' ? row.amount : '',
        hasFundBalance ? row.runningBalance : 'Employee Due',
      ]);
    }
    if (isSingleFundStatementView) {
      statementRows.push([
        'Closing',
        'Closing Balance',
        '',
        activeFundName,
        `Closing ${activeFundName} Balance`,
        '',
        filteredAmountSummary.totalInflow,
        filteredAmountSummary.totalOutflow,
        activeClosingBalance,
      ]);
    }

    exportToCsv(
      `${filePrefix}-${period}-${referenceDate}.csv`,
      [
        'Date',
        'Type',
        'Person',
        'Fund From',
        'Particulars',
        'Details',
        'Added (+ BDT)',
        'Deducted (- BDT)',
        'Running Balance (BDT)',
      ],
      statementRows,
    );
  };

  const hasCustomRange = Boolean(fromDate || toDate);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 sm:gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-700 tracking-wide">
            Expense Management · Financial Reconciliation
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
            Expense Audit Report
          </h1>
          <p className="font-bengali text-xs text-slate-500 mt-1">
            সার্ভিস চার্জ স্টেটমেন্ট, অফিস ফান্ড, এমপ্লয়ি পকেট ডিউ (ব্যক্তির
            নামসহ), দৈনিক ও প্রোডাক্ট খরচ একসাথে অডিট করুন
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => setUserSection('fund-management')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-blue-700 glass-btn-secondary rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
            Manage Funds
          </button>
          <button
            type="button"
            disabled={isScPoolLocked}
            onClick={() => !isScPoolLocked && setShowTransferModal(true)}
            data-testid="audit-provide-daily-btn"
            className={`col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold rounded-xl whitespace-nowrap ${
              isScPoolLocked
                ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                : 'text-white glass-btn-primary cursor-pointer'
            }`}
          >
            {isScPoolLocked ? (
              <>
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                Locked (SC Pool ৳ 0)
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                Provide to Daily Expense
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() =>
              generateExpenseAuditPdf(audit, filteredLedger, period, flowFilter, {
                referenceDate,
                fromDate,
                toDate,
                sourceFilterLabel: sourceFilter,
              })
            }
            data-testid="audit-download-pdf-btn"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-700 glass-btn-secondary rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            {flowFilter === 'SC Statement'
              ? 'SC Statement PDF'
              : flowFilter === 'Office Fund Statement'
                ? 'Office Fund PDF'
                : flowFilter === 'Loan Fund Statement'
                  ? 'Loan Fund PDF'
                  : flowFilter === 'Daily Expense'
                    ? 'Daily Expense PDF'
                    : flowFilter === 'Product Expense'
                      ? 'Product Expense PDF'
                      : flowFilter === 'Service Charge'
                        ? 'Service Charge PDF'
                        : 'Audit PDF'}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-700 glass-btn-secondary rounded-xl cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Comprehensive Filter Bar (Period + Reference Date + Custom Range + Flow Type + Search) */}
      <section className="glass-panel rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
          <div
            role="tablist"
            aria-label="Audit period"
            className="flex flex-wrap items-center gap-1 p-1 glass-segment rounded-xl w-full sm:w-auto"
          >
            {(['Daily', 'Monthly', 'Yearly', 'All'] as const).map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={!hasCustomRange && period === p}
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                  setPeriod(p);
                }}
                className={`flex-1 sm:flex-none px-3 py-2.5 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  !hasCustomRange && period === p
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p === 'All' ? 'All Time' : p}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 text-xs">
            <span className="text-slate-500 font-medium whitespace-nowrap">Reference Date:</span>
            <GlassDateInput
              size="sm"
              ariaLabel="Audit reference date"
              value={referenceDate}
              onChange={(val) => {
                setFromDate('');
                setToDate('');
                setReferenceDate(val);
              }}
              className="flex-1 sm:flex-none"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-200/70 flex flex-col xl:flex-row xl:items-center justify-between gap-3 text-xs">
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
              <Filter className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
              Filters:
            </span>
            <div className="grid grid-cols-2 sm:flex items-center gap-2">
              <GlassDateInput
                size="sm"
                ariaLabel="Filter from date"
                placeholder="From dd-mm-yyyy"
                value={fromDate}
                onChange={setFromDate}
                className="w-full sm:w-auto"
              />
              <GlassDateInput
                size="sm"
                ariaLabel="Filter to date"
                placeholder="To dd-mm-yyyy"
                value={toDate}
                onChange={setToDate}
                className="w-full sm:w-auto"
              />
            </div>

            <select
              aria-label="Filter audit flow type"
              value={flowFilter}
              onChange={(e) => {
                const next = e.target.value as AuditFlowFilter;
                setFlowFilter(next);
                if (
                  next === 'SC Statement' ||
                  next === 'Office Fund Statement' ||
                  next === 'Loan Fund Statement'
                ) {
                  setSourceFilter('All');
                }
              }}
              className="w-full sm:w-auto px-3 py-2.5 sm:px-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-sm sm:text-xs font-semibold rounded-lg border border-slate-200 bg-white"
            >
              <option value="SC Statement">Service Charge Statement</option>
              <option value="Office Fund Statement">Office Fund Statement</option>
              <option value="Loan Fund Statement">Loan Fund Statement</option>
              <option value="Daily Expense">Daily Expense (All Sources)</option>
              <option value="Product Expense">
                Product Expense (All Sources)
              </option>
              <option value="Service Charge">Service Charge Received Only</option>
              <option value="Direct Transfer">Direct Transfers</option>
              <option value="All">All Audit Flows (All Funds)</option>
            </select>

            {!isSingleFundStatementView && !isPureServiceChargeView && (
              <select
                aria-label="Filter by funding source"
                value={sourceFilter}
                onChange={(e) =>
                  setSourceFilter(e.target.value as FundingSourceFilter)
                }
                className="w-full sm:w-auto px-3 py-2.5 sm:px-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-sm sm:text-xs font-semibold rounded-lg border border-slate-200 bg-white"
              >
                <option value="All">All Funding Sources</option>
                <option value="Service Charge Pool">Service Charge Pool</option>
                <option value="Office Fund">Office Fund (অফিস ফান্ড)</option>
                <option value="Employee Pocket">
                  Employee Pocket (Due · টাকা পাবে)
                </option>
                <option value="Loan Fund">Loan Fund</option>
              </select>
            )}
          </div>

          <div className="flex items-center gap-2 w-full xl:w-auto">
            <div className="relative flex-1 sm:w-52">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Search audit ledger"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search person, fund, expense..."
                className="w-full pl-8 pr-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-sm sm:text-xs rounded-lg border border-slate-200 bg-white/80 focus:bg-white"
              />
            </div>
            {(hasCustomRange ||
              period !== 'All' ||
              flowFilter !== 'SC Statement' ||
              sourceFilter !== 'All' ||
              search.trim()) && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 px-3 py-2.5 sm:px-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-600 hover:text-slate-900 glass-btn-secondary rounded-lg cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 4 Interactive Headline KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => {
            setSourceFilter('All');
            setFlowFilter((prev) =>
              prev === 'Service Charge' ? 'SC Statement' : 'Service Charge',
            );
          }}
          className={`text-left glass-panel rounded-2xl p-3.5 sm:p-5 transition-all cursor-pointer ${
            flowFilter === 'Service Charge'
              ? 'ring-2 ring-emerald-500 bg-emerald-50/70'
              : 'hover:bg-white/75'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs font-bold text-emerald-700 leading-snug">
              Total Service Charge Receive
            </p>
            <ArrowDownLeft
              className="w-4 h-4 text-emerald-600 shrink-0"
              aria-hidden="true"
            />
          </div>
          <p
            data-testid="audit-sc-received"
            className="text-lg sm:text-2xl font-extrabold font-mono text-emerald-800 mt-1.5 sm:mt-2 tabular-nums"
          >
            {formatBdt(audit.totalServiceChargeReceived)}
          </p>
          <p className="text-xs sm:text-[11px] text-slate-500 mt-1 leading-snug">
            Tap for service charge inflows
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setSourceFilter('All');
            setFlowFilter((prev) =>
              prev === 'Daily Expense' ? 'SC Statement' : 'Daily Expense',
            );
          }}
          className={`text-left glass-panel rounded-2xl p-3.5 sm:p-5 transition-all cursor-pointer ${
            flowFilter === 'Daily Expense'
              ? 'ring-2 ring-blue-500 bg-blue-50/70'
              : 'hover:bg-white/75'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs font-bold text-blue-700 leading-snug">
              Total Daily Expense
            </p>
            <Receipt className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
          </div>
          <p
            data-testid="audit-total-daily"
            className="text-lg sm:text-2xl font-extrabold font-mono text-slate-900 mt-1.5 sm:mt-2 tabular-nums"
          >
            {formatBdt(audit.totalDailyExpensesAllSources)}
          </p>
          <p className="text-xs sm:text-[11px] text-blue-700 font-medium mt-1 tabular-nums leading-snug">
            SC Pool: {formatBdt(audit.providedToDailyExpense)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setSourceFilter('All');
            setFlowFilter((prev) =>
              prev === 'Product Expense' ? 'SC Statement' : 'Product Expense',
            );
          }}
          className={`text-left glass-panel rounded-2xl p-3.5 sm:p-5 transition-all cursor-pointer ${
            flowFilter === 'Product Expense'
              ? 'ring-2 ring-amber-500 bg-amber-50/70'
              : 'hover:bg-white/75'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs font-bold text-amber-700 leading-snug">
              Total Product Expense
            </p>
            <Package className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
          </div>
          <p
            data-testid="audit-total-product"
            className="text-lg sm:text-2xl font-extrabold font-mono text-slate-900 mt-1.5 sm:mt-2 tabular-nums"
          >
            {formatBdt(audit.totalProductExpensesAllSources)}
          </p>
          <p className="text-xs sm:text-[11px] text-amber-700 font-medium mt-1 tabular-nums leading-snug">
            SC Pool: {formatBdt(audit.providedToProductExpense)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setSourceFilter('All');
            setFlowFilter('SC Statement');
          }}
          className={`text-left glass-panel rounded-2xl p-3.5 sm:p-5 transition-all cursor-pointer ${
            flowFilter === 'SC Statement'
              ? 'ring-2 ring-slate-800 bg-white/85'
              : audit.closingServiceChargeBalance < 0
                ? 'border-rose-300/80 bg-rose-50/60'
                : 'hover:bg-white/75'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs font-bold text-slate-700 leading-snug">
              Remaining SC Balance
            </p>
            <Wallet
              className={`w-4 h-4 shrink-0 ${
                audit.closingServiceChargeBalance >= 0
                  ? 'text-emerald-600'
                  : 'text-rose-600'
              }`}
              aria-hidden="true"
            />
          </div>
          <p
            data-testid="audit-remaining-balance"
            className={`text-lg sm:text-2xl font-extrabold font-mono mt-1.5 sm:mt-2 tabular-nums ${
              audit.closingServiceChargeBalance >= 0
                ? 'text-slate-900'
                : 'text-rose-700'
            }`}
          >
            {formatBdt(audit.closingServiceChargeBalance)}
          </p>
          <p className="text-xs sm:text-[11px] text-slate-500 mt-1 leading-snug">
            {audit.closingServiceChargeBalance > 0
              ? 'Running SC balance'
              : 'Pool locked at ৳ 0'}
          </p>
        </button>
      </div>

      {/* Funding Source Breakdown Strip: Office Fund, Loan Fund, Employee Pocket Due, SC Pool Deducted */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setSourceFilter('All');
            setFlowFilter((prev) =>
              prev === 'Office Fund Statement'
                ? 'SC Statement'
                : 'Office Fund Statement',
            );
          }}
          className={`text-left glass-panel rounded-2xl px-4 py-3.5 transition-all cursor-pointer ${
            flowFilter === 'Office Fund Statement'
              ? 'ring-2 ring-sky-500 bg-sky-50/70'
              : 'hover:bg-white/75'
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-sky-800 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-sky-600" aria-hidden="true" />
              Office Fund Bal.
            </span>
            <span className="font-mono font-extrabold text-slate-900 tabular-nums">
              {formatBdt(liveBalances.officeFund.balance)}
            </span>
          </div>
          <p className="text-xs sm:text-[11px] text-slate-500 mt-1 tabular-nums">
            Paid: {formatBdt(audit.totalFromOfficeFund)} · Click for statement
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setSourceFilter('All');
            setFlowFilter((prev) =>
              prev === 'Loan Fund Statement'
                ? 'SC Statement'
                : 'Loan Fund Statement',
            );
          }}
          className={`text-left glass-panel rounded-2xl px-4 py-3.5 transition-all cursor-pointer ${
            flowFilter === 'Loan Fund Statement'
              ? 'ring-2 ring-purple-500 bg-purple-50/70'
              : 'hover:bg-white/75'
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-purple-800 flex items-center gap-1.5">
              <Landmark className="w-3.5 h-3.5 text-purple-600" aria-hidden="true" />
              Loan Fund Bal.
            </span>
            <span className="font-mono font-extrabold text-slate-900 tabular-nums">
              {formatBdt(liveBalances.loanFund.balance)}
            </span>
          </div>
          <p className="text-xs sm:text-[11px] text-slate-500 mt-1 tabular-nums">
            Paid: {formatBdt(audit.totalFromLoanFund)} · Click for statement
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setFlowFilter('All');
            setSourceFilter((prev) =>
              prev === 'Employee Pocket' ? 'All' : 'Employee Pocket',
            );
          }}
          className={`text-left glass-panel rounded-2xl px-4 py-3.5 transition-all cursor-pointer ${
            sourceFilter === 'Employee Pocket' && flowFilter === 'All'
              ? 'ring-2 ring-violet-500 bg-violet-50/75'
              : 'hover:bg-white/75'
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-violet-800 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-violet-600" aria-hidden="true" />
              Employee Pocket (Due)
            </span>
            <span
              data-testid="audit-employee-pocket-total"
              className="font-mono font-extrabold text-violet-900 tabular-nums"
            >
              {formatBdt(audit.totalFromEmployeePocket)}
            </span>
          </div>
          <p className="text-xs sm:text-[11px] text-violet-700/90 mt-1 break-words sm:truncate">
            {audit.employeePocketBreakdown.length > 0
              ? audit.employeePocketBreakdown
                  .slice(0, 2)
                  .map((p) => `${p.name}: ${formatBdt(p.total)}`)
                  .join(' · ')
              : 'Synced automatically to Business Loan'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setFlowFilter('SC Statement');
            setSourceFilter('All');
          }}
          className="text-left glass-panel rounded-2xl px-4 py-3.5 hover:bg-white/75 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-emerald-800 flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
              SC Pool Deducted
            </span>
            <span className="font-mono font-extrabold text-slate-900 tabular-nums">
              {formatBdt(audit.totalProvidedFromServiceCharge)}
            </span>
          </div>
          <p className="text-xs sm:text-[11px] text-slate-500 mt-1 leading-snug">
            Daily + Product expenses paid from Service Charge
          </p>
        </button>
      </div>

      {/* Statement / Filtered Report Table */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  {flowFilter === 'SC Statement'
                    ? 'Service Charge Running Statement'
                    : flowFilter === 'Office Fund Statement'
                      ? 'Office Fund Running Statement'
                      : flowFilter === 'Loan Fund Statement'
                        ? 'Loan Fund Running Statement'
                        : flowFilter === 'Daily Expense'
                          ? 'Daily Expense Report'
                          : flowFilter === 'Product Expense'
                            ? 'Product Expense Report'
                            : flowFilter === 'Service Charge'
                              ? 'Service Charge Received Report'
                              : 'All Audit Flows Ledger'}
                </h2>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs sm:text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200/80 tabular-nums whitespace-nowrap">
                  {filteredLedger.length}{' '}
                  {isSingleFundStatementView
                    ? filteredLedger.length === 1
                      ? 'transaction'
                      : 'transactions'
                    : filteredLedger.length === 1
                      ? 'entry'
                      : 'entries'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                {flowFilter === 'SC Statement'
                  ? 'Chronological statement showing every Service Charge collection (+), deposit (+), deduction (−), person name, and step-by-step remaining balance.'
                  : flowFilter === 'Office Fund Statement'
                    ? 'Chronological statement showing every Office Fund deposit (+), date added, expense deduction (−), and running balance.'
                    : flowFilter === 'Loan Fund Statement'
                      ? 'Chronological statement showing every Loan Fund deposit (+), date added, expense deduction (−), and running balance.'
                      : flowFilter === 'Daily Expense'
                        ? `Showing only Daily Expense entries${sourceFilter !== 'All' ? ` funded from ${sourceFilter}` : ' across all funding sources (SC Pool, Office Fund, Employee Pocket, Loan Fund)'} — no service charge inflows.`
                        : flowFilter === 'Product Expense'
                          ? `Showing only Product Expense entries${sourceFilter !== 'All' ? ` funded from ${sourceFilter}` : ' across all funding sources'} — no service charge inflows.`
                          : flowFilter === 'Service Charge'
                            ? 'Showing only Service Charge collections from completed customer connections.'
                            : `Showing all funding sources including Office Fund, Loan Fund & Employee Pocket (Due)${sourceFilter !== 'All' ? ` · Filtered: ${sourceFilter}` : ''}.`}
              </p>
            </div>

            {isStatementTableView &&
              (filteredLedger.length > 0 || activeOpeningBalance !== 0) && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50/90 border border-emerald-200/80 text-emerald-700 font-mono font-semibold tabular-nums whitespace-nowrap">
                    <span className="font-sans text-xs sm:text-[11px] font-medium">
                      Added:
                    </span>
                    +{formatBdt(filteredAmountSummary.totalInflow)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50/90 border border-rose-200/80 text-rose-700 font-mono font-semibold tabular-nums whitespace-nowrap">
                    <span className="font-sans text-xs sm:text-[11px] font-medium">
                      Deducted:
                    </span>
                    -
                    {formatBdt(
                      isScStatementView
                        ? filteredAmountSummary.totalScOutflow
                        : filteredAmountSummary.totalOutflow,
                    )}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono font-bold tabular-nums whitespace-nowrap ${
                      activeClosingBalance >= 0
                        ? 'bg-slate-100/90 border-slate-200/80 text-slate-900'
                        : 'bg-rose-50/90 border-rose-200/80 text-rose-700'
                    }`}
                  >
                    <span className="font-sans text-xs sm:text-[11px] font-semibold text-slate-600">
                      {sourceFilter !== 'All' && !isSingleFundStatementView
                        ? 'Total:'
                        : 'Closing:'}
                    </span>
                    {sourceFilter !== 'All' && !isSingleFundStatementView
                      ? formatBdt(filteredAmountSummary.totalOutflow)
                      : formatBdt(activeClosingBalance)}
                  </span>
                </div>
              )}
          </div>

          <div
            role="tablist"
            aria-label="Statement report view"
            className="flex flex-wrap items-center gap-1.5 p-1.5 sm:p-1 glass-segment rounded-xl text-xs w-full"
          >
            {(
              [
                { id: 'SC Statement', label: 'SC Statement' },
                { id: 'Office Fund Statement', label: 'Office Fund' },
                { id: 'Loan Fund Statement', label: 'Loan Fund' },
                { id: 'Daily Expense', label: 'Daily Expense' },
                { id: 'Product Expense', label: 'Product Expense' },
                { id: 'Service Charge', label: 'SC Received' },
                { id: 'All', label: 'All Funds' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={flowFilter === tab.id}
                onClick={() => {
                  setFlowFilter(tab.id);
                  if (
                    tab.id === 'SC Statement' ||
                    tab.id === 'Office Fund Statement' ||
                    tab.id === 'Loan Fund Statement' ||
                    tab.id === 'Service Charge'
                  ) {
                    setSourceFilter('All');
                  }
                }}
                className={`px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  flowFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="md:overflow-x-auto md:rounded-xl md:border md:border-slate-200/80 md:bg-white/60">
          <table className="w-full text-left border-collapse text-sm block md:table">
            <thead className="hidden md:table-header-group">
              <tr className="bg-slate-50/90 border-b border-slate-200 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="pl-3.5 pr-2 py-2.5 whitespace-nowrap">Date</th>
                <th className="px-2 py-2.5 whitespace-nowrap">
                  {isPureExpenseView ? 'Expense Type' : 'Type'}
                </th>
                <th className="px-2 py-2.5 whitespace-nowrap">Person</th>
                {!isPureServiceChargeView && !isSingleFundStatementView && (
                  <th className="px-2 py-2.5 whitespace-nowrap">Fund From</th>
                )}
                <th className="px-2 py-2.5">Particulars</th>
                {isStatementTableView ? (
                  <>
                    <th className="px-2 py-2.5 text-right text-emerald-700 whitespace-nowrap">
                      Added (+)
                    </th>
                    <th className="px-2 py-2.5 text-right text-rose-700 whitespace-nowrap">
                      Deducted (−)
                    </th>
                    <th className="px-2 py-2.5 text-right text-slate-900 whitespace-nowrap">
                      Balance
                    </th>
                    <th className="pl-2 pr-3.5 py-2.5 text-right whitespace-nowrap">
                      Action
                    </th>
                  </>
                ) : (
                  <th className="pl-2 pr-3.5 py-2.5 text-right whitespace-nowrap">
                    Amount
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="block md:table-row-group space-y-3 md:space-y-0 md:divide-y md:divide-slate-100">
              {/* Opening Balance Carry-Forward row for bounded periods */}
              {isStatementTableView &&
                activeOpeningBalance !== 0 &&
                sourceFilter === 'All' && (
                  <tr className="block md:table-row rounded-2xl md:rounded-none bg-blue-50/70 md:bg-blue-50/60 border border-blue-200/70 md:border-0 p-3.5 md:p-0 align-middle">
                    <td className="flex items-center justify-between md:table-cell md:pl-3.5 md:pr-2 md:py-2.5 text-xs font-semibold text-blue-800 whitespace-nowrap">
                      <span>Opening · Brought Forward</span>
                      <span className="md:hidden font-mono font-extrabold text-blue-900">
                        {formatBdt(activeOpeningBalance)}
                      </span>
                    </td>
                    <td className="hidden md:table-cell px-2 py-2.5 text-xs font-semibold text-blue-800 whitespace-nowrap">
                      Brought Forward
                    </td>
                    <td className="hidden md:table-cell px-2 py-2.5 text-xs text-blue-700 whitespace-nowrap">
                      —
                    </td>
                    {!isSingleFundStatementView && (
                      <td className="hidden md:table-cell px-2 py-2.5 text-xs font-semibold text-blue-700 whitespace-nowrap">
                        {activeFundName}
                      </td>
                    )}
                    <td className="block md:table-cell md:px-2 md:py-2.5 mt-1 md:mt-0 text-xs font-semibold text-blue-900">
                      Opening {activeFundName} Balance before selected period
                    </td>
                    <td className="hidden md:table-cell px-2 py-2.5 text-right font-mono text-xs text-slate-400 whitespace-nowrap">
                      —
                    </td>
                    <td className="hidden md:table-cell px-2 py-2.5 text-right font-mono text-xs text-slate-400 whitespace-nowrap">
                      —
                    </td>
                    <td className="hidden md:table-cell px-2 py-2.5 text-right font-mono text-xs font-extrabold text-blue-900 tabular-nums whitespace-nowrap">
                      {formatBdt(activeOpeningBalance)}
                    </td>
                    <td className="hidden md:table-cell pl-2 pr-3.5 py-2.5 text-right text-[11px] font-semibold text-blue-600 whitespace-nowrap">
                      Opening
                    </td>
                  </tr>
                )}

              {filteredLedger.length === 0 ? (
                <tr className="block md:table-row">
                  <td
                    colSpan={
                      isStatementTableView
                        ? isSingleFundStatementView
                          ? 8
                          : 9
                        : isPureServiceChargeView
                          ? 5
                          : 6
                    }
                    className="block md:table-cell px-4 py-10 text-center text-xs text-slate-500"
                  >
                    No entries match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredLedger.map((row) => {
                  const isTransfer = row.id.startsWith('out-tr-');
                  const rawTrId = isTransfer
                    ? row.id.replace('out-tr-', '')
                    : null;
                  const isFundDepositRow = row.id.startsWith('in-fund-');
                  const rawFundDepositId = isFundDepositRow
                    ? row.id.replace('in-fund-', '')
                    : null;
                  const showNumericRunningBalance =
                    isSingleFundStatementView ||
                    row.fundingSource === 'Service Charge Pool' ||
                    row.fundingSource === 'Office Fund' ||
                    row.fundingSource === 'Loan Fund';
                  const prevBal = row.previousBalance ?? 0;
                  const isEmployeePocket =
                    row.fundingSource === 'Employee Pocket';
                  const isOffice = isOfficeFundSource(row.fundingSource);
                  const fundLabel =
                    row.fundFromLabel ||
                    formatFundingSourceLabel(row.fundingSource, row.fundedByName);

                  return (
                    <tr
                      key={row.id}
                      data-testid={`statement-row-${row.id}`}
                      className="block md:table-row rounded-2xl md:rounded-none border border-slate-200/80 md:border-0 bg-white/85 md:bg-transparent p-3.5 md:p-0 shadow-xs md:shadow-none md:hover:bg-blue-50/35 transition-colors align-middle"
                    >
                      <td className="flex items-center justify-between gap-2 md:table-cell pb-2 mb-2 border-b border-slate-100 md:border-0 md:mb-0 md:pl-3.5 md:pr-2 md:py-3 text-xs font-medium text-slate-600 tabular-nums whitespace-nowrap align-middle">
                        <span>{formatDisplayDate(row.date)}</span>
                        <span
                          className={`md:hidden inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                            row.direction === 'inflow'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                              : row.sourceType === 'Product Expense'
                                ? 'bg-amber-50 text-amber-800 border-amber-200/70'
                                : 'bg-blue-50 text-blue-700 border-blue-200/70'
                          }`}
                        >
                          {row.sourceType}
                        </span>
                      </td>
                      <td className="hidden md:table-cell px-2 py-3 text-xs whitespace-nowrap align-middle">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                            row.direction === 'inflow'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                              : row.sourceType === 'Product Expense'
                                ? 'bg-amber-50 text-amber-800 border-amber-200/70'
                                : 'bg-blue-50 text-blue-700 border-blue-200/70'
                          }`}
                        >
                          {row.direction === 'inflow' ? (
                            <ArrowDownLeft
                              className="w-3 h-3 shrink-0"
                              aria-hidden="true"
                            />
                          ) : (
                            <ArrowUpRight
                              className="w-3 h-3 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          {row.sourceType}
                        </span>
                      </td>
                      <td className="flex items-center justify-between gap-2 md:table-cell py-1 md:px-2 md:py-3 text-xs align-middle">
                        <span className="text-xs font-semibold text-slate-500 md:hidden">
                          Person
                        </span>
                        <span className="font-semibold text-slate-800 leading-snug text-right md:text-left">
                          {row.personName || 'Office Staff'}
                        </span>
                      </td>
                      {!isPureServiceChargeView && !isSingleFundStatementView && (
                        <td className="flex items-center justify-between gap-2 md:table-cell py-1 md:px-2 md:py-3 text-xs align-middle">
                          <span className="text-xs font-semibold text-slate-500 md:hidden">
                            Fund From
                          </span>
                          <span
                            className={`font-semibold leading-snug text-right md:text-left ${
                              row.fundingSource === 'Service Charge Pool'
                                ? 'text-blue-700'
                                : isEmployeePocket
                                  ? 'text-violet-700'
                                  : isOffice
                                    ? 'text-sky-700'
                                    : row.fundingSource === 'Loan Fund'
                                      ? 'text-purple-700'
                                      : 'text-slate-700'
                            }`}
                          >
                            {fundLabel}
                          </span>
                        </td>
                      )}
                      <td className="block md:table-cell py-1.5 md:px-2 md:py-3 text-xs align-middle">
                        <p className="font-semibold text-slate-900 leading-snug">
                          {row.title}
                        </p>
                        <p className="text-xs md:text-[11px] text-slate-500 leading-snug mt-0.5">
                          {row.subtitle}
                        </p>
                      </td>

                      {isStatementTableView ? (
                        <>
                          <td className="flex items-center justify-between md:table-cell py-1 md:px-2 md:py-3 text-right font-mono text-xs font-bold tabular-nums whitespace-nowrap align-middle">
                            <span className="font-sans text-xs font-semibold text-slate-500 md:hidden">
                              {row.direction === 'inflow' ? 'Added (+)' : 'Deducted (−)'}
                            </span>
                            {row.direction === 'inflow' ? (
                              <span className="text-emerald-700">
                                +{formatBdt(row.amount)}
                              </span>
                            ) : (
                              <span className="text-rose-700 md:text-slate-300">
                                <span className="md:hidden">−{formatBdt(row.amount)}</span>
                                <span className="hidden md:inline">—</span>
                              </span>
                            )}
                          </td>
                          <td className="hidden md:table-cell px-2 py-3 text-right font-mono text-xs font-bold tabular-nums whitespace-nowrap align-middle">
                            {row.direction === 'outflow' ? (
                              <span className="text-rose-700">
                                -{formatBdt(row.amount)}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="flex items-center justify-between md:table-cell py-1 md:px-2 md:py-3 text-right font-mono tabular-nums whitespace-nowrap align-middle">
                            <span className="font-sans text-xs font-semibold text-slate-500 md:hidden">
                              Running Balance
                            </span>
                            {showNumericRunningBalance ? (
                              <div className="inline-flex flex-col items-end">
                                <p
                                  className={`text-xs font-extrabold whitespace-nowrap ${
                                    row.runningBalance >= 0
                                      ? 'text-slate-900'
                                      : 'text-rose-700'
                                  }`}
                                >
                                  {formatBdt(row.runningBalance)}
                                </p>
                                {(prevBal !== 0 ||
                                  row.direction === 'outflow') && (
                                  <p className="text-xs md:text-[10.5px] text-slate-500 md:text-slate-400 font-medium whitespace-nowrap mt-0.5">
                                    {formatBdt(prevBal)}{' '}
                                    {row.direction === 'inflow' ? '+' : '−'}{' '}
                                    {formatBdt(row.amount)}
                                  </p>
                                )}
                              </div>
                            ) : isEmployeePocket ? (
                              <span className="text-xs md:text-[11px] font-semibold text-violet-700 font-sans whitespace-nowrap">
                                Due · {row.fundedByName || row.personName}
                              </span>
                            ) : (
                              <span className="text-xs md:text-[11px] text-slate-500 font-sans whitespace-nowrap">
                                {row.fundingSource || 'Other Fund'}
                              </span>
                            )}
                          </td>
                          <td className="flex items-center justify-end md:table-cell pt-2 mt-1.5 border-t border-slate-100 md:border-0 md:mt-0 md:pl-2 md:pr-3.5 md:py-3 text-right whitespace-nowrap align-middle">
                            {rawTrId ? (
                              <button
                                type="button"
                                onClick={() =>
                                  deleteServiceChargeTransfer(rawTrId)
                                }
                                aria-label={`Remove transfer ${row.title}`}
                                className="p-2 md:p-1.5 min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0 inline-flex items-center justify-center text-slate-500 hover:text-rose-600 bg-slate-100 md:bg-transparent hover:bg-rose-50 rounded-lg cursor-pointer"
                              >
                                <Trash2
                                  className="w-4 h-4 md:w-3.5 md:h-3.5"
                                  aria-hidden="true"
                                />
                              </button>
                            ) : rawFundDepositId ? (
                              <button
                                type="button"
                                onClick={() =>
                                  deleteFundDeposit(rawFundDepositId)
                                }
                                aria-label={`Remove fund deposit ${row.title}`}
                                className="p-2 md:p-1.5 min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0 inline-flex items-center justify-center text-slate-500 hover:text-rose-600 bg-slate-100 md:bg-transparent hover:bg-rose-50 rounded-lg cursor-pointer"
                              >
                                <Trash2
                                  className="w-4 h-4 md:w-3.5 md:h-3.5"
                                  aria-hidden="true"
                                />
                              </button>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs md:text-[11px] font-medium text-slate-500 bg-slate-100/80 border border-slate-200/70 whitespace-nowrap">
                                Auto-synced
                              </span>
                            )}
                          </td>
                        </>
                      ) : (
                        <td
                          className={`flex items-center justify-between md:table-cell pt-2 mt-1.5 border-t border-slate-100 md:border-0 md:mt-0 md:pl-2 md:pr-3.5 md:py-3 text-right font-mono text-xs font-bold tabular-nums whitespace-nowrap align-middle ${
                            row.direction === 'inflow'
                              ? 'text-emerald-700'
                              : 'text-slate-900'
                          }`}
                        >
                          <span className="font-sans text-xs font-semibold text-slate-500 md:hidden">
                            Amount
                          </span>
                          <span>{formatBdt(row.amount)}</span>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>

            {/* Footer Totals / Closing Balance */}
            {isStatementTableView &&
              (filteredLedger.length > 0 || activeOpeningBalance !== 0) && (
                <tfoot className="block md:table-footer-group mt-3 md:mt-0">
                  <tr className="block md:table-row rounded-2xl md:rounded-none border border-slate-200 md:border-0 md:border-t-2 md:border-slate-200 bg-slate-100/90 md:bg-slate-50/95 p-3.5 md:p-0 text-xs font-bold text-slate-900">
                    <td
                      colSpan={isSingleFundStatementView ? 4 : 5}
                      className="block md:table-cell pb-2 md:pb-3 md:pl-3.5 md:pr-2 md:py-3 whitespace-nowrap"
                    >
                      {isSingleFundStatementView
                        ? `Closing ${activeFundName} Balance`
                        : sourceFilter === 'All'
                          ? 'Closing Service Charge Balance'
                          : `Total ${sourceFilter} (${filteredLedger.length} entries)`}
                    </td>
                    <td className="flex items-center justify-between md:table-cell py-1 md:px-2 md:py-3 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                      <span className="font-sans text-xs font-semibold text-slate-500 md:hidden">
                        Total Added
                      </span>
                      <span>+{formatBdt(filteredAmountSummary.totalInflow)}</span>
                    </td>
                    <td className="flex items-center justify-between md:table-cell py-1 md:px-2 md:py-3 text-right font-mono tabular-nums text-rose-700 whitespace-nowrap">
                      <span className="font-sans text-xs font-semibold text-slate-500 md:hidden">
                        Total Deducted
                      </span>
                      <span>
                        -
                        {formatBdt(
                          isScStatementView
                            ? filteredAmountSummary.totalScOutflow
                            : filteredAmountSummary.totalOutflow,
                        )}
                      </span>
                    </td>
                    <td
                      data-testid="statement-closing-balance"
                      className={`flex items-center justify-between md:table-cell pt-2 mt-1 border-t border-slate-200 md:border-0 md:mt-0 md:px-2 md:py-3 text-right font-mono text-sm font-extrabold tabular-nums whitespace-nowrap ${
                        sourceFilter !== 'All' && !isSingleFundStatementView
                          ? 'text-slate-900'
                          : activeClosingBalance >= 0
                            ? 'text-slate-900'
                            : 'text-rose-700'
                      }`}
                    >
                      <span className="font-sans text-xs font-semibold text-slate-600 md:hidden">
                        {sourceFilter !== 'All' && !isSingleFundStatementView
                          ? 'Total'
                          : 'Closing Balance'}
                      </span>
                      <span>
                        {sourceFilter !== 'All' && !isSingleFundStatementView
                          ? formatBdt(filteredAmountSummary.totalOutflow)
                          : formatBdt(activeClosingBalance)}
                      </span>
                    </td>
                    <td className="hidden md:table-cell pl-2 pr-3.5 py-3 text-right whitespace-nowrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-200/75 text-slate-700">
                        {sourceFilter !== 'All' && !isSingleFundStatementView
                          ? 'Total'
                          : 'Closing'}
                      </span>
                    </td>
                  </tr>
                </tfoot>
              )}

            {!isStatementTableView && filteredLedger.length > 0 && (
              <tfoot className="block md:table-footer-group mt-3 md:mt-0">
                <tr className="block md:table-row rounded-2xl md:rounded-none border border-slate-200 md:border-0 md:border-t-2 md:border-slate-200 bg-slate-100/90 md:bg-slate-50/95 p-3.5 md:p-0 text-xs font-bold text-slate-900">
                  <td
                    colSpan={isPureServiceChargeView ? 4 : 5}
                    className="flex items-center justify-between md:table-cell md:pl-3.5 md:pr-2 md:py-3 whitespace-nowrap"
                  >
                    <span>
                      {flowFilter === 'Daily Expense'
                        ? `Total Daily Expense (${filteredLedger.length} entries)`
                        : flowFilter === 'Product Expense'
                          ? `Total Product Expense (${filteredLedger.length} entries)`
                          : `Total Service Charge Received (${filteredLedger.length} entries)`}
                    </span>
                    <span
                      className={`md:hidden font-mono tabular-nums ${
                        isPureServiceChargeView
                          ? 'text-emerald-700'
                          : 'text-slate-900'
                      }`}
                    >
                      {isPureServiceChargeView
                        ? formatBdt(filteredAmountSummary.totalInflow)
                        : formatBdt(filteredAmountSummary.totalOutflow)}
                    </span>
                  </td>
                  <td
                    className={`hidden md:table-cell pl-2 pr-3.5 py-3 text-right font-mono tabular-nums whitespace-nowrap ${
                      isPureServiceChargeView
                        ? 'text-emerald-700'
                        : 'text-slate-900'
                    }`}
                  >
                    {isPureServiceChargeView
                      ? formatBdt(filteredAmountSummary.totalInflow)
                      : formatBdt(filteredAmountSummary.totalOutflow)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {/* Provide from Service Charge Modal */}
      {showTransferModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="transfer-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-start sm:items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
        >
          <div className="glass-modal rounded-2xl w-full max-w-md p-4 sm:p-6 my-auto max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2
                  id="transfer-modal-title"
                  className="text-base font-bold text-slate-900"
                >
                  Provide From Service Charge Pool
                </h2>
                <p className="text-xs text-slate-500">
                  Available pool balance:{' '}
                  <span className="font-mono font-bold text-slate-900">
                    {formatBdt(allTimeScBalance)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTransferModal(false)}
                aria-label="Close transfer modal"
                className="p-2 sm:p-1 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {trError && (
              <p className="mb-3 p-2.5 rounded-lg bg-rose-50 text-xs text-rose-700">
                {trError}
              </p>
            )}

            <form
              onSubmit={handleTransferSubmit}
              className="space-y-3.5 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="tr-dest"
                    className="block font-semibold text-slate-700 mb-1"
                  >
                    Destination
                  </label>
                  <select
                    id="tr-dest"
                    value={trDestination}
                    onChange={(e) => {
                      const val = e.target.value as
                        | 'Daily Expense'
                        | 'Product Stock';
                      setTrDestination(val);
                      setTrCategory(
                        val === 'Daily Expense'
                          ? (expenseCategories.daily[0] ?? '')
                          : (expenseCategories.product[0] ?? ''),
                      );
                    }}
                    className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="Daily Expense">Daily Expense</option>
                    <option value="Product Stock">Product Stock</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="tr-amount"
                    className="block font-semibold text-slate-700 mb-1"
                  >
                    Amount (৳) *
                  </label>
                  <input
                    id="tr-amount"
                    type="number"
                    min="1"
                    max={Math.max(1, allTimeScBalance)}
                    placeholder="e.g. 400"
                    value={trAmount}
                    onChange={(e) => setTrAmount(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm font-mono rounded-lg border border-slate-200 bg-white tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="tr-cat"
                    className="block font-semibold text-slate-700 mb-1"
                  >
                    Category
                  </label>
                  <select
                    id="tr-cat"
                    value={trCategory}
                    onChange={(e) => setTrCategory(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-lg border border-slate-200 bg-white"
                  >
                    {(trDestination === 'Daily Expense'
                      ? expenseCategories.daily
                      : expenseCategories.product
                    ).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="tr-date"
                    className="block font-semibold text-slate-700 mb-1"
                  >
                    Date
                  </label>
                  <GlassDateInput
                    id="tr-date"
                    value={trDate}
                    onChange={setTrDate}
                    className="w-full"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="tr-desc"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Description *
                </label>
                <input
                  id="tr-desc"
                  type="text"
                  placeholder="e.g. Provided cash from service charge for daily transport"
                  value={trDescription}
                  onChange={(e) => setTrDescription(e.target.value)}
                  className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-lg border border-slate-200 bg-white"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowTransferModal(false)}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-600 border border-slate-200 sm:border-0 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  Confirm Flow Transfer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
