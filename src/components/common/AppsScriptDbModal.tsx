import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Code2,
  Copy,
  Database,
  Download,
  ExternalLink,
  Link2Off,
  RefreshCw,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react';
import appsScriptCodeRaw from '../../../google-apps-script/Code.gs?raw';
import { useIspStore } from '../../context/IspStoreContext';
import {
  buildAllSectionSheetData,
  pingAppsScriptDatabase,
  pullDatabaseFromAppsScript,
  pushDatabaseToAppsScript,
  SECTION_TAB_CATALOG,
  validateAppsScriptUrl,
} from '../../services/appsScriptDb';

type PendingAction = 'push' | 'pull' | null;

export const AppsScriptDbModal: React.FC = () => {
  const {
    appsScriptModalOpen,
    setAppsScriptModalOpen,
    appsScriptConfig,
    updateAppsScriptConfig,
    replaceDatabaseFromAppsScript,
    autoSyncState,
    lastSyncError,
    lastServerCounts,
    recordServerSyncCounts,
    customers,
    distributions,
    expenses,
    loans,
    transfers,
    fundDeposits,
    catalog,
    expenseCategories,
    employees,
    roles,
    activeEmployeeId,
    discordConfig,
  } = useIspStore();

  const [urlInput, setUrlInput] = useState(appsScriptConfig.webAppUrl || '');
  const [secretInput, setSecretInput] = useState(
    appsScriptConfig.secretKey || '',
  );
  const [showScriptCode, setShowScriptCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [copiedEnvUrl, setCopiedEnvUrl] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingAction>(null);
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    setUrlInput(appsScriptConfig.webAppUrl || '');
    setSecretInput(appsScriptConfig.secretKey || '');
  }, [appsScriptConfig.webAppUrl, appsScriptConfig.secretKey]);

  const sectionRowCounts = useMemo(() => {
    const sheets = buildAllSectionSheetData({
      customers,
      distributions,
      expenses,
      loans,
      transfers,
      fundDeposits,
      catalog,
      expenseCategories,
      employees,
      roles,
      activeEmployeeId,
      appsScriptConfig,
      discordConfig,
    });
    return SECTION_TAB_CATALOG.map((meta) => ({
      ...meta,
      rows: Math.max(0, (sheets[meta.tab]?.length ?? 1) - 1),
    }));
  }, [
    customers,
    distributions,
    expenses,
    loans,
    transfers,
    fundDeposits,
    catalog,
    expenseCategories,
    employees,
    roles,
    activeEmployeeId,
    appsScriptConfig,
    discordConfig,
  ]);

  if (!appsScriptModalOpen) return null;

  const trimmedUrl = urlInput.trim();
  const isConnected = Boolean(appsScriptConfig.webAppUrl);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(appsScriptCodeRaw);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setStatusMessage({
        kind: 'error',
        text: 'Clipboard copy failed. Use "Download Code.gs" or copy manually from the code box.',
      });
    }
  };

  const handleDownloadCode = () => {
    const blob = new Blob([appsScriptCodeRaw], {
      type: 'text/javascript;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Code.gs';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyMobileShareLink = async () => {
    if (!appsScriptConfig.webAppUrl) return;
    const shareUrl = new URL(window.location.origin + window.location.pathname);
    shareUrl.searchParams.set('db', appsScriptConfig.webAppUrl);
    if (appsScriptConfig.secretKey) {
      shareUrl.searchParams.set('secret', appsScriptConfig.secretKey);
    }
    try {
      await navigator.clipboard.writeText(shareUrl.toString());
      setCopiedShareLink(true);
      window.setTimeout(() => setCopiedShareLink(false), 2500);
    } catch {
      setStatusMessage({
        kind: 'error',
        text: 'Clipboard copy failed.',
      });
    }
  };

  const handleCopyEnvValue = async () => {
    if (!appsScriptConfig.webAppUrl) return;
    try {
      await navigator.clipboard.writeText(appsScriptConfig.webAppUrl);
      setCopiedEnvUrl(true);
      window.setTimeout(() => setCopiedEnvUrl(false), 2500);
    } catch {
      setStatusMessage({
        kind: 'error',
        text: 'Clipboard copy failed.',
      });
    }
  };

  const handleTestAndConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    setPendingConfirm(null);
    setIsBusy(true);

    try {
      const validUrl = validateAppsScriptUrl(urlInput);
      const ping = await pingAppsScriptDatabase(validUrl, secretInput);
      const nextConfig = {
        ...appsScriptConfig,
        webAppUrl: validUrl,
        secretKey: secretInput.trim() || null,
        spreadsheetTitle:
          ping.spreadsheetTitle || appsScriptConfig.spreadsheetTitle || null,
        spreadsheetUrl:
          ping.spreadsheetUrl || appsScriptConfig.spreadsheetUrl || null,
        autoSync: true,
      };
      updateAppsScriptConfig(nextConfig);
      setUrlInput(validUrl);

      // Immediately hydrate live data from the connected Google Sheet,
      // or initialize/push local data if the Google Sheet has 0 records yet.
      try {
        const loaded = await pullDatabaseFromAppsScript(nextConfig);
        const remoteCount =
          loaded.counts.customers +
          loaded.counts.distributions +
          loaded.counts.expenses +
          loaded.counts.loans +
          loaded.counts.fundDeposits +
          loaded.counts.transfers;
        const localCount =
          customers.length +
          distributions.length +
          expenses.length +
          loans.length +
          fundDeposits.length +
          transfers.length;

        if (remoteCount > 0) {
          recordServerSyncCounts({
            Customers: loaded.counts.customers,
            Products_Catalog: loaded.counts.products,
            Product_Ledger: loaded.counts.distributions,
            Expenses: loaded.counts.expenses,
            Expense_Categories: loaded.counts.expenseCategories,
            Business_Loans: loaded.counts.loans,
            Fund_Deposits: loaded.counts.fundDeposits,
            Service_Charge_Transfers: loaded.counts.transfers,
            Employees: loaded.counts.employees,
            Roles: loaded.counts.roles,
          });
          replaceDatabaseFromAppsScript({
            ...loaded.snapshot,
            appsScriptConfig: {
              ...nextConfig,
              spreadsheetTitle:
                loaded.spreadsheetTitle || nextConfig.spreadsheetTitle,
              spreadsheetUrl:
                loaded.spreadsheetUrl || nextConfig.spreadsheetUrl,
              lastSyncedAt: new Date().toISOString(),
            },
          });
          setStatusMessage({
            kind: 'success',
            text: `Connected & Live Sync ON for "${loaded.spreadsheetTitle || ping.spreadsheetTitle || 'Google Sheet'}" — loaded ${loaded.counts.customers} customers, ${loaded.counts.expenses} expenses, ${loaded.counts.loans} loans, ${loaded.counts.fundDeposits} fund deposits & ${loaded.counts.employees} employees.`,
          });
        } else if (localCount > 0 || (ping.sheetsCount ?? 0) <= 1) {
          const pushed = await pushDatabaseToAppsScript(nextConfig, {
            customers,
            distributions,
            expenses,
            loans,
            transfers,
            fundDeposits,
            catalog,
            expenseCategories,
            employees,
            roles,
            activeEmployeeId,
            appsScriptConfig: nextConfig,
            discordConfig,
          });
          if (pushed.counts) {
            recordServerSyncCounts(pushed.counts);
          }
          updateAppsScriptConfig({
            ...nextConfig,
            spreadsheetTitle:
              pushed.spreadsheetTitle || nextConfig.spreadsheetTitle,
            spreadsheetUrl:
              pushed.spreadsheetUrl || nextConfig.spreadsheetUrl,
            lastSyncedAt: pushed.syncedAt || new Date().toISOString(),
          });
          setStatusMessage({
            kind: 'success',
            text: `Connected & Live Sync ON for "${pushed.spreadsheetTitle || ping.spreadsheetTitle || 'Google Sheet'}" — synced all ${pushed.syncedTabs?.length ?? SECTION_TAB_CATALOG.length} tabs (${loans.length} loans, ${fundDeposits.length} fund deposits).`,
          });
        } else {
          recordServerSyncCounts({
            Customers: loaded.counts.customers,
            Products_Catalog: loaded.counts.products,
            Product_Ledger: loaded.counts.distributions,
            Expenses: loaded.counts.expenses,
            Expense_Categories: loaded.counts.expenseCategories,
            Business_Loans: loaded.counts.loans,
            Fund_Deposits: loaded.counts.fundDeposits,
            Service_Charge_Transfers: loaded.counts.transfers,
            Employees: loaded.counts.employees,
            Roles: loaded.counts.roles,
          });
          if (loaded.counts.employees > 0 || loaded.counts.roles > 0) {
            replaceDatabaseFromAppsScript({
              ...loaded.snapshot,
              appsScriptConfig: {
                ...nextConfig,
                spreadsheetTitle:
                  loaded.spreadsheetTitle || nextConfig.spreadsheetTitle,
                spreadsheetUrl:
                  loaded.spreadsheetUrl || nextConfig.spreadsheetUrl,
                lastSyncedAt: new Date().toISOString(),
              },
            });
          }
          setStatusMessage({
            kind: 'success',
            text: `Connected & Live Sync ON for "${ping.spreadsheetTitle || 'Google Sheet'}" (${ping.sheetsCount ?? 0} tab(s)). Every change will now sync automatically both ways.`,
          });
        }
      } catch (syncErr) {
        setStatusMessage({
          kind: 'error',
          text: `Ping reached "${ping.spreadsheetTitle || 'Google Sheet'}", but initial POST sync failed: ${
            syncErr instanceof Error
              ? syncErr.message
              : 'Ensure Code.gs is deployed as a New version with Execute as: Me and Who has access: Anyone.'
          }`,
        });
      }
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Could not connect to Apps Script Web App URL.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleDisconnect = () => {
    updateAppsScriptConfig({
      webAppUrl: null,
      secretKey: null,
      spreadsheetTitle: null,
      spreadsheetUrl: null,
      autoSync: false,
      lastSyncedAt: null,
    });
    setUrlInput('');
    setSecretInput('');
    setPendingConfirm(null);
    setStatusMessage({
      kind: 'success',
      text: 'Disconnected Google Apps Script database URL. Local data remains safe in this browser.',
    });
  };

  const executeConfirmedAction = async () => {
    const action = pendingConfirm;
    if (!action) return;
    setPendingConfirm(null);
    setStatusMessage(null);
    setIsBusy(true);

    try {
      const validUrl = validateAppsScriptUrl(
        urlInput || appsScriptConfig.webAppUrl || '',
      );
      const effectiveConfig = {
        ...appsScriptConfig,
        webAppUrl: validUrl,
        secretKey: secretInput.trim() || null,
      };

      if (action === 'push') {
        const res = await pushDatabaseToAppsScript(effectiveConfig, {
          customers,
          distributions,
          expenses,
          loans,
          transfers,
          fundDeposits,
          catalog,
          expenseCategories,
          employees,
          roles,
          activeEmployeeId,
          appsScriptConfig: effectiveConfig,
          discordConfig,
        });
        if (res.counts) {
          recordServerSyncCounts(res.counts);
        }
        updateAppsScriptConfig({
          webAppUrl: validUrl,
          secretKey: secretInput.trim() || null,
          spreadsheetTitle:
            res.spreadsheetTitle || appsScriptConfig.spreadsheetTitle || null,
          spreadsheetUrl:
            res.spreadsheetUrl || appsScriptConfig.spreadsheetUrl || null,
          lastSyncedAt: res.syncedAt || new Date().toISOString(),
        });
        setStatusMessage({
          kind: 'success',
          text: `Synced all ${res.syncedTabs?.length ?? SECTION_TAB_CATALOG.length} section tabs to "${res.spreadsheetTitle || 'Google Sheet'}" (Loans: ${res.counts?.Business_Loans ?? loans.length}, Fund Deposits: ${res.counts?.Fund_Deposits ?? fundDeposits.length}, Customers: ${res.counts?.Customers ?? customers.length}, Expenses: ${res.counts?.Expenses ?? expenses.length}).`,
        });
      } else {
        const loaded = await pullDatabaseFromAppsScript(effectiveConfig);
        recordServerSyncCounts({
          Customers: loaded.counts.customers,
          Products_Catalog: loaded.counts.products,
          Product_Ledger: loaded.counts.distributions,
          Expenses: loaded.counts.expenses,
          Expense_Categories: loaded.counts.expenseCategories,
          Business_Loans: loaded.counts.loans,
          Fund_Deposits: loaded.counts.fundDeposits,
          Service_Charge_Transfers: loaded.counts.transfers,
          Employees: loaded.counts.employees,
          Roles: loaded.counts.roles,
        });
        replaceDatabaseFromAppsScript(loaded.snapshot);
        setStatusMessage({
          kind: 'success',
          text: `Loaded ${loaded.counts.customers} customers, ${loaded.counts.distributions} ledger rows, ${loaded.counts.expenses} expenses, ${loaded.counts.loans} loans, ${loaded.counts.fundDeposits} fund deposits, and ${loaded.counts.employees} employees from "${loaded.spreadsheetTitle}".`,
        });
      }
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Apps Script operation failed.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="apps-script-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="glass-modal rounded-3xl w-full max-w-3xl p-6 sm:p-7 space-y-5 my-auto max-h-[92vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200/70">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-2xl bg-emerald-600/12 border border-emerald-300/60 text-emerald-700 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="apps-script-modal-title"
                className="text-lg font-bold text-slate-900"
              >
                Google Apps Script Sheet Database
              </h2>
              <p className="font-bengali text-xs text-slate-500 mt-0.5">
                আপনার নিজের Google Apps Script Web App URL দিয়ে সরাসরি Google Sheet-এ
                প্রতিটি সেকশনের আলাদা ডাটাবেস শিট কানেক্ট ও সিঙ্ক করুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setPendingConfirm(null);
              setAppsScriptModalOpen(false);
            }}
            aria-label="Close Apps Script database modal"
            className="p-1.5 text-slate-400 hover:text-slate-800 rounded-xl hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Status Banner */}
        {statusMessage && (
          <div
            role={statusMessage.kind === 'error' ? 'alert' : 'status'}
            className={`rounded-2xl px-4 py-3 text-xs font-medium flex items-start gap-2.5 border ${
              statusMessage.kind === 'error'
                ? 'bg-rose-50/90 border-rose-200 text-rose-900'
                : 'bg-emerald-50/90 border-emerald-200 text-emerald-900'
            }`}
          >
            {statusMessage.kind === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}

        {/* Step 1: Connect Apps Script Web App URL */}
        <form
          onSubmit={handleTestAndConnect}
          className="rounded-2xl glass-subpanel p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-slate-800">
                1. Connect Google Apps Script Web App URL
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Paste the deployed <span className="font-mono">/exec</span> URL
                from Extensions → Apps Script → Deploy → Web app.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(typeof import.meta !== 'undefined' &&
                Boolean(import.meta.env?.VITE_APPS_SCRIPT_URL)) ||
              (typeof __VERCEL_APPS_SCRIPT_URL__ !== 'undefined' &&
                Boolean(__VERCEL_APPS_SCRIPT_URL__)) ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 rounded-lg">
                  <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                  Vercel Env Connected
                </span>
              ) : null}
              {appsScriptConfig.spreadsheetUrl && (
                <a
                  href={appsScriptConfig.spreadsheetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-200/70"
                >
                  Open Google Sheet
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
              {isConnected && (
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200/70 cursor-pointer"
                >
                  <Link2Off className="w-3 h-3" aria-hidden="true" />
                  Disconnect
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label
                htmlFor="apps-script-url-input"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Apps Script Web App URL *
              </label>
              <input
                id="apps-script-url-input"
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full px-3 py-2 text-xs rounded-xl glass-input font-mono"
              />
            </div>

            <div>
              <label
                htmlFor="apps-script-secret-input"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Secret Key (Optional)
              </label>
              <input
                id="apps-script-secret-input"
                type="password"
                value={secretInput}
                onChange={(e) => setSecretInput(e.target.value)}
                placeholder="Leave blank if unset"
                className="w-full px-3 py-2 text-xs rounded-xl glass-input font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={appsScriptConfig.autoSync}
                disabled={!isConnected}
                onChange={(e) =>
                  updateAppsScriptConfig({ autoSync: e.target.checked })
                }
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="font-medium">
                Live Two-Way Auto-Sync (instant push on edit + auto-pull from Google Sheet every 15s &amp; on tab focus)
              </span>
              {autoSyncState === 'syncing' && (
                <span className="text-[11px] font-mono text-blue-600">
                  (Live syncing...)
                </span>
              )}
              {autoSyncState === 'error' && (
                <span className="text-[11px] font-mono text-rose-600">
                  (Last auto-sync failed)
                </span>
              )}
            </label>

            <button
              type="submit"
              disabled={!trimmedUrl || isBusy}
              data-testid="apps-script-test-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white glass-btn-primary rounded-xl disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              {isBusy ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              Test &amp; Save Connection
            </button>
          </div>

          {autoSyncState === 'error' && lastSyncError && (
            <div
              role="alert"
              className="rounded-xl px-3.5 py-2.5 text-[11px] font-medium bg-rose-50 border border-rose-200 text-rose-900 flex items-start gap-2"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
              <span>
                <strong>Auto-sync error:</strong> {lastSyncError}
              </span>
            </div>
          )}

          {appsScriptConfig.lastSyncedAt && (
            <p className="text-[11px] text-slate-500">
              Last synced:{' '}
              <strong className="text-slate-700">
                {new Date(appsScriptConfig.lastSyncedAt).toLocaleString()}
              </strong>
              {appsScriptConfig.spreadsheetTitle
                ? ` · ${appsScriptConfig.spreadsheetTitle}`
                : ''}
            </p>
          )}

          {isConnected && (
            <div className="rounded-xl bg-blue-50/80 border border-blue-200/80 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bengali text-xs font-bold text-blue-950">
                  মোবাইল বা অন্য ডিভাইস থেকেও Google Sheet-এ অটো-সেভ চালু রাখতে চান?
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyMobileShareLink}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                  >
                    {copiedShareLink ? (
                      <Check className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      <Share2 className="w-3 h-3" aria-hidden="true" />
                    )}
                    {copiedShareLink ? 'Copied Mobile Link' : 'Copy Mobile Auto-Connect Link'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyEnvValue}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-blue-800 bg-white hover:bg-blue-50 border border-blue-200 rounded-lg cursor-pointer"
                  >
                    {copiedEnvUrl ? (
                      <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3 h-3" aria-hidden="true" />
                    )}
                    {copiedEnvUrl ? 'Copied URL' : 'Copy VITE_APPS_SCRIPT_URL'}
                  </button>
                </div>
              </div>
              <p className="font-bengali text-[11px] text-blue-900/85 leading-relaxed">
                সব মোবাইল ও কাস্টমারের ব্রাউজারে অটোমেটিক সিঙ্ক পেতে Vercel Dashboard →{' '}
                <span className="font-semibold">Settings → Environment Variables</span>-এ{' '}
                <code className="px-1 py-0.5 rounded bg-white/80 font-mono text-[10px]">
                  VITE_APPS_SCRIPT_URL
                </code>{' '}
                যোগ করে Redeploy করুন (অথবা দ্রুত টেস্টের জন্য Mobile Auto-Connect Link মোবাইলে ওপেন করুন)।
              </p>
            </div>
          )}
        </form>

        {/* Step 2: Copy / Download Apps Script Code.gs */}
        <section className="rounded-2xl glass-subpanel p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Code2 className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                2. Google Apps Script Backend (<span className="font-mono">Code.gs</span>)
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Paste into Google Sheets → Extensions → Apps Script, then Deploy as
                Web App (Execute as: <strong>Me</strong>, Access: <strong>Anyone</strong>).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
              >
                {copiedCode ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {copiedCode ? 'Copied Code.gs' : 'Copy Code.gs'}
              </button>
              <button
                type="button"
                onClick={handleDownloadCode}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Download
              </button>
              <button
                type="button"
                onClick={() => setShowScriptCode((v) => !v)}
                className="px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
              >
                {showScriptCode ? 'Hide Script' : 'View Script'}
              </button>
            </div>
          </div>

          {showScriptCode && (
            <pre className="mt-2 max-h-56 overflow-auto rounded-xl bg-slate-900 text-slate-100 p-3 text-[11px] font-mono leading-relaxed">
              <code>{appsScriptCodeRaw}</code>
            </pre>
          )}
        </section>

        {/* Step 3: All 16 Separate Section Tabs */}
        <section className="rounded-2xl glass-subpanel p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {SECTION_TAB_CATALOG.length} Separate Section Sheet Tabs (Zero Missing Fields)
            </p>
            <span className="text-[11px] text-slate-500">
              Each section gets its own tab automatically on Push
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {sectionRowCounts.map((item) => {
              const confirmedSheetRows =
                lastServerCounts &&
                Object.prototype.hasOwnProperty.call(lastServerCounts, item.tab)
                  ? lastServerCounts[item.tab]
                  : null;
              return (
                <div
                  key={item.tab}
                  className="rounded-xl bg-white/80 border border-white/90 px-3 py-2"
                >
                  <p
                    className="font-mono text-[11px] font-semibold text-slate-800 truncate"
                    title={item.tab}
                  >
                    {item.tab}
                  </p>
                  <p className="text-[10px] text-slate-500 truncate mt-0.5">
                    {item.section}
                  </p>
                  <div className="flex items-center justify-between gap-1 mt-1">
                    <p className="font-mono text-[11px] font-bold text-blue-700 tabular-nums">
                      App: {item.rows}
                    </p>
                    {confirmedSheetRows !== null ? (
                      <p className="font-mono text-[10px] font-semibold text-emerald-700 tabular-nums">
                        Sheet: {confirmedSheetRows}
                      </p>
                    ) : (
                      <p className="font-mono text-[10px] text-slate-400">
                        Sheet: —
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Confirmation Box */}
        {pendingConfirm && (
          <section
            role="alertdialog"
            aria-labelledby="apps-script-confirm-title"
            className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 space-y-3"
          >
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-950 space-y-1">
                <h3
                  id="apps-script-confirm-title"
                  className="font-bold text-sm"
                >
                  {pendingConfirm === 'push'
                    ? `Confirm Push All ${SECTION_TAB_CATALOG.length} Section Tabs to Google Sheet?`
                    : 'Confirm Load Database from Google Sheet?'}
                </h3>
                {pendingConfirm === 'push' ? (
                  <p className="leading-relaxed">
                    This will write all {SECTION_TAB_CATALOG.length} separate
                    section sheets (Customers, Connection Schedule, Completed
                    Connections, Products Catalog, Product Ledger, Cost Ledger,
                    Expenses, Expense Categories, Expense Audit Statement, Fund
                    Deposits, Fund Balances Summary, SC Transfers, Business
                    Loans, Loan Repayments, Employees, Roles, and System Meta)
                    to your Apps Script Spreadsheet.
                  </p>
                ) : (
                  <p className="leading-relaxed">
                    This will pull all canonical database tabs from your Apps
                    Script Google Sheet and replace the current local records in
                    this browser.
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
                {pendingConfirm === 'push'
                  ? 'Confirm & Sync All Sections'
                  : 'Confirm & Load Data'}
              </button>
            </div>
          </section>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/70">
          <button
            type="button"
            disabled={!trimmedUrl || isBusy}
            onClick={() => setPendingConfirm('pull')}
            data-testid="apps-script-pull-btn"
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-800 glass-btn-secondary rounded-xl disabled:opacity-45 cursor-pointer"
          >
            <CloudDownload className="w-4 h-4 text-blue-600" aria-hidden="true" />
            Load from Google Sheet
          </button>

          <button
            type="button"
            disabled={!trimmedUrl || isBusy}
            onClick={() => setPendingConfirm('push')}
            data-testid="apps-script-push-btn"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white glass-btn-primary rounded-xl disabled:opacity-45 cursor-pointer"
          >
            {isBusy ? (
              <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <CloudUpload className="w-4 h-4" aria-hidden="true" />
            )}
            {isBusy
              ? 'Syncing All Sections...'
              : 'Push All Sections to Google Sheet'}
          </button>
        </div>
      </div>
    </div>
  );
};
