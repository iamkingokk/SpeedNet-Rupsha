import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Landmark,
  Lock,
  Package,
  Receipt,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import type {
  ExpenseEntry,
  ExpenseStatus,
  ExpenseType,
  FundingSource,
} from '../../types/isp';
import {
  calculateLiveFundBalances,
  formatBdt,
  formatFundingSourceLabel,
} from '../../utils/calculations';
import { formatDisplayDate } from '../../utils/dateFormat';

export const ExpenseApprovalPage: React.FC = () => {
  const {
    customers,
    distributions,
    expenses,
    transfers,
    fundDeposits,
    employees,
    distributePendingExpense,
    rejectPendingExpense,
    reopenExpenseToPending,
    deleteExpense,
    setActiveModule,
    setUserSection,
  } = useIspStore();

  const [statusTab, setStatusTab] = useState<'All' | ExpenseStatus>('Pending');
  const [typeFilter, setTypeFilter] = useState<'All' | ExpenseType>('All');
  const [search, setSearch] = useState<string>('');

  const [rowFundingChoices, setRowFundingChoices] = useState<
    Record<string, FundingSource>
  >({});
  const [rowPayerEmployeeChoices, setRowPayerEmployeeChoices] = useState<
    Record<string, string>
  >({});
  const [rowMethodChoices, setRowMethodChoices] = useState<
    Record<string, ExpenseEntry['paymentMethod']>
  >({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const activeEmployees = useMemo(
    () => employees.filter((e) => e.status === 'Active'),
    [employees],
  );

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

  const counts = useMemo(() => {
    const pending = expenses.filter((e) => e.status === 'Pending');
    const distributed = expenses.filter(
      (e) => (e.status ?? 'Distributed') === 'Distributed',
    );
    const rejected = expenses.filter((e) => e.status === 'Rejected');

    const distributedDaily = distributed.filter((e) => e.type === 'Daily');
    const distributedProduct = distributed.filter((e) => e.type === 'Product');
    const pendingDailyTotal = pending
      .filter((e) => e.type === 'Daily')
      .reduce((s, e) => s + e.amount, 0);
    const pendingProductTotal = pending
      .filter((e) => e.type === 'Product')
      .reduce((s, e) => s + e.amount, 0);

    return {
      pendingCount: pending.length,
      pendingTotal: pending.reduce((s, e) => s + e.amount, 0),
      distributedCount: distributed.length,
      distributedTotal: distributed.reduce((s, e) => s + e.amount, 0),
      distributedDailyCount: distributedDaily.length,
      distributedDailyTotal: distributedDaily.reduce((s, e) => s + e.amount, 0),
      distributedProductCount: distributedProduct.length,
      distributedProductTotal: distributedProduct.reduce(
        (s, e) => s + e.amount,
        0,
      ),
      pendingDailyTotal,
      pendingProductTotal,
      rejectedCount: rejected.length,
      rejectedTotal: rejected.reduce((s, e) => s + e.amount, 0),
      allCount: expenses.length,
    };
  }, [expenses]);

  const filteredRequests = useMemo(() => {
    return expenses.filter((e) => {
      const normalizedStatus = e.status ?? 'Distributed';
      if (statusTab !== 'All' && normalizedStatus !== statusTab) return false;
      if (typeFilter !== 'All' && e.type !== typeFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          e.description.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q) ||
          (e.submittedBy || '').toLowerCase().includes(q) ||
          (e.requestId || '').toLowerCase().includes(q) ||
          (e.reference || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [expenses, statusTab, typeFilter, search]);

  const remainingScBalance = liveBalances.serviceCharge.balance;
  const remainingOfficeBalance = liveBalances.officeFund.balance;
  const remainingLoanBalance = liveBalances.loanFund.balance;
  const isScPoolLocked = remainingScBalance <= 0;

  // Only show funds in the dropdown that currently have balance > 0 (plus Employee Pocket)
  const availableDropdownSources = useMemo<FundingSource[]>(() => {
    const list: FundingSource[] = [];
    if (remainingScBalance > 0) list.push('Service Charge Pool');
    if (remainingOfficeBalance > 0) list.push('Office Fund');
    if (remainingLoanBalance > 0) list.push('Loan Fund');
    list.push('Employee Pocket');
    return list;
  }, [remainingScBalance, remainingOfficeBalance, remainingLoanBalance]);

  const getBalanceForSource = (source: FundingSource): number | null => {
    if (source === 'Service Charge Pool') return remainingScBalance;
    if (source === 'Office Fund' || source === 'Business Cash') {
      return remainingOfficeBalance;
    }
    if (source === 'Loan Fund') return remainingLoanBalance;
    return null; // Employee Pocket has no pre-funded vault balance limit
  };

  const getFundingForRow = (entry: ExpenseEntry): FundingSource => {
    const chosen = rowFundingChoices[entry.id];
    if (chosen && availableDropdownSources.includes(chosen)) {
      return chosen;
    }
    // Smart default: pick a funded vault that can cover the voucher amount
    if (
      entry.type === 'Daily' &&
      remainingScBalance > 0 &&
      entry.amount <= remainingScBalance
    ) {
      return 'Service Charge Pool';
    }
    if (remainingOfficeBalance > 0 && entry.amount <= remainingOfficeBalance) {
      return 'Office Fund';
    }
    if (remainingLoanBalance > 0 && entry.amount <= remainingLoanBalance) {
      return 'Loan Fund';
    }
    if (remainingScBalance > 0 && entry.amount <= remainingScBalance) {
      return 'Service Charge Pool';
    }
    return availableDropdownSources[0] ?? 'Employee Pocket';
  };

  const getPayerEmployeeForRow = (entry: ExpenseEntry) => {
    const chosenId = rowPayerEmployeeChoices[entry.id];
    if (chosenId) {
      return (
        employees.find((emp) => emp.id === chosenId) ??
        activeEmployees[0] ??
        employees[0]
      );
    }
    if (entry.submittedBy) {
      const matched = employees.find(
        (emp) =>
          emp.fullName.toLowerCase() === entry.submittedBy?.trim().toLowerCase(),
      );
      if (matched) return matched;
    }
    return activeEmployees[0] ?? employees[0];
  };

  const getMethodForRow = (
    entry: ExpenseEntry,
  ): ExpenseEntry['paymentMethod'] => {
    return rowMethodChoices[entry.id] ?? entry.paymentMethod;
  };

  const handleApproveAndDistribute = (entry: ExpenseEntry) => {
    const chosenSource = getFundingForRow(entry);
    const chosenMethod = getMethodForRow(entry);
    const sourceBal = getBalanceForSource(chosenSource);
    if (sourceBal !== null && (sourceBal <= 0 || entry.amount > sourceBal)) {
      setFeedback(
        `Insufficient ${formatFundingSourceLabel(chosenSource)} balance (${formatBdt(Math.max(0, sourceBal))} available, voucher needs ${formatBdt(entry.amount)}). Add funds in Banking → Fund or select another funded source.`,
      );
      return;
    }

    if (chosenSource === 'Employee Pocket') {
      const payerEmp = getPayerEmployeeForRow(entry);
      const payerName = payerEmp?.fullName || entry.submittedBy || 'Employee';
      distributePendingExpense(
        entry.id,
        chosenSource,
        chosenMethod,
        payerEmp?.id,
        payerName,
      );
      setFeedback(
        `Approved ${entry.requestId || entry.category} (${formatBdt(entry.amount)}) via Employee Pocket — ${payerName}. Auto-added ${formatBdt(entry.amount)} payable due (টাকা পাবে) under ${payerName} in Business Loan!`,
      );
      return;
    }

    distributePendingExpense(entry.id, chosenSource, chosenMethod);
    setFeedback(
      `Approved & distributed ${entry.requestId || entry.category} (${formatBdt(entry.amount)}) via ${formatFundingSourceLabel(chosenSource)} (${chosenMethod}). Deducted automatically from fund balance.`,
    );
  };

  const handleReject = (entry: ExpenseEntry) => {
    rejectPendingExpense(entry.id);
    setFeedback(
      `Rejected request ${entry.requestId || entry.category} (${formatBdt(entry.amount)}).`,
    );
  };

  const handleReopen = (entry: ExpenseEntry) => {
    reopenExpenseToPending(entry.id);
    setFeedback(
      `Moved ${entry.requestId || entry.category} back to Pending for review.`,
    );
  };

  const availableFundsCount =
    (remainingScBalance > 0 ? 1 : 0) +
    (remainingOfficeBalance > 0 ? 1 : 0) +
    (remainingLoanBalance > 0 ? 1 : 0);

  return (
    <div className="space-y-6">
      {/* Elevated Dark-Glass Treasury Command Vault Container */}
      <section className="approval-vault-shell rounded-3xl p-6 sm:p-7 text-slate-100 relative overflow-hidden">
        {/* Subtle decorative ambient glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-sky-500/18 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -left-16 w-72 h-72 rounded-full bg-emerald-500/14 blur-3xl"
        />

        {/* Top Command Header */}
        <div className="relative flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-white/12">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-sky-300">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Expense Management · Treasury Approval Desk
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-1.5">
              Expense Approval &amp; Fund Distribution
            </h1>
            <p className="font-bengali text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">
              স্টাফদের পেন্ডিং ভাউচার যাচাই করুন, ফান্ডিং সোর্স নির্ধারণ করুন
              এবং সরাসরি অনুমোদন ও ডিস্ট্রিবিউট করুন
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setUserSection('fund-management')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-200 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <Wallet className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
              Manage Funds
            </button>
            <button
              type="button"
              onClick={() => setUserSection('expenses-ledger')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-100 bg-white/10 hover:bg-white/18 border border-white/18 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <Receipt className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
              Expense Report
            </button>
            <button
              type="button"
              onClick={() => setActiveModule('expense-entry')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-xl shadow-lg shadow-sky-500/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              Open Expense Entry Form
            </button>
          </div>
        </div>

        {/* 4 Focused Treasury Approval KPI Tiles: Pending Approval + Funded Vaults Available to Distribute */}
        <div className="relative grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mt-6">
          {/* 1. Pending Approval */}
          <div className="approval-vault-card rounded-2xl p-5 border-t-2 border-t-amber-400/80">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Pending Approval
              </p>
              <span className="w-8 h-8 rounded-xl bg-amber-400/15 text-amber-300 flex items-center justify-center">
                <Clock className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <p
              data-testid="approval-kpi-pending-total"
              className="text-2xl font-extrabold font-mono text-white mt-3 tabular-nums"
            >
              {formatBdt(counts.pendingTotal)}
            </p>
            <p className="text-[11px] text-amber-200/80 mt-1.5">
              {counts.pendingCount} requests awaiting · {availableFundsCount}/3
              funds active
            </p>
          </div>

          {/* 2. Service Charge Pool */}
          <div className="approval-vault-card rounded-2xl p-5 border-t-2 border-t-emerald-400/80">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                Service Charge Pool
              </p>
              <span className="w-8 h-8 rounded-xl bg-emerald-400/15 text-emerald-300 flex items-center justify-center">
                <Wallet className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <p
              data-testid="approval-kpi-sc-balance"
              className={`text-2xl font-extrabold font-mono mt-3 tabular-nums ${
                remainingScBalance > 0 ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {formatBdt(remainingScBalance)}
            </p>
            <p className="text-[11px] mt-1.5 tabular-nums">
              {isScPoolLocked ? (
                <span className="inline-flex items-center gap-1 text-rose-300 font-semibold">
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  ৳ 0 · Hidden from dropdown
                </span>
              ) : (
                <span className="text-slate-300">
                  Available to distribute · +{formatBdt(liveBalances.serviceCharge.totalAdded)}
                </span>
              )}
            </p>
          </div>

          {/* 3. Office Fund */}
          <div className="approval-vault-card rounded-2xl p-5 border-t-2 border-t-sky-400/80">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
                Office Fund
              </p>
              <span className="w-8 h-8 rounded-xl bg-sky-400/15 text-sky-300 flex items-center justify-center">
                <Building2 className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <p
              data-testid="approval-kpi-office-balance"
              className={`text-2xl font-extrabold font-mono mt-3 tabular-nums ${
                remainingOfficeBalance > 0 ? 'text-sky-300' : 'text-rose-300'
              }`}
            >
              {formatBdt(remainingOfficeBalance)}
            </p>
            <p className="text-[11px] mt-1.5 tabular-nums">
              {remainingOfficeBalance <= 0 ? (
                <span className="inline-flex items-center gap-1 text-rose-300 font-semibold">
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  ৳ 0 · Hidden from dropdown
                </span>
              ) : (
                <span className="text-slate-300">
                  Available to distribute · +{formatBdt(liveBalances.officeFund.totalAdded)}
                </span>
              )}
            </p>
          </div>

          {/* 4. Loan Fund */}
          <div className="approval-vault-card rounded-2xl p-5 border-t-2 border-t-violet-400/80">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-violet-300">
                Loan Fund
              </p>
              <span className="w-8 h-8 rounded-xl bg-violet-400/15 text-violet-300 flex items-center justify-center">
                <Landmark className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <p
              data-testid="approval-kpi-loan-balance"
              className={`text-2xl font-extrabold font-mono mt-3 tabular-nums ${
                remainingLoanBalance > 0 ? 'text-violet-300' : 'text-rose-300'
              }`}
            >
              {formatBdt(remainingLoanBalance)}
            </p>
            <p className="text-[11px] mt-1.5 tabular-nums">
              {remainingLoanBalance <= 0 ? (
                <span className="inline-flex items-center gap-1 text-rose-300 font-semibold">
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  ৳ 0 · Hidden from dropdown
                </span>
              ) : (
                <span className="text-slate-300">
                  Available to distribute · +{formatBdt(liveBalances.loanFund.totalAdded)}
                </span>
              )}
            </p>
          </div>
        </div>
      </section>

      {/* Action Confirmation Feedback */}
      {feedback && (
        <div
          role="status"
          aria-live="polite"
          data-testid="approval-feedback-banner"
          className="rounded-2xl bg-emerald-950/88 text-emerald-100 border border-emerald-400/35 px-4 py-3.5 flex items-center justify-between gap-3 text-xs shadow-lg"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2
              className="w-4 h-4 text-emerald-400 shrink-0"
              aria-hidden="true"
            />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-300 hover:text-white font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Vault Filter Bar + Structured Approval Cards */}
      <section
        aria-labelledby="approval-queue-heading"
        data-testid="expense-approval-list"
        className="approval-vault-shell rounded-3xl p-5 sm:p-6 text-slate-100 space-y-5"
      >
        {/* Filter & Search Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/12">
          <div
            role="tablist"
            aria-label="Approval status filter"
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-950/60 border border-white/12 rounded-xl"
          >
            {(
              [
                { id: 'Pending', label: `Pending (${counts.pendingCount})` },
                {
                  id: 'Distributed',
                  label: `Distributed (${counts.distributedCount})`,
                },
                { id: 'Rejected', label: `Rejected (${counts.rejectedCount})` },
                { id: 'All', label: `All (${counts.allCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={statusTab === tab.id}
                onClick={() => setStatusTab(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                  statusTab === tab.id
                    ? 'bg-sky-500 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-white/8'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by expense type"
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as 'All' | ExpenseType)
              }
              className="px-3 py-1.5 text-xs font-semibold rounded-xl approval-vault-input cursor-pointer"
            >
              <option value="All">All Types</option>
              <option value="Daily">Daily Expense</option>
              <option value="Product">Product Expense</option>
            </select>

            <div className="relative w-full sm:w-56">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Search approval requests"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search staff, ID, desc..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl approval-vault-input placeholder:text-slate-400"
              />
            </div>
          </div>
        </div>

        {/* Queue Subheader */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="approval-queue-heading"
              className="text-base font-bold text-white flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4 text-sky-400" aria-hidden="true" />
              {statusTab === 'Pending'
                ? 'Pending Disbursement Vouchers'
                : `${statusTab} Expense Requests`}{' '}
              ({filteredRequests.length})
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {statusTab === 'Pending'
                ? 'Select a funding source and payment channel on each voucher card, then approve to disburse.'
                : 'Verified disbursement trail synced to Expense Report and Audit Flow.'}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-200/90">
            <Landmark className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
            Live Treasury Audit Sync
          </span>
        </div>

        {/* Voucher Cards */}
        {filteredRequests.length === 0 ? (
          <div className="py-12 text-center space-y-2 rounded-2xl border border-dashed border-white/15 bg-slate-950/35">
            <p className="text-sm font-semibold text-white">
              No {statusTab === 'All' ? '' : statusTab.toLowerCase()} expense
              requests found.
            </p>
            <p className="text-xs text-slate-400">
              Staff submissions from the Expense Entry Form land here as Pending
              for funding source assignment.
            </p>
            <button
              type="button"
              onClick={() => setActiveModule('expense-entry')}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-xl cursor-pointer"
            >
              Submit New Expense Request
            </button>
          </div>
        ) : (
          <div className="space-y-3.5">
            {filteredRequests.map((entry) => {
              const isPending = entry.status === 'Pending';
              const isRejected = entry.status === 'Rejected';
              const selectedFunding = getFundingForRow(entry);
              const selectedMethod = getMethodForRow(entry);
              const isProduct = entry.type === 'Product';

              return (
                <article
                  key={entry.id}
                  data-testid={`approval-row-${entry.id}`}
                  className="approval-vault-card rounded-2xl p-5 border border-white/12 transition-all space-y-4"
                >
                  {/* Row 1: Voucher Header (ID, Type, Description) + Right-Aligned Amount */}
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        <span className="font-mono font-bold text-sky-300 tabular-nums whitespace-nowrap">
                          {entry.requestId || 'EXP-REQ'}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap ${
                            isProduct ? 'text-violet-300' : 'text-sky-200'
                          }`}
                        >
                          {isProduct ? (
                            <Package
                              className="w-3.5 h-3.5 shrink-0"
                              aria-hidden="true"
                            />
                          ) : (
                            <Receipt
                              className="w-3.5 h-3.5 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          {entry.type} Expense
                        </span>
                        <span
                          className={`font-semibold whitespace-nowrap ${
                            isPending
                              ? 'text-amber-300'
                              : isRejected
                                ? 'text-rose-300'
                                : 'text-emerald-300'
                          }`}
                        >
                          {isPending
                            ? 'Pending Approval'
                            : isRejected
                              ? 'Rejected'
                              : 'Approved & Distributed'}
                        </span>
                      </div>

                      <p className="text-base font-bold text-white leading-snug break-words">
                        {entry.description}
                      </p>
                    </div>

                    <div className="px-4 py-2 rounded-xl bg-slate-950/65 border border-white/12 text-right shrink-0">
                      <p className="text-[11px] font-medium text-slate-400">
                        Voucher Amount
                      </p>
                      <p className="font-mono text-xl font-extrabold text-white tabular-nums mt-0.5">
                        {formatBdt(entry.amount)}
                      </p>
                    </div>
                  </div>

                  {/* Row 2: Structured 4-Column Metadata Grid (Zero Jumbled Wrapping) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3.5 border-t border-white/10 text-xs">
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-400">Category</p>
                      <p className="font-semibold text-slate-100 mt-0.5 truncate" title={entry.category}>
                        {entry.category}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-400">Submitted By</p>
                      <p className="font-semibold text-white mt-0.5 truncate" title={entry.submittedBy || 'Staff Member'}>
                        {entry.submittedBy || 'Staff Member'}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-400">Voucher Date</p>
                      <p className="font-mono font-semibold text-slate-200 mt-0.5 tabular-nums whitespace-nowrap">
                        {formatDisplayDate(entry.date)}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-400">
                        {isPending
                          ? 'Reference / Requested Method'
                          : isRejected
                            ? 'Status Detail'
                            : 'Disbursed From'}
                      </p>
                      <p className="font-semibold text-slate-200 mt-0.5 truncate">
                        {isPending ? (
                          entry.reference
                            ? `Ref: ${entry.reference} · ${entry.paymentMethod}`
                            : `${entry.paymentMethod} · Awaiting Fund`
                        ) : isRejected ? (
                          <span className="text-rose-300">
                            Not approved for disbursement
                          </span>
                        ) : (
                          <span className="text-emerald-300">
                            {formatFundingSourceLabel(
                              entry.fundingSource,
                              entry.fundedByName,
                            )}{' '}
                            · {entry.paymentMethod}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Row 3: Clean Action Dock */}
                  {isPending ? (
                    <div className="flex flex-wrap items-end justify-between gap-3 pt-3.5 border-t border-white/10">
                      <div className="flex flex-wrap items-end gap-2.5 flex-1 w-full sm:w-auto sm:min-w-[260px]">
                        <div className="flex-1 w-full sm:w-auto sm:min-w-[200px] sm:max-w-xs">
                          <label
                            htmlFor={`fund-src-${entry.id}`}
                            className="block text-[11px] font-medium text-slate-400 mb-1"
                          >
                            Fund Source
                          </label>
                          <select
                            id={`fund-src-${entry.id}`}
                            aria-label={`Funding source for ${entry.description}`}
                            value={selectedFunding}
                            onChange={(e) =>
                              setRowFundingChoices((prev) => ({
                                ...prev,
                                [entry.id]: e.target.value as FundingSource,
                              }))
                            }
                            className="w-full px-3 py-2 text-xs font-semibold rounded-xl approval-vault-input cursor-pointer"
                          >
                            {remainingScBalance > 0 && (
                              <option value="Service Charge Pool">
                                Service Charge Pool (
                                {formatBdt(remainingScBalance)})
                              </option>
                            )}
                            {remainingOfficeBalance > 0 && (
                              <option value="Office Fund">
                                Office Fund ({formatBdt(remainingOfficeBalance)})
                              </option>
                            )}
                            {remainingLoanBalance > 0 && (
                              <option value="Loan Fund">
                                Loan Fund ({formatBdt(remainingLoanBalance)})
                              </option>
                            )}
                            <option value="Employee Pocket">
                              Employee Pocket (Due · টাকা পাবে)
                            </option>
                          </select>
                        </div>

                        {selectedFunding === 'Employee Pocket' && (
                          <div className="flex-1 w-full sm:w-auto sm:min-w-[190px] sm:max-w-xs">
                            <label
                              htmlFor={`payer-emp-${entry.id}`}
                              className="block text-[11px] font-medium text-violet-300 mb-1"
                            >
                              Paid By Employee (Due)
                            </label>
                            <select
                              id={`payer-emp-${entry.id}`}
                              aria-label={`Employee who paid from pocket for ${entry.description}`}
                              value={getPayerEmployeeForRow(entry)?.id || ''}
                              onChange={(e) =>
                                setRowPayerEmployeeChoices((prev) => ({
                                  ...prev,
                                  [entry.id]: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-2 text-xs font-semibold rounded-xl bg-violet-950/80 text-violet-100 border border-violet-400/50 cursor-pointer"
                            >
                              {employees.map((emp) => (
                                <option
                                  key={emp.id}
                                  value={emp.id}
                                  className="bg-slate-900 text-white"
                                >
                                  {emp.fullName} (Due)
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div className="w-36 shrink-0">
                          <label
                            htmlFor={`pay-method-${entry.id}`}
                            className="block text-[11px] font-medium text-slate-400 mb-1"
                          >
                            Payment Method
                          </label>
                          <select
                            id={`pay-method-${entry.id}`}
                            aria-label={`Payment method for ${entry.description}`}
                            value={selectedMethod}
                            onChange={(e) =>
                              setRowMethodChoices((prev) => ({
                                ...prev,
                                [entry.id]: e.target
                                  .value as ExpenseEntry['paymentMethod'],
                              }))
                            }
                            className="w-full px-3 py-2 text-xs font-medium rounded-xl approval-vault-input cursor-pointer"
                          >
                            <option value="Cash">Cash</option>
                            <option value="bKash">bKash</option>
                            <option value="Nagad">Nagad</option>
                            <option value="Bank Transfer">Bank Transfer</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleApproveAndDistribute(entry)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl shadow-md shadow-emerald-500/20 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <CheckCircle2
                            className="w-3.5 h-3.5"
                            aria-hidden="true"
                          />
                          Approve &amp; Distribute
                        </button>

                        <button
                          type="button"
                          onClick={() => handleReject(entry)}
                          aria-label={`Reject ${entry.description}`}
                          className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:text-white hover:bg-rose-500/25 border border-rose-400/35 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <XCircle
                            className="w-3.5 h-3.5"
                            aria-hidden="true"
                          />
                          Reject
                        </button>
                      </div>
                    </div>
                  ) : isRejected ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10">
                      <span className="text-xs text-slate-400">
                        Reopen this voucher if you want to assign a fund and
                        approve it.
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleReopen(entry)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-300 bg-white/10 hover:bg-white/18 border border-white/15 rounded-xl cursor-pointer whitespace-nowrap"
                        >
                          <RotateCcw
                            className="w-3.5 h-3.5"
                            aria-hidden="true"
                          />
                          Move to Pending
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteExpense(entry.id)}
                          aria-label={`Delete ${entry.description}`}
                          className="p-2 text-slate-400 hover:text-rose-300 hover:bg-rose-500/20 rounded-xl cursor-pointer"
                        >
                          <Trash2
                            className="w-3.5 h-3.5"
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10 text-xs">
                      <span className="text-slate-400 tabular-nums">
                        {entry.distributedAt
                          ? `Disbursed on ${formatDisplayDate(entry.distributedAt)}`
                          : 'Synced with Expense Report & Audit Ledger'}
                      </span>
                      <span className="font-semibold text-emerald-300">
                        Approved &amp; Distributed
                      </span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
