import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Phone,
  Receipt,
  RefreshCw,
  User,
  Users,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import { INTERNET_PACKAGES, TODAY_ISO } from '../../data/seedData';
import type { Customer } from '../../types/isp';
import { calculateRegistrationBill, formatBdt } from '../../utils/calculations';
import { formatDisplayDate, formatNumericDate } from '../../utils/dateFormat';
import { GlassDateInput } from '../common/GlassDateInput';

function formatReadableDate(iso: string): string {
  if (!iso) return 'Not selected';
  return `${formatNumericDate(iso)} · ${formatDisplayDate(iso)}`;
}

export const RegistrationPage: React.FC = () => {
  const {
    registerCustomer,
    appsScriptConfig,
    pushChangesNow,
    setAppsScriptModalOpen,
    canAccessModule,
    isPortalAuthenticated,
  } = useIspStore();

  // Section 01: Applicant info
  const [fullName, setFullName] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [alternateNumber, setAlternateNumber] = useState('');
  const [address, setAddress] = useState('');

  // Section 02: Package & Billing duration (fixed 1 month)
  const [selectedPkgId, setSelectedPkgId] = useState<string>(
    INTERNET_PACKAGES[0].id,
  );
  const billingMonths = 1 as const;

  // Section 03: Date & Service Charge
  const [applicationDate] = useState<string>(TODAY_ISO);
  const [connectionDate, setConnectionDate] = useState<string>(TODAY_ISO);
  const [serviceCharge, setServiceCharge] = useState<string>('500');
  const [reference, setReference] = useState<string>('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submittedCustomer, setSubmittedCustomer] = useState<Customer | null>(
    null,
  );
  const [sheetSyncStatus, setSheetSyncStatus] = useState<{
    state: 'idle' | 'syncing' | 'saved' | 'error' | 'unconnected';
    message: string;
  }>({ state: 'idle', message: '' });
  const isSubmittingRef = useRef(false);

  const selectedPackage = useMemo(
    () =>
      INTERNET_PACKAGES.find((p) => p.id === selectedPkgId) ??
      INTERNET_PACKAGES[0],
    [selectedPkgId],
  );

  const bill = useMemo(
    () =>
      calculateRegistrationBill(
        selectedPackage.monthlyPrice,
        billingMonths,
        Number(serviceCharge) || 0,
      ),
    [selectedPackage.monthlyPrice, billingMonths, serviceCharge],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;

    const nextErrors: Record<string, string> = {};
    if (!fullName.trim()) {
      nextErrors.fullName = 'গ্রাহকের পূর্ণ নাম লিখুন (Full name is required)';
    }
    if (!whatsappNumber.trim() || whatsappNumber.trim().length < 10) {
      nextErrors.whatsappNumber =
        'সঠিক হোয়াটসঅ্যাপ মোবাইল নম্বর দিন (Valid WhatsApp number required)';
    }
    if (!address.trim()) {
      nextErrors.address =
        'সংযোগের পূর্ণাঙ্গ ঠিকানা লিখুন (Full address is required)';
    }
    if (!connectionDate) {
      nextErrors.connectionDate =
        'সংযোগ নেওয়ার তারিখ নির্বাচন করুন (Connection date is required)';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    isSubmittingRef.current = true;
    try {
      setErrors({});
      const created = registerCustomer({
        fullName: fullName.trim(),
        whatsappNumber: whatsappNumber.trim(),
        alternateNumber: alternateNumber.trim() || undefined,
        address: address.trim(),
        packageId: selectedPackage.id,
        packageName: selectedPackage.name,
        speedMbps: selectedPackage.speedMbps,
        monthlyBill: selectedPackage.monthlyPrice,
        billingMonths,
        connectionDate,
        applicationDate,
        serviceCharge: Math.max(0, Number(serviceCharge) || 0),
        reference: reference.trim() || undefined,
        preAssignedMaterials: null,
      });

      setSubmittedCustomer(created);
      // Clear form fields immediately so a double-tap or returning to the form cannot re-submit duplicates
      setFullName('');
      setWhatsappNumber('');
      setAlternateNumber('');
      setAddress('');
      setSelectedPkgId(INTERNET_PACKAGES[0].id);
      setConnectionDate(TODAY_ISO);
      setServiceCharge('500');
      setReference('');
      window.scrollTo({ top: 0, behavior: 'smooth' });

      if (appsScriptConfig.webAppUrl) {
      setSheetSyncStatus({
        state: 'syncing',
        message: 'Google Sheet-এ সেভ হচ্ছে… পেজ রিফ্রেশ করবেন না।',
      });
      void pushChangesNow({
        mergeRemoteCustomers: true,
        onlyTabs: ['Customers', 'Connection_Schedule'],
      }).then((res) => {
        if (res.ok) {
          const customerCount = res.counts?.Customers;
          setSheetSyncStatus({
            state: 'saved',
            message:
              customerCount !== undefined
                ? `Google Sheet-এ সফলভাবে সেভ হয়েছে (মোট Customers: ${customerCount})।`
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
          'এই ডিভাইসে Google Sheet সংযোগ সাময়িকভাবে বিচ্ছিন্ন রয়েছে — আবেদনটি শুধু এই ডিভাইসে সেভ হয়েছে। Database সেটিংস থেকে পুনরায় সংযোগ চালু করুন।',
      });
    }
    } finally {
      setTimeout(() => {
        isSubmittingRef.current = false;
      }, 600);
    }
  };

  const handleRetrySheetSync = async () => {
    setSheetSyncStatus({
      state: 'syncing',
      message: 'Google Sheet-এ আবার সেভ করা হচ্ছে…',
    });
    const res = await pushChangesNow({
      mergeRemoteCustomers: true,
      onlyTabs: ['Customers', 'Connection_Schedule'],
    });
    if (res.ok) {
      const customerCount = res.counts?.Customers;
      setSheetSyncStatus({
        state: 'saved',
        message:
          customerCount !== undefined
            ? `Google Sheet-এ সফলভাবে সেভ হয়েছে (মোট Customers: ${customerCount})।`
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
    setFullName('');
    setWhatsappNumber('');
    setAlternateNumber('');
    setAddress('');
    setSelectedPkgId(INTERNET_PACKAGES[0].id);
    setConnectionDate(TODAY_ISO);
    setServiceCharge('500');
    setReference('');
    setErrors({});
    setSubmittedCustomer(null);
    setSheetSyncStatus({ state: 'idle', message: '' });
  };

  return (
    <main className="min-h-[calc(100vh-4rem)] pb-6">
      <div className="max-w-[960px] mx-auto px-3 sm:px-6 pt-3">
        {/* Portal Sub-Header Contact Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 pb-2.5 border-b border-white/60">
          <div className="font-bengali">
            <p className="text-xs font-bold tracking-wide text-blue-800">
              SPEEDNET RUPSHA · নতুন ইন্টারনেট সংযোগ পোর্টাল
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              ১০০% অপটিক্যাল ফাইবার ব্রডব্যান্ড · রূপসা, খুলনা
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-700 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
              <span className="font-bengali text-slate-500">হটলাইন:</span>
              <span className="font-mono font-semibold text-slate-900">
                09639227045
              </span>
            </span>
            <span className="text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MessageCircle
                className="w-3.5 h-3.5 text-emerald-600"
                aria-hidden="true"
              />
              <span className="font-bengali text-slate-500">হোয়াটসঅ্যাপ:</span>
              <span className="font-mono font-semibold text-emerald-700">
                01986068012
              </span>
            </span>
          </div>
        </div>

        {/* Translucent Glossy Glass Hero Banner */}
        <section className="rounded-2xl sm:rounded-3xl glass-hero text-white px-4 sm:px-7 py-4 sm:py-5 mb-3.5">
          <p className="font-bengali text-xs font-medium text-sky-200 mb-1.5">
            ১০০% অপটিক্যাল ফাইবার সংযোগ · রূপসা
          </p>
          <h1 className="font-bengali text-xl sm:text-3xl font-bold leading-snug tracking-tight max-w-2xl [text-wrap:balance]">
            বাসা বা অফিসের জন্য নিন{' '}
            <span className="text-sky-300">আল্ট্রা-ফাস্ট ফাইবার ইন্টারনেট</span>
          </h1>
          <p className="font-bengali text-xs sm:text-sm text-slate-200/90 mt-1.5 max-w-2xl leading-relaxed">
            কোনো ঝামেলা ছাড়াই অনলাইনে ফরম পূরণ করুন। আমাদের টেকনিশিয়ান টিম ২৪
            ঘণ্টার মধ্যে সরাসরি সংযোগ স্থাপন করে দিবে।
          </p>
          <div className="mt-3 pt-3 border-t border-white/15 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-sky-100 font-bengali">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2
                className="w-3.5 h-3.5 text-sky-300 shrink-0"
                aria-hidden="true"
              />
              ২৪ ঘণ্টার মধ্যে সংযোগ
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2
                className="w-3.5 h-3.5 text-sky-300 shrink-0"
                aria-hidden="true"
              />
              বাফারলেস 4K স্ট্রিমিং
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2
                className="w-3.5 h-3.5 text-sky-300 shrink-0"
                aria-hidden="true"
              />
              সার্বক্ষণিক হেল্পলাইন সাপোর্ট
            </span>
          </div>
        </section>

        {/* Post-Submit Confirmation Card */}
        {submittedCustomer && (
          <section
            aria-live="polite"
            className="mb-3.5 rounded-2xl glass-panel border-emerald-300/80 bg-emerald-50/70 p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="text-base font-bold text-emerald-950 font-bengali">
                    সংযোগ আবেদন সফলভাবে সম্পন্ন হয়েছে! ({submittedCustomer.workOrderId})
                  </h2>
                  <p className="text-sm text-emerald-800 mt-1 font-bengali">
                    <strong>{submittedCustomer.fullName}</strong> ({submittedCustomer.packageName}) — আপনার আবেদনটি পেন্ডিং অবস্থায় সংরক্ষিত হয়েছে।
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 shrink-0 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={resetForm}
                  className="w-full sm:w-auto px-4 py-2.5 min-h-[42px] sm:min-h-0 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 hover:bg-emerald-100 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  New Application
                </button>
              </div>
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
                {sheetSyncStatus.state === 'unconnected' &&
                  isPortalAuthenticated &&
                  canAccessModule('googleSheetsSync') && (
                    <button
                      type="button"
                      onClick={() => setAppsScriptModalOpen(true)}
                      className="px-3.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Connect Google Sheet
                    </button>
                  )}
              </div>
            )}
          </section>
        )}

        {/* Main Registration Form Container */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="glass-panel rounded-3xl p-4 sm:p-6 space-y-4"
        >
          {/* SECTION 01: Applicant Personal & Contact Info */}
          <section aria-labelledby="sec-01-title">
            <div className="flex items-start gap-3 mb-3">
              <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-700 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                01
              </span>
              <div>
                <h2
                  id="sec-01-title"
                  className="font-bengali text-base font-bold text-slate-900"
                >
                  আবেদনকারীর ব্যক্তিগত ও যোগাযোগের তথ্য
                </h2>
                <p className="font-bengali text-xs text-slate-500">
                  গ্রাহকের সঠিক নাম ও সংযোগের পূর্ণাঙ্গ ঠিকানা প্রদান করুন
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="reg-fullname"
                  className="block font-bengali text-sm font-semibold text-slate-800 mb-1"
                >
                  গ্রাহকের পূর্ণ নাম <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <User
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="যেমন: তানভীর আহমেদ (e.g. Tanvir Ahmed)"
                    className={`w-full pl-10 pr-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-xl border bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors ${
                      errors.fullName ? 'border-red-400' : 'border-slate-200'
                    }`}
                  />
                </div>
                {errors.fullName && (
                  <p className="text-xs text-red-600 mt-1">{errors.fullName}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="reg-whatsapp"
                    className="block font-bengali text-sm font-semibold text-slate-800 mb-1"
                  >
                    হোয়াটসঅ্যাপ নম্বর <span className="text-red-600">*</span>
                  </label>
                  <div className="relative">
                    <MessageCircle
                      className="w-4 h-4 text-emerald-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="reg-whatsapp"
                      type="tel"
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className={`w-full pl-10 pr-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm font-mono rounded-xl border bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors ${
                        errors.whatsappNumber
                          ? 'border-red-400'
                          : 'border-slate-200'
                      }`}
                    />
                  </div>
                  <p className="font-bengali text-xs text-slate-500 mt-1 leading-relaxed">
                    সংযোগের তারিখ ও চালান কপি এই নম্বরে জানানো হবে
                  </p>
                  {errors.whatsappNumber && (
                    <p className="text-xs text-red-600 mt-1">
                      {errors.whatsappNumber}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="reg-alt-phone"
                    className="block font-bengali text-sm font-semibold text-slate-800 mb-1"
                  >
                    বিকল্প জরুরি নম্বর{' '}
                    <span className="text-xs font-normal text-slate-400">
                      (ঐচ্ছিক)
                    </span>
                  </label>
                  <div className="relative">
                    <Phone
                      className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="reg-alt-phone"
                      type="tel"
                      value={alternateNumber}
                      onChange={(e) => setAlternateNumber(e.target.value)}
                      placeholder="অন্য কোনো সচল মোবাইল নম্বর"
                      className="w-full pl-10 pr-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm font-mono rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-address"
                  className="block font-bengali text-sm font-semibold text-slate-800 mb-1"
                >
                  সংযোগের পূর্ণাঙ্গ ঠিকানা ও এলাকা{' '}
                  <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <MapPin
                    className="w-4 h-4 text-rose-500 absolute left-3.5 top-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <textarea
                    id="reg-address"
                    rows={2}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="বাড়ি নম্বর, রোড, লেন বা এলাকার সুনির্দিষ্ট ল্যান্ডমার্ক (যেমন: রূপসা বাসস্ট্যান্ড সংলগ্ন)"
                    className={`w-full pl-10 pr-4 py-2 text-sm rounded-xl border bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors ${
                      errors.address ? 'border-red-400' : 'border-slate-200'
                    }`}
                  />
                </div>
                {errors.address && (
                  <p className="text-xs text-red-600 mt-1">{errors.address}</p>
                )}
              </div>
            </div>
          </section>

          {/* SECTION 02: Internet Package Selection */}
          <section
            aria-labelledby="sec-02-title"
            className="pt-4 border-t border-slate-200/70"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-700 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                  02
                </span>
                <div>
                  <h2
                    id="sec-02-title"
                    className="font-bengali text-base font-bold text-slate-900"
                  >
                    ইন্টারনেট প্যাকেজ নির্বাচন করুন
                  </h2>
                  <p className="font-bengali text-xs text-slate-500">
                    আপনার প্রয়োজন অনুযায়ী পছন্দসই গতির প্যাকেজ সিলেক্ট করুন
                  </p>
                </div>
              </div>
              <span className="font-bengali text-xs font-semibold text-blue-700">
                আনলিমিটেড ডাটা · ২৪/৭ সাপোর্ট
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="Internet packages"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5"
            >
              {INTERNET_PACKAGES.map((pkg) => {
                const isSelected = pkg.id === selectedPkgId;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setSelectedPkgId(pkg.id)}
                    className={`relative text-left p-3.5 rounded-2xl border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      isSelected
                        ? 'border-blue-500/80 bg-blue-50/65 backdrop-blur-md ring-1 ring-blue-500/70 shadow-sm'
                        : 'glass-subpanel hover:bg-white/75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <span
                        className="font-semibold tracking-wide"
                        style={{ color: pkg.accentColor }}
                      >
                        {pkg.code}
                        {pkg.popular ? ' · জনপ্রিয়' : ''}
                      </span>
                      <span className="font-mono font-semibold text-slate-600 tabular-nums">
                        {pkg.speedLabel}
                      </span>
                    </div>
                    <p className="text-base font-bold text-slate-900">
                      {pkg.name}
                    </p>
                    <p className="font-bengali text-xs text-slate-500 mt-0.5 leading-snug">
                      {pkg.descriptionBn}
                    </p>
                    <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex items-center justify-between">
                      <p className="font-mono font-bold text-base text-slate-900 tabular-nums">
                        {formatBdt(pkg.monthlyPrice)}{' '}
                        <span className="font-bengali text-xs font-normal text-slate-500">
                          /মাস
                        </span>
                      </p>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center border transition-colors ${
                          isSelected
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                        aria-hidden="true"
                      >
                        {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Billing Duration (Fixed 1 Month) */}
            <div className="mt-3">
              <p className="font-bengali text-xs font-semibold text-slate-700 mb-1.5">
                বিলিং সময়কাল (মাস)
              </p>
              <div className="flex items-center justify-between py-2 px-3.5 rounded-xl text-sm font-bengali font-semibold border border-blue-500/80 bg-blue-50/75 text-blue-700 shadow-sm">
                <span className="inline-flex items-center gap-2">
                  <span
                    className="w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0"
                    aria-hidden="true"
                  >
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                  ১ মাস
                </span>
                <span className="text-xs font-normal text-blue-600">
                  মাসিক বিলিং চক্র
                </span>
              </div>
            </div>
          </section>

          {/* SECTION 03: Application Date, Connection Date, Service Charge & Reference */}
          <section
            aria-labelledby="sec-03-title"
            className="pt-4 border-t border-slate-200/70"
          >
            <div className="flex items-start gap-3 mb-3">
              <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-700 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                03
              </span>
              <div>
                <h2
                  id="sec-03-title"
                  className="font-bengali text-base font-bold text-slate-900"
                >
                  সংযোগের তারিখ ও রেফারেন্স
                </h2>
                <p className="font-bengali text-xs text-slate-500">
                  আবেদনের তারিখ, সংযোগ নেওয়ার তারিখ, সার্ভিস চার্জ ও রেফারেন্স তথ্য দিন
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* 1st: Application Date */}
              <div>
                <div className="flex items-center justify-between gap-2 min-h-[22px] mb-1">
                  <label
                    htmlFor="reg-app-date"
                    className="font-bengali text-sm font-semibold text-slate-800"
                  >
                    আবেদনের তারিখ
                  </label>
                </div>
                <div className="relative">
                  <Calendar
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-app-date"
                    type="text"
                    readOnly
                    value={formatDisplayDate(applicationDate)}
                    className="w-full min-h-[44px] sm:min-h-0 sm:h-[38px] py-2.5 sm:py-2 pl-10 pr-4 text-sm font-medium rounded-xl border border-slate-200 bg-slate-100/80 text-slate-700 cursor-not-allowed tabular-nums"
                  />
                </div>
                <p className="text-xs text-slate-500 mt-1 tabular-nums">
                  {formatReadableDate(applicationDate)}
                </p>
              </div>

              {/* 2nd: Connection Date * */}
              <div>
                <div className="flex items-center justify-between gap-2 min-h-[22px] mb-1">
                  <label
                    htmlFor="reg-conn-date"
                    className="font-bengali text-sm font-semibold text-slate-800"
                  >
                    সংযোগ নেওয়ার তারিখ <span className="text-red-600">*</span>
                  </label>
                  <span className="text-xs font-mono text-slate-400">
                    DD-MM-YYYY
                  </span>
                </div>
                <GlassDateInput
                  id="reg-conn-date"
                  value={connectionDate}
                  onChange={setConnectionDate}
                  hasError={Boolean(errors.connectionDate)}
                  placeholder="dd-mm-yyyy"
                  className="w-full"
                />
                <p className="text-xs text-blue-700 mt-1 tabular-nums">
                  {formatReadableDate(connectionDate)}
                </p>
                {errors.connectionDate && (
                  <p className="text-xs text-red-600 mt-1">
                    {errors.connectionDate}
                  </p>
                )}
              </div>

              {/* 3rd: Service Charge (default 500) */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="reg-service-charge"
                    className="font-bengali text-sm font-semibold text-slate-800"
                  >
                    সার্ভিস / ইন্সটলেশন চার্জ (৳)
                  </label>
                  <button
                    type="button"
                    onClick={() => setServiceCharge('0')}
                    className="py-1 text-xs font-bengali font-semibold text-emerald-700 hover:text-emerald-800 underline underline-offset-2 cursor-pointer"
                  >
                    চার্জ তুলে দিন (৳ ০)
                  </button>
                </div>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 font-semibold text-sm">
                    ৳
                  </span>
                  <input
                    id="reg-service-charge"
                    type="number"
                    min="0"
                    value={serviceCharge}
                    onChange={(e) => setServiceCharge(e.target.value)}
                    className="w-full pl-9 pr-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm font-mono font-semibold rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 tabular-nums"
                  />
                </div>
                <p className="font-bengali text-xs text-slate-500 mt-1 leading-relaxed">
                  চার্জ তুলে দিতে চাইলে ০ লিখুন বা &apos;চার্জ তুলে দিন&apos; বাটনে চাপুন
                </p>
              </div>

              {/* 4th: Reference */}
              <div>
                <label
                  htmlFor="reg-reference"
                  className="block font-bengali text-sm font-semibold text-slate-800 mb-1"
                >
                  রেফারেন্স{' '}
                  <span className="text-xs font-normal text-slate-400">
                    (ঐচ্ছিক)
                  </span>
                </label>
                <div className="relative">
                  <Users
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-reference"
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="কার মাধ্যমে সংযোগ নিচ্ছেন (সরাসরি/বন্ধু)"
                    className="w-full pl-10 pr-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Payable Bill Summary Box */}
          <section className="rounded-2xl glass-summary p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-blue-200/70">
              <div className="flex items-center gap-2 text-blue-900 font-bengali font-bold text-sm">
                <Receipt className="w-4 h-4 text-blue-600" aria-hidden="true" />
                প্রদেয় বিল হিসাব বিবরণী
              </div>
              <span className="text-xs font-semibold text-blue-700">
                {selectedPackage.name}
              </span>
            </div>

            <div className="py-2.5 space-y-1.5 text-sm">
              <div className="flex items-center justify-between text-slate-700">
                <span className="font-bengali">
                  মাসিক প্যাকেজ বিল ({billingMonths} মাস):
                </span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatBdt(bill.packageTotal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-700">
                <span className="font-bengali">সংযোগ ও সেটআপ চার্জ:</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatBdt(bill.serviceCharge)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-700">
                <span className="font-bengali">সংযোগ নেওয়ার তারিখ:</span>
                <span className="text-xs font-semibold text-blue-700 tabular-nums">
                  {formatDisplayDate(connectionDate)}
                </span>
              </div>
            </div>

            <div className="pt-2.5 border-t border-blue-200/70 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
              <div>
                <p className="font-bengali text-base font-bold text-slate-900">
                  সর্বমোট প্রদেয় বিল:
                </p>
                <p className="font-bengali text-xs text-slate-500">
                  সংযোগ সম্পন্ন হওয়ার পর টেকনিশিয়ানকে প্রদেয়
                </p>
              </div>
              <p
                data-testid="registration-grand-total"
                className="font-mono text-2xl sm:text-3xl font-extrabold text-blue-700 tabular-nums"
              >
                {formatBdt(bill.grandTotal)}
              </p>
            </div>
          </section>

          {/* Submit CTA */}
          <div>
            <button
              type="submit"
              className="w-full py-3.5 min-h-[48px] px-6 rounded-2xl glass-btn-primary text-white font-bengali font-bold text-base flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-blue-600"
            >
              <span>সংযোগ আবেদন সম্পন্ন করুন</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <p className="text-center font-bengali text-xs text-slate-500 mt-2.5">
              আবেদন সাবমিট হলে সরাসরি সিস্টেমে সংরক্ষিত হবে এবং আমাদের টিম শীঘ্রই যোগাযোগ করবে
            </p>
          </div>
        </form>
      </div>
    </main>
  );
};
