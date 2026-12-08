import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  LogOut,
  Menu,
  RefreshCw,
  X,
  Zap,
} from 'lucide-react';
import { useIspStore } from '../context/IspStoreContext';

export const TopModuleBar: React.FC = () => {
  const {
    activeModule,
    setActiveModule,
    activeEmployee,
    activeRole,
    mobileNavOpen,
    setMobileNavOpen,
    logoutFromUserManagement,
    appsScriptConfig,
    autoSyncState,
    lastSyncError,
    syncFromDatabaseNow,
  } = useIspStore();

  const [manualSyncing, setManualSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<{
    kind: 'ok' | 'error';
    message: string;
  } | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  // Hide the top bar completely on the main Split Portal & Login screen
  if (activeModule === 'portal') {
    return null;
  }

  const handleNavbarSync = async () => {
    if (manualSyncing) return;
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    setSyncFeedback(null);
    setManualSyncing(true);
    try {
      const res = await syncFromDatabaseNow();
      setSyncFeedback({
        kind: res.ok ? 'ok' : 'error',
        message: res.message,
      });
      feedbackTimerRef.current = window.setTimeout(
        () => setSyncFeedback(null),
        res.ok ? 2500 : 4500,
      );
    } finally {
      setManualSyncing(false);
    }
  };

  const isSyncBusy = manualSyncing || autoSyncState === 'syncing';
  const isConnected = Boolean(appsScriptConfig.webAppUrl);

  const syncTooltip = syncFeedback
    ? syncFeedback.message
    : lastSyncError
      ? `Sync error: ${lastSyncError}`
      : isConnected
        ? appsScriptConfig.lastSyncedAt
          ? `Sync latest data from Google Sheet (Last synced: ${new Date(
              appsScriptConfig.lastSyncedAt,
            ).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })})`
          : 'Sync latest data from Google Sheet database'
        : 'Connect Google Sheet database to sync';

  const currentTitle =
    activeModule === 'registration'
      ? 'Registration Form'
      : activeModule === 'expense-entry'
        ? 'Expense Entry Form'
        : 'User Management';

  return (
    <header className="sticky top-0 z-30 glass-topbar no-print">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
        {/* Zone 1: Mobile Menu Toggle + Brand Wordmark */}
        <div className="flex items-center gap-2 min-w-0">
          {activeModule === 'users' && (
            <button
              type="button"
              onClick={() => setMobileNavOpen(!mobileNavOpen)}
              aria-label={mobileNavOpen ? 'Close sections menu' : 'Open sections menu'}
              aria-expanded={mobileNavOpen}
              data-testid="mobile-nav-toggle"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white/85 hover:bg-white border border-slate-200/80 text-slate-800 shrink-0 cursor-pointer"
            >
              {mobileNavOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveModule('portal')}
            className="flex items-center gap-1.5 sm:gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg cursor-pointer"
          >
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl glass-btn-primary text-white flex items-center justify-center shrink-0">
              <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" aria-hidden="true" />
            </span>
            <span className="text-[13px] min-[400px]:text-sm sm:text-base font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
              SpeedNet Rupsha
            </span>
          </button>
        </div>

        {/* Zone 2: Quiet current section context */}
        <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 truncate">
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

        {/* Zone 3: Contextual actions */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleNavbarSync}
            disabled={isSyncBusy}
            title={syncTooltip}
            aria-label="Sync data from database"
            data-testid="topbar-sync-btn"
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 min-w-[40px] min-h-[40px] sm:min-h-[38px] text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-75 disabled:cursor-wait ${
              syncFeedback?.kind === 'ok'
                ? 'bg-emerald-50/95 border-emerald-200 text-emerald-700'
                : syncFeedback?.kind === 'error'
                  ? 'bg-rose-50/95 border-rose-200 text-rose-700'
                  : 'bg-white/80 hover:bg-white border-blue-200/80 text-blue-700 hover:text-blue-800'
            }`}
          >
            {isSyncBusy ? (
              <>
                <RefreshCw className="w-4 h-4 sm:w-3.5 sm:h-3.5 animate-spin" aria-hidden="true" />
                <span className="hidden min-[440px]:inline">Syncing…</span>
              </>
            ) : syncFeedback?.kind === 'ok' ? (
              <>
                <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                <span className="hidden min-[440px]:inline">Synced</span>
              </>
            ) : syncFeedback?.kind === 'error' ? (
              <>
                <AlertCircle className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                <span className="hidden min-[440px]:inline sm:hidden">Error</span>
                <span className="hidden sm:inline">Sync Failed</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                <span className="hidden min-[440px]:inline">Sync</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveModule('portal')}
            aria-label="Back to Portal Home"
            data-testid="topbar-portal-home"
            className="inline-flex items-center justify-center gap-1 px-2.5 sm:px-3.5 py-2 min-w-[40px] min-h-[40px] sm:min-h-[38px] text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white/75 hover:bg-white border border-slate-200/80 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
            <span className="hidden min-[380px]:inline sm:hidden">Portal</span>
            <span className="hidden sm:inline">Portal Home</span>
          </button>

          {activeModule === 'users' && (
            <button
              type="button"
              onClick={logoutFromUserManagement}
              aria-label="Logout from User Management"
              data-testid="topbar-logout-btn"
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 min-w-[40px] min-h-[40px] sm:min-h-[38px] text-xs font-semibold text-white bg-slate-900/90 hover:bg-slate-900 border border-white/15 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          )}
        </div>
      </div>

      {syncFeedback && (
        <div
          role="status"
          className={`min-[440px]:hidden px-3 py-1.5 text-xs font-medium text-center border-t ${
            syncFeedback.kind === 'ok'
              ? 'bg-emerald-50/95 text-emerald-800 border-emerald-200/80'
              : 'bg-rose-50/95 text-rose-800 border-rose-200/80'
          }`}
        >
          {syncFeedback.message}
        </div>
      )}
    </header>
  );
};
