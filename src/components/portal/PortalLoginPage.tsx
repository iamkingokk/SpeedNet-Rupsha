import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Lock,
  ReceiptText,
  ShieldCheck,
  UserPlus,
  Zap,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';

export const PortalLoginPage: React.FC = () => {
  const {
    setActiveModule,
    isPortalAuthenticated,
    activeEmployee,
    employees,
    loginToUserManagement,
  } = useIspStore();

  const [identifier, setIdentifier] = useState('admin@speednetrupsha.net');
  const [password, setPassword] = useState('admin123');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [highlightLogin, setHighlightLogin] = useState(false);
  const emailInputRef = useRef<HTMLInputElement | null>(null);

  const handleUserManagementCardClick = () => {
    if (isPortalAuthenticated) {
      setActiveModule('users');
      return;
    }
    setHighlightLogin(true);
    setError(null);
    emailInputRef.current?.focus();
    window.setTimeout(() => setHighlightLogin(false), 1600);
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const result = loginToUserManagement(identifier, password);
    if (!result.ok && result.error) {
      setError(result.error);
    }
  };

  const quickAccounts = employees.filter((e) => e.status === 'Active').slice(0, 4);

  return (
    <div className="min-h-[100dvh] flex items-center justify-center px-3 sm:px-6 py-5 sm:py-8 lg:py-12">
      <div className="w-full max-w-[1200px] grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
        {/* Left Column: Brand + 3 Gateway Modules */}
        <section className="lg:col-span-7 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl glass-btn-primary text-white flex items-center justify-center shrink-0">
                <Zap className="w-5 h-5 fill-current" aria-hidden="true" />
              </span>
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 text-balance">
                  SpeedNet Rupsha
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  ISP Operations &amp; Financial Portal · Hotline 01914106656 / 01715609964
                </p>
              </div>
            </div>
            <p className="font-bengali text-sm text-slate-600 max-w-xl leading-relaxed">
              নতুন কানেকশন রেজিস্ট্রেশন বা স্টাফ খরচ এন্ট্রি সরাসরি এখান থেকে করুন,
              অথবা ডান পাশের লগইন ফর্ম দিয়ে User Management ড্যাশবোর্ডে প্রবেশ করুন।
            </p>
          </div>

          {/* 3 Gateway Cards in exact requested order */}
          <div className="space-y-3.5">
            {/* 1. Registration Form */}
            <button
              type="button"
              onClick={() => setActiveModule('registration')}
              data-testid="portal-card-registration"
              className="group w-full text-left glass-panel rounded-2xl p-5 hover:border-blue-400/80 hover:bg-white/85 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-start gap-4 min-w-0">
                  <span className="w-11 h-11 rounded-xl bg-blue-600/12 text-blue-700 flex items-center justify-center shrink-0">
                    <UserPlus className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-blue-700">
                      01. Public Intake · Direct Access
                    </p>
                    <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                      Registration Form
                    </h2>
                    <p className="font-bengali text-xs text-slate-600 mt-1">
                      নতুন ব্রডব্যান্ড ইন্টারনেট কানেকশন আবেদন, প্যাকেজ নির্বাচন ও ওয়ার্ক অর্ডার তৈরি
                    </p>
                  </div>
                </div>
                <span className="w-9 h-9 rounded-xl bg-slate-900/5 group-hover:bg-blue-600 group-hover:text-white text-slate-600 flex items-center justify-center shrink-0 transition-colors">
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
            </button>

            {/* 2. Expense Entry Form */}
            <button
              type="button"
              onClick={() => setActiveModule('expense-entry')}
              data-testid="portal-card-expense-entry"
              className="group w-full text-left glass-panel rounded-2xl p-5 hover:border-amber-400/80 hover:bg-white/85 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-start gap-4 min-w-0">
                  <span className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-700 flex items-center justify-center shrink-0">
                    <ReceiptText className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-amber-700">
                      02. Staff Submission · Pending Approval Queue
                    </p>
                    <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                      Expense Entry Form
                    </h2>
                    <p className="font-bengali text-xs text-slate-600 mt-1">
                      দৈনিক খরচ ও প্রোডাক্ট ক্রয়ের বিল সাবমিট করুন — যা অনুমোদনের জন্য পেন্ডিং থাকবে
                    </p>
                  </div>
                </div>
                <span className="w-9 h-9 rounded-xl bg-slate-900/5 group-hover:bg-amber-600 group-hover:text-white text-slate-600 flex items-center justify-center shrink-0 transition-colors">
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
            </button>

            {/* 3. User Management */}
            <button
              type="button"
              onClick={handleUserManagementCardClick}
              data-testid="portal-card-user-management"
              className="group w-full text-left glass-panel rounded-2xl p-5 hover:border-indigo-400/80 hover:bg-white/85 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-start gap-4 min-w-0">
                  <span className="w-11 h-11 rounded-xl bg-indigo-600/12 text-indigo-700 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-indigo-700">
                      03. Protected Workspace ·{' '}
                      {isPortalAuthenticated
                        ? `Signed in as ${activeEmployee.fullName}`
                        : 'Login Required on Right'}
                    </p>
                    <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                      User Management
                    </h2>
                    <p className="text-xs text-slate-600 mt-1">
                      Customer Operations · Store &amp; Product Ledger · Expense Approval &amp; Loans · Employees &amp; Roles · Apps Script DB
                    </p>
                  </div>
                </div>
                <span className="w-9 h-9 rounded-xl bg-slate-900/5 group-hover:bg-indigo-600 group-hover:text-white text-slate-600 flex items-center justify-center shrink-0 transition-colors">
                  {isPortalAuthenticated ? (
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Lock className="w-4 h-4" aria-hidden="true" />
                  )}
                </span>
              </div>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 pt-1">
            <span>Role-Based CRUD Access (View / Add / Edit / Delete)</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
              Apps Script Sheet Database Ready
            </span>
          </div>
        </section>

        {/* Right Column: User Management Login Form */}
        <section className="lg:col-span-5 flex flex-col">
          <div
            className={`glass-panel rounded-3xl p-6 sm:p-8 flex-1 flex flex-col justify-between transition-all duration-200 ${
              highlightLogin
                ? 'ring-2 ring-blue-500 shadow-[0_20px_50px_rgba(37,99,235,0.22)]'
                : ''
            }`}
          >
            <div>
              <div className="flex items-center gap-3 pb-5 border-b border-slate-200/70">
                <span className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    User Management Login
                  </h2>
                  <p className="text-xs text-slate-500">
                    Sign in with your assigned portal credentials
                  </p>
                </div>
              </div>

              {highlightLogin && !isPortalAuthenticated && (
                <div className="mt-4 rounded-xl bg-blue-50/90 border border-blue-200/90 px-3.5 py-2.5 text-xs text-blue-800">
                  Enter your Email or Employee Code and Password below to open User Management.
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  data-testid="portal-login-error"
                  className="mt-4 rounded-xl bg-rose-50/95 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-800 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="portal-login-email"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Portal Email or Employee Code
                  </label>
                  <input
                    ref={emailInputRef}
                    id="portal-login-email"
                    type="text"
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. admin@speednetrupsha.net or EMP-001"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl glass-input"
                  />
                </div>

                <div>
                  <label
                    htmlFor="portal-login-password"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="portal-login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter portal password"
                      className="w-full pl-3.5 pr-11 py-2.5 text-sm rounded-xl glass-input"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 rounded-lg cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  data-testid="portal-login-submit"
                  className="w-full py-3 px-4 rounded-xl text-sm font-semibold text-white glass-btn-primary cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <span>Login to User Management</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            </div>

            {/* Quick-Fill Role Accounts */}
            <div className="mt-6 pt-5 border-t border-slate-200/70">
              <p className="text-[11px] font-semibold text-slate-500 mb-2.5">
                Quick-Fill Active Portal Accounts
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {quickAccounts.map((emp) => (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => {
                      setIdentifier(emp.email);
                      setPassword(emp.password);
                      setError(null);
                    }}
                    className="text-left px-3 py-2 rounded-xl border border-slate-200/80 bg-white/55 hover:bg-white/90 hover:border-blue-300 transition-colors cursor-pointer"
                  >
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {emp.role}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono truncate">
                      {emp.employeeCode} · {emp.fullName.split(' ')[0]}
                    </p>
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 mt-3 leading-relaxed">
                Any new employee created in <strong>Employee Management</strong> can
                sign in here with their assigned role&apos;s View / Add / Edit / Delete
                permissions.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
