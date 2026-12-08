import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Edit3,
  Layers,
  Package,
  Plus,
  Receipt,
  Search,
  Tags,
  Trash2,
  X,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import type { ExpenseType } from '../../types/isp';

const CATEGORY_GROUPS: ReadonlyArray<{
  type: ExpenseType;
  key: 'daily' | 'product';
  title: string;
  subtitle: string;
  badgeClass: string;
  iconBgClass: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  {
    type: 'Daily',
    key: 'daily',
    title: 'Daily Expense Categories',
    subtitle: 'দৈনন্দিন অফিস, জ্বালানি, আপ্যায়ন ও ফিল্ড খরচের ক্যাটাগরি',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200/80',
    iconBgClass: 'bg-blue-600/10 text-blue-700',
    Icon: Receipt,
  },
  {
    type: 'Product',
    key: 'product',
    title: 'Product Expense Categories',
    subtitle: 'ফাইবার কেবল, টিজে বক্স, প্যাচ কর্ড ও যন্ত্রাংশ ক্রয়ের ক্যাটাগরি',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
    iconBgClass: 'bg-indigo-600/10 text-indigo-700',
    Icon: Package,
  },
];

/** Manage Daily and Product expense categories used across expense workflows. */
export const ExpenseCategoryPage: React.FC = () => {
  const {
    expenseCategories,
    expenses,
    transfers,
    addExpenseCategory,
    updateExpenseCategory,
    deleteExpenseCategory,
    setUserSection,
    canPerform,
  } = useIspStore();

  const canAdd = canPerform('expenseCategory', 'add');
  const canEdit = canPerform('expenseCategory', 'edit');
  const canDelete = canPerform('expenseCategory', 'delete');

  const [selectedType, setSelectedType] = useState<ExpenseType>('Daily');
  const [categoryName, setCategoryName] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  const usageCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const exp of expenses) {
      const k = `${exp.type}:${exp.category}`;
      map.set(k, (map.get(k) ?? 0) + 1);
    }
    for (const tr of transfers) {
      const t: ExpenseType =
        tr.destination === 'Product Stock' ? 'Product' : 'Daily';
      const k = `${t}:${tr.category}`;
      map.set(k, (map.get(k) ?? 0) + 1);
    }
    return map;
  }, [expenses, transfers]);

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAdd) {
      setError('Your role does not have Add permission for Expense Category.');
      return;
    }
    const res = addExpenseCategory(selectedType, categoryName);
    if (!res.ok) {
      setError(res.error || 'Unable to add expense category.');
      return;
    }
    const clean = categoryName.trim();
    setError(null);
    setCategoryName('');
    setFeedback(
      `Added "${clean}" under ${selectedType} Expense categories — now live across Expense Entry, Expense Report & Audit transfers.`,
    );
  };

  const startEdit = (type: ExpenseType, currentName: string) => {
    if (!canEdit) {
      setError('Your role does not have Edit permission for Expense Category.');
      return;
    }
    setError(null);
    setEditingKey(`${type}:${currentName}`);
    setEditValue(currentName);
  };

  const handleSaveEdit = (type: ExpenseType, oldName: string) => {
    if (!canEdit) return;
    const res = updateExpenseCategory(type, oldName, editValue);
    if (!res.ok) {
      setError(res.error || 'Unable to rename category.');
      return;
    }
    const clean = editValue.trim();
    setError(null);
    setEditingKey(null);
    setFeedback(
      clean === oldName
        ? 'No changes made.'
        : `Renamed "${oldName}" to "${clean}" across ${type} Expense categories and linked records.`,
    );
  };

  const handleDelete = (type: ExpenseType, name: string) => {
    if (!canDelete) {
      setError('Your role does not have Delete permission for Expense Category.');
      return;
    }
    const res = deleteExpenseCategory(type, name);
    if (!res.ok) {
      setError(res.error || 'Unable to remove category.');
      return;
    }
    setError(null);
    if (editingKey === `${type}:${name}`) {
      setEditingKey(null);
    }
    setFeedback(`Removed "${name}" from ${type} Expense categories.`);
  };

  const dailyCount = expenseCategories.daily.length;
  const productCount = expenseCategories.product.length;
  const totalCount = dailyCount + productCount;
  const normalizedSearch = search.trim().toLowerCase();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-700 tracking-wide">
            Expense Management · Category Directory
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
            Expense Category
          </h1>
          <p className="font-bengali text-xs text-slate-500 mt-1">
            এখানে নতুন Daily ও Product খরচের ক্যাটাগরি যোগ বা আপডেট করলে
            Expense Entry, Expense Report ও Audit Transfer-এর সব ড্রপডাউনে অটোমেটিক শো করবে
          </p>
        </div>

        <button
          type="button"
          onClick={() => setUserSection('expenses-ledger')}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-700 glass-btn-secondary rounded-xl cursor-pointer whitespace-nowrap"
        >
          Open Expense Report →
        </button>
      </div>

      {/* Feedback & Error Banners */}
      {feedback && (
        <div
          role="status"
          className="rounded-xl glass-panel border-emerald-300/80 bg-emerald-50/75 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-900"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-800 hover:text-emerald-950 font-semibold cursor-pointer min-h-[36px] px-2"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl glass-panel border-rose-300/80 bg-rose-50/80 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-800"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-rose-700 hover:text-rose-950 font-semibold cursor-pointer min-h-[36px] px-2"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 3 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-panel rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-600">
              Total Categories
            </p>
            <p className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
              {totalCount}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Active across all expense forms
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-slate-900/10 text-slate-800 flex items-center justify-center">
            <Layers className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="glass-panel rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-blue-700">
              Daily Expense Categories
            </p>
            <p className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
              {dailyCount}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Office, fuel, bandwidth &amp; utilities
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-700 flex items-center justify-center">
            <Receipt className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="glass-panel rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-indigo-700">
              Product Expense Categories
            </p>
            <p className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
              {productCount}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Fiber, TJ box, ONU &amp; tools
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-indigo-600/10 text-indigo-700 flex items-center justify-center">
            <Package className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>
      </div>

      {/* Add Category Card */}
      <form
        onSubmit={handleAddCategory}
        className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
              <Tags className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Add New Expense Category
              </h2>
              <p className="text-xs text-slate-500">
                Choose Daily or Product expense type and add a clear category name
              </p>
            </div>
          </div>

          <div className="inline-flex w-full sm:w-auto rounded-xl p-1 bg-slate-100/90 border border-slate-200/80">
            {(['Daily', 'Product'] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setSelectedType(type)}
                className={`flex-1 sm:flex-none px-3.5 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  selectedType === type
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {type} Expense
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <label
              htmlFor="new-expense-category-name"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Category Name *
            </label>
            <input
              id="new-expense-category-name"
              type="text"
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
              disabled={!canAdd}
              placeholder={
                selectedType === 'Daily'
                  ? 'e.g. Technician Overtime Allowance'
                  : 'e.g. Media Converter & Splitter'
              }
              className="w-full px-3.5 py-2.5 min-h-[44px] text-sm rounded-xl border border-slate-200 bg-white/90 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-60"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={!canAdd}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 rounded-xl shadow-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add {selectedType} Category
            </button>
          </div>
        </div>
      </form>

      {/* Search & Category Lists */}
      <div className="space-y-4">
        <div className="relative w-full sm:max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search categories..."
            aria-label="Search expense categories"
            className="w-full pl-9 pr-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-xl border border-slate-200/90 bg-white/85 text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {CATEGORY_GROUPS.map((group) => {
            const list = expenseCategories[group.key];
            const filtered = normalizedSearch
              ? list.filter((item) =>
                  item.toLowerCase().includes(normalizedSearch),
                )
              : list;
            const GroupIcon = group.Icon;

            return (
              <section
                key={group.key}
                className="glass-panel rounded-2xl p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${group.iconBgClass}`}
                    >
                      <GroupIcon className="w-5 h-5" />
                    </span>
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        {group.title}
                      </h2>
                      <p className="font-bengali text-xs text-slate-500">
                        {group.subtitle}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-mono font-semibold border ${group.badgeClass}`}
                  >
                    {list.length}
                  </span>
                </div>

                {filtered.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
                    No {group.type.toLowerCase()} categories match "{search}".
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-200/70">
                    {filtered.map((name, idx) => {
                      const rowKey = `${group.type}:${name}`;
                      const isEditing = editingKey === rowKey;
                      const count = usageCounts.get(rowKey) ?? 0;
                      const isLastRemaining = list.length <= 1;

                      return (
                        <li
                          key={rowKey}
                          className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                        >
                          {isEditing ? (
                            <div className="flex items-center gap-2 w-full">
                              <input
                                type="text"
                                value={editValue}
                                onChange={(e) => setEditValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSaveEdit(group.type, name);
                                  } else if (e.key === 'Escape') {
                                    setEditingKey(null);
                                  }
                                }}
                                aria-label={`Rename ${name}`}
                                className="flex-1 min-w-0 px-3 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-sm rounded-lg border border-blue-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveEdit(group.type, name)}
                                title="Save category name"
                                className="p-2 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingKey(null)}
                                title="Cancel rename"
                                className="p-2 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
                                <span className="text-xs font-mono text-slate-400 w-5 shrink-0 tabular-nums">
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <span className="text-sm font-medium text-slate-800 break-words sm:truncate">
                                  {name}
                                </span>
                                {count > 0 && (
                                  <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0 tabular-nums">
                                    {count} used
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() => startEdit(group.type, name)}
                                    title={`Rename ${name}`}
                                    className="p-2 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                )}
                                {canDelete && (
                                  <button
                                    type="button"
                                    disabled={isLastRemaining}
                                    onClick={() => handleDelete(group.type, name)}
                                    title={
                                      isLastRemaining
                                        ? `Keep at least one ${group.type} category`
                                        : `Delete ${name}`
                                    }
                                    className="p-2 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-slate-400 transition-colors cursor-pointer disabled:cursor-not-allowed"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
};
