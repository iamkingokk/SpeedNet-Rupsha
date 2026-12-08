import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Landmark,
  Plus,
  Trash2,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import { TODAY_ISO } from '../../data/seedData';
import type { BusinessLoan, FundDeposit } from '../../types/isp';
import {
  calculateLiveFundBalances,
  calculateLoanSummary,
  formatBdt,
} from '../../utils/calculations';
import { formatDisplayDate } from '../../utils/dateFormat';
import { GlassDateInput } from '../common/GlassDateInput';

export const BusinessLoanManager: React.FC = () => {
  const {
    customers,
    distributions,
    expenses,
    transfers,
    fundDeposits,
    loans,
    activeEmployee,
    addBusinessLoan,
    addLoanRepayment,
    deleteBusinessLoan,
    addFundDeposit,
    setUserSection,
  } = useIspStore();

  const [loanFilterTab, setLoanFilterTab] = useState<
    'All' | 'Employee Pocket Due' | 'Business Loan'
  >('All');

  const [showAddLoan, setShowAddLoan] = useState(false);
  const [lenderName, setLenderName] = useState('');
  const [purpose, setPurpose] = useState('');
  const [principalAmount, setPrincipalAmount] = useState('');
  const [monthlyExtraAmount, setMonthlyExtraAmount] = useState('1000');
  const [startDate, setStartDate] = useState(TODAY_ISO);
  const [loanNotes, setLoanNotes] = useState('');
  const [autoAddToLoanFund, setAutoAddToLoanFund] = useState(true);
  const [loanFundMethod, setLoanFundMethod] =
    useState<FundDeposit['paymentMethod']>('Bank Transfer');
  const [loanError, setLoanError] = useState<string | null>(null);
  const [loanFeedback, setLoanFeedback] = useState<string | null>(null);

  const [fundTransferLoan, setFundTransferLoan] = useState<BusinessLoan | null>(
    null,
  );
  const [fundTransferAmount, setFundTransferAmount] = useState('');
  const [fundTransferDate, setFundTransferDate] = useState(TODAY_ISO);
  const [fundTransferMethod, setFundTransferMethod] =
    useState<FundDeposit['paymentMethod']>('Bank Transfer');
  const [fundTransferNote, setFundTransferNote] = useState('');
  const [fundTransferError, setFundTransferError] = useState<string | null>(
    null,
  );

  const [repayLoan, setRepayLoan] = useState<BusinessLoan | null>(null);
  const [repDate, setRepDate] = useState(TODAY_ISO);
  const [repPrincipal, setRepPrincipal] = useState('');
  const [repExtra, setRepExtra] = useState('');
  const [repMethod, setRepMethod] = useState<
    'Cash' | 'bKash' | 'Nagad' | 'Bank Transfer'
  >('Bank Transfer');
  const [repNote, setRepNote] = useState('');
  const [repError, setRepError] = useState<string | null>(null);

  const summary = useMemo(() => calculateLoanSummary(loans), [loans]);

  const liveFundBalances = useMemo(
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

  const allocatedToFundByLoanId = useMemo(() => {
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

  const employeeDueLoans = useMemo(
    () => loans.filter((l) => l.loanType === 'Employee Pocket Due'),
    [loans],
  );
  const regularBusinessLoans = useMemo(
    () => loans.filter((l) => l.loanType !== 'Employee Pocket Due'),
    [loans],
  );

  const visibleLoans = useMemo(() => {
    if (loanFilterTab === 'Employee Pocket Due') return employeeDueLoans;
    if (loanFilterTab === 'Business Loan') return regularBusinessLoans;
    // Show Employee Pocket Dues first so staff payable dues stand out immediately
    return [...employeeDueLoans, ...regularBusinessLoans];
  }, [loanFilterTab, employeeDueLoans, regularBusinessLoans]);

  const allRepayments = useMemo(() => {
    return loans
      .flatMap((loan) =>
        loan.repayments.map((r) => ({
          ...r,
          lenderName: loan.lenderName,
          loanPurpose: loan.purpose,
          isEmployeeDue: loan.loanType === 'Employee Pocket Due',
        })),
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [loans]);

  const handleAddLoanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const principal = Number(principalAmount);
    if (!lenderName.trim() || !purpose.trim()) {
      setLoanError('Lender name and loan purpose are required.');
      return;
    }
    if (!Number.isFinite(principal) || principal <= 0) {
      setLoanError('Principal loan amount must be greater than 0.');
      return;
    }
    setLoanError(null);
    addBusinessLoan(
      {
        lenderName: lenderName.trim(),
        purpose: purpose.trim(),
        principalAmount: principal,
        monthlyExtraAmount: Math.max(0, Number(monthlyExtraAmount) || 0),
        startDate: startDate || TODAY_ISO,
        notes: loanNotes.trim() || undefined,
      },
      {
        addToLoanFund: autoAddToLoanFund,
        addedBy: activeEmployee?.fullName || 'Office Treasury',
        paymentMethod: loanFundMethod,
      },
    );
    if (autoAddToLoanFund) {
      const updatedRemaining = liveFundBalances.loanFund.balance + principal;
      setLoanFeedback(
        `Saved ${lenderName.trim()} (${formatBdt(principal)}) and credited to Loan Fund. Loan Fund Remaining Balance: ${formatBdt(updatedRemaining)}.`,
      );
    } else {
      setLoanFeedback(
        `Saved ${lenderName.trim()} (${formatBdt(principal)}). You can transfer funds from this loan to Loan Fund anytime.`,
      );
    }
    setLenderName('');
    setPurpose('');
    setPrincipalAmount('');
    setMonthlyExtraAmount('1000');
    setLoanNotes('');
    setAutoAddToLoanFund(true);
    setLoanFundMethod('Bank Transfer');
    setShowAddLoan(false);
  };

  const handleTransferToLoanFundSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fundTransferLoan) return;
    const numericAmt = Number(fundTransferAmount);
    if (!Number.isFinite(numericAmt) || numericAmt <= 0) {
      setFundTransferError('Enter a valid amount greater than ৳ 0.');
      return;
    }
    setFundTransferError(null);
    addFundDeposit({
      date: fundTransferDate || TODAY_ISO,
      fundType: 'Loan Fund',
      amount: numericAmt,
      addedBy: activeEmployee?.fullName || 'Office Treasury',
      paymentMethod: fundTransferMethod,
      reference: `LOAN-${fundTransferLoan.id.slice(-4).toUpperCase()}`,
      description:
        fundTransferNote.trim() ||
        `Fund transfer from Business Loan — ${fundTransferLoan.lenderName}`,
      linkedLoanId: fundTransferLoan.id,
      sourceLoanName: fundTransferLoan.lenderName,
    });
    const updatedRemaining = liveFundBalances.loanFund.balance + numericAmt;
    setLoanFeedback(
      `Added ${formatBdt(numericAmt)} from ${fundTransferLoan.lenderName} to Loan Fund. New Loan Fund Remaining Balance: ${formatBdt(updatedRemaining)}.`,
    );
    setFundTransferLoan(null);
    setFundTransferAmount('');
    setFundTransferNote('');
  };

  const handleRepaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!repayLoan) return;
    const pPaid = Math.max(0, Number(repPrincipal) || 0);
    const ePaid = Math.max(0, Number(repExtra) || 0);
    if (pPaid === 0 && ePaid === 0) {
      setRepError(
        'Enter Principal Paid (আসল) or Monthly Fixed Extra Paid (অতিরিক্ত প্রদান).',
      );
      return;
    }
    setRepError(null);
    addLoanRepayment(repayLoan.id, {
      date: repDate || TODAY_ISO,
      principalPaid: pPaid,
      extraPaid: ePaid,
      paymentMethod: repMethod,
      note: repNote.trim() || undefined,
    });
    setRepPrincipal('');
    setRepExtra('');
    setRepNote('');
    setRepayLoan(null);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 sm:gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-700 tracking-wide">
            Banking · Capital &amp; Repayment Ledger
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
            Business Loan
          </h1>
          <p className="font-bengali text-xs text-slate-500 mt-1">
            মোট কত টাকা লোন নেওয়া আছে, আসল (Principal) কত টাকা পরিশোধ হয়েছে
            এবং আসল বাদে মাসিক নির্ধারিত অতিরিক্ত টাকা কত দেওয়া হয়েছে তার হিসাব
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddLoan(true)}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white glass-btn-primary rounded-xl cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Add Business Loan
        </button>
      </div>

      {/* 4 Loan Summary KPIs */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="glass-panel rounded-2xl p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1.5">
            <p className="text-xs font-semibold text-slate-600 leading-snug">
              Total Loan &amp; Employee Due
            </p>
            <Landmark
              className="w-4 h-4 text-blue-600 shrink-0"
              aria-hidden="true"
            />
          </div>
          <p
            data-testid="loan-kpi-taken"
            className="text-base sm:text-2xl font-bold font-mono text-slate-900 mt-2 tabular-nums"
          >
            {formatBdt(summary.totalLoanTaken)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {regularBusinessLoans.length} business loans ·{' '}
            {employeeDueLoans.length} employee dues
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1.5">
            <p className="text-xs font-semibold text-emerald-700 leading-snug">
              Principal Cleared (আসল পরিশোধ)
            </p>
            <CheckCircle2
              className="w-4 h-4 text-emerald-600 shrink-0"
              aria-hidden="true"
            />
          </div>
          <p
            data-testid="loan-kpi-principal-paid"
            className="text-base sm:text-2xl font-bold font-mono text-emerald-700 mt-2 tabular-nums"
          >
            {formatBdt(summary.totalPrincipalPaid)}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {summary.repaymentPercent}% of principal cleared
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1.5">
            <p className="text-xs font-semibold text-amber-700 leading-snug">
              Monthly Extra Paid (অতিরিক্ত প্রদান)
            </p>
            <CalendarClock
              className="w-4 h-4 text-amber-600 shrink-0"
              aria-hidden="true"
            />
          </div>
          <p
            data-testid="loan-kpi-extra-paid"
            className="text-base sm:text-2xl font-bold font-mono text-amber-700 mt-2 tabular-nums"
          >
            {formatBdt(summary.totalExtraPaid)}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Monthly payable aside from principal:{' '}
            <strong className="text-slate-700">
              {formatBdt(summary.totalMonthlyExtraCommitment)}/mo
            </strong>
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1.5">
            <p className="text-xs font-semibold text-rose-700 leading-snug">
              Remaining Payable (বাকি আসল/পাওনা)
            </p>
            <Wallet
              className="w-4 h-4 text-rose-600 shrink-0"
              aria-hidden="true"
            />
          </div>
          <p
            data-testid="loan-kpi-remaining"
            className="text-base sm:text-2xl font-bold font-mono text-rose-700 mt-2 tabular-nums"
          >
            {formatBdt(summary.remainingPrincipal)}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {summary.employeePocketRemaining > 0 ? (
              <span className="font-semibold text-violet-700">
                Includes {formatBdt(summary.employeePocketRemaining)} Employee
                Due (টাকা পাবে)
              </span>
            ) : (
              'Outstanding principal balance'
            )}
          </p>
        </div>
      </div>

      {/* Live Loan Fund Remaining Balance Bar */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5 border-l-4 border-l-violet-500 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-bold text-violet-700">
            Loan Fund Remaining Balance{' '}
            <span className="font-bengali font-medium text-slate-500">
              · লোন ফান্ড অবশিষ্ট ব্যালেন্স
            </span>
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            Funds added from Business Loan are credited directly into Loan Fund
            and deducted automatically when spent from Loan Fund.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-3.5 sm:gap-6">
          <div className="text-xs tabular-nums">
            <p className="text-slate-500">Added to Loan Fund</p>
            <p className="font-mono font-bold text-emerald-700 mt-0.5">
              +{formatBdt(liveFundBalances.loanFund.totalAdded)}
            </p>
          </div>
          <div className="text-xs tabular-nums">
            <p className="text-slate-500">Used in Expenses</p>
            <p className="font-mono font-bold text-rose-700 mt-0.5">
              −{formatBdt(liveFundBalances.loanFund.totalDeducted)}
            </p>
          </div>
          <div className="text-xs tabular-nums">
            <p className="text-violet-700 font-semibold">Remaining Balance</p>
            <p
              data-testid="business-loan-fund-remaining"
              className={`text-base sm:text-lg font-extrabold font-mono mt-0.5 ${
                liveFundBalances.loanFund.balance > 0
                  ? 'text-violet-900'
                  : 'text-rose-700'
              }`}
            >
              {formatBdt(liveFundBalances.loanFund.balance)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setUserSection('fund-management')}
            className="col-span-2 sm:col-span-1 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-violet-700 glass-btn-secondary rounded-xl cursor-pointer whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            Open Fund
          </button>
        </div>
      </section>

      {loanFeedback && (
        <div
          role="status"
          aria-live="polite"
          data-testid="business-loan-feedback"
          className="rounded-xl glass-panel border-emerald-300/80 bg-emerald-50/75 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-950"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2
              className="w-4 h-4 text-emerald-600 shrink-0"
              aria-hidden="true"
            />
            {loanFeedback}
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setUserSection('fund-management')}
              className="py-1.5 text-violet-700 hover:text-violet-900 font-bold cursor-pointer whitespace-nowrap"
            >
              View in Fund →
            </button>
            <button
              type="button"
              onClick={() => setLoanFeedback(null)}
              className="py-1.5 text-emerald-700 hover:text-emerald-950 font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Filter Tabs: All | Employee Pocket Dues | Business Loans */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter loan and employee due accounts"
          className="flex flex-wrap items-center gap-1 p-1 glass-segment rounded-xl text-xs max-w-full"
        >
          {(
            [
              { id: 'All', label: `All Accounts (${loans.length})` },
              {
                id: 'Employee Pocket Due',
                label: `Employee Pocket Dues — টাকা পাবে (${employeeDueLoans.length})`,
              },
              {
                id: 'Business Loan',
                label: `Business Loans (${regularBusinessLoans.length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={loanFilterTab === tab.id}
              onClick={() => setLoanFilterTab(tab.id)}
              className={`flex-1 sm:flex-none px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap text-center ${
                loanFilterTab === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {summary.employeePocketRemaining > 0 && (
          <p className="inline-flex items-center justify-center sm:justify-start gap-1.5 text-xs font-semibold text-violet-800 bg-violet-50/80 border border-violet-200 px-3 py-2 sm:py-1.5 rounded-xl">
            <UserCheck className="w-3.5 h-3.5 text-violet-600 shrink-0" aria-hidden="true" />
            Employee Payable Due (টাকা পাবে):{' '}
            <span className="font-mono font-extrabold tabular-nums">
              {formatBdt(summary.employeePocketRemaining)}
            </span>
          </p>
        )}
      </div>

      {/* Individual Loan & Employee Due Facilities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
        {visibleLoans.map((loan) => {
          const isEmployeeDue = loan.loanType === 'Employee Pocket Due';
          const pPaid = loan.repayments.reduce((s, r) => s + r.principalPaid, 0);
          const ePaid = loan.repayments.reduce((s, r) => s + r.extraPaid, 0);
          const rem = Math.max(0, loan.principalAmount - pPaid);
          const pct =
            loan.principalAmount > 0
              ? Math.min(100, Math.round((pPaid / loan.principalAmount) * 100))
              : 0;

          return (
            <article
              key={loan.id}
              data-testid={
                isEmployeeDue
                  ? `employee-due-card-${loan.id}`
                  : `business-loan-card-${loan.id}`
              }
              className={`glass-panel rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 ${
                isEmployeeDue
                  ? 'border-l-4 border-l-violet-500 bg-violet-50/25'
                  : ''
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-slate-900">
                        {loan.lenderName}
                      </h2>
                      {isEmployeeDue && (
                        <span className="font-bengali text-xs md:text-[11px] font-bold px-2 py-0.5 rounded-md bg-violet-100 text-violet-800 border border-violet-200">
                          {rem > 0
                            ? 'Employee Pocket Due · সে টাকা পাবে'
                            : 'Employee Due · পরিশোধিত'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 break-words">
                      {loan.purpose} · Started {formatDisplayDate(loan.startDate)}
                      {!isEmployeeDue && (
                        <>
                          {' '}
                          ·{' '}
                          <span className="font-semibold text-amber-700 tabular-nums">
                            Monthly Extra: {formatBdt(loan.monthlyExtraAmount)}/mo
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteBusinessLoan(loan.id)}
                    aria-label={`Delete loan ${loan.lenderName}`}
                    className="p-2.5 sm:p-1.5 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <div
                  className={`grid ${
                    isEmployeeDue
                      ? 'grid-cols-2 sm:grid-cols-3'
                      : 'grid-cols-2 sm:grid-cols-4'
                  } gap-3 mt-4 pt-4 border-t border-slate-100 text-xs`}
                >
                  <div>
                    <p className="text-slate-500">
                      {isEmployeeDue ? 'Total Due (পাওনা)' : 'Loan Taken'}
                    </p>
                    <p className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                      {formatBdt(loan.principalAmount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">
                      {isEmployeeDue ? 'Paid Back (পরিশোধ)' : 'Principal Paid'}
                    </p>
                    <p className="font-mono font-bold text-emerald-700 mt-0.5 tabular-nums">
                      {formatBdt(pPaid)}
                    </p>
                  </div>
                  {!isEmployeeDue && (
                    <div>
                      <p className="text-slate-500">Extra Paid</p>
                      <p className="font-mono font-bold text-amber-700 mt-0.5 tabular-nums">
                        {formatBdt(ePaid)}
                      </p>
                    </div>
                  )}
                  <div>
                    <p className="text-slate-500">
                      {isEmployeeDue ? 'Will Receive (বাকি পাবে)' : 'Remaining'}
                    </p>
                    <p
                      className={`font-mono font-bold mt-0.5 tabular-nums ${
                        rem > 0 ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatBdt(rem)}
                    </p>
                  </div>
                </div>

                {/* Itemized Pocket Expense Breakdown for Employee Pocket Due */}
                {isEmployeeDue &&
                  loan.pocketAdvances &&
                  loan.pocketAdvances.length > 0 && (
                    <div className="mt-3.5 pt-3 border-t border-violet-200/60 space-y-1.5">
                      <p className="text-xs font-bold text-violet-800">
                        Paid From Pocket Expenses ({loan.pocketAdvances.length})
                      </p>
                      <ul className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                        {loan.pocketAdvances.map((adv) => (
                          <li
                            key={adv.id}
                            className="flex items-center justify-between gap-2 text-xs md:text-[11px] bg-white/75 rounded-lg px-2.5 py-2 md:py-1.5 border border-violet-100"
                          >
                            <span className="text-slate-700 truncate">
                              <span className="text-slate-400 tabular-nums">
                                {formatDisplayDate(adv.date)}
                              </span>{' '}
                              · <strong>{adv.category}</strong> —{' '}
                              {adv.description}
                            </span>
                            <span className="font-mono font-bold text-violet-900 tabular-nums shrink-0">
                              {formatBdt(adv.amount)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                {!isEmployeeDue && (() => {
                  const allocatedToFund =
                    allocatedToFundByLoanId.get(loan.id) ?? 0;
                  const unallocated = Math.max(
                    0,
                    Math.round((loan.principalAmount - allocatedToFund) * 100) /
                      100,
                  );
                  return (
                    <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs md:text-[11px] tabular-nums">
                      <span className="text-slate-600">
                        Added to Loan Fund:{' '}
                        <strong className="font-mono text-violet-700">
                          {formatBdt(allocatedToFund)}
                        </strong>
                      </span>
                      <span className="text-slate-500">
                        {unallocated > 0 ? (
                          <>
                            Not yet in Fund:{' '}
                            <strong className="font-mono text-slate-800">
                              {formatBdt(unallocated)}
                            </strong>
                          </>
                        ) : (
                          <span className="font-semibold text-emerald-700">
                            Full principal added to Loan Fund
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })()}

                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-slate-500">
                      {isEmployeeDue ? 'Reimbursed' : 'Principal Cleared'}
                    </span>
                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                      {pct}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        isEmployeeDue ? 'bg-violet-600' : 'bg-emerald-600'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-3 border-t border-slate-100">
                <span className="text-xs text-slate-500">
                  {loan.repayments.length} repayments logged
                </span>
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  {!isEmployeeDue && (
                    <button
                      type="button"
                      data-testid={`add-to-loan-fund-${loan.id}`}
                      onClick={() => {
                        const allocated =
                          allocatedToFundByLoanId.get(loan.id) ?? 0;
                        const remainingToAdd = Math.max(
                          0,
                          Math.round((loan.principalAmount - allocated) * 100) /
                            100,
                        );
                        setFundTransferLoan(loan);
                        setFundTransferAmount(
                          remainingToAdd > 0 ? String(remainingToAdd) : '',
                        );
                        setFundTransferDate(TODAY_ISO);
                        setFundTransferMethod('Bank Transfer');
                        setFundTransferNote(
                          `Capital added from ${loan.lenderName} (${loan.purpose})`,
                        );
                        setFundTransferError(null);
                      }}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold text-violet-700 bg-violet-50 hover:bg-violet-100 border border-violet-200 rounded-xl cursor-pointer whitespace-nowrap"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
                      Add to Loan Fund
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setRepayLoan(loan);
                      setRepExtra(
                        isEmployeeDue
                          ? '0'
                          : String(loan.monthlyExtraAmount || 0),
                      );
                      setRepPrincipal(
                        isEmployeeDue && rem > 0 ? String(rem) : '',
                      );
                      setRepMethod(isEmployeeDue ? 'Cash' : 'Bank Transfer');
                      setRepNote(
                        isEmployeeDue
                          ? `Reimbursed pocket expense due to ${loan.lenderName}`
                          : '',
                      );
                      setRepError(null);
                    }}
                    className={`flex-1 sm:flex-none px-3.5 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white rounded-xl cursor-pointer whitespace-nowrap text-center ${
                      isEmployeeDue
                        ? 'bg-violet-600 hover:bg-violet-700'
                        : 'glass-btn-primary'
                    }`}
                  >
                    {isEmployeeDue
                      ? `Pay Employee Due (${loan.lenderName.split(' ')[0]})`
                      : `Record Repayment (${loan.lenderName.split(' ')[0]})`}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Repayment History Table */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5">
        <h2 className="text-base font-bold text-slate-900 mb-4">
          Repayment History (Principal vs Monthly Fixed Extra Ledger)
        </h2>
        <div className="md:overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm block md:table">
            <thead className="hidden md:table-header-group">
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 pr-3">Date</th>
                <th className="py-2.5 pr-3">Lender</th>
                <th className="py-2.5 pr-3 text-right">Principal Paid (আসল)</th>
                <th className="py-2.5 pr-3 text-right">
                  Monthly Extra Paid (অতিরিক্ত)
                </th>
                <th className="py-2.5 pr-3 text-right">Total Paid</th>
                <th className="py-2.5">Method &amp; Note</th>
              </tr>
            </thead>
            <tbody className="block md:table-row-group space-y-3 md:space-y-0 md:divide-y md:divide-slate-100">
              {allRepayments.length === 0 ? (
                <tr className="block md:table-row">
                  <td
                    colSpan={6}
                    className="block md:table-cell py-8 text-center text-xs text-slate-500"
                  >
                    No loan repayments recorded yet.
                  </td>
                </tr>
              ) : (
                allRepayments.map((r) => (
                  <tr
                    key={r.id}
                    className="block md:table-row rounded-2xl md:rounded-none border border-slate-200/80 md:border-0 bg-white/85 md:bg-transparent p-3.5 md:p-0 shadow-xs md:shadow-none hover:bg-slate-50/70"
                  >
                    <td className="flex items-center justify-between gap-2 md:table-cell pb-1 md:py-3 md:pr-3 text-xs font-medium text-slate-600 tabular-nums whitespace-nowrap">
                      <span className="text-xs font-semibold text-slate-500 md:hidden">
                        Date
                      </span>
                      <span>{formatDisplayDate(r.date)}</span>
                    </td>
                    <td className="flex items-center justify-between gap-2 md:table-cell py-0.5 md:py-3 md:pr-3 text-xs font-semibold text-slate-900">
                      <span className="text-xs font-semibold text-slate-500 md:hidden">
                        Lender
                      </span>
                      <span className="text-right md:text-left">
                        {r.lenderName}
                        {r.isEmployeeDue && (
                          <span className="ml-1.5 text-xs md:text-[10px] font-bold text-violet-700 bg-violet-50 border border-violet-200 px-1.5 py-0.5 rounded">
                            Employee Due
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="flex items-center justify-between gap-2 md:table-cell py-0.5 md:py-3 md:pr-3 md:text-right font-mono text-xs font-bold text-emerald-700 tabular-nums">
                      <span className="font-sans text-xs font-semibold text-slate-500 md:hidden">
                        Principal Paid (আসল)
                      </span>
                      <span>{formatBdt(r.principalPaid)}</span>
                    </td>
                    <td className="flex items-center justify-between gap-2 md:table-cell py-0.5 md:py-3 md:pr-3 md:text-right font-mono text-xs font-bold text-amber-700 tabular-nums">
                      <span className="font-sans text-xs font-semibold text-slate-500 md:hidden">
                        Monthly Extra (অতিরিক্ত)
                      </span>
                      <span>{formatBdt(r.extraPaid)}</span>
                    </td>
                    <td className="flex items-center justify-between gap-2 md:table-cell py-1 mt-1 border-t border-slate-100 md:border-0 md:mt-0 md:py-3 md:pr-3 md:text-right font-mono text-xs font-bold text-slate-900 tabular-nums">
                      <span className="font-sans text-xs font-semibold text-slate-600 md:hidden">
                        Total Paid
                      </span>
                      <span>{formatBdt(r.principalPaid + r.extraPaid)}</span>
                    </td>
                    <td className="block md:table-cell pt-1.5 md:py-3 text-xs text-slate-500">
                      <span className="text-xs font-semibold text-slate-500 md:hidden mr-1.5">
                        Method &amp; Note:
                      </span>
                      {r.paymentMethod}
                      {r.note ? ` · ${r.note}` : ''}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add Loan Modal */}
      {showAddLoan && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-loan-title"
          className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-start sm:items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
        >
          <div className="glass-modal rounded-2xl w-full max-w-md p-4 sm:p-6 my-auto max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2
                id="add-loan-title"
                className="text-base font-bold text-slate-900"
              >
                Add New Business Loan
              </h2>
              <button
                type="button"
                onClick={() => setShowAddLoan(false)}
                aria-label="Close add loan modal"
                className="p-2 sm:p-1 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loanError && (
              <p className="mb-3 p-2.5 rounded-lg bg-rose-50 text-xs text-rose-700">
                {loanError}
              </p>
            )}

            <form onSubmit={handleAddLoanSubmit} className="space-y-3.5 text-xs">
              <div>
                <label
                  htmlFor="loan-lender"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Lender / Bank Name *
                </label>
                <input
                  id="loan-lender"
                  type="text"
                  value={lenderName}
                  onChange={(e) => setLenderName(e.target.value)}
                  placeholder="e.g. City Bank SME / Partner"
                  className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-lg border border-slate-200 bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="loan-purpose"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Purpose *
                </label>
                <input
                  id="loan-purpose"
                  type="text"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="e.g. OLT Upgrade & Fiber Stock"
                  className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-lg border border-slate-200 bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="loan-principal"
                    className="block font-semibold text-slate-700 mb-1"
                  >
                    Principal Taken (আসল ৳) *
                  </label>
                  <input
                    id="loan-principal"
                    type="number"
                    min="1"
                    value={principalAmount}
                    onChange={(e) => setPrincipalAmount(e.target.value)}
                    placeholder="e.g. 50000"
                    className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm font-mono rounded-lg border border-slate-200 bg-white tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="loan-monthly-extra"
                    className="block font-bengali font-semibold text-amber-800 mb-1"
                  >
                    Monthly Extra Amount (৳/মাস)
                  </label>
                  <input
                    id="loan-monthly-extra"
                    type="number"
                    min="0"
                    step="1"
                    value={monthlyExtraAmount}
                    onChange={(e) => setMonthlyExtraAmount(e.target.value)}
                    placeholder="e.g. 1000"
                    className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm font-mono rounded-lg border border-slate-200 bg-white tabular-nums"
                  />
                </div>
              </div>

              <p className="font-bengali text-xs text-slate-500 bg-amber-50/70 border border-amber-200/70 rounded-lg px-3 py-2">
                আসল (Principal) বাদে প্রতি মাসে যে নির্ধারিত টাকা দিতে হয় (যেমন:
                ৳ ১,০০০), সেটি Monthly Extra Amount ঘরে বসান।
              </p>

              <div>
                <label
                  htmlFor="loan-date"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Start Date
                </label>
                <GlassDateInput
                  id="loan-date"
                  value={startDate}
                  onChange={setStartDate}
                  className="w-full"
                />
              </div>

              <div>
                <label
                  htmlFor="loan-notes"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Notes (optional)
                </label>
                <input
                  id="loan-notes"
                  type="text"
                  value={loanNotes}
                  onChange={(e) => setLoanNotes(e.target.value)}
                  placeholder="e.g. Monthly ৳1000 fixed charge aside from principal"
                  className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-lg border border-slate-200 bg-white"
                />
              </div>

              {/* Credit to Loan Fund Option */}
              <div className="rounded-xl border border-violet-200/80 bg-violet-50/55 p-3 space-y-2.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoAddToLoanFund}
                    onChange={(e) => setAutoAddToLoanFund(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-violet-300 text-violet-600 cursor-pointer shrink-0"
                  />
                  <span className="text-xs leading-snug">
                    <strong className="text-violet-900">
                      Add principal directly to Loan Fund
                    </strong>
                    <span className="block font-bengali text-xs text-slate-600 mt-0.5">
                      লোন ফান্ডে টাকা যোগ হবে এবং Fund পেজে Loan Fund Remaining
                      Balance হিসেবে দেখাবে
                    </span>
                  </span>
                </label>

                {autoAddToLoanFund && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-violet-200/70">
                    <select
                      aria-label="Loan fund credit method"
                      value={loanFundMethod}
                      onChange={(e) =>
                        setLoanFundMethod(
                          e.target.value as FundDeposit['paymentMethod'],
                        )
                      }
                      className="px-2.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-sm sm:text-xs rounded-lg border border-violet-200 bg-white cursor-pointer"
                    >
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Cash">Cash</option>
                      <option value="bKash">bKash</option>
                      <option value="Nagad">Nagad</option>
                    </select>
                    <p className="text-xs text-violet-900 font-medium tabular-nums">
                      New Loan Fund Remaining:{' '}
                      <strong className="font-mono font-bold">
                        {formatBdt(
                          liveFundBalances.loanFund.balance +
                            Math.max(0, Number(principalAmount) || 0),
                        )}
                      </strong>
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddLoan(false)}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-600 rounded-lg border border-slate-200 sm:border-0 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  Save Loan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer From Business Loan to Loan Fund Modal */}
      {fundTransferLoan && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="loan-to-fund-title"
          className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-start sm:items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
        >
          <div className="glass-modal rounded-2xl w-full max-w-md p-4 sm:p-6 my-auto max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2
                  id="loan-to-fund-title"
                  className="text-base font-bold text-slate-900"
                >
                  Add to Loan Fund
                </h2>
                <p className="text-xs text-slate-500">
                  From Business Loan:{' '}
                  <strong className="text-slate-700">
                    {fundTransferLoan.lenderName}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFundTransferLoan(null)}
                aria-label="Close add to loan fund modal"
                className="p-2 sm:p-1 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(() => {
              const alreadyAdded =
                allocatedToFundByLoanId.get(fundTransferLoan.id) ?? 0;
              const unallocated = Math.max(
                0,
                Math.round(
                  (fundTransferLoan.principalAmount - alreadyAdded) * 100,
                ) / 100,
              );
              const previewAmt = Math.max(0, Number(fundTransferAmount) || 0);
              const projectedRemaining =
                liveFundBalances.loanFund.balance + previewAmt;

              return (
                <>
                  <div className="mb-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50/90 border border-slate-200/80 p-3 text-xs tabular-nums">
                    <div>
                      <p className="text-slate-500">Loan Principal</p>
                      <p className="font-mono font-bold text-slate-900 mt-0.5">
                        {formatBdt(fundTransferLoan.principalAmount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Already in Fund</p>
                      <p className="font-mono font-bold text-violet-700 mt-0.5">
                        {formatBdt(alreadyAdded)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Not Yet Added</p>
                      <p className="font-mono font-bold text-emerald-700 mt-0.5">
                        {formatBdt(unallocated)}
                      </p>
                    </div>
                  </div>

                  {fundTransferError && (
                    <p className="mb-3 p-2.5 rounded-lg bg-rose-50 text-xs text-rose-700">
                      {fundTransferError}
                    </p>
                  )}

                  <form
                    onSubmit={handleTransferToLoanFundSubmit}
                    className="space-y-3.5 text-xs"
                  >
                    <div>
                      <label
                        htmlFor="loan-fund-amount"
                        className="block font-semibold text-slate-700 mb-1"
                      >
                        Amount to Add to Loan Fund (৳ BDT) *
                      </label>
                      <input
                        id="loan-fund-amount"
                        type="number"
                        min="1"
                        step="1"
                        value={fundTransferAmount}
                        onChange={(e) => setFundTransferAmount(e.target.value)}
                        placeholder="e.g. 25000"
                        className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm font-mono font-bold rounded-lg border border-slate-200 bg-white tabular-nums"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="loan-fund-date"
                          className="block font-semibold text-slate-700 mb-1"
                        >
                          Transfer Date
                        </label>
                        <GlassDateInput
                          id="loan-fund-date"
                          value={fundTransferDate}
                          onChange={setFundTransferDate}
                          className="w-full"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="loan-fund-method"
                          className="block font-semibold text-slate-700 mb-1"
                        >
                          Method
                        </label>
                        <select
                          id="loan-fund-method"
                          value={fundTransferMethod}
                          onChange={(e) =>
                            setFundTransferMethod(
                              e.target.value as FundDeposit['paymentMethod'],
                            )
                          }
                          className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-lg border border-slate-200 bg-white"
                        >
                          <option value="Bank Transfer">Bank Transfer</option>
                          <option value="Cash">Cash</option>
                          <option value="bKash">bKash</option>
                          <option value="Nagad">Nagad</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="loan-fund-note"
                        className="block font-semibold text-slate-700 mb-1"
                      >
                        Description / Particulars
                      </label>
                      <input
                        id="loan-fund-note"
                        type="text"
                        value={fundTransferNote}
                        onChange={(e) => setFundTransferNote(e.target.value)}
                        placeholder="e.g. Capital transferred from business loan to Loan Fund"
                        className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-lg border border-slate-200 bg-white"
                      />
                    </div>

                    <div className="rounded-xl bg-violet-50/80 border border-violet-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs tabular-nums">
                      <span className="text-violet-900 font-medium">
                        Updated Loan Fund Remaining Balance
                      </span>
                      <span className="font-mono font-extrabold text-violet-900 shrink-0">
                        {formatBdt(projectedRemaining)}
                      </span>
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setFundTransferLoan(null)}
                        className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-600 rounded-lg border border-slate-200 sm:border-0 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        data-testid="confirm-add-to-loan-fund-btn"
                        className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-700 rounded-lg cursor-pointer"
                      >
                        Add to Loan Fund
                      </button>
                    </div>
                  </form>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Record Repayment Modal */}
      {repayLoan && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="repay-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-start sm:items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
        >
          <div className="glass-modal rounded-2xl w-full max-w-md p-4 sm:p-6 my-auto max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2
                  id="repay-modal-title"
                  className="text-base font-bold text-slate-900"
                >
                  Record Loan Repayment
                </h2>
                <p className="text-xs text-slate-500">
                  {repayLoan.lenderName} · Fixed Monthly Extra:{' '}
                  <span className="font-mono font-bold text-amber-700">
                    {formatBdt(repayLoan.monthlyExtraAmount)}/mo
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRepayLoan(null)}
                aria-label="Close repayment modal"
                className="p-2 sm:p-1 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {repError && (
              <p className="mb-3 p-2.5 rounded-lg bg-rose-50 text-xs text-rose-700">
                {repError}
              </p>
            )}

            <form
              onSubmit={handleRepaymentSubmit}
              className="space-y-3.5 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="rep-principal"
                    className="block font-bengali font-semibold text-emerald-800 mb-1"
                  >
                    Principal Paid (আসল ৳)
                  </label>
                  <input
                    id="rep-principal"
                    type="number"
                    min="0"
                    placeholder="e.g. 15000"
                    value={repPrincipal}
                    onChange={(e) => setRepPrincipal(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm font-mono rounded-lg border border-slate-200 bg-white tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rep-extra"
                    className="block font-bengali font-semibold text-amber-800 mb-1"
                  >
                    Monthly Extra Paid (অতিরিক্ত ৳)
                  </label>
                  <input
                    id="rep-extra"
                    type="number"
                    min="0"
                    placeholder="e.g. 1000"
                    value={repExtra}
                    onChange={(e) => setRepExtra(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm font-mono rounded-lg border border-slate-200 bg-white tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="rep-date"
                    className="block font-semibold text-slate-700 mb-1"
                  >
                    Payment Date
                  </label>
                  <GlassDateInput
                    id="rep-date"
                    value={repDate}
                    onChange={setRepDate}
                    className="w-full"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rep-method"
                    className="block font-semibold text-slate-700 mb-1"
                  >
                    Method
                  </label>
                  <select
                    id="rep-method"
                    value={repMethod}
                    onChange={(e) =>
                      setRepMethod(
                        e.target.value as
                          | 'Cash'
                          | 'bKash'
                          | 'Nagad'
                          | 'Bank Transfer',
                      )
                    }
                    className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cash">Cash</option>
                    <option value="bKash">bKash</option>
                    <option value="Nagad">Nagad</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="rep-note"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Note (optional)
                </label>
                <input
                  id="rep-note"
                  type="text"
                  value={repNote}
                  onChange={(e) => setRepNote(e.target.value)}
                  placeholder="e.g. Monthly principal + ৳1000 extra payable"
                  className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-lg border border-slate-200 bg-white"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRepayLoan(null)}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-600 rounded-lg border border-slate-200 sm:border-0 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  Confirm Repayment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
