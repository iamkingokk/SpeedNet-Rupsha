import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Lock,
  Package,
  Receipt,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import { TODAY_ISO } from '../../data/seedData';
import type { ExpenseEntry, ExpenseType } from '../../types/isp';
import { formatBdt } from '../../utils/calculations';
import { formatDisplayDate, formatNumericDate } from '../../utils/dateFormat';
import { GlassDateInput } from '../common/GlassDateInput';

const PAYMENT_METHODS: ExpenseEntry['paymentMethod'][] = [
  'Cash',
  'bKash',
  'Nagad',
  'Bank Transfer',
];

export const ExpenseEntryPage: React.FC = () => {
  const {
    employees,
    expenseCategories,
    submitPendingExpense,
    appsScriptConfig,
    pushChangesNow,
  } = useIspStore();

  const activeStaffMembers = employees.filter((e) => e.status === 'Active');

  // Section 01: Staff Dropdown & Date (no mobile number field)
  const [selectedStaffId, setSelectedStaffId] = useState<string>('');
  const [expenseDate, setExpenseDate] = useState<string>(TODAY_ISO);

  // Section 02: Type & Category
  const [expenseType, setExpenseType] = useState<ExpenseType>('Daily');
  const [category, setCategory] = useState<string>(
    () => expenseCategories.daily[0] ?? 'Misc Field Expense',
  );

  // Section 03: Amount, Method & Particulars
  const [amount, setAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] =
    useState<ExpenseEntry['paymentMethod']>('Cash');
  const [reference, setReference] = useState<string>('');
  const [description, setDescription] = useState<string>('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submittedEntry, setSubmittedEntry] = useState<ExpenseEntry | null>(
    null,
  );
  const [sheetSyncStatus, setSheetSyncStatus] = useState<{
    state: 'idle' | 'syncing' | 'saved' | 'error' | 'unconnected';
    message: string;
  }>({ state: 'idle', message: '' });

  const selectedStaff =
    activeStaffMembers.find((s) => s.id === selectedStaffId) ?? null;

  const categories =
    expenseType === 'Product'
      ? expenseCategories.product
      : expenseCategories.daily;

  const effectiveCategory = categories.includes(category)
    ? category
    : (categories[0] ?? '');

  const numericAmount = Number(amount) > 0 ? Number(amount) : 0;

  const handleTypeSelect = (nextType: ExpenseType) => {
    setExpenseType(nextType);
    setCategory(
      nextType === 'Product'
        ? (expenseCategories.product[0] ?? '')
        : (expenseCategories.daily[0] ?? ''),
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!selectedStaff) {
      nextErrors.staff =
        'স্টাফের নাম সিলেক্ট করুন (Please select a staff member)';
    }
    if (!expenseDate) {
      nextErrors.expenseDate =
        'খরচের তারিখ নির্বাচন করুন (Expense date is required)';
    }
    const parsedAmt = Number(amount);
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      nextErrors.amount =
        'সঠিক টাকার পরিমাণ দিন (Enter an amount greater than ৳ 0)';
    }
    if (!description.trim()) {
      nextErrors.description =
        'খরচের বিবরণ লিখুন (Expense purpose / details are required)';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    const created = submitPendingExpense({
      date: expenseDate,
      type: expenseType,
      category: effectiveCategory,
      description: description.trim(),
      amount: parsedAmt,
      paymentMethod,
      submittedBy: `${selectedStaff!.fullName} (${selectedStaff!.designation})`,
      reference: reference.trim() || undefined,
    });

    setSubmittedEntry(created);
    setAmount('');
    setReference('');
    setDescription('');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (appsScriptConfig.webAppUrl) {
      setSheetSyncStatus({
        state: 'syncing',
        message: 'Google Sheet-এ সেভ হচ্ছে… পেজ রিফ্রেশ করবেন না।',
      });
      void pushChangesNow({
        mergeRemoteExpenses: true,
        onlyTabs: ['Expenses'],
      }).then((res) => {
        if (res.ok) {
          const expenseCount = res.counts?.Expenses;
          setSheetSyncStatus({
            state: 'saved',
            message:
              expenseCount !== undefined
                ? `Google Sheet-এ সফলভাবে সেভ হয়েছে (মোট Expenses: ${expenseCount})।`
                : 'Google Sheet-এ সফলভাবে সেভ হয়েছে।',
          });
        } else {
          setSheetSyncStatus({
            state: 'error',
            message: res.message,
          });
        }
      });
    } else {
      setSheetSyncStatus({
        state: 'unconnected',
        message:
          'এই ডিভাইসে Google Sheet সংযোগ সাময়িকভাবে বিচ্ছিন্ন রয়েছে — আবেদনটি শুধু এই ডিভাইসে সেভ হয়েছে।',
      });
    }
  };

  const handleRetrySheetSync = async () => {
    setSheetSyncStatus({
      state: 'syncing',
      message: 'Google Sheet-এ আবার সেভ করা হচ্ছে…',
    });
    const res = await pushChangesNow({
      mergeRemoteExpenses: true,
      onlyTabs: ['Expenses'],
    });
    if (res.ok) {
      const expenseCount = res.counts?.Expenses;
      setSheetSyncStatus({
        state: 'saved',
        message:
          expenseCount !== undefined
            ? `Google Sheet-এ সফলভাবে সেভ হয়েছে (মোট Expenses: ${expenseCount})।`
            : 'Google Sheet-এ সফলভাবে সেভ হয়েছে।',
      });
    } else {
      setSheetSyncStatus({
        state: 'error',
        message: res.message,
      });
    }
  };

  const resetForm = () => {
    setSelectedStaffId('');
    setExpenseDate(TODAY_ISO);
    setExpenseType('Daily');
    setCategory(expenseCategories.daily[0] ?? '');
    setAmount('');
    setPaymentMethod('Cash');
    setReference('');
    setDescription('');
    setErrors({});
    setSubmittedEntry(null);
    setSheetSyncStatus({ state: 'idle', message: '' });
  };

  return (
    <main className="min-h-[calc(100vh-4rem)] pb-6">
      <div className="max-w-[1160px] mx-auto px-3 sm:px-6 pt-3">
        {/* Refined Glossy Hero Banner */}
        <section className="rounded-2xl sm:rounded-3xl glass-hero text-white px-4 sm:px-7 py-4 sm:py-5 mb-4 relative overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="font-bengali text-xs font-semibold text-sky-200 tracking-wide mb-1.5">
                SPEEDNET RUPSHA · এক্সপেন্স রিকুয়েস্ট পোর্টাল
              </p>
              <h1 className="font-bengali text-xl sm:text-3xl font-bold leading-snug tracking-tight [text-wrap:balance]">
                দৈনিক ও প্রোডাক্ট{' '}
                <span className="text-sky-300">খরচের ডিজিটাল ভাউচার</span>
              </h1>
              <p className="font-bengali text-xs sm:text-sm text-slate-200/90 mt-1.5 leading-relaxed">
                স্টাফ সিলেক্ট করে খরচের তথ্য জমা দিন। ফান্ডিং সোর্স এবং ফান্ড
                ডিস্ট্রিবিউশন এই পেজ থেকে লকড থাকবে—আবেদনটি সরাসরি{' '}
                <strong className="text-white">Expense Approval</strong>-এ পেন্ডিং
                হিসেবে জমা হবে।
              </p>
            </div>

            {/* Clean 3-step Flow Summary inside Hero */}
            <div className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-3 gap-2.5 lg:w-[370px] shrink-0 text-xs">
              <div className="min-w-[138px] sm:min-w-0 shrink-0 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-3 sm:p-2.5">
                <p className="font-mono text-xs sm:text-[11px] text-sky-300 font-bold">
                  STEP 01
                </p>
                <p className="font-semibold text-white mt-0.5">Staff Entry</p>
                <p className="text-xs sm:text-[11px] text-slate-300">
                  Submit voucher
                </p>
              </div>
              <div className="min-w-[138px] sm:min-w-0 shrink-0 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-3 sm:p-2.5">
                <p className="font-mono text-xs sm:text-[11px] text-amber-300 font-bold">
                  STEP 02
                </p>
                <p className="font-semibold text-white mt-0.5">Pending Queue</p>
                <p className="text-xs sm:text-[11px] text-slate-300">
                  Admin review
                </p>
              </div>
              <div className="min-w-[138px] sm:min-w-0 shrink-0 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-3 sm:p-2.5">
                <p className="font-mono text-xs sm:text-[11px] text-emerald-300 font-bold">
                  STEP 03
                </p>
                <p className="font-semibold text-white mt-0.5">Distribute</p>
                <p className="text-xs sm:text-[11px] text-slate-300">
                  Assign funding
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Post-Submit Confirmation Card */}
        {submittedEntry && (
          <section
            aria-live="polite"
            data-testid="expense-submit-confirmation"
            className="mb-4 rounded-2xl glass-panel border-emerald-300/80 bg-emerald-50/75 p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 font-bengali">
                    খরচের আবেদন সফলভাবে জমা হয়েছে! ({submittedEntry.requestId})
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-700 mt-0.5">
                    <strong>{submittedEntry.submittedBy}</strong> —{' '}
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {formatBdt(submittedEntry.amount)}
                    </span>{' '}
                    ({submittedEntry.category},{' '}
                    {formatDisplayDate(submittedEntry.date)}) সরাসরি{' '}
                    <strong className="text-amber-800">Expense Approval</strong>{' '}
                    তালিকায় জমা হয়েছে।
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={resetForm}
                className="w-full sm:w-auto px-4 py-2.5 min-h-[42px] sm:min-h-0 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                New Entry
              </button>
            </div>

            {sheetSyncStatus.state !== 'idle' && (
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs font-medium flex flex-wrap items-center justify-between gap-2 border ${
                  sheetSyncStatus.state === 'syncing'
                    ? 'bg-blue-50/90 border-blue-200 text-blue-900'
                    : sheetSyncStatus.state === 'saved'
                      ? 'bg-white/85 border-emerald-200 text-emerald-800'
                      : sheetSyncStatus.state === 'error'
                        ? 'bg-rose-50/95 border-rose-200 text-rose-800'
                        : 'bg-amber-50/95 border-amber-200 text-amber-900'
                }`}
              >
                <span className="inline-flex items-center gap-2 font-bengali">
                  {sheetSyncStatus.state === 'syncing' ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-600 shrink-0" />
                  ) : sheetSyncStatus.state === 'saved' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  )}
                  <span>{sheetSyncStatus.message}</span>
                </span>
                {sheetSyncStatus.state === 'error' && (
                  <button
                    type="button"
                    onClick={handleRetrySheetSync}
                    className="px-3.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Retry Sync
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        {/* 2-Column Glossy Workspace: Form (Left) + Live Voucher Slip Preview (Right) */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
        >
          {/* LEFT 7 COLS: Main Frosted Glass Expense Entry Form */}
          <fieldset className="lg:col-span-7 glass-panel rounded-3xl p-4 sm:p-6 space-y-4 min-w-0 border-0">
            {/* STEP 01: Staff Dropdown & Expense Date */}
            <section aria-labelledby="exp-sec-01-title">
              <div className="flex items-center gap-3 mb-3">
                <span className="w-7 h-7 rounded-xl bg-blue-600/10 text-blue-700 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                  01
                </span>
                <div>
                  <h2
                    id="exp-sec-01-title"
                    className="font-bengali text-base font-bold text-slate-900"
                  >
                    স্টাফ নির্বাচন ও খরচের তারিখ
                  </h2>
                  <p className="font-bengali text-xs text-slate-500">
                    ড্রপডাউন থেকে স্টাফের নাম এবং খরচের তারিখ সিলেক্ট করুন
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                <div>
                  <div className="flex items-center justify-between gap-2 min-h-[22px] mb-1.5">
                    <label
                      htmlFor="exp-form-staff"
                      className="font-bengali text-sm font-semibold text-slate-800"
                    >
                      স্টাফের নাম (Staff Name){' '}
                      <span className="text-rose-600">*</span>
                    </label>
                  </div>
                  <div className="relative">
                    <UserCheck
                      className="w-4 h-4 text-blue-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <select
                      id="exp-form-staff"
                      value={selectedStaffId}
                      onChange={(e) => setSelectedStaffId(e.target.value)}
                      className={`w-full h-[44px] sm:h-[38px] pl-10 pr-4 text-sm font-medium rounded-xl glass-input cursor-pointer ${
                        errors.staff ? 'border-rose-400' : ''
                      }`}
                    >
                      <option value="">-- Select Staff Member --</option>
                      {activeStaffMembers.map((member) => (
                        <option key={member.id} value={member.id}>
                          {member.fullName} — {member.designation}
                        </option>
                      ))}
                    </select>
                  </div>
                  {errors.staff && (
                    <p className="text-xs text-rose-600 mt-1">{errors.staff}</p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 min-h-[22px] mb-1.5">
                    <label
                      htmlFor="exp-form-date"
                      className="font-bengali text-sm font-semibold text-slate-800"
                    >
                      খরচের তারিখ <span className="text-rose-600">*</span>
                    </label>
                    <span className="text-xs font-mono text-slate-400">
                      DD-MM-YYYY
                    </span>
                  </div>
                  <GlassDateInput
                    id="exp-form-date"
                    value={expenseDate}
                    onChange={setExpenseDate}
                    hasError={Boolean(errors.expenseDate)}
                    placeholder="dd-mm-yyyy"
                    className="w-full"
                  />
                  {errors.expenseDate && (
                    <p className="text-xs text-rose-600 mt-1">
                      {errors.expenseDate}
                    </p>
                  )}
                </div>
              </div>
            </section>

            {/* STEP 02: Expense Type & Category */}
            <section
              aria-labelledby="exp-sec-02-title"
              className="pt-4 border-t border-white/70"
            >
              <div className="flex items-center gap-3 mb-3">
                <span className="w-7 h-7 rounded-xl bg-blue-600/10 text-blue-700 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                  02
                </span>
                <div>
                  <h2
                    id="exp-sec-02-title"
                    className="font-bengali text-base font-bold text-slate-900"
                  >
                    খরচের ধরন ও ক্যাটাগরি
                  </h2>
                  <p className="font-bengali text-xs text-slate-500">
                    দৈনিক অপারেশনাল খরচ নাকি প্রোডাক্ট ক্রয় তা নির্বাচন করুন
                  </p>
                </div>
              </div>

              <div
                role="radiogroup"
                aria-label="Expense type"
                className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3"
              >
                {(
                  [
                    {
                      type: 'Daily' as ExpenseType,
                      title: 'Daily Expense',
                      titleBn: 'দৈনিক অপারেশনাল খরচ',
                      desc: 'Fuel, transport, snacks, utilities & field ops',
                      icon: Receipt,
                      activeRing:
                        'border-blue-500/80 bg-blue-50/75 ring-1 ring-blue-500/60',
                      iconBg: 'bg-blue-600/10 text-blue-700',
                    },
                    {
                      type: 'Product' as ExpenseType,
                      title: 'Product Expense',
                      titleBn: 'প্রোডাক্ট ও হার্ডওয়্যার ক্রয়',
                      desc: 'Fiber cable, TJ box, patch cord & ONU stock',
                      icon: Package,
                      activeRing:
                        'border-amber-500/80 bg-amber-50/75 ring-1 ring-amber-500/60',
                      iconBg: 'bg-amber-500/15 text-amber-700',
                    },
                  ] as const
                ).map((option) => {
                  const Icon = option.icon;
                  const isSelected = expenseType === option.type;
                  return (
                    <button
                      key={option.type}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => handleTypeSelect(option.type)}
                      className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                        isSelected
                          ? `${option.activeRing} backdrop-blur-md shadow-sm`
                          : 'glass-subpanel hover:bg-white/75'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span
                          className={`w-8 h-8 rounded-xl flex items-center justify-center ${option.iconBg}`}
                        >
                          <Icon className="w-4 h-4" aria-hidden="true" />
                        </span>
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center border transition-colors ${
                            isSelected
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                          aria-hidden="true"
                        >
                          {isSelected && (
                            <Check className="w-3 h-3 stroke-[3]" />
                          )}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-900">
                        {option.title}
                      </p>
                      <p className="font-bengali text-xs font-semibold text-slate-700 mt-0.5">
                        {option.titleBn}
                      </p>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        {option.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div>
                <label
                  htmlFor="exp-form-category"
                  className="block font-bengali text-sm font-semibold text-slate-800 mb-1"
                >
                  ক্যাটাগরি (Category) <span className="text-rose-600">*</span>
                </label>
                <select
                  id="exp-form-category"
                  value={effectiveCategory}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm font-medium rounded-xl glass-input cursor-pointer"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </section>

            {/* STEP 03: Amount, Payment Preference & Description */}
            <section
              aria-labelledby="exp-sec-03-title"
              className="pt-4 border-t border-white/70"
            >
              <div className="flex items-center gap-3 mb-3">
                <span className="w-7 h-7 rounded-xl bg-blue-600/10 text-blue-700 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                  03
                </span>
                <div>
                  <h2
                    id="exp-sec-03-title"
                    className="font-bengali text-base font-bold text-slate-900"
                  >
                    খরচের পরিমাণ ও বিবরণ
                  </h2>
                  <p className="font-bengali text-xs text-slate-500">
                    টাকার পরিমাণ, পেমেন্ট মাধ্যম এবং কাজের বিবরণ উল্লেখ করুন
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="exp-form-amount"
                      className="block font-bengali text-sm font-semibold text-slate-800 mb-1"
                    >
                      খরচের পরিমাণ (৳ BDT){' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 font-bold text-sm">
                        ৳
                      </span>
                      <input
                        id="exp-form-amount"
                        type="number"
                        min="1"
                        step="1"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="0"
                        className={`w-full pl-9 pr-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-base font-mono font-bold rounded-xl glass-input tabular-nums ${
                          errors.amount ? 'border-rose-400' : ''
                        }`}
                      />
                    </div>
                    {errors.amount && (
                      <p className="text-xs text-rose-600 mt-1">
                        {errors.amount}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="exp-form-ref"
                      className="block font-bengali text-sm font-semibold text-slate-800 mb-1"
                    >
                      ভাউচার / মেমো রেফারেন্স{' '}
                      <span className="text-xs font-normal text-slate-400">
                        (ঐচ্ছিক)
                      </span>
                    </label>
                    <div className="relative">
                      <FileText
                        className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="exp-form-ref"
                        type="text"
                        value={reference}
                        onChange={(e) => setReference(e.target.value)}
                        placeholder="e.g. VOC-1126"
                        className="w-full pl-10 pr-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm font-mono rounded-xl glass-input"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <p className="font-bengali text-sm font-semibold text-slate-800 mb-1.5">
                    পেমেন্ট মাধ্যম (Preferred Payment Method)
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {PAYMENT_METHODS.map((method) => {
                      const active = paymentMethod === method;
                      return (
                        <button
                          key={method}
                          type="button"
                          onClick={() => setPaymentMethod(method)}
                          className={`py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap ${
                            active
                              ? 'border-blue-500/80 bg-blue-50/80 text-blue-700 shadow-sm'
                              : 'glass-subpanel text-slate-700 hover:bg-white/75'
                          }`}
                        >
                          {method}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="exp-form-desc"
                    className="block font-bengali text-sm font-semibold text-slate-800 mb-1"
                  >
                    খরচের বিস্তারিত বিবরণ (Description){' '}
                    <span className="text-rose-600">*</span>
                  </label>
                  <textarea
                    id="exp-form-desc"
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="যেমন: রূপসা বাজার জোনে নতুন সংযোগ ও ফল্ট রিপেয়ারের জন্য টেকনিশিয়ানের বাইক ফুয়েল"
                    className={`w-full px-4 py-2 text-sm rounded-xl glass-input ${
                      errors.description ? 'border-rose-400' : ''
                    }`}
                  />
                  {errors.description && (
                    <p className="text-xs text-rose-600 mt-1">
                      {errors.description}
                    </p>
                  )}
                </div>
              </div>
            </section>
          </fieldset>

          {/* RIGHT 5 COLS: Sticky Live Digital Voucher Preview + Locked Governance + Submit */}
          <aside className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
            <div className="glass-panel rounded-3xl p-4 sm:p-5 space-y-4">
              {/* Voucher Top Strip */}
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200/70">
                <div>
                  <p className="text-xs font-bold tracking-wider uppercase text-blue-700">
                    Live Voucher Preview
                  </p>
                  <h2 className="font-bengali text-lg font-bold text-slate-900 mt-0.5">
                    খরচের আবেদন স্লিপ
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800">
                  <Clock className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                  Pending
                </span>
              </div>

              {/* Highlighted Requested Amount Display */}
              <div className="rounded-2xl glass-summary p-4 text-center">
                <p className="font-bengali text-xs font-semibold text-blue-900/80">
                  আবেদনকৃত খরচের পরিমাণ (Requested Amount)
                </p>
                <p
                  data-testid="voucher-preview-amount"
                  className="font-mono text-3xl sm:text-4xl font-extrabold text-blue-700 mt-1 tabular-nums"
                >
                  {formatBdt(numericAmount)}
                </p>
                <p className="text-xs text-slate-600 mt-1 tabular-nums">
                  {formatNumericDate(expenseDate)} ·{' '}
                  {formatDisplayDate(expenseDate)}
                </p>
              </div>

              {/* Structured Key-Value Summary Rows */}
              <dl className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-500 flex items-center gap-1.5 shrink-0">
                    <UserCheck className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    Staff Member
                  </dt>
                  <dd className="font-semibold text-slate-900 text-right break-words">
                    {selectedStaff ? selectedStaff.fullName : 'Not selected yet'}
                  </dd>
                </div>
                {selectedStaff && (
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500 pl-5">Designation</dt>
                    <dd className="text-slate-600 font-medium text-right">
                      {selectedStaff.designation}
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-500 flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    Type &amp; Category
                  </dt>
                  <dd className="font-semibold text-slate-900 text-right">
                    {expenseType} · {category}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-500 flex items-center gap-1.5">
                    <Wallet className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    Preferred Method
                  </dt>
                  <dd className="font-semibold text-slate-900 text-right">
                    {paymentMethod}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-500 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    Expense Date
                  </dt>
                  <dd className="font-semibold text-slate-900 text-right tabular-nums">
                    {formatDisplayDate(expenseDate)}
                  </dd>
                </div>
                <div className="pt-3 border-t border-slate-200/70 flex items-center justify-between gap-3">
                  <dt className="text-slate-500 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                    Funding Source
                  </dt>
                  <dd className="font-semibold text-amber-800 text-right">
                    Assigned in Expense Approval
                  </dd>
                </div>
              </dl>

              {/* Compact Governance Note */}
              <div className="rounded-2xl glass-subpanel p-3.5 flex items-start gap-2.5 text-xs">
                <ShieldCheck
                  className="w-4 h-4 text-blue-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p className="font-bengali text-slate-600 leading-relaxed">
                  সাবমিট করার পর আবেদনটি{' '}
                  <strong className="text-slate-900">
                    Expense Management → Expense Approval
                  </strong>{' '}
                  পেজে Pending হিসেবে যাবে। যে ফান্ডে ব্যালেন্স আছে অ্যাডমিন
                  সেখান থেকে Distribute করবেন।
                </p>
              </div>

              {/* Primary Submit CTA */}
              <button
                type="submit"
                data-testid="submit-expense-request-btn"
                className="w-full py-3.5 min-h-[48px] px-5 rounded-2xl font-bengali font-bold text-sm sm:text-base flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 glass-btn-primary text-white cursor-pointer"
              >
                <span>খরচের আবেদন জমা দিন (Submit Pending)</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
          </aside>
        </form>
      </div>
    </main>
  );
};
