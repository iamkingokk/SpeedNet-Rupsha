/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { Lock } from 'lucide-react';
import { IspStoreProvider, useIspStore } from './context/IspStoreContext';
import { TopModuleBar } from './components/TopModuleBar';
import { PortalLoginPage } from './components/portal/PortalLoginPage';
import { RegistrationPage } from './components/registration/RegistrationPage';
import { OperationsSidebar } from './components/operations/OperationsSidebar';
import { CustomerOverview } from './components/operations/CustomerOverview';
import { ConnectionSchedule } from './components/operations/ConnectionSchedule';
import { StatusManager } from './components/operations/StatusManager';
import { CompletedConnectionsPage } from './components/operations/CompletedConnectionsPage';
import { ProductLedger } from './components/operations/ProductLedger';
import { CostLedgerReports } from './components/operations/CostLedgerReports';
import { AddProductPage } from './components/store/AddProductPage';
import { ExpenseEntryPage } from './components/expenses/ExpenseEntryPage';
import { ExpenseApprovalPage } from './components/expenses/ExpenseApprovalPage';
import { ProductDailyExpense } from './components/expenses/ProductDailyExpense';
import { BusinessLoanManager } from './components/expenses/BusinessLoanManager';
import { ExpenseAuditReport } from './components/expenses/ExpenseAuditReport';
import { ExpenseCategoryPage } from './components/expenses/ExpenseCategoryPage';
import { FundManagementPage } from './components/expenses/FundManagementPage';
import { EmployeeManagementPage } from './components/employees/EmployeeManagementPage';
import { RoleManagementPage } from './components/employees/RoleManagementPage';
import { AppsScriptDbModal } from './components/common/AppsScriptDbModal';
import { DiscordWebhookPage } from './components/common/DiscordWebhookPage';
import { SECTION_MODULE_MAP } from './data/seedData';
import type { MainModule } from './types/isp';

const IspWorkspace: React.FC = () => {
  const {
    activeModule,
    userSection,
    isPortalAuthenticated,
    activeEmployee,
    activeRole,
    canAccessModule,
    employees,
    adminPreviewOriginId,
    exitEmployeePreview,
    logoutFromUserManagement,
  } = useIspStore();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeModule, userSection]);

  const showPortalLogin =
    activeModule === 'portal' ||
    (activeModule === 'users' && !isPortalAuthenticated);

  const requiredModule = SECTION_MODULE_MAP[userSection];
  const hasAccess = canAccessModule(requiredModule);
  const previewOriginEmployee = adminPreviewOriginId
    ? employees.find((e) => e.id === adminPreviewOriginId)
    : undefined;

  return (
    <div className="min-h-[100dvh] flex flex-col text-slate-900">
      {!showPortalLogin && <TopModuleBar />}

      {showPortalLogin && <PortalLoginPage />}

      {activeModule === 'registration' && <RegistrationPage />}

      {activeModule === 'expense-entry' && <ExpenseEntryPage />}

      {activeModule === 'users' && isPortalAuthenticated && (
        <div className="print-form-wrapper flex-1 flex flex-col lg:flex-row gap-3 lg:gap-5 max-w-[1440px] w-full mx-auto px-3 sm:px-6 py-3 sm:py-5">
          <OperationsSidebar />
          <main className="flex-1 min-w-0 pb-6 sm:pb-8 print:pb-0">
            {adminPreviewOriginId && previewOriginEmployee && (
              <div className="mb-4 rounded-2xl glass-panel border-indigo-300/80 bg-indigo-50/85 px-3.5 sm:px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-indigo-950 no-print">
                <span>
                  Previewing portal access as{' '}
                  <strong>{activeEmployee.fullName}</strong> ({activeRole.name}
                  {activeEmployee.permissionMode === 'custom'
                    ? ' · Custom Permissions'
                    : ''}
                  )
                </span>
                <button
                  type="button"
                  onClick={exitEmployeePreview}
                  className="w-full sm:w-auto px-3.5 py-2 text-xs font-semibold text-white glass-btn-primary rounded-lg cursor-pointer text-center whitespace-nowrap"
                >
                  Exit Preview ({previewOriginEmployee.fullName})
                </button>
              </div>
            )}

            {!hasAccess ? (
              <section className="glass-panel rounded-3xl p-6 sm:p-10 text-center max-w-lg mx-auto mt-4 sm:mt-10 space-y-3">
                <span className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-700 flex items-center justify-center mx-auto">
                  <Lock className="w-6 h-6" aria-hidden="true" />
                </span>
                <h1 className="text-lg font-bold text-slate-900">
                  No Portal Modules Assigned
                </h1>
                <p className="text-xs text-slate-600 leading-relaxed">
                  <strong>{activeEmployee.fullName}</strong> ({activeRole.name}
                  ) currently does not have <strong>View</strong> permission for
                  any portal section. Please contact your Super Admin to assign
                  module access in Employee Management or Role Management.
                </p>
                {adminPreviewOriginId ? (
                  <button
                    type="button"
                    onClick={exitEmployeePreview}
                    className="mt-2 w-full sm:w-auto px-4 py-2.5 text-xs font-semibold text-white glass-btn-primary rounded-xl cursor-pointer"
                  >
                    Exit Preview &amp; Return
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={logoutFromUserManagement}
                    className="mt-2 w-full sm:w-auto px-4 py-2.5 text-xs font-semibold text-white glass-btn-primary rounded-xl cursor-pointer"
                  >
                    Sign Out
                  </button>
                )}
              </section>
            ) : (
              <>
                {userSection === 'overview' && <CustomerOverview />}
                {userSection === 'schedule' && <ConnectionSchedule />}
                {userSection === 'status' && <StatusManager />}
                {userSection === 'completed-connections' && (
                  <CompletedConnectionsPage />
                )}
                {userSection === 'add-product' && <AddProductPage />}
                {userSection === 'product-ledger' && <ProductLedger />}
                {userSection === 'cost-ledger' && <CostLedgerReports />}
                {userSection === 'fund-management' && <FundManagementPage />}
                {userSection === 'expense-approval' && <ExpenseApprovalPage />}
                {userSection === 'expenses-ledger' && <ProductDailyExpense />}
                {userSection === 'business-loan' && <BusinessLoanManager />}
                {userSection === 'audit-report' && <ExpenseAuditReport />}
                {userSection === 'expense-category' && <ExpenseCategoryPage />}
                {userSection === 'employee-management' && (
                  <EmployeeManagementPage />
                )}
                {userSection === 'role-management' && <RoleManagementPage />}
                {userSection === 'discord-webhooks' && <DiscordWebhookPage />}
              </>
            )}
          </main>
        </div>
      )}

      <AppsScriptDbModal />
    </div>
  );
};

export default function App() {
  return (
    <IspStoreProvider>
      <IspWorkspace />
    </IspStoreProvider>
  );
}
