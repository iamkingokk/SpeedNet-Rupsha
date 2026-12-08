import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileSpreadsheet,
  Package,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import { TODAY_ISO } from '../../data/seedData';
import type {
  ExpensePeriod,
  ExpenseStatus,
  ExpenseType,
  FundingSource,
} from '../../types/isp';
import {
  calculateExpenseSummary,
  calculateLiveFundBalances,
  filterExpensesByPeriod,
  formatBdt,
  formatExpenseFundingLabel,
  formatFundingSourceLabel,
} from '../../utils/calculations';
import { formatDisplayDate } from '../../utils/dateFormat';
import { exportToCsv } from '../../utils/pdfGenerator';
import { GlassDateInput } from '../common/GlassDateInput';

export const ProductDailyExpense: React.FC = () => {
  const {
    customers,
    distributions,
    expenses,
    transfers,
    fundDeposits,
    employees,
    activeEmployee,
    expenseCategories,
    addExpense,
    reopenExpenseToPending,
    deleteExpense,
    setActiveModule,
    setUserSection,
  } = useIspStore();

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

  const availableDirectSources = useMemo<FundingSource[]>(() => {
    const list: FundingSource[] = [];
    if (liveBalances.serviceCharge.balance > 0) list.push('Service Charge Pool');
    if (liveBalances.officeFund.balance > 0) list.push('Office Fund');
    if (liveBalances.loanFund.balance > 0) list.push('Loan Fund');
    list.push('Employee Pocket');
    return list;
  }, [liveBalances]);

  // Period & category filters
  const [period, setPeriod] = useState<ExpensePeriod>('Monthly');
  const [referenceDate, setReferenceDate] = useState<string>(TODAY_ISO);
  const [typeFilter, setTypeFilter] = useState<'All' | ExpenseType>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | ExpenseStatus>(
    'Distributed',
  );
  const [search, setSearch] = useState<string>('');
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  // Admin Direct Add Expense form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newDate, setNewDate] = useState<string>(TODAY_ISO);
  const [newType, setNewType] = useState<ExpenseType>('Daily');
  const [newCategory, setNewCategory] = useState<string>(
    () => expenseCategories.daily[0] ?? 'Misc Field Expense',
  );
  const [newDescription, setNewDescription] = useState<string>('');
  const [newAmount, setNewAmount] = useState<string>('');
  const [newFundingSource, setNewFundingSource] = useState<FundingSource>(
    'Service Charge Pool',
  );
  const [newPayerEmployeeId, setNewPayerEmployeeId] = useState<string>(
    activeEmployee?.id || employees[0]?.id || '',
  );
  const [newStaffName, setNewStaffName] = useState<string>(
    activeEmployee?.fullName || employees[0]?.fullName || '',
  );
  const [newPaymentMethod, setNewPaymentMethod] = useState<
    'Cash' | 'bKash' | 'Nagad' | 'Bank Transfer'
  >('Cash');
  const [newReference, setNewReference] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  const pendingRequests = useMemo(
    () => expenses.filter((e) => e.status === 'Pending'),
    [expenses],
  );

  const pendingTotalAmount = useMemo(
    () => pendingRequests.reduce((sum, e) => sum + e.amount, 0),
    [pendingRequests],
  );

  const periodExpenses = useMemo(
    () => filterExpensesByPeriod(expenses, period, referenceDate),
    [expenses, period, referenceDate],
  );

  const periodTypeCategoryMatched = useMemo(() => {
    return periodExpenses.filter((e) => {
      if (typeFilter !== 'All' && e.type !== typeFilter) return false;
      if (categoryFilter !== 'All' && e.category !== categoryFilter) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          e.description.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q) ||
          (e.reference || '').toLowerCase().includes(q) ||
          (e.submittedBy || '').toLowerCase().includes(q) ||
          (e.requestId || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [periodExpenses, typeFilter, categoryFilter, search]);

  const filteredExpenses = useMemo(() => {
    if (statusFilter === 'All') return periodTypeCategoryMatched;
    return periodTypeCategoryMatched.filter(
      (e) => (e.status ?? 'Distributed') === statusFilter,
    );
  }, [periodTypeCategoryMatched, statusFilter]);

  const summary = useMemo(
    () => calculateExpenseSummary(periodTypeCategoryMatched),
    [periodTypeCategoryMatched],
  );

  const periodBreakdown = useMemo(() => {
    const distributed = periodTypeCategoryMatched.filter(
      (e) => (e.status ?? 'Distributed') === 'Distributed',
    );
    const pending = periodTypeCategoryMatched.filter(
      (e) => e.status === 'Pending',
    );
    const dailyCount = distributed.filter((e) => e.type === 'Daily').length;
    const productCount = distributed.filter((e) => e.type === 'Product').length;
    const pendingDailyTotal = pending
      .filter((e) => e.type === 'Daily')
      .reduce((s, e) => s + e.amount, 0);
    const pendingProductTotal = pending
      .filter((e) => e.type === 'Product')
      .reduce((s, e) => s + e.amount, 0);
    return {
      dailyCount,
      productCount,
      pendingDailyTotal,
      pendingProductTotal,
    };
  }, [periodTypeCategoryMatched]);

  const allCategoriesForFilter = useMemo(() => {
    if (typeFilter === 'Product') return expenseCategories.product;
    if (typeFilter === 'Daily') return expenseCategories.daily;
    return Array.from(
      new Set([...expenseCategories.product, ...expenseCategories.daily]),
    );
  }, [typeFilter, expenseCategories]);

  const activeFormCategories =
    newType === 'Product' ? expenseCategories.product : expenseCategories.daily;
  const effectiveNewCategory = activeFormCategories.includes(newCategory)
    ? newCategory
    : (activeFormCategories[0] ?? '');

  const handleTypeChangeInForm = (nextType: ExpenseType) => {
    setNewType(nextType);
    setNewCategory(
      nextType === 'Product'
        ? (expenseCategories.product[0] ?? '')
        : (expenseCategories.daily[0] ?? ''),
    );
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(newAmount);
    if (!newDescription.trim()) {
      setFormError('Please enter an expense description.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError('Please enter a valid expense amount greater than 0.');
      return;
    }
    const effectiveFunding: FundingSource = availableDirectSources.includes(
      newFundingSource,
    )
      ? newFundingSource
      : (availableDirectSources[0] ?? 'Employee Pocket');

    const selectedBalance =
      effectiveFunding === 'Service Charge Pool'
        ? liveBalances.serviceCharge.balance
        : effectiveFunding === 'Office Fund' ||
            effectiveFunding === 'Business Cash'
          ? liveBalances.officeFund.balance
          : effectiveFunding === 'Loan Fund'
            ? liveBalances.loanFund.balance
            : null;

    if (
      selectedBalance !== null &&
      (selectedBalance <= 0 || numericAmount > selectedBalance)
    ) {
      setFormError(
        `${formatFundingSourceLabel(effectiveFunding)} only has ${formatBdt(Math.max(0, selectedBalance))} remaining. Add funds in Fund Management or choose another funded source.`,
      );
      return;
    }
    const payerEmp =
      effectiveFunding === 'Employee Pocket'
        ? employees.find((emp) => emp.id === newPayerEmployeeId) ?? employees[0]
        : undefined;
    if (effectiveFunding === 'Employee Pocket' && !payerEmp) {
      setFormError('Select the employee who paid from their pocket.');
      return;
    }
    setFormError(null);
    addExpense({
      date: newDate || TODAY_ISO,
      type: newType,
      category: effectiveNewCategory,
      description: newDescription.trim(),
      amount: numericAmount,
      fundingSource: effectiveFunding,
      fundedByEmployeeId: payerEmp?.id,
      fundedByName: payerEmp?.fullName,
      submittedBy: newStaffName || activeEmployee?.fullName,
      paymentMethod: newPaymentMethod,
      reference: newReference.trim() || undefined,
    });
    setNewDescription('');
    setNewAmount('');
    setNewReference('');
    setShowAddForm(false);
    setActionFeedback(
      effectiveFunding === 'Employee Pocket' && payerEmp
        ? `Expense recorded (${formatBdt(numericAmount)}) via Employee Pocket — ${payerEmp.fullName}. Auto-added ${formatBdt(numericAmount)} payable due in Business Loan.`
        : `Direct expense recorded & distributed (${formatBdt(numericAmount)} from ${formatFundingSourceLabel(effectiveFunding)}).`,
    );
  };

  const handleExportCsv = () => {
    exportToCsv(
      `SpeedNet-Expenses-${period}-${referenceDate}.csv`,
      [
        'Request ID',
        'Date',
        'Status',
        'Type',
        'Category',
        'Person / Staff',
        'Description',
        'Fund From',
        'Payment Method',
        'Reference',
        'Amount (BDT)',
      ],
      filteredExpenses.map((e) => [
        e.requestId || '',
        formatDisplayDate(e.date),
        e.status,
        e.type,
        e.category,
        e.fundedByName || e.submittedBy || '',
        e.description,
        formatExpenseFundingLabel(e),
        e.paymentMethod,
        e.reference || '',
        e.amount,
      ]),
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 sm:gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-700 tracking-wide">
            Expense Management · Category &amp; Period Analytics
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
            Expense Report
          </h1>
          <p className="font-bengali text-xs text-slate-500 mt-1">
            অনুমোদিত প্রোডাক্ট খরচ এবং দৈনিক খরচ একসাথে ক্যাটাগরি অনুযায়ী Daily,
            Monthly ও Yearly রিপোর্ট দেখুন
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => setActiveModule('expense-entry')}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-blue-700 glass-btn-secondary rounded-xl cursor-pointer whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            Expense Entry Form
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-700 glass-btn-secondary rounded-xl cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white glass-btn-primary rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            {showAddForm ? 'Close Form' : 'Direct Entry'}
          </button>
        </div>
      </div>

      {/* Compact Pending Approval Shortcut Banner */}
      {pendingRequests.length > 0 && (
        <section className="glass-panel rounded-2xl border-amber-300/75 bg-amber-50/55 px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 text-xs">
            <Clock
              className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0"
              aria-hidden="true"
            />
            <p className="text-slate-800 leading-relaxed">
              <strong className="text-amber-900">
                {pendingRequests.length} pending{' '}
                {pendingRequests.length === 1 ? 'request' : 'requests'}
              </strong>{' '}
              (
              <span className="font-mono font-bold tabular-nums">
                {formatBdt(pendingTotalAmount)}
              </span>
              ) awaiting funding source assignment &amp; disbursement in{' '}
              <strong>Expense Approval</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setUserSection('expense-approval')}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Open Expense Approval</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </section>
      )}

      {/* Action Confirmation Feedback */}
      {actionFeedback && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl glass-panel border-emerald-300/80 bg-emerald-50/70 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-900"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2
              className="w-4 h-4 text-emerald-600 shrink-0"
              aria-hidden="true"
            />
            {actionFeedback}
          </span>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="text-emerald-700 hover:text-emerald-950 font-semibold cursor-pointer min-h-[36px] px-2"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Admin Direct Add Expense Collapsible Form */}
      {showAddForm && (
        <section className="glass-panel rounded-2xl border-blue-300/70 p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-4">
            Admin Direct Entry (Immediate Distribution)
          </h2>
          {formError && (
            <div
              role="alert"
              className="mb-3 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700"
            >
              {formError}
            </div>
          )}
          <form onSubmit={handleAddSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label
                  htmlFor="exp-type"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Expense Type
                </label>
                <select
                  id="exp-type"
                  value={newType}
                  onChange={(e) =>
                    handleTypeChangeInForm(e.target.value as ExpenseType)
                  }
                  className="w-full px-3 py-2.5 min-h-[44px] text-sm rounded-lg border border-slate-200 bg-white"
                >
                  <option value="Daily">Daily Expense</option>
                  <option value="Product">Product Expense</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="exp-category"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Category
                </label>
                <select
                  id="exp-category"
                  value={effectiveNewCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full px-3 py-2.5 min-h-[44px] text-sm rounded-lg border border-slate-200 bg-white"
                >
                  {activeFormCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="exp-amount"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Amount (৳) *
                </label>
                <input
                  id="exp-amount"
                  type="number"
                  min="1"
                  placeholder="e.g. 500"
                  value={newAmount}
                  onChange={(e) => setNewAmount(e.target.value)}
                  className="w-full px-3 py-2.5 min-h-[44px] text-sm font-mono rounded-lg border border-slate-200 bg-white tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="exp-date"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Date
                </label>
                <GlassDateInput
                  id="exp-date"
                  value={newDate}
                  onChange={setNewDate}
                  className="w-full"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="lg:col-span-2">
                <label
                  htmlFor="exp-desc"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Description *
                </label>
                <input
                  id="exp-desc"
                  type="text"
                  placeholder="e.g. Field technician fuel or 1km fiber drum purchase"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  className="w-full px-3 py-2.5 min-h-[44px] text-sm rounded-lg border border-slate-200 bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="exp-funding"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Funding Source (Fund From)
                </label>
                <select
                  id="exp-funding"
                  value={
                    availableDirectSources.includes(newFundingSource)
                      ? newFundingSource
                      : (availableDirectSources[0] ?? 'Employee Pocket')
                  }
                  onChange={(e) =>
                    setNewFundingSource(e.target.value as FundingSource)
                  }
                  className="w-full px-3 py-2.5 min-h-[44px] text-sm rounded-lg border border-slate-200 bg-white"
                >
                  {liveBalances.serviceCharge.balance > 0 && (
                    <option value="Service Charge Pool">
                      Service Charge Pool (
                      {formatBdt(liveBalances.serviceCharge.balance)} avail.)
                    </option>
                  )}
                  {liveBalances.officeFund.balance > 0 && (
                    <option value="Office Fund">
                      Office Fund ({formatBdt(liveBalances.officeFund.balance)}{' '}
                      avail.)
                    </option>
                  )}
                  {liveBalances.loanFund.balance > 0 && (
                    <option value="Loan Fund">
                      Loan Fund ({formatBdt(liveBalances.loanFund.balance)}{' '}
                      avail.)
                    </option>
                  )}
                  <option value="Employee Pocket">
                    Employee Pocket (Due · টাকা পাবে)
                  </option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="exp-method"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Payment Method
                </label>
                <select
                  id="exp-method"
                  value={newPaymentMethod}
                  onChange={(e) =>
                    setNewPaymentMethod(
                      e.target.value as
                        | 'Cash'
                        | 'bKash'
                        | 'Nagad'
                        | 'Bank Transfer',
                    )
                  }
                  className="w-full px-3 py-2.5 min-h-[44px] text-sm rounded-lg border border-slate-200 bg-white"
                >
                  <option value="Cash">Cash</option>
                  <option value="bKash">bKash</option>
                  <option value="Nagad">Nagad</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="exp-staff"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Staff / Person Name
                </label>
                <select
                  id="exp-staff"
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  className="w-full px-3 py-2.5 min-h-[44px] text-sm rounded-lg border border-slate-200 bg-white"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.fullName}>
                      {emp.fullName} ({emp.designation})
                    </option>
                  ))}
                </select>
              </div>

              {newFundingSource === 'Employee Pocket' && (
                <div>
                  <label
                    htmlFor="exp-payer-emp"
                    className="block font-bengali text-xs font-bold text-violet-800 mb-1"
                  >
                    Paid From Pocket By (যে টাকা পাবে) *
                  </label>
                  <select
                    id="exp-payer-emp"
                    value={newPayerEmployeeId}
                    onChange={(e) => setNewPayerEmployeeId(e.target.value)}
                    className="w-full px-3 py-2.5 min-h-[44px] text-sm font-semibold rounded-lg border border-violet-300 bg-violet-50/70 text-violet-950"
                  >
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.fullName} — Auto Due in Business Loan
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="exp-ref"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Voucher / Receipt Ref (optional)
                </label>
                <input
                  id="exp-ref"
                  type="text"
                  placeholder="e.g. VCH-104"
                  value={newReference}
                  onChange={(e) => setNewReference(e.target.value)}
                  className="w-full px-3 py-2.5 min-h-[44px] text-sm rounded-lg border border-slate-200 bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="flex-1 sm:flex-none px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-lg border border-slate-200 sm:border-transparent cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 sm:flex-none px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  Save &amp; Distribute
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Period & Type Filter Bar */}
      <section className="glass-panel rounded-2xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Expense period"
          className="flex flex-wrap items-center gap-1 p-1 glass-segment rounded-xl w-full lg:w-auto"
        >
          {(['Daily', 'Monthly', 'Yearly', 'All'] as const).map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={period === p}
              onClick={() => setPeriod(p)}
              className={`flex-1 sm:flex-none px-3 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                period === p
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto">
          <GlassDateInput
            size="sm"
            ariaLabel="Reference date for period filter"
            value={referenceDate}
            onChange={setReferenceDate}
            className="w-full sm:w-auto"
          />

          <select
            aria-label="Filter expense type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as 'All' | ExpenseType);
              setCategoryFilter('All');
            }}
            className="w-full sm:w-auto px-3 py-2.5 sm:px-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold rounded-lg border border-slate-200 bg-white"
          >
            <option value="All">All Types</option>
            <option value="Product">Product Expense</option>
            <option value="Daily">Daily Expense</option>
          </select>

          <select
            aria-label="Filter expense category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full sm:w-auto px-3 py-2.5 sm:px-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs rounded-lg border border-slate-200 bg-white"
          >
            <option value="All">All Categories</option>
            {allCategoriesForFilter.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* 3 Unified Expense Report KPI Cards (Distributed Expense, Daily Expense, Product Expense) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-600">
              Distributed Expense ({period})
            </p>
            <Wallet className="w-4 h-4 text-slate-600" aria-hidden="true" />
          </div>
          <p
            data-testid="exp-kpi-total"
            className="text-2xl font-bold font-mono text-slate-900 mt-2 tabular-nums"
          >
            {formatBdt(summary.totalAmount)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {summary.distributedCount} distributed · {summary.pendingCount}{' '}
            pending
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-blue-700">Daily Expense</p>
            <Receipt className="w-4 h-4 text-blue-600" aria-hidden="true" />
          </div>
          <p
            data-testid="exp-kpi-daily"
            className="text-2xl font-bold font-mono text-slate-900 mt-2 tabular-nums"
          >
            {formatBdt(summary.dailyTotal)}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {periodBreakdown.dailyCount} distributed
            {periodBreakdown.pendingDailyTotal > 0
              ? ` · ${formatBdt(periodBreakdown.pendingDailyTotal)} pending`
              : ' · Fuel, snacks, rent & ops'}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-amber-700">
              Product Expense
            </p>
            <Package className="w-4 h-4 text-amber-600" aria-hidden="true" />
          </div>
          <p
            data-testid="exp-kpi-product"
            className="text-2xl font-bold font-mono text-slate-900 mt-2 tabular-nums"
          >
            {formatBdt(summary.productTotal)}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {periodBreakdown.productCount} distributed
            {periodBreakdown.pendingProductTotal > 0
              ? ` · ${formatBdt(periodBreakdown.pendingProductTotal)} pending`
              : ' · Fiber, TJ & hardware stock'}
          </p>
        </div>
      </div>

      {/* Category Breakdown + Ledger Split */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Category Breakdown */}
        <section className="glass-panel rounded-2xl p-5">
          <h2 className="text-base font-bold text-slate-900">
            Category-wise Breakdown
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Distributed Product &amp; Daily expenses ({period})
          </p>

          {summary.byCategory.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              No distributed expenses in this period.
            </p>
          ) : (
            <div className="space-y-3.5">
              {summary.byCategory.map((item) => {
                const pct =
                  summary.totalAmount > 0
                    ? Math.round((item.total / summary.totalAmount) * 100)
                    : 0;
                return (
                  <div key={`${item.type}-${item.category}`}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-slate-800 truncate pr-2">
                        {item.category}{' '}
                        <span className="font-normal text-slate-400">
                          · {item.type}
                        </span>
                      </span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                        {formatBdt(item.total)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          item.type === 'Product'
                            ? 'bg-amber-500'
                            : 'bg-blue-600'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Expense Ledger Table */}
        <section className="xl:col-span-2 glass-panel rounded-2xl p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 min-w-0">
              <h2 className="text-base font-bold text-slate-900 whitespace-nowrap">
                Expense Ledger ({filteredExpenses.length})
              </h2>
              <div
                role="tablist"
                aria-label="Expense status filter"
                className="flex flex-wrap items-center gap-1 p-1 glass-segment rounded-xl w-full sm:w-auto"
              >
                {(['Distributed', 'Pending', 'Rejected', 'All'] as const).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      role="tab"
                      aria-selected={statusFilter === st}
                      onClick={() => setStatusFilter(st)}
                      className={`flex-1 sm:flex-none px-2.5 py-2 sm:py-1 min-h-[40px] sm:min-h-0 text-xs sm:text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        statusFilter === st
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {st}
                    </button>
                  ),
                )}
              </div>
            </div>
            <div className="relative w-full sm:w-56">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Search expenses"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search desc, staff, ref..."
                className="w-full pl-9 pr-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-sm sm:text-xs rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white"
              />
            </div>
          </div>

          <div className="md:overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm block md:table">
              <thead className="hidden md:table-header-group">
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 pr-3">Date &amp; ID</th>
                  <th className="py-2.5 pr-3">Type &amp; Category</th>
                  <th className="py-2.5 pr-3">Description &amp; Funding</th>
                  <th className="py-2.5 pr-3 text-right">Amount</th>
                  <th className="py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="block md:table-row-group space-y-3 md:space-y-0 md:divide-y md:divide-slate-100">
                {filteredExpenses.length === 0 ? (
                  <tr className="block md:table-row">
                    <td
                      colSpan={5}
                      className="block md:table-cell py-10 text-center text-xs text-slate-500"
                    >
                      No{' '}
                      {statusFilter === 'All'
                        ? ''
                        : statusFilter.toLowerCase()}{' '}
                      expense entries found for {period} (
                      {formatDisplayDate(referenceDate)}).
                    </td>
                  </tr>
                ) : (
                  filteredExpenses.map((e) => (
                    <tr
                      key={e.id}
                      className="block md:table-row rounded-2xl md:rounded-none border border-slate-200/80 md:border-0 bg-white/85 md:bg-transparent p-3.5 md:p-0 shadow-xs md:shadow-none md:hover:bg-slate-50/70"
                    >
                      <td className="flex items-center justify-between gap-2 md:table-cell pb-2 mb-2 border-b border-slate-100 md:border-0 md:mb-0 md:py-3 md:pr-3 text-xs font-medium text-slate-600 tabular-nums whitespace-nowrap">
                        <div className="flex items-center gap-2 md:block">
                          <span>{formatDisplayDate(e.date)}</span>
                          <span className="font-mono text-xs md:text-[11px] text-slate-400">
                            {e.requestId || '—'}
                          </span>
                        </div>
                        <span className="md:hidden font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {formatBdt(e.amount)}
                        </span>
                      </td>
                      <td className="flex flex-wrap items-center justify-between gap-2 md:table-cell py-1 md:py-3 md:pr-3 text-xs">
                        <p className="font-semibold text-slate-900">
                          {e.category}
                        </p>
                        <p
                          className={
                            e.type === 'Product'
                              ? 'text-amber-700 font-medium'
                              : 'text-blue-700 font-medium'
                          }
                        >
                          {e.type} ·{' '}
                          <span
                            className={
                              e.status === 'Pending'
                                ? 'text-amber-700 font-semibold'
                                : e.status === 'Rejected'
                                  ? 'text-rose-700 font-semibold'
                                  : 'text-emerald-700 font-semibold'
                            }
                          >
                            {e.status}
                          </span>
                        </p>
                      </td>
                      <td className="block md:table-cell py-1.5 md:py-3 md:pr-3 text-xs">
                        <p className="text-slate-800">{e.description}</p>
                        <p className="text-slate-500 mt-0.5 leading-relaxed">
                          <span
                            className={
                              e.fundingSplits && e.fundingSplits.length > 1
                                ? 'font-semibold text-indigo-700'
                                : e.fundingSource === 'Employee Pocket'
                                  ? 'font-semibold text-violet-700'
                                  : undefined
                            }
                          >
                            {formatExpenseFundingLabel(e)}
                          </span>{' '}
                          · {e.paymentMethod}
                          {e.submittedBy ? ` · ${e.submittedBy}` : ''}
                          {e.reference ? ` · ${e.reference}` : ''}
                        </p>
                      </td>
                      <td className="hidden md:table-cell py-3 pr-3 text-right font-mono text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatBdt(e.amount)}
                      </td>
                      <td className="flex items-center justify-end gap-2 md:table-cell pt-2.5 mt-2 border-t border-slate-100 md:border-0 md:mt-0 md:py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5 w-full md:w-auto">
                          {e.status === 'Pending' && (
                            <button
                              type="button"
                              onClick={() => setUserSection('expense-approval')}
                              className="flex-1 md:flex-none px-3 py-2 md:px-2 md:py-1 min-h-[44px] md:min-h-0 text-xs md:text-[11px] font-semibold text-blue-700 bg-blue-50 md:bg-transparent hover:bg-blue-100 rounded-lg cursor-pointer"
                            >
                              Approve
                            </button>
                          )}
                          {e.status === 'Rejected' && (
                            <button
                              type="button"
                              onClick={() => reopenExpenseToPending(e.id)}
                              aria-label={`Reopen expense ${e.description} to pending`}
                              title="Move back to Pending"
                              className="p-2.5 md:p-1.5 min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0 inline-flex items-center justify-center text-slate-500 hover:text-blue-700 bg-slate-100 md:bg-transparent hover:bg-blue-50 rounded-lg cursor-pointer"
                            >
                              <RotateCcw
                                className="w-4 h-4 md:w-3.5 md:h-3.5"
                                aria-hidden="true"
                              />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => deleteExpense(e.id)}
                            aria-label={`Delete expense ${e.description}`}
                            className="p-2.5 md:p-1.5 min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0 inline-flex items-center justify-center text-slate-400 hover:text-rose-600 bg-slate-100 md:bg-transparent hover:bg-rose-50 rounded-lg cursor-pointer"
                          >
                            <Trash2
                              className="w-4 h-4 md:w-3.5 md:h-3.5"
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
