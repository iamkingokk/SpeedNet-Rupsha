import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Landmark,
  Lock,
  Package,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Split,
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
  FundingSplit,
} from '../../types/isp';
import {
  calculateLiveFundBalances,
  formatBdt,
  formatExpenseFundingLabel,
  formatFundingSourceLabel,
} from '../../utils/calculations';
import { formatDisplayDate } from '../../utils/dateFormat';

interface SplitDraftRow {
  id: string;
  source: FundingSource;
  amount: string;
  paymentMethod: ExpenseEntry['paymentMethod'];
  employeeId: string;
}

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
  const [splitModeByRow, setSplitModeByRow] = useState<Record<string, boolean>>({});
  const [splitRowsByExpense, setSplitRowsByExpense] = useState<
    Record<string, SplitDraftRow[]>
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

  const buildInitialSplitRows = (entry: ExpenseEntry): SplitDraftRow[] => {
    const defaultEmpId = getPayerEmployeeForRow(entry)?.id || employees[0]?.id || '';
    const defaultMethod = getMethodForRow(entry);
    const firstSource: FundingSource =
      availableDropdownSources[0] ?? 'Service Charge Pool';
    const secondSource: FundingSource =
      availableDropdownSources[1] ??
      (firstSource === 'Office Fund' ? 'Employee Pocket' : 'Office Fund');

    const firstBal = getBalanceForSource(firstSource);
    let firstAmount: number;
    if (firstBal !== null && firstBal > 0 && firstBal < entry.amount) {
      firstAmount = Math.round(firstBal * 100) / 100;
    } else {
      firstAmount = Math.floor(entry.amount / 2);
    }
    const secondAmount = Math.max(
      0,
      Math.round((entry.amount - firstAmount) * 100) / 100,
    );

    return [
      {
        id: `sp-${entry.id}-1`,
        source: firstSource,
        amount: firstAmount > 0 ? String(firstAmount) : '',
        paymentMethod: defaultMethod,
        employeeId: defaultEmpId,
      },
      {
        id: `sp-${entry.id}-2`,
        source: secondSource,
        amount: secondAmount > 0 ? String(secondAmount) : '',
        paymentMethod: defaultMethod,
        employeeId: defaultEmpId,
      },
    ];
  };

  const getSplitRowsForEntry = (entry: ExpenseEntry): SplitDraftRow[] => {
    return splitRowsByExpense[entry.id] ?? buildInitialSplitRows(entry);
  };

  const toggleSplitMode = (entry: ExpenseEntry, enable: boolean) => {
    setSplitModeByRow((prev) => ({ ...prev, [entry.id]: enable }));
    if (enable && !splitRowsByExpense[entry.id]) {
      setSplitRowsByExpense((prev) => ({
        ...prev,
        [entry.id]: buildInitialSplitRows(entry),
      }));
    }
  };

  const updateSplitRow = (
    entry: ExpenseEntry,
    rowId: string,
    patch: Partial<SplitDraftRow>,
  ) => {
    setSplitRowsByExpense((prev) => {
      const current = prev[entry.id] ?? buildInitialSplitRows(entry);
      return {
        ...prev,
        [entry.id]: current.map((r) => (r.id === rowId ? { ...r, ...patch } : r)),
      };
    });
  };

  const addSplitRow = (entry: ExpenseEntry) => {
    setSplitRowsByExpense((prev) => {
      const current = prev[entry.id] ?? buildInitialSplitRows(entry);
      if (current.length >= 4) return prev;
      const used = new Set(current.map((r) => r.source));
      const nextSource =
        availableDropdownSources.find((src) => !used.has(src)) ??
        availableDropdownSources[0] ??
        'Employee Pocket';
      const allocated = current.reduce(
        (sum, r) => sum + (Number(r.amount) > 0 ? Number(r.amount) : 0),
        0,
      );
      const remaining = Math.max(
        0,
        Math.round((entry.amount - allocated) * 100) / 100,
      );
      const defaultEmpId =
        getPayerEmployeeForRow(entry)?.id || employees[0]?.id || '';
      return {
        ...prev,
        [entry.id]: [
          ...current,
          {
            id: `sp-${entry.id}-${Date.now()}`,
            source: nextSource,
            amount: remaining > 0 ? String(remaining) : '',
            paymentMethod: getMethodForRow(entry),
            employeeId: defaultEmpId,
          },
        ],
      };
    });
  };

  const removeSplitRow = (entry: ExpenseEntry, rowId: string) => {
    setSplitRowsByExpense((prev) => {
      const current = prev[entry.id] ?? buildInitialSplitRows(entry);
      if (current.length <= 2) return prev;
      return {
        ...prev,
        [entry.id]: current.filter((r) => r.id !== rowId),
      };
    });
  };

  const handleApproveAndDistribute = (entry: ExpenseEntry) => {
    const isSplitMode = Boolean(splitModeByRow[entry.id]);

    if (isSplitMode) {
      const draftRows = getSplitRowsForEntry(entry);
      const parsedSplits: FundingSplit[] = [];
      const fundTotals = new Map<FundingSource, number>();

      for (const row of draftRows) {
        const amt = Math.round(Number(row.amount) * 100) / 100;
        if (!Number.isFinite(amt) || amt <= 0) {
          setFeedback(
            'Every split row must have a valid amount greater than ৳ 0.',
          );
          return;
        }
        const emp =
          row.source === 'Employee Pocket'
            ? employees.find((e) => e.id === row.employeeId) ??
              activeEmployees[0] ??
              employees[0]
            : undefined;
        if (row.source === 'Employee Pocket' && !emp) {
          setFeedback('Select an employee for the Employee Pocket split row.');
          return;
        }

        fundTotals.set(row.source, (fundTotals.get(row.source) ?? 0) + amt);
        parsedSplits.push({
          source: row.source,
          amount: amt,
          paymentMethod: row.paymentMethod,
          fundedByEmployeeId: emp?.id,
          fundedByName: emp?.fullName,
        });
      }

      if (parsedSplits.length < 2) {
        setFeedback('Split Payment requires at least 2 funding rows.');
        return;
      }

      const allocatedTotal =
        Math.round(
          parsedSplits.reduce((sum, sp) => sum + sp.amount, 0) * 100,
        ) / 100;
      const diff = Math.round((entry.amount - allocatedTotal) * 100) / 100;
      if (Math.abs(diff) > 0.01) {
        setFeedback(
          diff > 0
            ? `Split total (${formatBdt(allocatedTotal)}) is short by ${formatBdt(diff)}. Adjust split amounts to match ${formatBdt(entry.amount)}.`
            : `Split total (${formatBdt(allocatedTotal)}) exceeds voucher amount by ${formatBdt(Math.abs(diff))}. Match ${formatBdt(entry.amount)} exactly.`,
        );
        return;
      }

      for (const [src, requiredAmt] of fundTotals.entries()) {
        const bal = getBalanceForSource(src);
        if (bal !== null && (bal <= 0 || requiredAmt > bal)) {
          setFeedback(
            `Insufficient ${formatFundingSourceLabel(src)} balance (${formatBdt(Math.max(0, bal))} available, split requests ${formatBdt(requiredAmt)}).`,
          );
          return;
        }
      }

      const primary = parsedSplits[0];
      distributePendingExpense(
        entry.id,
        primary.source,
        primary.paymentMethod,
        primary.fundedByEmployeeId,
        primary.fundedByName,
        parsedSplits,
      );
      setSplitModeByRow((prev) => {
        const next = { ...prev };
        delete next[entry.id];
        return next;
      });
      setSplitRowsByExpense((prev) => {
        const next = { ...prev };
        delete next[entry.id];
        return next;
      });
      setFeedback(
        `Approved ${entry.requestId || entry.category} (${formatBdt(entry.amount)}) via ${formatExpenseFundingLabel({ fundingSource: primary.source, fundingSplits: parsedSplits })}. Deducted from each fund automatically.`,
      );
      return;
    }

    const chosenSource = getFundingForRow(entry);
    const chosenMethod = getMethodForRow(entry);
    const sourceBal = getBalanceForSource(chosenSource);
    if (sourceBal !== null && (sourceBal <= 0 || entry.amount > sourceBal)) {
      setFeedback(
        `Insufficient ${formatFundingSourceLabel(chosenSource)} balance (${formatBdt(Math.max(0, sourceBal))} available, voucher needs ${formatBdt(entry.amount)}). Use Split Payment to combine multiple funds or add funds in Banking → Fund.`,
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
      <section className="approval-vault-shell rounded-2xl sm:rounded-3xl p-4 sm:p-7 text-slate-100 relative overflow-hidden">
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
        <div className="relative flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-5 sm:pb-6 border-b border-white/12">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-sky-300">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Expense Management · Treasury Approval Desk
            </p>
            <h1 className="text-xl sm:text-3xl font-extrabold text-white tracking-tight mt-1.5">
              Expense Approval &amp; Fund Distribution
            </h1>
            <p className="font-bengali text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">
              স্টাফদের পেন্ডিং ভাউচার যাচাই করুন, ফান্ডিং সোর্স নির্ধারণ করুন
              এবং সরাসরি অনুমোদন ও ডিস্ট্রিবিউট করুন
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <button
              type="button"
              onClick={() => setUserSection('fund-management')}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-emerald-200 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <Wallet className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
              Manage Funds
            </button>
            <button
              type="button"
              onClick={() => setUserSection('expenses-ledger')}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-100 bg-white/10 hover:bg-white/18 border border-white/18 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <Receipt className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
              Expense Report
            </button>
            <button
              type="button"
              onClick={() => setActiveModule('expense-entry')}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-xl shadow-lg shadow-sky-500/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              Open Expense Entry Form
            </button>
          </div>
        </div>

        {/* 4 Focused Treasury Approval KPI Tiles: Pending Approval + Funded Vaults Available to Distribute */}
        <div className="relative grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 mt-5 sm:mt-6">
          {/* 1. Pending Approval */}
          <div className="approval-vault-card rounded-2xl p-3.5 sm:p-5 border-t-2 border-t-amber-400/80">
            <div className="flex items-center justify-between gap-1">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Pending Approval
              </p>
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-amber-400/15 text-amber-300 flex items-center justify-center shrink-0">
                <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              </span>
            </div>
            <p
              data-testid="approval-kpi-pending-total"
              className="text-lg sm:text-2xl font-extrabold font-mono text-white mt-2 sm:mt-3 tabular-nums"
            >
              {formatBdt(counts.pendingTotal)}
            </p>
            <p className="text-xs text-amber-200/85 mt-1 sm:mt-1.5 leading-snug">
              {counts.pendingCount} requests · {availableFundsCount}/3 funds
            </p>
          </div>

          {/* 2. Service Charge Pool */}
          <div className="approval-vault-card rounded-2xl p-3.5 sm:p-5 border-t-2 border-t-emerald-400/80">
            <div className="flex items-center justify-between gap-1">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                Service Charge Pool
              </p>
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-emerald-400/15 text-emerald-300 flex items-center justify-center shrink-0">
                <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              </span>
            </div>
            <p
              data-testid="approval-kpi-sc-balance"
              className={`text-lg sm:text-2xl font-extrabold font-mono mt-2 sm:mt-3 tabular-nums ${
                remainingScBalance > 0 ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {formatBdt(remainingScBalance)}
            </p>
            <p className="text-xs mt-1 sm:mt-1.5 tabular-nums leading-snug">
              {isScPoolLocked ? (
                <span className="inline-flex items-center gap-1 text-rose-300 font-semibold">
                  <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                  ৳ 0 · Hidden
                </span>
              ) : (
                <span className="text-slate-300">
                  Available · +{formatBdt(liveBalances.serviceCharge.totalAdded)}
                </span>
              )}
            </p>
          </div>

          {/* 3. Office Fund */}
          <div className="approval-vault-card rounded-2xl p-3.5 sm:p-5 border-t-2 border-t-sky-400/80">
            <div className="flex items-center justify-between gap-1">
              <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
                Office Fund
              </p>
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-sky-400/15 text-sky-300 flex items-center justify-center shrink-0">
                <Building2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              </span>
            </div>
            <p
              data-testid="approval-kpi-office-balance"
              className={`text-lg sm:text-2xl font-extrabold font-mono mt-2 sm:mt-3 tabular-nums ${
                remainingOfficeBalance > 0 ? 'text-sky-300' : 'text-rose-300'
              }`}
            >
              {formatBdt(remainingOfficeBalance)}
            </p>
            <p className="text-xs mt-1 sm:mt-1.5 tabular-nums leading-snug">
              {remainingOfficeBalance <= 0 ? (
                <span className="inline-flex items-center gap-1 text-rose-300 font-semibold">
                  <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                  ৳ 0 · Hidden
                </span>
              ) : (
                <span className="text-slate-300">
                  Available · +{formatBdt(liveBalances.officeFund.totalAdded)}
                </span>
              )}
            </p>
          </div>

          {/* 4. Loan Fund */}
          <div className="approval-vault-card rounded-2xl p-3.5 sm:p-5 border-t-2 border-t-violet-400/80">
            <div className="flex items-center justify-between gap-1">
              <p className="text-xs font-bold uppercase tracking-wider text-violet-300">
                Loan Fund
              </p>
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-violet-400/15 text-violet-300 flex items-center justify-center shrink-0">
                <Landmark className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              </span>
            </div>
            <p
              data-testid="approval-kpi-loan-balance"
              className={`text-lg sm:text-2xl font-extrabold font-mono mt-2 sm:mt-3 tabular-nums ${
                remainingLoanBalance > 0 ? 'text-violet-300' : 'text-rose-300'
              }`}
            >
              {formatBdt(remainingLoanBalance)}
            </p>
            <p className="text-xs mt-1 sm:mt-1.5 tabular-nums leading-snug">
              {remainingLoanBalance <= 0 ? (
                <span className="inline-flex items-center gap-1 text-rose-300 font-semibold">
                  <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                  ৳ 0 · Hidden
                </span>
              ) : (
                <span className="text-slate-300">
                  Available · +{formatBdt(liveBalances.loanFund.totalAdded)}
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
            className="min-h-[38px] px-2.5 text-emerald-300 hover:text-white font-semibold cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Vault Filter Bar + Structured Approval Cards */}
      <section
        aria-labelledby="approval-queue-heading"
        data-testid="expense-approval-list"
        className="approval-vault-shell rounded-2xl sm:rounded-3xl p-4 sm:p-6 text-slate-100 space-y-4 sm:space-y-5"
      >
        {/* Filter & Search Row */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-white/12">
          <div
            role="tablist"
            aria-label="Approval status filter"
            className="flex flex-wrap items-center gap-1.5 p-1.5 sm:p-1 bg-slate-950/60 border border-white/12 rounded-xl w-full lg:w-auto"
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
                className={`flex-1 sm:flex-none px-3 py-2.5 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap text-center ${
                  statusTab === tab.id
                    ? 'bg-sky-500 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-white/8'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto">
            <select
              aria-label="Filter by expense type"
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as 'All' | ExpenseType)
              }
              className="w-full sm:w-auto px-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-sm sm:text-xs font-semibold rounded-xl approval-vault-input cursor-pointer"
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
                className="w-full pl-9 pr-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-sm sm:text-xs rounded-xl approval-vault-input placeholder:text-slate-400"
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
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-xl cursor-pointer"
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
                  className="approval-vault-card rounded-2xl p-4 sm:p-5 border border-white/12 transition-all space-y-4"
                >
                  {/* Row 1: Voucher Header (ID, Type, Description) + Right-Aligned Amount */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4">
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

                    <div className="w-full sm:w-auto px-3.5 sm:px-4 py-2.5 sm:py-2 rounded-xl bg-slate-950/65 border border-white/12 flex sm:block items-center justify-between sm:text-right shrink-0">
                      <p className="text-xs sm:text-[11px] font-medium text-slate-400">
                        Voucher Amount
                      </p>
                      <p className="font-mono text-lg sm:text-xl font-extrabold text-white tabular-nums sm:mt-0.5">
                        {formatBdt(entry.amount)}
                      </p>
                    </div>
                  </div>

                  {/* Row 2: Structured 4-Column Metadata Grid (Zero Jumbled Wrapping) */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3.5 border-t border-white/10 text-xs">
                    <div className="min-w-0">
                      <p className="text-xs sm:text-[11px] text-slate-400">Category</p>
                      <p className="font-semibold text-slate-100 mt-0.5 break-words sm:truncate" title={entry.category}>
                        {entry.category}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="text-xs sm:text-[11px] text-slate-400">Submitted By</p>
                      <p className="font-semibold text-white mt-0.5 break-words sm:truncate" title={entry.submittedBy || 'Staff Member'}>
                        {entry.submittedBy || 'Staff Member'}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="text-xs sm:text-[11px] text-slate-400">Voucher Date</p>
                      <p className="font-mono font-semibold text-slate-200 mt-0.5 tabular-nums whitespace-nowrap">
                        {formatDisplayDate(entry.date)}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="text-xs sm:text-[11px] text-slate-400">
                        {isPending
                          ? 'Reference / Requested Method'
                          : isRejected
                            ? 'Status Detail'
                            : 'Disbursed From'}
                      </p>
                      <p className="font-semibold text-slate-200 mt-0.5 break-words sm:truncate">
                        {isPending ? (
                          entry.reference
                            ? `Ref: ${entry.reference} · ${entry.paymentMethod}`
                            : `${entry.paymentMethod} · Awaiting Fund`
                        ) : isRejected ? (
                          <span className="text-rose-300">
                            Not approved for disbursement
                          </span>
                        ) : (
                          <span
                            className={
                              entry.fundingSplits && entry.fundingSplits.length > 1
                                ? 'text-sky-300'
                                : 'text-emerald-300'
                            }
                            title={formatExpenseFundingLabel(entry)}
                          >
                            {entry.fundingSplits && entry.fundingSplits.length > 1
                              ? `Split (${entry.fundingSplits.length} Funds)`
                              : `${formatFundingSourceLabel(entry.fundingSource, entry.fundedByName)} · ${entry.paymentMethod}`}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Row 3: Clean Action Dock (Single Fund or Multi-Fund Split Payment) */}
                  {isPending ? (
                    (() => {
                      const isSplitMode = Boolean(splitModeByRow[entry.id]);
                      const splitRows = isSplitMode
                        ? getSplitRowsForEntry(entry)
                        : [];
                      const splitAllocated = isSplitMode
                        ? Math.round(
                            splitRows.reduce(
                              (sum, r) =>
                                sum + (Number(r.amount) > 0 ? Number(r.amount) : 0),
                              0,
                            ) * 100,
                          ) / 100
                        : 0;
                      const splitRemaining = isSplitMode
                        ? Math.round((entry.amount - splitAllocated) * 100) / 100
                        : 0;
                      const isSplitExact = Math.abs(splitRemaining) <= 0.01;

                      // Check if any combined fund exceeds live balance
                      const splitFundOverages: string[] = [];
                      if (isSplitMode) {
                        const grouped = new Map<FundingSource, number>();
                        for (const r of splitRows) {
                          const amt = Number(r.amount) > 0 ? Number(r.amount) : 0;
                          grouped.set(r.source, (grouped.get(r.source) ?? 0) + amt);
                        }
                        for (const [src, reqAmt] of grouped.entries()) {
                          const bal = getBalanceForSource(src);
                          if (bal !== null && reqAmt > bal) {
                            splitFundOverages.push(
                              `${formatFundingSourceLabel(src)} has only ${formatBdt(Math.max(0, bal))}`,
                            );
                          }
                        }
                      }

                      return (
                        <div className="space-y-3 pt-3.5 border-t border-white/10">
                          {/* Mode Switcher Bar */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div
                              role="group"
                              aria-label={`Disbursement mode for ${entry.requestId || entry.description}`}
                              className="inline-flex w-full sm:w-auto items-center gap-1 p-1 sm:p-0.5 bg-slate-950/65 border border-white/12 rounded-xl"
                            >
                              <button
                                type="button"
                                data-testid={`single-mode-btn-${entry.id}`}
                                onClick={() => toggleSplitMode(entry, false)}
                                className={`flex-1 sm:flex-none px-3 py-2.5 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                                  !isSplitMode
                                    ? 'bg-sky-500 text-slate-950'
                                    : 'text-slate-300 hover:text-white'
                                }`}
                              >
                                Single Fund
                              </button>
                              <button
                                type="button"
                                data-testid={`split-mode-btn-${entry.id}`}
                                onClick={() => toggleSplitMode(entry, true)}
                                className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                                  isSplitMode
                                    ? 'bg-indigo-400 text-slate-950'
                                    : 'text-slate-300 hover:text-white'
                                }`}
                              >
                                <Split className="w-3.5 h-3.5 sm:w-3 sm:h-3" aria-hidden="true" />
                                Split Payment
                              </button>
                            </div>

                            {isSplitMode && (
                              <span className="font-bengali text-xs text-sky-200/90">
                                একাধিক ফান্ড থেকে ভাগ করে পেমেন্ট দিন (মোট {formatBdt(entry.amount)})
                              </span>
                            )}
                          </div>

                          {isSplitMode ? (
                            <div
                              data-testid={`split-panel-${entry.id}`}
                              className="rounded-2xl bg-slate-950/55 border border-indigo-400/30 p-3.5 space-y-2.5"
                            >
                              <div className="space-y-2">
                                {splitRows.map((spRow, idx) => (
                                  <div
                                    key={spRow.id}
                                    data-testid={`split-row-${entry.id}-${idx}`}
                                    className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-2 items-end bg-white/[0.03] border border-white/10 rounded-xl p-3 sm:p-2.5"
                                  >
                                    <div className="sm:col-span-5">
                                      <label
                                        htmlFor={`split-src-${spRow.id}`}
                                        className="block text-xs sm:text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1"
                                      >
                                        Fund #{idx + 1}
                                      </label>
                                      <select
                                        id={`split-src-${spRow.id}`}
                                        aria-label={`Split fund ${idx + 1} source`}
                                        value={spRow.source}
                                        onChange={(e) =>
                                          updateSplitRow(entry, spRow.id, {
                                            source: e.target.value as FundingSource,
                                          })
                                        }
                                        className="w-full px-3 py-2.5 sm:px-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm sm:text-xs font-semibold rounded-lg approval-vault-input cursor-pointer"
                                      >
                                        {remainingScBalance > 0 && (
                                          <option value="Service Charge Pool">
                                            Service Charge Pool (
                                            {formatBdt(remainingScBalance)})
                                          </option>
                                        )}
                                        {remainingOfficeBalance > 0 && (
                                          <option value="Office Fund">
                                            Office Fund (
                                            {formatBdt(remainingOfficeBalance)})
                                          </option>
                                        )}
                                        {remainingLoanBalance > 0 && (
                                          <option value="Loan Fund">
                                            Loan Fund (
                                            {formatBdt(remainingLoanBalance)})
                                          </option>
                                        )}
                                        <option value="Employee Pocket">
                                          Employee Pocket (Due · টাকা পাবে)
                                        </option>
                                      </select>
                                    </div>

                                    <div className="sm:col-span-3">
                                      <label
                                        htmlFor={`split-amt-${spRow.id}`}
                                        className="block text-xs sm:text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1"
                                      >
                                        Amount (৳)
                                      </label>
                                      <input
                                        id={`split-amt-${spRow.id}`}
                                        data-testid={`split-amount-input-${entry.id}-${idx}`}
                                        type="number"
                                        min="1"
                                        step="any"
                                        value={spRow.amount}
                                        onChange={(e) =>
                                          updateSplitRow(entry, spRow.id, {
                                            amount: e.target.value,
                                          })
                                        }
                                        placeholder="0"
                                          className="w-full px-3 py-2.5 sm:px-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm sm:text-xs font-mono font-bold rounded-lg approval-vault-input tabular-nums"
                                        />
                                      </div>

                                      <div
                                        className={
                                          splitRows.length > 2
                                            ? 'sm:col-span-3'
                                            : 'sm:col-span-4'
                                        }
                                      >
                                        <label
                                          htmlFor={`split-method-${spRow.id}`}
                                          className="block text-xs sm:text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1"
                                        >
                                          Method
                                        </label>
                                        <select
                                          id={`split-method-${spRow.id}`}
                                          aria-label={`Split fund ${idx + 1} payment method`}
                                          value={spRow.paymentMethod}
                                          onChange={(e) =>
                                            updateSplitRow(entry, spRow.id, {
                                              paymentMethod: e.target
                                                .value as ExpenseEntry['paymentMethod'],
                                            })
                                          }
                                          className="w-full px-3 py-2.5 sm:px-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm sm:text-xs font-medium rounded-lg approval-vault-input cursor-pointer"
                                        >
                                          <option value="Cash">Cash</option>
                                          <option value="bKash">bKash</option>
                                          <option value="Nagad">Nagad</option>
                                          <option value="Bank Transfer">
                                            Bank Transfer
                                          </option>
                                        </select>
                                      </div>

                                      {splitRows.length > 2 && (
                                        <div className="sm:col-span-1 flex justify-end">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              removeSplitRow(entry, spRow.id)
                                            }
                                            aria-label={`Remove split row ${idx + 1}`}
                                            className="p-2.5 sm:p-2 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 text-slate-400 hover:text-rose-300 hover:bg-rose-500/20 rounded-lg cursor-pointer inline-flex items-center justify-center"
                                          >
                                            <Trash2
                                              className="w-4 h-4 sm:w-3.5 sm:h-3.5"
                                              aria-hidden="true"
                                            />
                                          </button>
                                        </div>
                                      )}

                                      {spRow.source === 'Employee Pocket' && (
                                        <div className="sm:col-span-12 pt-1">
                                          <label
                                            htmlFor={`split-emp-${spRow.id}`}
                                            className="block text-xs sm:text-[11px] font-semibold uppercase tracking-wider text-violet-300 mb-1"
                                          >
                                            Paid By Employee (Due · টাকা পাবে)
                                          </label>
                                          <select
                                            id={`split-emp-${spRow.id}`}
                                            value={spRow.employeeId}
                                            onChange={(e) =>
                                              updateSplitRow(entry, spRow.id, {
                                                employeeId: e.target.value,
                                              })
                                            }
                                            className="w-full sm:max-w-xs px-3 py-2.5 sm:px-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm sm:text-xs font-semibold rounded-lg bg-violet-950/80 text-violet-100 border border-violet-400/50 cursor-pointer"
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
                                    </div>
                                  ))}
                                </div>

                                {/* Split Footer Controls & Live Balance Reconciliation */}
                                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 text-xs">
                                  <div className="flex flex-wrap items-center gap-2">
                                    {splitRows.length < 4 && (
                                      <button
                                        type="button"
                                        data-testid={`add-split-row-${entry.id}`}
                                        onClick={() => addSplitRow(entry)}
                                        className="inline-flex items-center gap-1 px-3 py-2.5 sm:px-2.5 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs sm:text-[11px] font-semibold text-sky-200 bg-white/8 hover:bg-white/15 border border-white/15 rounded-lg cursor-pointer"
                                      >
                                        <Plus
                                          className="w-3.5 h-3.5"
                                          aria-hidden="true"
                                        />
                                        Add Fund Row
                                      </button>
                                    )}

                                    {!isSplitExact && splitRemaining > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const last = splitRows[splitRows.length - 1];
                                          if (!last) return;
                                          const cur = Number(last.amount) > 0 ? Number(last.amount) : 0;
                                          updateSplitRow(entry, last.id, {
                                            amount: String(
                                              Math.round((cur + splitRemaining) * 100) / 100,
                                            ),
                                          });
                                        }}
                                        className="px-3 py-2.5 sm:px-2.5 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs sm:text-[11px] font-semibold text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 rounded-lg cursor-pointer"
                                      >
                                        Auto-fill +{formatBdt(splitRemaining)}
                                      </button>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-3 font-mono text-xs sm:text-[11px] tabular-nums">
                                    <span className="text-slate-300">
                                      Allocated:{' '}
                                      <strong className="text-white">
                                        {formatBdt(splitAllocated)}
                                      </strong>{' '}
                                      / {formatBdt(entry.amount)}
                                    </span>
                                    {isSplitExact ? (
                                      <span className="font-sans font-semibold text-emerald-300">
                                        Exact Match ✓
                                      </span>
                                    ) : splitRemaining > 0 ? (
                                      <span className="font-sans font-semibold text-amber-300">
                                        Remaining: {formatBdt(splitRemaining)}
                                      </span>
                                    ) : (
                                      <span className="font-sans font-semibold text-rose-300">
                                        Over by {formatBdt(Math.abs(splitRemaining))}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {splitFundOverages.length > 0 && (
                                  <p className="text-xs sm:text-[11px] font-medium text-rose-300">
                                    Insufficient fund balance:{' '}
                                    {splitFundOverages.join(' · ')}
                                  </p>
                                )}

                                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/10">
                                  <button
                                    type="button"
                                    data-testid={`approve-split-btn-${entry.id}`}
                                    onClick={() => handleApproveAndDistribute(entry)}
                                    disabled={!isSplitExact || splitFundOverages.length > 0}
                                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-45 disabled:cursor-not-allowed rounded-xl shadow-md shadow-emerald-500/20 transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    <CheckCircle2
                                      className="w-3.5 h-3.5"
                                      aria-hidden="true"
                                    />
                                    Approve Split &amp; Distribute
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleReject(entry)}
                                    aria-label={`Reject ${entry.description}`}
                                    className="inline-flex items-center justify-center gap-1 px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-rose-300 hover:text-white hover:bg-rose-500/25 border border-rose-400/35 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    <XCircle
                                      className="w-3.5 h-3.5"
                                      aria-hidden="true"
                                    />
                                    Reject
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
                                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-2.5 flex-1 w-full">
                                  <div className="flex-1 w-full sm:w-auto sm:min-w-[200px] sm:max-w-xs">
                                    <label
                                      htmlFor={`fund-src-${entry.id}`}
                                      className="block text-xs sm:text-[11px] font-medium text-slate-300 sm:text-slate-400 mb-1"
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
                                      className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm sm:text-xs font-semibold rounded-xl approval-vault-input cursor-pointer"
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
                                        className="block text-xs sm:text-[11px] font-medium text-violet-300 mb-1"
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
                                        className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm sm:text-xs font-semibold rounded-xl bg-violet-950/80 text-violet-100 border border-violet-400/50 cursor-pointer"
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

                                  <div className="w-full sm:w-36 shrink-0">
                                    <label
                                      htmlFor={`pay-method-${entry.id}`}
                                      className="block text-xs sm:text-[11px] font-medium text-slate-300 sm:text-slate-400 mb-1"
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
                                      className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm sm:text-xs font-medium rounded-xl approval-vault-input cursor-pointer"
                                    >
                                      <option value="Cash">Cash</option>
                                      <option value="bKash">bKash</option>
                                      <option value="Nagad">Nagad</option>
                                      <option value="Bank Transfer">Bank Transfer</option>
                                    </select>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 w-full lg:w-auto shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleApproveAndDistribute(entry)}
                                    className="flex-1 lg:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl shadow-md shadow-emerald-500/20 transition-colors cursor-pointer whitespace-nowrap"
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
                                    className="inline-flex items-center justify-center gap-1 px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-rose-300 hover:text-white hover:bg-rose-500/25 border border-rose-400/35 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    <XCircle
                                      className="w-3.5 h-3.5"
                                      aria-hidden="true"
                                    />
                                    Reject
                                  </button>
                                </div>
                              </div>
                            )}
                        </div>
                      );
                    })()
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
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 sm:px-3 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs font-semibold text-sky-300 bg-white/10 hover:bg-white/18 border border-white/15 rounded-xl cursor-pointer whitespace-nowrap"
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
                          className="p-2.5 sm:p-2 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center text-slate-400 hover:text-rose-300 hover:bg-rose-500/20 rounded-xl cursor-pointer"
                        >
                          <Trash2
                            className="w-4 h-4 sm:w-3.5 sm:h-3.5"
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5 pt-3 border-t border-white/10 text-xs">
                      {entry.fundingSplits && entry.fundingSplits.length > 1 && (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs sm:text-[11px] font-semibold text-slate-400">
                            Split Breakdown:
                          </span>
                          {entry.fundingSplits.map((sp, spIdx) => (
                            <span
                              key={spIdx}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/65 border border-sky-400/25 text-xs sm:text-[11px] text-sky-200 font-medium tabular-nums"
                            >
                              <span className="font-semibold text-white">
                                {sp.source === 'Employee Pocket'
                                  ? sp.fundedByName
                                    ? `Pocket (${sp.fundedByName})`
                                    : 'Employee Pocket'
                                  : formatFundingSourceLabel(sp.source)}
                              </span>
                              <span className="font-mono font-bold text-emerald-300">
                                {formatBdt(sp.amount)}
                              </span>
                              <span className="text-slate-400">
                                ({sp.paymentMethod || entry.paymentMethod})
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-slate-400 tabular-nums">
                          {entry.distributedAt
                            ? `Disbursed on ${formatDisplayDate(entry.distributedAt)}`
                            : 'Synced with Expense Report & Audit Ledger'}
                        </span>
                        <span className="font-semibold text-emerald-300">
                          Approved &amp; Distributed
                        </span>
                      </div>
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
