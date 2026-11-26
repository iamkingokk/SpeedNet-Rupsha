import React from 'react';
import { ArrowLeft, LogOut, Zap } from 'lucide-react';
import { useIspStore } from '../context/IspStoreContext';

export const TopModuleBar: React.FC = () => {
  const {
    activeModule,
    setActiveModule,
    activeEmployee,
    activeRole,
    logoutFromUserManagement,
  } = useIspStore();

  // Hide the top bar completely on the main Split Portal & Login screen
  if (activeModule === 'portal') {
    return null;
  }

  const currentTitle =
    activeModule === 'registration'
      ? 'Registration Form'
      : activeModule === 'expense-entry'
        ? 'Expense Entry Form'
        : 'User Management';

  return (
    <header className="sticky top-0 z-30 glass-topbar no-print">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand Wordmark (returns to Main Portal) */}
        <button
          type="button"
          onClick={() => setActiveModule('portal')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg cursor-pointer"
        >
          <span className="w-8 h-8 rounded-xl glass-btn-primary text-white flex items-center justify-center shrink-0">
            <Zap className="w-4 h-4 fill-current" aria-hidden="true" />
          </span>
          <span className="text-base font-extrabold tracking-tight text-slate-900">
            SpeedNet Rupsha
          </span>
        </button>

        {/* Zone 2: Quiet current section context */}
        <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 truncate">
          <span className="font-semibold text-slate-800 whitespace-nowrap">
            {currentTitle}
          </span>
          {activeModule === 'users' && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate">
                {activeEmployee.fullName} ({activeRole.name})
              </span>
            </>
          )}
        </div>

        {/* Zone 3: Contextual action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveModule('portal')}
            data-testid="topbar-portal-home"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white/75 hover:bg-white border border-slate-200/80 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Portal Home
          </button>

          {activeModule === 'users' && (
            <button
              type="button"
              onClick={logoutFromUserManagement}
              data-testid="topbar-logout-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900/90 hover:bg-slate-900 border border-white/15 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Logout
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
