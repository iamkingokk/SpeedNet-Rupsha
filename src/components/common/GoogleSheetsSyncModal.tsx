import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Database,
  ExternalLink,
  FilePlus2,
  Link2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import {
  getSheetsAccessToken,
  getSignedInGoogleUser,
  initGoogleAuth,
  signInWithGoogleForSheets,
  signOutGoogle,
} from '../../services/googleAuth';
import {
  createIspSpreadsheet,
  loadDatabaseFromGoogleSheets,
  REQUIRED_SHEET_TABS,
  syncDatabaseToGoogleSheets,
} from '../../services/googleSheetsSync';

type PendingAction =
  | { type: 'push'; createNew: boolean }
  | { type: 'pull'; spreadsheetId: string };

export const GoogleSheetsSyncModal: React.FC = () => {
  const {
    sheetsModalOpen,
    setSheetsModalOpen,
    sheetsConfig,
    updateSheetsConfig,
    replaceDatabaseFromSheets,
    customers,
    distributions,
    expenses,
    loans,
    transfers,
    fundDeposits,
    catalog,
    employees,
    roles,
    activeEmployeeId,
  } = useIspStore();

  const [googleUser, setGoogleUser] = useState<User | null>(() =>
    getSignedInGoogleUser(),
  );
  const [accessToken, setAccessToken] = useState<string | null>(() =>
    getSheetsAccessToken(),
  );
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [manualIdInput, setManualIdInput] = useState(
    sheetsConfig.spreadsheetId || '',
  );
  const [pendingConfirm, setPendingConfirm] = useState<PendingAction | null>(
    null,
  );
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (user, token) => {
        setGoogleUser(user);
        setAccessToken(token);
      },
      () => {
        setAccessToken(null);
      },
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (sheetsConfig.spreadsheetId) {
      setManualIdInput(sheetsConfig.spreadsheetId);
    }
  }, [sheetsConfig.spreadsheetId]);

  if (!sheetsModalOpen) return null;

  const totalProductsCount =
    catalog.fiberOptions.length +
    catalog.tjOptions.length +
    catalog.patchCordOptions.length;

  const handleGoogleSignIn = async () => {
    setIsLoggingIn(true);
    setStatusMessage(null);
    try {
      const result = await signInWithGoogleForSheets();
      setGoogleUser(result.user);
      setAccessToken(result.accessToken);
      setStatusMessage({
        kind: 'success',
        text: `Connected as ${result.user.email || result.user.displayName}. Ready to auto-create or sync your ISP Google Sheet.`,
      });
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Google sign-in was cancelled or failed.',
      });
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOutGoogle();
    setGoogleUser(null);
    setAccessToken(null);
    setPendingConfirm(null);
    setStatusMessage(null);
  };

  const extractSpreadsheetId = (raw: string): string => {
    const trimmed = raw.trim();
    const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    return match ? match[1] : trimmed;
  };

  const handleCreateNewOnly = async () => {
    if (!accessToken) return;
    setIsBusy(true);
    setStatusMessage(null);
    try {
      const info = await createIspSpreadsheet(accessToken);
      updateSheetsConfig({
        spreadsheetId: info.spreadsheetId,
        spreadsheetTitle: info.spreadsheetTitle,
        spreadsheetUrl: info.spreadsheetUrl,
      });
      setManualIdInput(info.spreadsheetId);
      setStatusMessage({
        kind: 'success',
        text: `Auto-created "${info.spreadsheetTitle}" with all ${REQUIRED_SHEET_TABS.length} database sheets. Review and confirm sync below to write your records.`,
      });
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to create spreadsheet.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const executeConfirmedAction = async () => {
    if (!pendingConfirm || !accessToken) return;
    const action = pendingConfirm;
    setPendingConfirm(null);
    setIsBusy(true);
    setStatusMessage(null);

    try {
      if (action.type === 'push') {
        const targetId = action.createNew
          ? null
          : extractSpreadsheetId(manualIdInput || sheetsConfig.spreadsheetId || '');
        const info = await syncDatabaseToGoogleSheets(
          accessToken,
          {
            customers,
            distributions,
            expenses,
            loans,
            transfers,
            fundDeposits,
            catalog,
            employees,
            roles,
            activeEmployeeId,
            sheetsConfig,
          },
          targetId,
        );
        updateSheetsConfig({
          spreadsheetId: info.spreadsheetId,
          spreadsheetTitle: info.spreadsheetTitle,
          spreadsheetUrl: info.spreadsheetUrl,
          lastSyncedAt: new Date().toISOString(),
        });
        setManualIdInput(info.spreadsheetId);
        const tabNote =
          info.createdTabs.length > 0
            ? ` Auto-created ${info.createdTabs.length} sheet tab(s).`
            : '';
        setStatusMessage({
          kind: 'success',
          text: `Synced all ${REQUIRED_SHEET_TABS.length} ISP database modules to "${info.spreadsheetTitle}".${tabNote}`,
        });
      } else {
        const cleanId = extractSpreadsheetId(action.spreadsheetId);
        const loaded = await loadDatabaseFromGoogleSheets(accessToken, cleanId);
        replaceDatabaseFromSheets(loaded.snapshot);
        setManualIdInput(loaded.info.spreadsheetId);
        setStatusMessage({
          kind: 'success',
          text: `Loaded ${loaded.counts.Customers} customers, ${loaded.counts.Expenses} expenses, ${loaded.counts.Business_Loans} loans, and ${loaded.counts.Employees} employees from "${loaded.info.spreadsheetTitle}".`,
        });
      }
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Google Sheets operation failed.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const activeTargetId = extractSpreadsheetId(
    manualIdInput || sheetsConfig.spreadsheetId || '',
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheets-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="glass-modal rounded-3xl w-full max-w-2xl p-6 sm:p-7 space-y-5 my-auto">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200/70">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-2xl bg-emerald-600/12 border border-emerald-300/60 text-emerald-700 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="sheets-modal-title"
                className="text-lg font-bold text-slate-900"
              >
                Google Sheets Database Sync
              </h2>
              <p className="font-bengali text-xs text-slate-500 mt-0.5">
                সব মডিউলের ডাটা (Customer, Store, Expense, Loan, Employee) অটো
                নতুন Google Spreadsheet তৈরি করে সিঙ্ক করুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setPendingConfirm(null);
              setSheetsModalOpen(false);
            }}
            aria-label="Close Google Sheets sync modal"
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100/80 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Status Message */}
        {statusMessage && (
          <div
            role="status"
            className={`rounded-2xl px-4 py-3 text-xs flex items-start gap-2.5 border ${
              statusMessage.kind === 'success'
                ? 'bg-emerald-50/90 border-emerald-200 text-emerald-900'
                : 'bg-rose-50/90 border-rose-200 text-rose-800'
            }`}
          >
            {statusMessage.kind === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}

        {/* Step 1: Google Account Auth */}
        <section className="rounded-2xl glass-subpanel p-4 flex flex-wrap items-center justify-between gap-4">
          {accessToken && googleUser ? (
            <>
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-full bg-emerald-600 text-white font-bold text-sm flex items-center justify-center shrink-0">
                  {(googleUser.displayName || googleUser.email || 'G')
                    .charAt(0)
                    .toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {googleUser.displayName || 'Google Account Connected'}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {googleUser.email} · In-memory session active
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-rose-700 glass-btn-secondary rounded-xl cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                Sign out
              </button>
            </>
          ) : (
            <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  Connect Your Google Account
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Sign in with Google to auto-create spreadsheets and keep your
                  ISP database synced.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isLoggingIn}
                className="gsi-material-button shrink-0"
              >
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: 'block' }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    {isLoggingIn ? 'Signing in...' : 'Sign in with Google'}
                  </span>
                </div>
              </button>
            </div>
          )}
        </section>

        {/* Step 2: Connected Spreadsheet + Auto-Create Controls */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="sheets-id-input"
              className="text-xs font-bold text-slate-800"
            >
              Connected Google Spreadsheet ID or URL (Leave blank to auto-create)
            </label>
            {sheetsConfig.spreadsheetUrl && (
              <a
                href={sheetsConfig.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
              >
                <span>Open in Google Sheets</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Link2
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="sheets-id-input"
                type="text"
                value={manualIdInput}
                onChange={(e) => setManualIdInput(e.target.value)}
                placeholder="Auto-created on first sync, or paste existing Spreadsheet ID / URL"
                className="w-full pl-9 pr-3 py-2 text-xs font-mono rounded-xl glass-input"
              />
            </div>
            <button
              type="button"
              disabled={!accessToken || isBusy}
              onClick={handleCreateNewOnly}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 glass-btn-secondary rounded-xl disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5 text-emerald-600" />
              Auto-Create New Sheet
            </button>
          </div>

          {sheetsConfig.lastSyncedAt && (
            <p className="text-[11px] text-slate-500">
              Last synced:{' '}
              <strong className="text-slate-700">
                {new Date(sheetsConfig.lastSyncedAt).toLocaleString()}
              </strong>
              {sheetsConfig.spreadsheetTitle
                ? ` · ${sheetsConfig.spreadsheetTitle}`
                : ''}
            </p>
          )}
        </section>

        {/* 7 Auto-Managed Database Tabs Overview */}
        <section className="rounded-2xl glass-subpanel p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5">
            7 Auto-Managed Database Tabs
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {[
              { tab: 'Customers', count: customers.length },
              { tab: 'Products_Catalog', count: totalProductsCount },
              { tab: 'Product_Ledger', count: distributions.length },
              { tab: 'Expenses', count: expenses.length },
              { tab: 'Business_Loans', count: loans.length },
              { tab: 'Service_Charge_Transfers', count: transfers.length },
              { tab: 'Employees', count: employees.length },
            ].map((item) => (
              <div
                key={item.tab}
                className="rounded-xl bg-white/75 border border-white/85 px-3 py-2"
              >
                <p className="font-mono text-[11px] font-semibold text-slate-700 truncate">
                  {item.tab}
                </p>
                <p className="font-mono text-sm font-bold text-blue-700 tabular-nums mt-0.5">
                  {item.count} rows
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Mandatory Explicit Confirmation Box before mutating Google Sheets */}
        {pendingConfirm && (
          <section
            role="alertdialog"
            aria-labelledby="sheets-confirm-title"
            className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 space-y-3"
          >
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-950 space-y-1">
                <h3 id="sheets-confirm-title" className="font-bold text-sm">
                  {pendingConfirm.type === 'push'
                    ? pendingConfirm.createNew || !activeTargetId
                      ? 'Confirm Auto-Create & Sync to New Google Spreadsheet?'
                      : 'Confirm Overwrite & Sync to Google Sheets?'
                    : 'Confirm Load Data from Google Sheets?'}
                </h3>
                {pendingConfirm.type === 'push' ? (
                  <p className="leading-relaxed">
                    This will{' '}
                    {pendingConfirm.createNew || !activeTargetId
                      ? 'create a new Google Spreadsheet titled "SpeedNet Rupsha — ISP Database"'
                      : `update spreadsheet "${sheetsConfig.spreadsheetTitle || activeTargetId}" (and auto-create any missing tabs)`}{' '}
                    with <strong>{customers.length} customers</strong>,{' '}
                    <strong>{totalProductsCount} store products</strong>,{' '}
                    <strong>{distributions.length} product ledger rows</strong>,{' '}
                    <strong>{expenses.length} expenses</strong>,{' '}
                    <strong>{loans.length} loans</strong>, and{' '}
                    <strong>{employees.length} employees</strong>. Existing rows
                    in those 7 tabs will be replaced with current app data.
                  </p>
                ) : (
                  <p className="leading-relaxed">
                    This will read all 7 database tabs from spreadsheet{' '}
                    <span className="font-mono font-bold">
                      {pendingConfirm.spreadsheetId}
                    </span>{' '}
                    and replace your current local app records with the rows
                    stored in Google Sheets.
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeConfirmedAction}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer"
              >
                {pendingConfirm.type === 'push'
                  ? 'Confirm & Sync to Sheets'
                  : 'Confirm & Load Data'}
              </button>
            </div>
          </section>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/70">
          <button
            type="button"
            disabled={!accessToken || !activeTargetId || isBusy}
            onClick={() =>
              setPendingConfirm({
                type: 'pull',
                spreadsheetId: activeTargetId,
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-800 glass-btn-secondary rounded-xl disabled:opacity-45 cursor-pointer"
          >
            <CloudDownload className="w-4 h-4 text-blue-600" aria-hidden="true" />
            Load from Google Sheets
          </button>

          <button
            type="button"
            disabled={!accessToken || isBusy}
            onClick={() =>
              setPendingConfirm({
                type: 'push',
                createNew: !activeTargetId,
              })
            }
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white glass-btn-primary rounded-xl disabled:opacity-45 cursor-pointer"
          >
            {isBusy ? (
              <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <CloudUpload className="w-4 h-4" aria-hidden="true" />
            )}
            {isBusy
              ? 'Syncing with Google Sheets...'
              : activeTargetId
                ? 'Sync All Data to Google Sheets'
                : 'Auto-Create Spreadsheet & Sync All Data'}
          </button>
        </div>
      </div>
    </div>
  );
};
