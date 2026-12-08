import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Download,
  FileCheck2,
  FileSpreadsheet,
  Landmark,
  PlusCircle,
  RotateCcw,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import { TODAY_ISO } from '../../data/seedData';
import type { ExpensePeriod, FundAccountType } from '../../types/isp';
import {
  calculateExpenseAuditFlow,
  calculateLiveFundBalances,
  formatBdt,
} from '../../utils/calculations';
import { formatDisplayDate } from '../../utils/dateFormat';
import {
  exportToCsv,
  generateExpenseAuditPdf,
  type AuditPdfFilterType,
} from '../../utils/pdfGenerator';
import { GlassDateInput } from '../common/GlassDateInput';

type FundStatementTab =
  | 'Office Fund Statement'
  | 'Loan Fund Statement'
  | 'SC Statement'
  | 'All';

const FUND_ACCOUNTS: FundAccountType[] = [
  'Office Fund',
  'Loan Fund',
  'Service Charge Pool',
];

const PAYMENT_METHODS: Array<'Cash' | 'bKash' | 'Nagad' | 'Bank Transfer'> = [
  'Cash',
  'Bank Transfer',
  'bKash',
  'Nagad',
];

export const FundManagementPage: React.FC = () => {
  const {
    customers,
    distributions,
    expenses,
    loans,
    transfers,
    fundDeposits,
    employees,
    activeEmployee,
    addFundDeposit,
    deleteFundDeposit,
    setUserSection,
  } = useIspStore();

  // Add Fund Deposit form state
  const [fundType, setFundType] = useState<FundAccountType>('Office Fund');
  const [selectedLoanId, setSelectedLoanId] = useState<string>('');
  const [depositDate, setDepositDate] = useState<string>(TODAY_ISO);
  const [amount, setAmount] = useState<string>('');
  const [addedBy, setAddedBy] = useState<string>(
    activeEmployee?.fullName || employees[0]?.fullName || 'Abu Bakkar',
  );
  const [paymentMethod, setPaymentMethod] = useState<
    'Cash' | 'bKash' | 'Nagad' | 'Bank Transfer'
  >('Cash');
  const [reference, setReference] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const regularBusinessLoans = useMemo(
    () => loans.filter((l) => l.loanType !== 'Employee Pocket Due'),
    [loans],
  );

  const allocatedByLoanId = useMemo(() => {
    const map = new Map<string, number>();
    for (const dep of fundDeposits) {
      if (dep.fundType === 'Loan Fund' && dep.linkedLoanId && dep.amount > 0) {
        map.set(
          dep.linkedLoanId,
          Math.round(((map.get(dep.linkedLoanId) ?? 0) + dep.amount) * 100) /
            100,
        );
      }
    }
    return map;
  }, [fundDeposits]);

  const selectedSourceLoan = useMemo(
    () => regularBusinessLoans.find((l) => l.id === selectedLoanId) ?? null,
    [regularBusinessLoans, selectedLoanId],
  );

  // Statement & Log filter state
  const [statementTab, setStatementTab] = useState<FundStatementTab>(
    'Office Fund Statement',
  );
  const [period, setPeriod] = useState<ExpensePeriod>('All');
  const [referenceDate, setReferenceDate] = useState<string>(TODAY_ISO);
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [search, setSearch] = useState<string>('');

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

  const activeRows = useMemo(() => {
    const base =
      statementTab === 'Office Fund Statement'
        ? audit.officeFundStatement
        : statementTab === 'Loan Fund Statement'
          ? audit.loanFundStatement
          : statementTab === 'SC Statement'
            ? audit.serviceChargeStatement
            : audit.ledger.filter(
                (r) =>
                  r.fundingSource === 'Office Fund' ||
                  r.fundingSource === 'Loan Fund' ||
                  r.fundingSource === 'Service Charge Pool',
              );

    if (!search.trim()) return base;
    const q = search.toLowerCase();
    return base.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.subtitle.toLowerCase().includes(q) ||
        (r.personName || '').toLowerCase().includes(q) ||
        (r.fundingSource || '').toLowerCase().includes(q) ||
        r.sourceType.toLowerCase().includes(q),
    );
  }, [audit, statementTab, search]);

  const activeOpeningBalance =
    statementTab === 'Office Fund Statement'
      ? audit.openingOfficeFundBalance
      : statementTab === 'Loan Fund Statement'
        ? audit.openingLoanFundBalance
        : statementTab === 'SC Statement'
          ? audit.openingServiceChargeBalance
          : 0;

  const activeClosingBalance =
    statementTab === 'Office Fund Statement'
      ? audit.closingOfficeFundBalance
      : statementTab === 'Loan Fund Statement'
        ? audit.closingLoanFundBalance
        : statementTab === 'SC Statement'
          ? audit.closingServiceChargeBalance
          : liveBalances.totalAvailableLiquidity;

  const rowTotals = useMemo(() => {
    const totalAdded = activeRows
      .filter((r) => r.direction === 'inflow')
      .reduce((s, r) => s + r.amount, 0);
    const totalDeducted = activeRows
      .filter((r) => r.direction === 'outflow')
      .reduce((s, r) => s + r.amount, 0);
    return {
      totalAdded: Math.round(totalAdded * 100) / 100,
      totalDeducted: Math.round(totalDeducted * 100) / 100,
    };
  }, [activeRows]);

  const handleAddDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmt = Number(amount);
    if (!Number.isFinite(numericAmt) || numericAmt <= 0) {
      setFormError('Enter a valid deposit amount greater than ৳ 0.');
      return;
    }
    if (!description.trim()) {
      setFormError('Please enter deposit particulars or source description.');
      return;
    }

    setFormError(null);
    const linkedLoan = fundType === 'Loan Fund' ? selectedSourceLoan : null;
    addFundDeposit({
      date: depositDate || TODAY_ISO,
      fundType,
      amount: numericAmt,
      addedBy: addedBy.trim() || activeEmployee?.fullName || 'Office Treasury',
      paymentMethod,
      reference: reference.trim() || undefined,
      description: description.trim(),
      linkedLoanId: linkedLoan?.id,
      sourceLoanName: linkedLoan?.lenderName,
    });

    const nextBalance =
      fundType === 'Loan Fund'
        ? liveBalances.loanFund.balance + numericAmt
        : fundType === 'Office Fund'
          ? liveBalances.officeFund.balance + numericAmt
          : liveBalances.serviceCharge.balance + numericAmt;

    setAmount('');
    setReference('');
    setDescription('');
    setSelectedLoanId('');
    setFeedback(
      linkedLoan
        ? `Added ${formatBdt(numericAmt)} from Business Loan (${linkedLoan.lenderName}) to Loan Fund on ${formatDisplayDate(depositDate || TODAY_ISO)}. Loan Fund Remaining Balance: ${formatBdt(nextBalance)}.`
        : `Added ${formatBdt(numericAmt)} to ${fundType} on ${formatDisplayDate(depositDate || TODAY_ISO)}. Updated ${fundType} Remaining Balance: ${formatBdt(nextBalance)}.`,
    );

    if (fundType === 'Office Fund') setStatementTab('Office Fund Statement');
    else if (fundType === 'Loan Fund') setStatementTab('Loan Fund Statement');
    else setStatementTab('SC Statement');
  };

  const handleExportCsv = () => {
    const rows: (string | number)[][] = [];
    if (statementTab !== 'All' && activeOpeningBalance !== 0) {
      rows.push([
        'Opening',
        'Opening Balance',
        '—',
        statementTab.replace(' Statement', ''),
        'Opening Balance (Brought Forward)',
        '',
        '',
        '',
        activeOpeningBalance,
      ]);
    }
    for (const r of activeRows) {
      rows.push([
        formatDisplayDate(r.date),
        r.sourceType,
        r.personName || 'Office Staff',
        r.fundingSource || 'Office Fund',
        r.title,
        r.subtitle,
        r.direction === 'inflow' ? r.amount : '',
        r.direction === 'outflow' ? r.amount : '',
        r.runningBalance,
      ]);
    }
    rows.push([
      'Closing',
      'Closing Balance',
      '',
      statementTab === 'All' ? 'All Funds' : statementTab.replace(' Statement', ''),
      'Closing Balance',
      '',
      rowTotals.totalAdded,
      rowTotals.totalDeducted,
      activeClosingBalance,
    ]);

    exportToCsv(
      `SpeedNet-${statementTab.replace(/\s+/g, '-')}-${period}-${referenceDate}.csv`,
      [
        'Date',
        'Type',
        'Person',
        'Fund Account',
        'Particulars',
        'Details',
        'Added (+ BDT)',
        'Deducted (- BDT)',
        'Running Balance (BDT)',
      ],
      rows,
    );
  };

  const handleDownloadPdf = () => {
    const pdfFilter: AuditPdfFilterType =
      statementTab === 'All' ? 'All' : statementTab;
    generateExpenseAuditPdf(audit, activeRows, period, pdfFilter, {
      referenceDate,
      fromDate,
      toDate,
    });
  };

  const hasCustomRange = Boolean(fromDate || toDate);

  const fundCards: Array<{
    key: FundAccountType;
    tab: FundStatementTab;
    title: string;
    subtitleBn: string;
    balance: number;
    totalAdded: number;
    totalDeducted: number;
    icon: React.FC<{ className?: string }>;
    accentText: string;
    iconBg: string;
    activeRing: string;
    testId: string;
  }> = [
    {
      key: 'Service Charge Pool',
      tab: 'SC Statement',
      title: 'Service Charge Pool',
      subtitleBn: 'সার্ভিস চার্জ ফান্ড',
      balance: liveBalances.serviceCharge.balance,
      totalAdded: liveBalances.serviceCharge.totalAdded,
      totalDeducted: liveBalances.serviceCharge.totalDeducted,
      icon: Wallet,
      accentText: 'text-emerald-700',
      iconBg: 'bg-emerald-500/12 border-emerald-200/70 text-emerald-700',
      activeRing: 'ring-2 ring-emerald-500/70 bg-emerald-50/45',
      testId: 'fund-kpi-sc-balance',
    },
    {
      key: 'Office Fund',
      tab: 'Office Fund Statement',
      title: 'Office Fund',
      subtitleBn: 'অফিস ফান্ড',
      balance: liveBalances.officeFund.balance,
      totalAdded: liveBalances.officeFund.totalAdded,
      totalDeducted: liveBalances.officeFund.totalDeducted,
      icon: Building2,
      accentText: 'text-sky-700',
      iconBg: 'bg-sky-500/12 border-sky-200/70 text-sky-700',
      activeRing: 'ring-2 ring-sky-500/70 bg-sky-50/45',
      testId: 'fund-kpi-office-balance',
    },
    {
      key: 'Loan Fund',
      tab: 'Loan Fund Statement',
      title: 'Loan Fund Remaining Balance',
      subtitleBn: 'বিজনেস লোন ফান্ড',
      balance: liveBalances.loanFund.balance,
      totalAdded: liveBalances.loanFund.totalAdded,
      totalDeducted: liveBalances.loanFund.totalDeducted,
      icon: Landmark,
      accentText: 'text-violet-700',
      iconBg: 'bg-violet-500/12 border-violet-200/70 text-violet-700',
      activeRing: 'ring-2 ring-violet-500/70 bg-violet-50/45',
      testId: 'fund-kpi-loan-balance',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 sm:gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-700 tracking-wide">
            Banking · Treasury Vault &amp; Fund Ledger
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
            Fund Management
          </h1>
          <p className="font-bengali text-xs text-slate-500 mt-1">
            সার্ভিস চার্জ, অফিস ফান্ড ও বিজনেস লোন থেকে লোন ফান্ডে ব্যালেন্স যোগ
            করুন — খরচ অনুমোদিত হলে স্বয়ংক্রিয়ভাবে কর্তন হয়ে অবশিষ্ট ব্যালেন্স
            (Remaining Balance) দেখাবে
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => setUserSection('business-loan')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-violet-700 glass-btn-secondary rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Landmark className="w-3.5 h-3.5" aria-hidden="true" />
            Business Loan
          </button>
          <button
            type="button"
            onClick={() => setUserSection('audit-report')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-blue-700 glass-btn-secondary rounded-xl cursor-pointer whitespace-nowrap"
          >
            <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
            Audit Report
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-700 glass-btn-secondary rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Statement PDF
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

      {/* 3 Live Treasury Fund Balance Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {fundCards.map((card) => {
          const Icon = card.icon;
          const isAvailable = card.balance > 0;
          const isSelected = statementTab === card.tab;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => {
                setStatementTab(card.tab);
                setFundType(card.key);
              }}
              className={`text-left glass-panel rounded-2xl p-5 transition-all cursor-pointer ${
                isSelected ? card.activeRing : 'hover:bg-white/75'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className={`text-xs font-bold ${card.accentText}`}>
                    {card.title}{' '}
                    <span className="font-bengali font-medium text-slate-500">
                      · {card.subtitleBn}
                    </span>
                  </p>
                  <p
                    data-testid={card.testId}
                    className={`text-2xl font-extrabold font-mono mt-2 tabular-nums ${
                      isAvailable ? 'text-slate-900' : 'text-rose-700'
                    }`}
                  >
                    {formatBdt(card.balance)}
                  </p>
                </div>
                <span
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${card.iconBg}`}
                >
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </span>
              </div>

              <div className="mt-3 pt-3 border-t border-slate-200/70 flex items-center justify-between gap-2 text-xs tabular-nums">
                <span className="text-emerald-700 font-semibold font-mono">
                  +{formatBdt(card.totalAdded)} added
                </span>
                <span className="text-rose-700 font-semibold font-mono">
                  −{formatBdt(card.totalDeducted)} used
                </span>
              </div>

              <p
                className={`text-xs font-semibold mt-2 ${
                  isAvailable ? 'text-slate-600' : 'text-rose-600'
                }`}
              >
                {isAvailable
                  ? 'Active in Expense Approval dropdown'
                  : '৳ 0 balance · Hidden from Expense Approval dropdown'}
              </p>
            </button>
          );
        })}
      </div>

      {/* Confirmation Feedback */}
      {feedback && (
        <div
          role="status"
          aria-live="polite"
          data-testid="fund-deposit-feedback"
          className="rounded-xl glass-panel border-emerald-300/80 bg-emerald-50/75 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-950"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2
              className="w-4 h-4 text-emerald-600 shrink-0"
              aria-hidden="true"
            />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="min-h-[38px] px-2 text-emerald-700 hover:text-emerald-950 font-semibold cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Add Fund Deposit Form */}
      <section className="glass-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <PlusCircle className="w-4 h-4 text-blue-600" aria-hidden="true" />
              Add Fund Deposit (ফান্ডে টাকা জমা দিন)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Deposits added here immediately increase available balance and
              unlock that fund inside Expense Approval.
            </p>
          </div>
          <p className="text-xs font-mono font-bold text-slate-700 tabular-nums">
            Total Treasury Liquidity:{' '}
            <span className="text-blue-700">
              {formatBdt(liveBalances.totalAvailableLiquidity)}
            </span>
          </p>
        </div>

        {formError && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700"
          >
            {formError}
          </div>
        )}

        <form onSubmit={handleAddDeposit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label
                htmlFor="fund-select-type"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Target Fund Account *
              </label>
              <select
                id="fund-select-type"
                value={fundType}
                onChange={(e) => {
                  const nextType = e.target.value as FundAccountType;
                  setFundType(nextType);
                  if (nextType !== 'Loan Fund') setSelectedLoanId('');
                }}
                className="w-full px-3 py-2.5 sm:py-2 min-h-[42px] text-sm font-semibold rounded-xl border border-slate-200 bg-white cursor-pointer"
              >
                {FUND_ACCOUNTS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="fund-deposit-amount"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Deposit Amount (৳ BDT) *
              </label>
              <input
                id="fund-deposit-amount"
                type="number"
                min="1"
                step="1"
                placeholder="e.g. 15000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2.5 sm:py-2 min-h-[42px] text-sm font-mono font-bold rounded-xl border border-slate-200 bg-white tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="fund-deposit-date"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Deposit Date *
              </label>
              <GlassDateInput
                id="fund-deposit-date"
                value={depositDate}
                onChange={setDepositDate}
                className="w-full"
              />
            </div>

            <div>
              <label
                htmlFor="fund-deposit-method"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Payment Method
              </label>
              <select
                id="fund-deposit-method"
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(
                    e.target.value as
                      | 'Cash'
                      | 'bKash'
                      | 'Nagad'
                      | 'Bank Transfer',
                  )
                }
                className="w-full px-3 py-2.5 sm:py-2 min-h-[42px] text-sm rounded-xl border border-slate-200 bg-white cursor-pointer"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {fundType === 'Loan Fund' && (
            <div className="rounded-xl border border-violet-200/80 bg-violet-50/55 p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
              <div className="lg:col-span-7">
                <label
                  htmlFor="fund-source-business-loan"
                  className="block text-xs font-bold text-violet-900 mb-1"
                >
                  Source Business Loan (বিজনেস লোন থেকে যোগ করুন)
                </label>
                <select
                  id="fund-source-business-loan"
                  value={selectedLoanId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedLoanId(nextId);
                    const matched = regularBusinessLoans.find(
                      (l) => l.id === nextId,
                    );
                    if (matched) {
                      if (
                        !description.trim() ||
                        description.startsWith('From Business Loan:')
                      ) {
                        setDescription(
                          `From Business Loan: ${matched.lenderName} — ${matched.purpose}`,
                        );
                      }
                      const allocated = allocatedByLoanId.get(matched.id) ?? 0;
                      const unallocated = Math.max(
                        0,
                        Math.round(
                          (matched.principalAmount - allocated) * 100,
                        ) / 100,
                      );
                      if (!amount && unallocated > 0) {
                        setAmount(String(unallocated));
                      }
                    }
                  }}
                  className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm sm:text-xs font-semibold rounded-xl border border-violet-200 bg-white cursor-pointer"
                >
                  <option value="">
                    Direct / Manual Loan Fund Deposit (No specific loan linked)
                  </option>
                  {regularBusinessLoans.map((loan) => {
                    const allocated = allocatedByLoanId.get(loan.id) ?? 0;
                    const unallocated = Math.max(
                      0,
                      Math.round((loan.principalAmount - allocated) * 100) /
                        100,
                    );
                    return (
                      <option key={loan.id} value={loan.id}>
                        {loan.lenderName} · Principal{' '}
                        {formatBdt(loan.principalAmount)} (Unallocated:{' '}
                        {formatBdt(unallocated)})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="lg:col-span-5 flex flex-wrap items-center justify-between lg:justify-end gap-4 text-xs tabular-nums">
                <div>
                  <p className="text-xs sm:text-[11px] text-slate-500">
                    Current Loan Fund Remaining
                  </p>
                  <p className="font-mono font-bold text-slate-800">
                    {formatBdt(liveBalances.loanFund.balance)}
                  </p>
                </div>
                <div>
                  <p className="text-xs sm:text-[11px] font-semibold text-violet-700">
                    After Deposit Remaining
                  </p>
                  <p className="font-mono font-extrabold text-violet-900">
                    {formatBdt(
                      liveBalances.loanFund.balance +
                        Math.max(0, Number(amount) || 0),
                    )}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <div>
              <label
                htmlFor="fund-deposit-person"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Added By (Person Name)
              </label>
              <select
                id="fund-deposit-person"
                value={addedBy}
                onChange={(e) => setAddedBy(e.target.value)}
                className="w-full px-3 py-2.5 sm:py-2 min-h-[42px] text-sm rounded-xl border border-slate-200 bg-white cursor-pointer"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.fullName}>
                    {emp.fullName} ({emp.designation})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="fund-deposit-ref"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Reference / Slip No (optional)
              </label>
              <input
                id="fund-deposit-ref"
                type="text"
                placeholder="e.g. OFF-DEP-02"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="w-full px-3 py-2.5 sm:py-2 min-h-[42px] text-sm font-mono rounded-xl border border-slate-200 bg-white"
              />
            </div>

            <div className="sm:col-span-2 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
              <div className="flex-1">
                <label
                  htmlFor="fund-deposit-desc"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Description / Source Details *
                </label>
                <input
                  id="fund-deposit-desc"
                  type="text"
                  placeholder="e.g. Monthly billing cash allocation to Office Fund"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2.5 sm:py-2 min-h-[42px] text-sm rounded-xl border border-slate-200 bg-white"
                />
              </div>
              <button
                type="submit"
                data-testid="fund-add-deposit-btn"
                className="px-5 py-3 sm:py-2.5 min-h-[44px] text-xs font-bold text-white glass-btn-primary rounded-xl cursor-pointer whitespace-nowrap shrink-0"
              >
                Add to {fundType}
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Complete Chronological Fund Statement & Log */}
      <section className="glass-panel rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {statementTab === 'All'
                ? `All Funds Chronological Log (${activeRows.length} entries)`
                : `${statementTab} (${activeRows.length} transactions)`}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Complete date-wise log of every fund addition (+) and expense
              deduction (−) with step-by-step running balance.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Fund statement account"
            className="flex flex-wrap items-center gap-1 p-1 glass-segment rounded-xl text-xs w-full sm:w-auto"
          >
            {(
              [
                { id: 'Office Fund Statement', label: 'Office Fund' },
                { id: 'Loan Fund Statement', label: 'Loan Fund' },
                { id: 'SC Statement', label: 'Service Charge' },
                { id: 'All', label: 'All Funds' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={statementTab === tab.id}
                onClick={() => setStatementTab(tab.id)}
                className={`flex-1 sm:flex-none px-3 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap text-center ${
                  statementTab === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Period & Date Range Filter Row */}
        <div className="pt-3 border-t border-slate-200/70 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Statement period"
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
                  className={`flex-1 sm:flex-none px-3 py-2 sm:px-2.5 sm:py-1 min-h-[40px] sm:min-h-0 font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap text-center ${
                    !hasCustomRange && period === p
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {p === 'All' ? 'All Time' : p}
                </button>
              ))}
            </div>

            <div className="w-full sm:w-auto">
              <GlassDateInput
                size="sm"
                ariaLabel="Statement reference date"
                value={referenceDate}
                onChange={(val) => {
                  setFromDate('');
                  setToDate('');
                  setReferenceDate(val);
                }}
                className="w-full sm:w-auto"
              />
            </div>

            <div className="flex items-center gap-1.5 w-full sm:w-auto">
              <div className="flex-1 sm:flex-none">
                <GlassDateInput
                  size="sm"
                  ariaLabel="From date"
                  placeholder="From dd-mm-yyyy"
                  value={fromDate}
                  onChange={setFromDate}
                  className="w-full sm:w-auto"
                />
              </div>
              <span className="text-slate-400 shrink-0">to</span>
              <div className="flex-1 sm:flex-none">
                <GlassDateInput
                  size="sm"
                  ariaLabel="To date"
                  placeholder="To dd-mm-yyyy"
                  value={toDate}
                  onChange={setToDate}
                  className="w-full sm:w-auto"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full lg:w-auto">
            <div className="relative flex-1 lg:w-52">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Search fund statement"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search particulars, person..."
                className="w-full pl-8 pr-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-sm sm:text-xs rounded-lg border border-slate-200 bg-white/80 focus:bg-white"
              />
            </div>
            {(hasCustomRange || period !== 'All' || search.trim()) && (
              <button
                type="button"
                onClick={() => {
                  setPeriod('All');
                  setReferenceDate(TODAY_ISO);
                  setFromDate('');
                  setToDate('');
                  setSearch('');
                }}
                className="inline-flex items-center gap-1 px-3 py-2.5 sm:px-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-600 hover:text-slate-900 glass-btn-secondary rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Statement Table */}
        <div className="md:overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm block md:table">
            <thead className="hidden md:table-header-group">
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 pr-3">Date</th>
                <th className="py-2.5 pr-3">Type</th>
                {statementTab === 'All' && (
                  <th className="py-2.5 pr-3">Fund Account</th>
                )}
                <th className="py-2.5 pr-3">Person</th>
                <th className="py-2.5 pr-3">Particulars</th>
                <th className="py-2.5 pr-3 text-right text-emerald-700">
                  Added (+)
                </th>
                <th className="py-2.5 pr-3 text-right text-rose-700">
                  Deducted (−)
                </th>
                <th className="py-2.5 pr-3 text-right text-slate-900">
                  Running Balance
                </th>
                <th className="py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="block md:table-row-group space-y-3 md:space-y-0 md:divide-y md:divide-slate-100">
              {statementTab !== 'All' && activeOpeningBalance !== 0 && (
                <tr className="block md:table-row rounded-2xl md:rounded-none border border-blue-200/80 md:border-0 bg-blue-50/70 md:bg-blue-50/60 p-3.5 md:p-0">
                  <td className="flex items-center justify-between gap-2 md:table-cell pb-1.5 md:py-2.5 md:pr-3 text-xs font-semibold text-blue-800 whitespace-nowrap">
                    <span className="text-[11px] text-blue-600 md:hidden">
                      Opening Balance
                    </span>
                    <span>Opening</span>
                  </td>
                  <td className="flex items-center justify-between gap-2 md:table-cell py-0.5 md:py-2.5 md:pr-3 text-xs font-semibold text-blue-800 whitespace-nowrap">
                    <span className="text-[11px] text-blue-600 md:hidden">
                      Type
                    </span>
                    <span>Brought Forward</span>
                  </td>
                  <td className="hidden md:table-cell py-2.5 pr-3 text-xs text-blue-700">
                    —
                  </td>
                  <td className="block md:table-cell py-1 md:py-2.5 md:pr-3 text-xs font-semibold text-blue-900">
                    Opening {statementTab.replace(' Statement', '')} Balance
                    before selected period
                  </td>
                  <td className="hidden md:table-cell py-2.5 pr-3 text-right font-mono text-xs text-slate-400">
                    —
                  </td>
                  <td className="hidden md:table-cell py-2.5 pr-3 text-right font-mono text-xs text-slate-400">
                    —
                  </td>
                  <td className="flex items-center justify-between gap-2 md:table-cell pt-2 mt-2 border-t border-blue-200/70 md:border-0 md:pt-2.5 md:mt-0 md:pb-2.5 md:pr-3 md:text-right font-mono text-xs font-extrabold text-blue-900 tabular-nums whitespace-nowrap">
                    <span className="font-sans text-[11px] font-semibold text-blue-700 md:hidden">
                      Opening Balance
                    </span>
                    <span>{formatBdt(activeOpeningBalance)}</span>
                  </td>
                  <td className="hidden md:table-cell py-2.5 text-right text-[11px] text-blue-600">
                    Opening
                  </td>
                </tr>
              )}

              {activeRows.length === 0 ? (
                <tr className="block md:table-row">
                  <td
                    colSpan={statementTab === 'All' ? 9 : 8}
                    className="block md:table-cell py-10 text-center text-xs text-slate-500"
                  >
                    No fund transactions recorded for the selected filters.
                  </td>
                </tr>
              ) : (
                activeRows.map((row) => {
                  const isManualDeposit = row.id.startsWith('in-fund-');
                  const rawDepositId = isManualDeposit
                    ? row.id.replace('in-fund-', '')
                    : null;
                  const prevBal = row.previousBalance ?? 0;

                  return (
                    <tr
                      key={row.id}
                      className="block md:table-row rounded-2xl md:rounded-none border border-slate-200/80 md:border-0 bg-white/85 md:bg-transparent p-3.5 md:p-0 shadow-xs md:shadow-none hover:bg-slate-50/70"
                    >
                      <td className="flex items-center justify-between gap-2 md:table-cell pb-1 md:py-3 md:pr-3 text-xs font-medium text-slate-600 tabular-nums whitespace-nowrap">
                        <span className="text-[11px] font-semibold text-slate-500 md:hidden">
                          Date
                        </span>
                        <span>{formatDisplayDate(row.date)}</span>
                      </td>
                      <td className="flex items-center justify-between gap-2 md:table-cell py-0.5 md:py-3 md:pr-3 text-xs whitespace-nowrap">
                        <span className="text-[11px] font-semibold text-slate-500 md:hidden">
                          Type
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            row.direction === 'inflow'
                              ? 'text-emerald-700'
                              : row.sourceType === 'Product Expense'
                                ? 'text-amber-700'
                                : 'text-blue-700'
                          }`}
                        >
                          {row.direction === 'inflow' ? (
                            <ArrowDownLeft
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                          ) : (
                            <ArrowUpRight
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                          )}
                          {row.sourceType}
                        </span>
                      </td>
                      {statementTab === 'All' && (
                        <td className="flex items-center justify-between gap-2 md:table-cell py-0.5 md:py-3 md:pr-3 text-xs font-semibold text-slate-700 whitespace-nowrap">
                          <span className="text-[11px] font-semibold text-slate-500 md:hidden">
                            Fund Account
                          </span>
                          <span>{row.fundingSource}</span>
                        </td>
                      )}
                      <td className="flex items-center justify-between gap-2 md:table-cell py-0.5 md:py-3 md:pr-3 text-xs font-semibold text-slate-800 whitespace-nowrap">
                        <span className="text-[11px] font-semibold text-slate-500 md:hidden">
                          Person
                        </span>
                        <span>{row.personName || 'Office Treasury'}</span>
                      </td>
                      <td className="block md:table-cell py-1.5 my-1 border-y border-slate-100 md:border-0 md:my-0 md:py-3 md:pr-3 text-xs">
                        <p className="font-semibold text-slate-900">
                          {row.title}
                        </p>
                        <p className="text-slate-500">{row.subtitle}</p>
                      </td>
                      <td className="flex items-center justify-between gap-2 md:table-cell py-0.5 md:py-3 md:pr-3 md:text-right font-mono text-xs font-bold tabular-nums whitespace-nowrap">
                        <span className="font-sans text-[11px] font-semibold text-slate-500 md:hidden">
                          Added (+)
                        </span>
                        {row.direction === 'inflow' ? (
                          <span className="text-emerald-700">
                            +{formatBdt(row.amount)}
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="flex items-center justify-between gap-2 md:table-cell py-0.5 md:py-3 md:pr-3 md:text-right font-mono text-xs font-bold tabular-nums whitespace-nowrap">
                        <span className="font-sans text-[11px] font-semibold text-slate-500 md:hidden">
                          Deducted (−)
                        </span>
                        {row.direction === 'outflow' ? (
                          <span className="text-rose-700">
                            −{formatBdt(row.amount)}
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="flex items-center justify-between gap-2 md:table-cell pt-1.5 mt-1 border-t border-slate-100 md:border-0 md:mt-0 md:py-3 md:pr-3 md:text-right font-mono tabular-nums whitespace-nowrap">
                        <span className="font-sans text-[11px] font-semibold text-slate-500 md:hidden">
                          Running Balance
                        </span>
                        <div className="text-right">
                          <p
                            className={`text-xs font-extrabold ${
                              row.runningBalance >= 0
                                ? 'text-slate-900'
                                : 'text-rose-700'
                            }`}
                          >
                            {formatBdt(row.runningBalance)}
                          </p>
                          {(prevBal !== 0 || row.direction === 'outflow') && (
                            <p className="text-[10px] text-slate-400 font-medium">
                              {formatBdt(prevBal)}{' '}
                              {row.direction === 'inflow' ? '+' : '−'}{' '}
                              {formatBdt(row.amount)}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="flex items-center justify-between gap-2 md:table-cell pt-1.5 md:py-3 md:text-right whitespace-nowrap">
                        <span className="text-[11px] font-semibold text-slate-500 md:hidden">
                          Action
                        </span>
                        {rawDepositId ? (
                          <button
                            type="button"
                            onClick={() => deleteFundDeposit(rawDepositId)}
                            aria-label={`Delete deposit ${row.title}`}
                            className="p-2 sm:p-1.5 min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          >
                            <Trash2
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            Auto-logged
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            {(activeRows.length > 0 || activeOpeningBalance !== 0) && (
              <tfoot className="block md:table-footer-group mt-3 md:mt-0">
                <tr className="block md:table-row rounded-2xl md:rounded-none border border-slate-200 md:border-0 md:border-t-2 md:border-slate-200 bg-slate-50/90 md:bg-slate-50/85 p-3.5 md:p-0 text-xs font-bold text-slate-900">
                  <td
                    colSpan={statementTab === 'All' ? 5 : 4}
                    className="block md:table-cell pb-2 md:py-3 md:pr-3"
                  >
                    {statementTab === 'All'
                      ? 'Total In / Out & Combined Available Liquidity'
                      : `Closing ${statementTab.replace(' Statement', '')} Balance`}
                  </td>
                  <td className="flex items-center justify-between gap-2 md:table-cell py-1 md:py-3 md:pr-3 md:text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                    <span className="font-sans text-[11px] font-semibold text-slate-500 md:hidden">
                      Total Added (+)
                    </span>
                    <span>+{formatBdt(rowTotals.totalAdded)}</span>
                  </td>
                  <td className="flex items-center justify-between gap-2 md:table-cell py-1 md:py-3 md:pr-3 md:text-right font-mono tabular-nums text-rose-700 whitespace-nowrap">
                    <span className="font-sans text-[11px] font-semibold text-slate-500 md:hidden">
                      Total Deducted (−)
                    </span>
                    <span>−{formatBdt(rowTotals.totalDeducted)}</span>
                  </td>
                  <td
                    data-testid="fund-statement-closing-balance"
                    className={`flex items-center justify-between gap-2 md:table-cell pt-2 mt-1 border-t border-slate-200 md:border-0 md:mt-0 md:py-3 md:pr-3 md:text-right font-mono text-sm font-extrabold tabular-nums whitespace-nowrap ${
                      activeClosingBalance >= 0
                        ? 'text-slate-900'
                        : 'text-rose-700'
                    }`}
                  >
                    <span className="font-sans text-[11px] font-semibold text-slate-600 md:hidden">
                      Closing Balance
                    </span>
                    <span>{formatBdt(activeClosingBalance)}</span>
                  </td>
                  <td className="hidden md:table-cell py-3 text-right text-[11px] text-slate-500">
                    Closing
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>
    </div>
  );
};
