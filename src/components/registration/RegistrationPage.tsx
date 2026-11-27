import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Cable,
  Calendar,
  Check,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Phone,
  Receipt,
  User,
  Users,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import { INTERNET_PACKAGES, TODAY_ISO } from '../../data/seedData';
import type { Customer, PreAssignedMaterials } from '../../types/isp';
import {
  calculateFiberMeters,
  calculateRegistrationBill,
  formatBdt,
  hasPreAssignedMaterials,
} from '../../utils/calculations';
import { formatDisplayDate, formatNumericDate } from '../../utils/dateFormat';
import { GlassDateInput } from '../common/GlassDateInput';

function formatReadableDate(iso: string): string {
  if (!iso) return 'Not selected';
  return `${formatNumericDate(iso)} · ${formatDisplayDate(iso)}`;
}

export const RegistrationPage: React.FC = () => {
  const { registerCustomer, catalog, setActiveModule, setUserSection } =
    useIspStore();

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
  const [serviceCharge, setServiceCharge] = useState<string>('1000');
  const [reference, setReference] = useState<string>('');

  // Section 04: Additional Fiber Meter, TJ & Patch Cord (Optional)
  const [fiberTypeId, setFiberTypeId] = useState<string>(
    catalog.fiberOptions[0]?.id ?? 'fiber-2c',
  );
  const [directFiberMeters, setDirectFiberMeters] = useState<string>('');
  const [startReading, setStartReading] = useState<string>('');
  const [endReading, setEndReading] = useState<string>('');
  const [tjTypeId, setTjTypeId] = useState<string>('none');
  const [tjQty, setTjQty] = useState<string>('1');
  const [patchCordTypeId, setPatchCordTypeId] = useState<string>('none');
  const [patchCordQty, setPatchCordQty] = useState<string>('1');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submittedCustomer, setSubmittedCustomer] = useState<Customer | null>(
    null,
  );

  const selectedPackage = useMemo(
    () =>
      INTERNET_PACKAGES.find((p) => p.id === selectedPkgId) ??
      INTERNET_PACKAGES[0],
    [selectedPkgId],
  );

  const computedFiberMeters = useMemo(() => {
    const startVal = startReading.trim() !== '' ? Number(startReading) : null;
    const endVal = endReading.trim() !== '' ? Number(endReading) : null;
    const directVal =
      directFiberMeters.trim() !== '' ? Number(directFiberMeters) : 0;
    return calculateFiberMeters(directVal, startVal, endVal);
  }, [directFiberMeters, startReading, endReading]);

  const bill = useMemo(
    () =>
      calculateRegistrationBill(
        selectedPackage.monthlyPrice,
        billingMonths,
        Number(serviceCharge) || 0,
      ),
    [selectedPackage.monthlyPrice, billingMonths, serviceCharge],
  );

  const previewMaterials: PreAssignedMaterials = useMemo(
    () => ({
      fiberTypeId,
      fiberMeters: computedFiberMeters,
      startReading: startReading.trim() !== '' ? Number(startReading) : null,
      endReading: endReading.trim() !== '' ? Number(endReading) : null,
      tjTypeId,
      tjQty: tjTypeId === 'none' ? 0 : Math.max(1, Number(tjQty) || 1),
      patchCordTypeId,
      patchCordQty:
        patchCordTypeId === 'none' ? 0 : Math.max(1, Number(patchCordQty) || 1),
    }),
    [
      fiberTypeId,
      computedFiberMeters,
      startReading,
      endReading,
      tjTypeId,
      tjQty,
      patchCordTypeId,
      patchCordQty,
    ],
  );

  const materialsIncluded = hasPreAssignedMaterials(previewMaterials);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
      preAssignedMaterials: materialsIncluded ? previewMaterials : null,
    });

    setSubmittedCustomer(created);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetForm = () => {
    setFullName('');
    setWhatsappNumber('');
    setAlternateNumber('');
    setAddress('');
    setSelectedPkgId(INTERNET_PACKAGES[0].id);
    setConnectionDate(TODAY_ISO);
    setServiceCharge('1000');
    setReference('');
    setFiberTypeId(catalog.fiberOptions[0]?.id ?? 'fiber-2c');
    setDirectFiberMeters('');
    setStartReading('');
    setEndReading('');
    setTjTypeId('none');
    setTjQty('1');
    setPatchCordTypeId('none');
    setPatchCordQty('1');
    setErrors({});
    setSubmittedCustomer(null);
  };

  return (
    <main className="min-h-[calc(100vh-4rem)] pb-6">
      <div className="max-w-[960px] mx-auto px-4 sm:px-6 pt-3">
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
          <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-700 tabular-nums">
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
        <section className="rounded-3xl glass-hero text-white px-5 sm:px-7 py-4 sm:py-5 mb-3.5">
          <p className="font-bengali text-xs font-medium text-sky-200 mb-1.5">
            ১০০% অপটিক্যাল ফাইবার সংযোগ · রূপসা
          </p>
          <h1 className="font-bengali text-2xl sm:text-3xl font-bold leading-snug tracking-tight max-w-2xl [text-wrap:balance]">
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
            className="mb-3.5 rounded-2xl glass-panel border-emerald-300/80 bg-emerald-50/70 p-4 sm:p-5"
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
                  <p className="text-sm text-emerald-800 mt-1">
                    <strong>{submittedCustomer.fullName}</strong> ({submittedCustomer.packageName}) — Status set to{' '}
                    <strong>Pending</strong> in User Management.
                    {submittedCustomer.preAssignedMaterials
                      ? ` Pre-assigned materials (${submittedCustomer.preAssignedMaterials.fiberMeters}m fiber) will auto-load during Product Distribution.`
                      : ' No pre-assigned materials — technician will enter Fiber, TJ & Patch Cord manually.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setActiveModule('users');
                    setUserSection('overview');
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  Open User Management
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  New Application
                </button>
              </div>
            </div>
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
                    className={`w-full pl-10 pr-4 py-2 text-sm rounded-xl border bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors ${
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
                      className={`w-full pl-10 pr-4 py-2 text-sm font-mono rounded-xl border bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors ${
                        errors.whatsappNumber
                          ? 'border-red-400'
                          : 'border-slate-200'
                      }`}
                    />
                  </div>
                  <p className="font-bengali text-[11px] text-slate-500 mt-1">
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
                      className="w-full pl-10 pr-4 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors"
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
                    className="w-full h-[38px] pl-10 pr-4 text-sm font-medium rounded-xl border border-slate-200 bg-slate-100/80 text-slate-700 cursor-not-allowed tabular-nums"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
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
                  <span className="text-[11px] font-mono text-slate-400">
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
                <p className="text-[11px] text-blue-700 mt-1 tabular-nums">
                  {formatReadableDate(connectionDate)}
                </p>
                {errors.connectionDate && (
                  <p className="text-xs text-red-600 mt-1">
                    {errors.connectionDate}
                  </p>
                )}
              </div>

              {/* 3rd: Service Charge (default 1000) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="reg-service-charge"
                    className="font-bengali text-sm font-semibold text-slate-800"
                  >
                    সার্ভিস / ইন্সটলেশন চার্জ (৳)
                  </label>
                  <button
                    type="button"
                    onClick={() => setServiceCharge('0')}
                    className="text-xs font-bengali font-semibold text-emerald-700 hover:text-emerald-800 underline underline-offset-2 cursor-pointer"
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
                    className="w-full pl-9 pr-4 py-2 text-sm font-mono font-semibold rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 tabular-nums"
                  />
                </div>
                <p className="font-bengali text-[11px] text-slate-500 mt-1">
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
                    className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 04: Additional Fiber Meter, TJ & Patch Cord (User Requested!) */}
          <section
            aria-labelledby="sec-04-title"
            className="pt-4 border-t border-slate-200/70"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
              <div className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-700 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                  04
                </span>
                <div>
                  <h2
                    id="sec-04-title"
                    className="font-bengali text-base font-bold text-slate-900"
                  >
                    ফাইবার মিটার, টিজে বক্স ও প্যাচ কর্ড বরাদ্দ{' '}
                    <span className="text-xs font-normal text-slate-500">
                      (ঐচ্ছিক — Pre-Allocation)
                    </span>
                  </h2>
                  <p className="font-bengali text-xs text-slate-500">
                    এখানে মালামালের তথ্য দিলে Product Distribution-এ অটো উঠে যাবে;
                    খালি রাখলে টেকনিশিয়ান পরে ম্যানুয়ালি এন্ট্রি করবেন।
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <Cable className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                {materialsIncluded
                  ? `Auto-fill ready · ${computedFiberMeters}m fiber`
                  : 'Optional · Manual later'}
              </span>
            </div>

            <div className="rounded-2xl glass-subpanel p-3.5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label
                    htmlFor="reg-fiber-type"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Fiber Cable Type
                  </label>
                  <select
                    id="reg-fiber-type"
                    value={fiberTypeId}
                    onChange={(e) => setFiberTypeId(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  >
                    {catalog.fiberOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.name} (৳{opt.ratePerMeter}/m)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="reg-fiber-meters"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Fiber Meter (মোট মিটার)
                  </label>
                  <input
                    id="reg-fiber-meters"
                    type="number"
                    min="0"
                    placeholder="e.g. 65"
                    value={
                      startReading && endReading && Number(endReading) > Number(startReading)
                        ? String(computedFiberMeters)
                        : directFiberMeters
                    }
                    onChange={(e) => {
                      setStartReading('');
                      setEndReading('');
                      setDirectFiberMeters(e.target.value);
                    }}
                    className="w-full px-3 py-2.5 text-sm font-mono rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reg-start-reading"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Start Reading (শুরু)
                  </label>
                  <input
                    id="reg-start-reading"
                    type="number"
                    min="0"
                    placeholder="e.g. 1415"
                    value={startReading}
                    onChange={(e) => setStartReading(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm font-mono rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reg-end-reading"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    End Reading (শেষ)
                  </label>
                  <input
                    id="reg-end-reading"
                    type="number"
                    min="0"
                    placeholder="e.g. 1480"
                    value={endReading}
                    onChange={(e) => setEndReading(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm font-mono rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5 border-t border-slate-200/70">
                <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                  <div className="col-span-2 min-w-0">
                    <label
                      htmlFor="reg-tj-type"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      TJ Enclosure (টিজে বক্স)
                    </label>
                    <select
                      id="reg-tj-type"
                      value={tjTypeId}
                      onChange={(e) => setTjTypeId(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    >
                      {catalog.tjOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.name}
                          {opt.unitPrice > 0 ? ` (৳${opt.unitPrice})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="reg-tj-qty"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      TJ Qty
                    </label>
                    <input
                      id="reg-tj-qty"
                      type="number"
                      min="1"
                      disabled={tjTypeId === 'none'}
                      value={tjTypeId === 'none' ? '0' : tjQty}
                      onChange={(e) => setTjQty(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm font-mono rounded-lg border border-slate-200 bg-white disabled:bg-slate-100 disabled:text-slate-400 tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                  <div className="col-span-2 min-w-0">
                    <label
                      htmlFor="reg-patch-type"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Patch Cord (প্যাচ কর্ড)
                    </label>
                    <select
                      id="reg-patch-type"
                      value={patchCordTypeId}
                      onChange={(e) => setPatchCordTypeId(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    >
                      {catalog.patchCordOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.name}
                          {opt.unitPrice > 0 ? ` (৳${opt.unitPrice})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="reg-patch-qty"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Qty
                    </label>
                    <input
                      id="reg-patch-qty"
                      type="number"
                      min="1"
                      disabled={patchCordTypeId === 'none'}
                      value={patchCordTypeId === 'none' ? '0' : patchCordQty}
                      onChange={(e) => setPatchCordQty(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm font-mono rounded-lg border border-slate-200 bg-white disabled:bg-slate-100 disabled:text-slate-400 tabular-nums"
                    />
                  </div>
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
              {materialsIncluded && (
                <div className="flex items-center justify-between text-slate-700">
                  <span className="font-bengali">
                    প্রাথমিক মালামাল (Auto-fill):
                  </span>
                  <span className="font-mono text-xs font-medium text-emerald-700 tabular-nums">
                    Fiber {computedFiberMeters}m
                    {tjTypeId !== 'none' ? ` · TJ ×${previewMaterials.tjQty}` : ''}
                    {patchCordTypeId !== 'none'
                      ? ` · Patch ×${previewMaterials.patchCordQty}`
                      : ''}
                  </span>
                </div>
              )}
            </div>

            <div className="pt-2.5 border-t border-blue-200/70 flex items-center justify-between gap-4">
              <div>
                <p className="font-bengali text-base font-bold text-slate-900">
                  সর্বমোট প্রদেয় বিল:
                </p>
                <p className="font-bengali text-[11px] text-slate-500">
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
              className="w-full py-3.5 px-6 rounded-2xl glass-btn-primary text-white font-bengali font-bold text-base flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-blue-600"
            >
              <span>সংযোগ আবেদন সম্পন্ন করুন</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <p className="text-center font-bengali text-xs text-slate-500 mt-2.5">
              আবেদন সাবমিট হলে সরাসরি User Management → Customer Overview-এ সংরক্ষিত হবে
            </p>
          </div>
        </form>
      </div>
    </main>
  );
};
