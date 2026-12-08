import React, { useEffect, useRef } from 'react';
import {
  Activity,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Database,
  ExternalLink,
  FileCheck2,
  FilePieChart,
  Landmark,
  LayoutDashboard,
  LogOut,
  PackagePlus,
  Receipt,
  ShieldCheck,
  Tags,
  Users,
  Wallet,
  Webhook,
  Wrench,
  X,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import type { SystemModuleKey, UserSection } from '../../types/isp';

interface SidebarItem {
  id: UserSection;
  label: string;
  icon: React.FC<{ className?: string }>;
  moduleKey: SystemModuleKey;
  count?: number;
}

export const OperationsSidebar: React.FC = () => {
  const {
    userSection,
    setUserSection,
    setActiveModule,
    customers,
    expenses,
    employees,
    roles,
    activeEmployee,
    activeRole,
    canAccessModule,
    logoutFromUserManagement,
    appsScriptConfig,
    setAppsScriptModalOpen,
    discordConfig,
    mobileNavOpen,
    setMobileNavOpen,
    autoSyncState,
  } = useIspStore();

  const stripRef = useRef<HTMLDivElement | null>(null);
  const stripBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const container = stripRef.current;
    const activeBtn = stripBtnRefs.current[userSection];
    if (!container || !activeBtn) return;
    const targetLeft =
      activeBtn.offsetLeft - container.clientWidth / 2 + activeBtn.clientWidth / 2;
    container.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: 'smooth',
    });
  }, [userSection]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [mobileNavOpen, setMobileNavOpen]);

  const pendingCount = customers.filter((c) => c.status === 'Pending').length;
  const processingCount = customers.filter(
    (c) => c.status === 'Processing',
  ).length;
  const completedCount = customers.filter(
    (c) => c.status === 'Completed',
  ).length;
  const pendingExpenseCount = expenses.filter(
    (e) => e.status === 'Pending',
  ).length;

  const userGroupItems: SidebarItem[] = [
    {
      id: 'overview',
      label: 'Customer Overview',
      icon: LayoutDashboard,
      moduleKey: 'customerOverview',
      count: pendingCount > 0 ? pendingCount : undefined,
    },
    {
      id: 'schedule',
      label: 'Connection Schedule',
      icon: CalendarClock,
      moduleKey: 'connectionSchedule',
      count: processingCount > 0 ? processingCount : undefined,
    },
    {
      id: 'status',
      label: 'Status Manager',
      icon: Activity,
      moduleKey: 'statusManager',
    },
    {
      id: 'completed-connections',
      label: 'Completed Connection',
      icon: CheckCircle2,
      moduleKey: 'completedConnections',
      count: completedCount > 0 ? completedCount : undefined,
    },
  ];

  const storeGroupItems: SidebarItem[] = [
    {
      id: 'add-product',
      label: 'Add Product',
      icon: PackagePlus,
      moduleKey: 'addProduct',
    },
    {
      id: 'product-ledger',
      label: 'Product Ledger',
      icon: Wrench,
      moduleKey: 'productLedger',
    },
    {
      id: 'cost-ledger',
      label: 'Cost Ledger & Reports',
      icon: FilePieChart,
      moduleKey: 'costLedger',
    },
  ];

  const expenseGroupItems: SidebarItem[] = [
    {
      id: 'expense-approval',
      label: 'Expense Approval',
      icon: ClipboardCheck,
      moduleKey: 'expenseApproval',
      count: pendingExpenseCount > 0 ? pendingExpenseCount : undefined,
    },
    {
      id: 'expenses-ledger',
      label: 'Expense Report',
      icon: Receipt,
      moduleKey: 'expenseReport',
    },
    {
      id: 'audit-report',
      label: 'Expense Audit Report',
      icon: FileCheck2,
      moduleKey: 'expenseAudit',
    },
    {
      id: 'expense-category',
      label: 'Expense Category',
      icon: Tags,
      moduleKey: 'expenseCategory',
    },
  ];

  const bankingGroupItems: SidebarItem[] = [
    {
      id: 'fund-management',
      label: 'Fund',
      icon: Wallet,
      moduleKey: 'fundManagement',
    },
    {
      id: 'business-loan',
      label: 'Business Loan',
      icon: Landmark,
      moduleKey: 'businessLoan',
    },
  ];

  const employeeGroupItems: SidebarItem[] = [
    {
      id: 'employee-management',
      label: 'Employees',
      icon: Users,
      moduleKey: 'employeeManagement',
      count: employees.length,
    },
    {
      id: 'role-management',
      label: 'Role Management',
      icon: ShieldCheck,
      moduleKey: 'roleManagement',
      count: roles.length,
    },
  ];

  const visibleUserGroupItems = userGroupItems.filter((item) =>
    canAccessModule(item.moduleKey),
  );
  const visibleStoreGroupItems = storeGroupItems.filter((item) =>
    canAccessModule(item.moduleKey),
  );
  const visibleExpenseGroupItems = expenseGroupItems.filter((item) =>
    canAccessModule(item.moduleKey),
  );
  const visibleBankingGroupItems = bankingGroupItems.filter((item) =>
    canAccessModule(item.moduleKey),
  );
  const visibleEmployeeGroupItems = employeeGroupItems.filter((item) =>
    canAccessModule(item.moduleKey),
  );

  const canSyncSheets = canAccessModule('googleSheetsSync');
  const canManageDiscord = canAccessModule('discordWebhooks');
  const activeDiscordCount = [
    discordConfig.newConnection,
    discordConfig.connectionCompleted,
    discordConfig.expenseRequest,
    discordConfig.expenseApproved,
  ].filter((ch) => Boolean(ch.url) && ch.enabled).length;

  const handleSelectSection = (id: UserSection) => {
    setUserSection(id);
    setMobileNavOpen(false);
  };

  const renderNavButton = (item: SidebarItem, isMobileDrawer = false) => {
    const Icon = item.icon;
    const active = userSection === item.id;

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleSelectSection(item.id)}
        aria-current={active ? 'page' : undefined}
        className={`w-full flex items-center justify-between gap-2.5 px-3.5 ${
          isMobileDrawer ? 'py-2.5 min-h-[44px]' : 'py-2'
        } rounded-xl text-sm font-medium transition-all cursor-pointer whitespace-nowrap ${
          active
            ? 'glass-btn-primary text-white font-semibold'
            : 'text-slate-200/85 hover:bg-white/10 hover:text-white'
        }`}
      >
        <span className="flex items-center gap-2.5 truncate">
          <Icon className="w-4 h-4 shrink-0" />
          <span className="truncate">{item.label}</span>
        </span>
        {item.count !== undefined && (
          <span
            className={`font-mono text-xs tabular-nums ${
              active ? 'text-blue-100' : 'text-sky-200/75'
            }`}
          >
            {item.count}
          </span>
        )}
      </button>
    );
  };

  const renderSidebarBody = (isMobileDrawer = false) => (
    <>
      <div className="p-4">
        <div className="px-2 pb-3.5 mb-3.5 border-b border-white/12 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-base sm:text-sm font-bold text-white tracking-tight">
              SpeedNet Rupsha
            </p>
            <p className="text-xs text-sky-200/85 mt-0.5 truncate">
              {activeEmployee.fullName} · {activeRole.name}
              {activeEmployee.permissionMode === 'custom' ? ' (Custom)' : ''}
            </p>
          </div>
          {isMobileDrawer && (
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation drawer"
              className="p-2 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0 -mr-1 -mt-1"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>

        <nav aria-label="Operations sections" className="space-y-4">
          {/* Group 1: User */}
          {visibleUserGroupItems.length > 0 && (
            <div>
              <p className="px-3 text-[11px] font-semibold tracking-wider text-sky-200/60 mb-1.5">
                User
              </p>
              <div className="space-y-1">
                {visibleUserGroupItems.map((item) =>
                  renderNavButton(item, isMobileDrawer),
                )}
              </div>
            </div>
          )}

          {/* Group 2: Store Management */}
          {visibleStoreGroupItems.length > 0 && (
            <div
              className={
                visibleUserGroupItems.length > 0
                  ? 'pt-3.5 border-t border-white/12'
                  : undefined
              }
            >
              <p className="px-3 text-[11px] font-semibold tracking-wider text-sky-200/60 mb-1.5">
                Store Management
              </p>
              <div className="space-y-1">
                {visibleStoreGroupItems.map((item) =>
                  renderNavButton(item, isMobileDrawer),
                )}
              </div>
            </div>
          )}

          {/* Group 3: Expense Management */}
          {visibleExpenseGroupItems.length > 0 && (
            <div
              className={
                visibleUserGroupItems.length > 0 ||
                visibleStoreGroupItems.length > 0
                  ? 'pt-3.5 border-t border-white/12'
                  : undefined
              }
            >
              <p className="px-3 text-[11px] font-semibold tracking-wider text-sky-200/60 mb-1.5">
                Expense Management
              </p>
              <div className="space-y-1">
                {visibleExpenseGroupItems.map((item) =>
                  renderNavButton(item, isMobileDrawer),
                )}
              </div>
            </div>
          )}

          {/* Group 4: Banking */}
          {visibleBankingGroupItems.length > 0 && (
            <div
              className={
                visibleUserGroupItems.length > 0 ||
                visibleStoreGroupItems.length > 0 ||
                visibleExpenseGroupItems.length > 0
                  ? 'pt-3.5 border-t border-white/12'
                  : undefined
              }
            >
              <p className="px-3 text-[11px] font-semibold tracking-wider text-sky-200/60 mb-1.5">
                Banking
              </p>
              <div className="space-y-1">
                {visibleBankingGroupItems.map((item) =>
                  renderNavButton(item, isMobileDrawer),
                )}
              </div>
            </div>
          )}

          {/* Group 5: Employee & Role Management */}
          {visibleEmployeeGroupItems.length > 0 && (
            <div
              className={
                visibleUserGroupItems.length > 0 ||
                visibleStoreGroupItems.length > 0 ||
                visibleExpenseGroupItems.length > 0 ||
                visibleBankingGroupItems.length > 0
                  ? 'pt-3.5 border-t border-white/12'
                  : undefined
              }
            >
              <p className="px-3 text-[11px] font-semibold tracking-wider text-sky-200/60 mb-1.5">
                Employee &amp; Roles
              </p>
              <div className="space-y-1">
                {visibleEmployeeGroupItems.map((item) =>
                  renderNavButton(item, isMobileDrawer),
                )}
              </div>
            </div>
          )}
        </nav>

        {/* Quick Forms + Apps Script Database */}
        <div className="mt-4 pt-3.5 border-t border-white/12 space-y-1.5">
          {canSyncSheets && (
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                setAppsScriptModalOpen(true);
              }}
              data-testid={
                isMobileDrawer
                  ? 'mobile-apps-script-db-btn'
                  : 'sidebar-apps-script-db-btn'
              }
              className="w-full flex items-center justify-between gap-2 px-3 py-2.5 min-h-[44px] sm:min-h-0 rounded-xl text-sm sm:text-xs font-semibold border transition-colors bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/25 text-emerald-200 cursor-pointer"
            >
              <span className="flex items-center gap-2 truncate">
                <Database className="w-4 h-4 shrink-0 text-emerald-300" />
                <span className="truncate">Apps Script DB</span>
              </span>
              <span
                className={`text-xs sm:text-[11px] font-mono shrink-0 ${
                  autoSyncState === 'error' ? 'text-rose-300' : 'text-emerald-300'
                }`}
              >
                {autoSyncState === 'syncing'
                  ? 'Syncing'
                  : autoSyncState === 'error'
                    ? 'Error'
                    : appsScriptConfig.webAppUrl
                      ? appsScriptConfig.autoSync
                        ? 'Auto'
                        : 'Linked'
                      : 'Connect'}
              </span>
            </button>
          )}

          {canManageDiscord && (
            <button
              type="button"
              onClick={() => handleSelectSection('discord-webhooks')}
              aria-current={userSection === 'discord-webhooks' ? 'page' : undefined}
              data-testid={
                isMobileDrawer
                  ? 'mobile-discord-webhook-btn'
                  : 'sidebar-discord-webhook-btn'
              }
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 min-h-[44px] sm:min-h-0 rounded-xl text-sm sm:text-xs font-semibold border transition-colors cursor-pointer ${
                userSection === 'discord-webhooks'
                  ? 'glass-btn-primary border-blue-400/40 text-white'
                  : 'bg-indigo-500/15 hover:bg-indigo-500/25 border-indigo-400/25 text-indigo-200'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Webhook
                  className={`w-4 h-4 shrink-0 ${
                    userSection === 'discord-webhooks'
                      ? 'text-white'
                      : 'text-indigo-300'
                  }`}
                />
                <span className="truncate">Discord Webhook</span>
              </span>
              <span
                className={`text-xs sm:text-[11px] font-mono tabular-nums shrink-0 ${
                  userSection === 'discord-webhooks'
                    ? 'text-blue-100'
                    : activeDiscordCount > 0
                      ? 'text-emerald-300'
                      : 'text-indigo-200/80'
                }`}
              >
                {activeDiscordCount > 0 ? `${activeDiscordCount}/4 Live` : '0/4'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveModule('registration')}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 rounded-xl text-sm sm:text-xs font-medium text-slate-200/85 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <ExternalLink className="w-4 h-4 text-sky-400 shrink-0" />
            <span>Registration Form</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveModule('expense-entry')}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 rounded-xl text-sm sm:text-xs font-medium text-slate-200/85 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <ExternalLink className="w-4 h-4 text-amber-300 shrink-0" />
            <span>Expense Entry Form</span>
          </button>
        </div>
      </div>

      <div className="p-3.5 border-t border-white/12 space-y-1.5">
        <button
          type="button"
          onClick={() => {
            setMobileNavOpen(false);
            logoutFromUserManagement();
          }}
          data-testid={
            isMobileDrawer ? 'mobile-logout-btn' : 'sidebar-logout-btn'
          }
          className="w-full flex items-center justify-center gap-2 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 rounded-xl text-sm sm:text-xs font-semibold text-rose-200 hover:text-white bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/20 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
          <span>Logout</span>
        </button>
      </div>
    </>
  );

  const allVisibleItems = [
    ...visibleUserGroupItems,
    ...visibleStoreGroupItems,
    ...visibleExpenseGroupItems,
    ...visibleBankingGroupItems,
    ...visibleEmployeeGroupItems,
  ];

  return (
    <>
      {/* Non-sticky Mobile Quick Section Switcher */}
      <div className="lg:hidden no-print -mx-3 px-3 pb-1">
        <div
          ref={stripRef}
          role="navigation"
          aria-label="Quick module switcher"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1.5 px-0.5"
        >
          {allVisibleItems.map((item) => {
            const Icon = item.icon;
            const active = userSection === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  stripBtnRefs.current[item.id] = el;
                }}
                type="button"
                onClick={() => handleSelectSection(item.id)}
                data-testid={`mobile-strip-tab-${item.id}`}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
                  active
                    ? 'glass-btn-primary text-white border-blue-500 shadow-sm'
                    : 'bg-white/80 hover:bg-white text-slate-700 border-white/85 shadow-xs'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
                {item.count !== undefined && (
                  <span
                    className={`font-mono text-xs tabular-nums px-1.5 py-0.5 rounded-md ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200/80 text-slate-700'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}

          {canSyncSheets && (
            <button
              type="button"
              onClick={() => setAppsScriptModalOpen(true)}
              data-testid="mobile-strip-apps-script-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl text-xs font-semibold bg-emerald-50/90 text-emerald-800 border border-emerald-200/80 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Database className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>DB Sheet</span>
            </button>
          )}

          {canManageDiscord && (
            <button
              type="button"
              ref={(el) => {
                stripBtnRefs.current['discord-webhooks'] = el;
              }}
              onClick={() => handleSelectSection('discord-webhooks')}
              data-testid="mobile-strip-discord-btn"
              aria-current={userSection === 'discord-webhooks' ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
                userSection === 'discord-webhooks'
                  ? 'glass-btn-primary text-white border-blue-500 shadow-sm'
                  : 'bg-indigo-50/90 text-indigo-800 border-indigo-200/80'
              }`}
            >
              <Webhook className="w-4 h-4 shrink-0" />
              <span>Discord</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Slide-Over Drawer (opened via top bar menu button) */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-[290px] max-w-[85vw] h-full glass-sidebar text-slate-100 flex flex-col justify-between overflow-y-auto shadow-2xl">
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}

      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:flex lg:w-[274px] glass-sidebar text-slate-100 rounded-2xl shrink-0 flex-col justify-between lg:sticky lg:top-20 lg:self-start lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto no-print">
        {renderSidebarBody(false)}
      </aside>
    </>
  );
};
