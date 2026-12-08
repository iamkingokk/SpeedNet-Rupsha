import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_MATERIAL_CATALOG,
  normalizeRolePermissions,
  ORDERED_USER_SECTIONS,
  resolveEmployeePermissions,
  SECTION_MODULE_MAP,
  SEED_CUSTOMERS,
  SEED_DISTRIBUTIONS,
  SEED_EMPLOYEES,
  SEED_EXPENSES,
  SEED_FUND_DEPOSITS,
  SEED_LOANS,
  SEED_ROLES,
  SEED_TRANSFERS,
  TODAY_ISO,
} from '../data/seedData';
import type {
  AppsScriptDbConfig,
  BusinessLoan,
  ConnectionStatus,
  CrudAction,
  Customer,
  DeletedTombstones,
  DiscordDeliveryLog,
  DiscordEventKey,
  DiscordWebhookConfig,
  ExpenseCategoryCatalog,
  ExpenseEntry,
  ExpenseType,
  FundDeposit,
  FundingSplit,
  LoanRepayment,
  MainModule,
  MaterialCatalog,
  PortalEmployee,
  PortalRole,
  PreAssignedMaterials,
  ProductDistribution,
  RoleModulePermissions,
  ServiceChargeTransfer,
  SystemModuleKey,
  UserSection,
} from '../types/isp';
import {
  ALL_SECTION_TABS,
  buildSectionTabFingerprints,
  createEmptyDeletedTombstones,
  dedupeById,
  diffChangedSheetTabs,
  mergeDeletedTombstones,
  normalizeDeletedTombstones,
  pullDatabaseFromAppsScript,
  pushDatabaseToAppsScript,
  validateAppsScriptUrl,
  type SheetTabName,
} from '../services/appsScriptDb';
import {
  buildConnectionCompletedEmbed,
  buildExpenseApprovedEmbed,
  buildExpenseRequestEmbed,
  buildNewConnectionEmbed,
  buildTestWebhookEmbed,
  createDefaultDiscordWebhookConfig,
  createEmptyDiscordChannelConfig,
  DISCORD_CHANNEL_META,
  normalizeDiscordWebhookConfig,
  sendDiscordWebhook,
  validateDiscordWebhookUrl,
  type DiscordWebhookPayload,
} from '../services/discordWebhook';
import { calculateProductDistributionCosts } from '../utils/calculations';

const STORAGE_KEY = 'speednet_rupsha_isp_state_prod_v1';
const PENDING_SYNC_STORAGE_KEY = 'speednet_rupsha_pending_sync_v1';

interface SyncCheckpoint {
  pending: boolean;
  syncedFingerprint: string | null;
}

function readSyncCheckpoint(): SyncCheckpoint {
  try {
    const raw = localStorage.getItem(PENDING_SYNC_STORAGE_KEY);
    if (!raw) return { pending: false, syncedFingerprint: null };
    const parsed = JSON.parse(raw) as Partial<SyncCheckpoint>;
    return {
      pending: Boolean(parsed.pending),
      syncedFingerprint:
        typeof parsed.syncedFingerprint === 'string'
          ? parsed.syncedFingerprint
          : null,
    };
  } catch {
    return { pending: false, syncedFingerprint: null };
  }
}

function writeSyncCheckpoint(pending: boolean, syncedFingerprint: string | null) {
  try {
    localStorage.setItem(
      PENDING_SYNC_STORAGE_KEY,
      JSON.stringify({ pending, syncedFingerprint }),
    );
  } catch {
    // Ignore quota errors
  }
}

function cleanEnv(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().replace(/^["']|["']$/g, '').trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export interface PersistedIspState {
  customers: Customer[];
  distributions: ProductDistribution[];
  expenses: ExpenseEntry[];
  loans: BusinessLoan[];
  transfers: ServiceChargeTransfer[];
  fundDeposits: FundDeposit[];
  catalog: MaterialCatalog;
  expenseCategories: ExpenseCategoryCatalog;
  employees: PortalEmployee[];
  roles: PortalRole[];
  activeEmployeeId: string;
  appsScriptConfig: AppsScriptDbConfig;
  discordConfig?: DiscordWebhookConfig;
  deletedTombstones?: DeletedTombstones;
}

type InternalIspState = PersistedIspState & {
  discordConfig: DiscordWebhookConfig;
  deletedTombstones: DeletedTombstones;
};

function readAppsScriptFromQuery(): {
  webAppUrl: string | null;
  secretKey: string | null;
} {
  if (typeof window === 'undefined') {
    return { webAppUrl: null, secretKey: null };
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const rawDb = params.get('db');
    if (!rawDb) return { webAppUrl: null, secretKey: null };
    const validUrl = validateAppsScriptUrl(rawDb);
    const rawSecret = params.get('secret')?.trim() || null;
    params.delete('db');
    params.delete('secret');
    const remaining = params.toString();
    const nextUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash || ''}`;
    window.history.replaceState({}, '', nextUrl);
    return { webAppUrl: validUrl, secretKey: rawSecret };
  } catch {
    return { webAppUrl: null, secretKey: null };
  }
}

const BUILTIN_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbxpVXFmKBo52MNDkIsh9GUPT-r3g4JfUCmg6HLC6k2raKaBOp9fqZsvWBFPm9KuwLY/exec';

function safeValidAppsScriptUrl(raw: unknown): string | null {
  const cleaned = cleanEnv(raw);
  if (!cleaned) return null;
  try {
    return validateAppsScriptUrl(cleaned);
  } catch {
    return null;
  }
}

const ENV_APPS_SCRIPT_URL =
  safeValidAppsScriptUrl(
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env.VITE_APPS_SCRIPT_URL
      : undefined,
  ) ||
  safeValidAppsScriptUrl(
    typeof __VERCEL_APPS_SCRIPT_URL__ !== 'undefined'
      ? __VERCEL_APPS_SCRIPT_URL__
      : undefined,
  ) ||
  BUILTIN_APPS_SCRIPT_URL;
const ENV_APPS_SCRIPT_SECRET =
  cleanEnv(
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env.VITE_APPS_SCRIPT_SECRET
      : undefined,
  ) ||
  cleanEnv(
    typeof __VERCEL_APPS_SCRIPT_SECRET__ !== 'undefined'
      ? __VERCEL_APPS_SCRIPT_SECRET__
      : undefined,
  ) ||
  null;

const DEFAULT_APPS_SCRIPT_CONFIG: AppsScriptDbConfig = {
  webAppUrl: ENV_APPS_SCRIPT_URL,
  secretKey: ENV_APPS_SCRIPT_SECRET,
  spreadsheetTitle: null,
  spreadsheetUrl: null,
  autoSync: Boolean(ENV_APPS_SCRIPT_URL),
  lastSyncedAt: null,
};

function createEnvAwareDiscordConfig(): DiscordWebhookConfig {
  const base = createDefaultDiscordWebhookConfig();
  const envMap: Record<DiscordEventKey, string | undefined> = {
    newConnection: cleanEnv(
      typeof import.meta !== 'undefined' && import.meta.env
        ? import.meta.env.VITE_DISCORD_NEW_CONNECTION_URL
        : undefined,
    ),
    connectionCompleted: cleanEnv(
      typeof import.meta !== 'undefined' && import.meta.env
        ? import.meta.env.VITE_DISCORD_CONNECTION_COMPLETE_URL
        : undefined,
    ),
    expenseRequest: cleanEnv(
      typeof import.meta !== 'undefined' && import.meta.env
        ? import.meta.env.VITE_DISCORD_EXPENSE_REQUEST_URL
        : undefined,
    ),
    expenseApproved: cleanEnv(
      typeof import.meta !== 'undefined' && import.meta.env
        ? import.meta.env.VITE_DISCORD_EXPENSE_APPROVED_URL
        : undefined,
    ),
  };
  (Object.keys(envMap) as DiscordEventKey[]).forEach((key) => {
    const rawUrl = envMap[key];
    if (!rawUrl) return;
    const check = validateDiscordWebhookUrl(rawUrl);
    if (check.valid && check.normalizedUrl) {
      base[key] = {
        ...createEmptyDiscordChannelConfig(),
        url: check.normalizedUrl,
        enabled: true,
      };
    }
  });
  return base;
}

function mergeDiscordWithEnvDefaults(
  raw?: Partial<DiscordWebhookConfig> | null,
): DiscordWebhookConfig {
  const normalized = normalizeDiscordWebhookConfig(raw);
  const envDefaults = createEnvAwareDiscordConfig();
  const keys: DiscordEventKey[] = [
    'newConnection',
    'connectionCompleted',
    'expenseRequest',
    'expenseApproved',
  ];
  for (const key of keys) {
    if (!normalized[key].url && envDefaults[key].url) {
      normalized[key] = envDefaults[key];
    }
  }
  return normalized;
}

function sanitizeCategoryList(raw: unknown, fallback: string[]): string[] {
  if (!Array.isArray(raw)) return [...fallback];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of raw) {
    const label = String(item ?? '').trim();
    if (!label) continue;
    const key = label.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(label);
    }
  }
  return cleaned.length > 0 ? cleaned : [...fallback];
}

function normalizeExpenseCategories(
  raw?: Partial<ExpenseCategoryCatalog> | null,
): ExpenseCategoryCatalog {
  return {
    daily: sanitizeCategoryList(raw?.daily, DEFAULT_EXPENSE_CATEGORIES.daily),
    product: sanitizeCategoryList(raw?.product, DEFAULT_EXPENSE_CATEGORIES.product),
  };
}

function normalizeLoans(rawLoans: unknown): BusinessLoan[] {
  if (!Array.isArray(rawLoans)) return [];
  return rawLoans.map((raw) => {
    const loan = raw as BusinessLoan & { interestRatePercent?: number };
    const repayments = Array.isArray(loan.repayments)
      ? loan.repayments.map((r) => {
          const rep = r as LoanRepayment & { interestPaid?: number };
          return {
            id: rep.id,
            date: rep.date,
            principalPaid: Number(rep.principalPaid) || 0,
            extraPaid:
              typeof rep.extraPaid === 'number'
                ? rep.extraPaid
                : Number(rep.interestPaid) || 0,
            paymentMethod: rep.paymentMethod || 'Cash',
            note: rep.note,
          };
        })
      : [];
    const pocketAdvances = Array.isArray(loan.pocketAdvances)
      ? loan.pocketAdvances.map((adv) => ({
          id: adv.id,
          expenseId: adv.expenseId,
          date: adv.date || TODAY_ISO,
          category: adv.category || 'Expense',
          description: adv.description || '',
          amount: Number(adv.amount) || 0,
        }))
      : undefined;
    return {
      id: loan.id,
      loanType:
        loan.loanType === 'Employee Pocket Due'
          ? 'Employee Pocket Due'
          : 'Business Loan',
      employeeId: loan.employeeId,
      lenderName: loan.lenderName,
      purpose: loan.purpose,
      principalAmount: Number(loan.principalAmount) || 0,
      monthlyExtraAmount:
        typeof loan.monthlyExtraAmount === 'number'
          ? loan.monthlyExtraAmount
          : loan.loanType === 'Employee Pocket Due'
            ? 0
            : 1000,
      startDate: loan.startDate || TODAY_ISO,
      notes: loan.notes,
      repayments,
      pocketAdvances,
    };
  });
}

function upsertEmployeePocketDueLoan(
  loans: BusinessLoan[],
  expense: Pick<ExpenseEntry, 'id' | 'date' | 'category' | 'description' | 'amount'>,
  employeeName: string,
  employeeId?: string,
): { loans: BusinessLoan[]; loanId: string } {
  const cleanName = employeeName.trim() || 'Employee';
  const normalizedTarget = cleanName.toLowerCase();

  const existingIdx = loans.findIndex(
    (l) =>
      l.loanType === 'Employee Pocket Due' &&
      ((employeeId && l.employeeId && l.employeeId === employeeId) ||
        l.lenderName.trim().toLowerCase() === normalizedTarget),
  );

  const advanceEntry = {
    id: `adv-${expense.id}`,
    expenseId: expense.id,
    date: expense.date || TODAY_ISO,
    category: expense.category,
    description: expense.description,
    amount: expense.amount,
  };

  if (existingIdx >= 0) {
    const existing = loans[existingIdx];
    const filteredAdvances = (existing.pocketAdvances ?? []).filter(
      (a) => a.expenseId !== expense.id,
    );
    const alreadyHad = (existing.pocketAdvances ?? []).find(
      (a) => a.expenseId === expense.id,
    );
    const delta = expense.amount - (alreadyHad?.amount ?? 0);
    const nextAdvances = [advanceEntry, ...filteredAdvances];
    const nextPrincipal = Math.max(
      0,
      Math.round((existing.principalAmount + delta) * 100) / 100,
    );
    const updatedLoan: BusinessLoan = {
      ...existing,
      employeeId: employeeId || existing.employeeId,
      lenderName: cleanName,
      principalAmount: nextPrincipal,
      purpose: `Employee Pocket Due (${nextAdvances.length} ${nextAdvances.length === 1 ? 'expense' : 'expenses'} · টাকা পাবে)`,
      pocketAdvances: nextAdvances,
    };
    const nextLoans = [...loans];
    nextLoans[existingIdx] = updatedLoan;
    return { loans: nextLoans, loanId: updatedLoan.id };
  }

  const newLoanId = `loan-emp-${Date.now()}`;
  const newLoan: BusinessLoan = {
    id: newLoanId,
    loanType: 'Employee Pocket Due',
    employeeId,
    lenderName: cleanName,
    purpose: 'Employee Pocket Due (1 expense · টাকা পাবে)',
    principalAmount: expense.amount,
    monthlyExtraAmount: 0,
    startDate: expense.date || TODAY_ISO,
    notes: `Auto-added from Employee Pocket expense: ${expense.category} — ${expense.description}`,
    repayments: [],
    pocketAdvances: [advanceEntry],
  };
  return { loans: [newLoan, ...loans], loanId: newLoanId };
}

function removeExpenseFromEmployeePocketLoan(
  loans: BusinessLoan[],
  expenseId: string,
): BusinessLoan[] {
  const next: BusinessLoan[] = [];
  for (const loan of loans) {
    if (
      loan.loanType !== 'Employee Pocket Due' ||
      !Array.isArray(loan.pocketAdvances)
    ) {
      next.push(loan);
      continue;
    }
    const matchedAdvances = loan.pocketAdvances.filter(
      (a) => a.expenseId === expenseId,
    );
    if (matchedAdvances.length === 0) {
      next.push(loan);
      continue;
    }
    const removedTotal = matchedAdvances.reduce((s, a) => s + a.amount, 0);
    const remainingAdvances = loan.pocketAdvances.filter(
      (a) => a.expenseId !== expenseId,
    );
    const nextPrincipal = Math.max(
      0,
      Math.round((loan.principalAmount - removedTotal) * 100) / 100,
    );
    if (
      remainingAdvances.length === 0 &&
      loan.repayments.length === 0 &&
      nextPrincipal <= 0
    ) {
      // Remove empty auto-created Employee Pocket Due card
      continue;
    }
    next.push({
      ...loan,
      principalAmount: nextPrincipal,
      purpose: `Employee Pocket Due (${remainingAdvances.length} ${remainingAdvances.length === 1 ? 'expense' : 'expenses'} · টাকা পাবে)`,
      pocketAdvances: remainingAdvances,
    });
  }
  return next;
}

function loadInitialState(): InternalIspState {
  const queryDb = readAppsScriptFromQuery();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedIspState>;
      if (Array.isArray(parsed.customers) && parsed.catalog) {
        const normalizedExpenses: ExpenseEntry[] = Array.isArray(parsed.expenses)
          ? parsed.expenses.map((e, idx) => ({
              ...e,
              requestId: e.requestId || `EXP-${261101 + idx}`,
              status: e.status ?? 'Distributed',
              fundingSource:
                e.status === 'Pending' || e.status === 'Rejected'
                  ? null
                  : (e.fundingSource ?? 'Business Cash'),
              distributedAt:
                e.status === 'Pending' || e.status === 'Rejected'
                  ? null
                  : (e.distributedAt ?? e.date),
            }))
          : [];
        const roles: PortalRole[] =
          Array.isArray(parsed.roles) && parsed.roles.length > 0
            ? parsed.roles.map((r) => ({
                ...r,
                createdAt: r.createdAt || TODAY_ISO,
                permissions: normalizeRolePermissions(r.permissions),
              }))
            : SEED_ROLES;

        const employees: PortalEmployee[] =
          Array.isArray(parsed.employees) && parsed.employees.length > 0
            ? parsed.employees.map((emp) => {
                const matchedRole =
                  roles.find(
                    (r) =>
                      r.id === emp.roleId ||
                      r.name.toLowerCase() === (emp.role || '').toLowerCase(),
                  ) || roles[roles.length - 1];
                const isCustom =
                  emp.permissionMode === 'custom' && Boolean(emp.customPermissions);
                return {
                  id: emp.id,
                  employeeCode: emp.employeeCode,
                  fullName: emp.fullName,
                  email: emp.email,
                  password:
                    emp.password ||
                    (matchedRole.name === 'Super Admin' ? 'admin123' : '123456'),
                  phone: emp.phone,
                  designation: emp.designation || matchedRole.name,
                  roleId: matchedRole.id,
                  role: matchedRole.name,
                  permissionMode: isCustom ? 'custom' : 'role',
                  customPermissions: isCustom
                    ? normalizeRolePermissions(emp.customPermissions)
                    : undefined,
                  status: emp.status === 'Inactive' ? 'Inactive' : 'Active',
                  createdAt: emp.createdAt || TODAY_ISO,
                };
              })
            : SEED_EMPLOYEES;

        const activeEmployeeId =
          parsed.activeEmployeeId &&
          employees.some((emp) => emp.id === parsed.activeEmployeeId)
            ? parsed.activeEmployeeId
            : employees[0].id;

        const cachedValidUrl = safeValidAppsScriptUrl(
          parsed.appsScriptConfig?.webAppUrl,
        );
        const resolvedWebAppUrl =
          queryDb.webAppUrl ||
          cachedValidUrl ||
          DEFAULT_APPS_SCRIPT_CONFIG.webAppUrl;
        const resolvedSecretKey =
          queryDb.secretKey ||
          parsed.appsScriptConfig?.secretKey ||
          DEFAULT_APPS_SCRIPT_CONFIG.secretKey;

        const deletedTombstones = normalizeDeletedTombstones(
          parsed.deletedTombstones,
        );
        const deletedCustSet = new Set(deletedTombstones.customers);
        const deletedEmpSet = new Set(deletedTombstones.employees);
        const deletedExpSet = new Set(deletedTombstones.expenses);
        const deletedDistSet = new Set(deletedTombstones.distributions);
        const deletedLoanSet = new Set(deletedTombstones.loans);
        const deletedDepSet = new Set(deletedTombstones.fundDeposits);
        const deletedTrSet = new Set(deletedTombstones.transfers);

        const cleanCustomers = dedupeById(parsed.customers).filter(
          (c) => !deletedCustSet.has(c.id),
        );
        const cleanDistributions = Array.isArray(parsed.distributions)
          ? dedupeById(parsed.distributions).filter(
              (d) => !deletedDistSet.has(d.id) && !deletedCustSet.has(d.customerId),
            )
          : [];
        const cleanExpenses = dedupeById(normalizedExpenses).filter(
          (e) => !deletedExpSet.has(e.id),
        );
        const cleanLoans = dedupeById(normalizeLoans(parsed.loans)).filter(
          (l) => !deletedLoanSet.has(l.id),
        );
        const cleanTransfers = Array.isArray(parsed.transfers)
          ? dedupeById(parsed.transfers).filter((t) => !deletedTrSet.has(t.id))
          : [];
        const cleanFundDeposits = Array.isArray(parsed.fundDeposits)
          ? dedupeById(parsed.fundDeposits).filter((d) => !deletedDepSet.has(d.id))
          : [];
        const cleanEmployeesRaw = dedupeById(employees).filter(
          (e) => !deletedEmpSet.has(e.id),
        );
        const cleanEmployees =
          cleanEmployeesRaw.length > 0 ? cleanEmployeesRaw : SEED_EMPLOYEES;
        const cleanRoles = dedupeById(roles);

        const resolvedActiveEmployeeId =
          cleanEmployees.some((emp) => emp.id === activeEmployeeId)
            ? activeEmployeeId
            : cleanEmployees[0].id;

        return {
          customers: cleanCustomers,
          distributions: cleanDistributions,
          expenses: cleanExpenses,
          loans: cleanLoans,
          transfers: cleanTransfers,
          fundDeposits: cleanFundDeposits,
          catalog: parsed.catalog,
          expenseCategories: normalizeExpenseCategories(parsed.expenseCategories),
          employees: cleanEmployees,
          roles: cleanRoles,
          activeEmployeeId: resolvedActiveEmployeeId,
          deletedTombstones,
          appsScriptConfig: {
            ...DEFAULT_APPS_SCRIPT_CONFIG,
            ...(parsed.appsScriptConfig || {}),
            webAppUrl: resolvedWebAppUrl,
            secretKey: resolvedSecretKey,
            autoSync: resolvedWebAppUrl
              ? queryDb.webAppUrl || !cachedValidUrl
                ? true
                : parsed.appsScriptConfig?.autoSync !== false
              : DEFAULT_APPS_SCRIPT_CONFIG.autoSync,
          },
          discordConfig: mergeDiscordWithEnvDefaults(parsed.discordConfig),
        };
      }
    }
  } catch {
    // Fall back to clean production defaults if storage is unavailable or corrupted
  }
  const fallbackWebAppUrl = queryDb.webAppUrl || DEFAULT_APPS_SCRIPT_CONFIG.webAppUrl;
  return {
    customers: SEED_CUSTOMERS,
    distributions: SEED_DISTRIBUTIONS,
    expenses: SEED_EXPENSES,
    loans: SEED_LOANS,
    transfers: SEED_TRANSFERS,
    fundDeposits: SEED_FUND_DEPOSITS,
    catalog: DEFAULT_MATERIAL_CATALOG,
    expenseCategories: DEFAULT_EXPENSE_CATEGORIES,
    employees: SEED_EMPLOYEES,
    roles: SEED_ROLES,
    activeEmployeeId: SEED_EMPLOYEES[0].id,
    deletedTombstones: createEmptyDeletedTombstones(),
    appsScriptConfig: {
      ...DEFAULT_APPS_SCRIPT_CONFIG,
      webAppUrl: fallbackWebAppUrl,
      secretKey: queryDb.secretKey || DEFAULT_APPS_SCRIPT_CONFIG.secretKey,
      autoSync: Boolean(fallbackWebAppUrl),
    },
    discordConfig: createEnvAwareDiscordConfig(),
  };
}

export interface NewCustomerInput {
  fullName: string;
  whatsappNumber: string;
  alternateNumber?: string;
  address: string;
  packageId: string;
  packageName: string;
  speedMbps: number;
  monthlyBill: number;
  billingMonths: 1 | 2 | 3;
  connectionDate: string;
  applicationDate: string;
  serviceCharge: number;
  reference?: string;
  preAssignedMaterials?: PreAssignedMaterials | null;
}

export interface NewDistributionInput {
  customerId: string;
  fiberTypeId: string;
  fiberMeters: number;
  startReading?: number | null;
  endReading?: number | null;
  patchCordTypeId: string;
  patchCordQty: number;
  tjTypeId: string;
  tjQty: number;
  serviceChargeCollected: number;
  distributedAt: string;
  source: 'auto' | 'manual';
  markCustomerCompleted?: boolean;
  notes?: string;
}

export interface PendingExpenseInput {
  date: string;
  type: ExpenseEntry['type'];
  category: string;
  description: string;
  amount: number;
  paymentMethod: ExpenseEntry['paymentMethod'];
  submittedBy: string;
  phone?: string;
  reference?: string;
}

export interface NewEmployeeInput {
  fullName: string;
  email: string;
  password: string;
  phone?: string;
  designation: string;
  roleId: string;
  permissionMode?: 'role' | 'custom';
  customPermissions?: RoleModulePermissions;
  status: PortalEmployee['status'];
}

export interface NewRoleInput {
  name: string;
  description: string;
  permissions: RoleModulePermissions;
}

export interface AddBusinessLoanOptions {
  addToLoanFund?: boolean;
  addedBy?: string;
  paymentMethod?: FundDeposit['paymentMethod'];
}

interface IspStoreContextValue {
  // Navigation state
  activeModule: MainModule;
  setActiveModule: (mod: MainModule) => void;
  userSection: UserSection;
  setUserSection: (sec: UserSection) => void;
  selectedCustomerForDistribution: string | null;
  jumpToProductDistribution: (customerId: string) => void;
  clearSelectedDistributionCustomer: () => void;

  // Data
  customers: Customer[];
  distributions: ProductDistribution[];
  expenses: ExpenseEntry[];
  loans: BusinessLoan[];
  transfers: ServiceChargeTransfer[];
  fundDeposits: FundDeposit[];
  catalog: MaterialCatalog;
  expenseCategories: ExpenseCategoryCatalog;
  employees: PortalEmployee[];
  roles: PortalRole[];
  activeEmployeeId: string;
  activeEmployee: PortalEmployee;
  activeRole: PortalRole;
  activePermissions: RoleModulePermissions;
  adminPreviewOriginId: string | null;
  canAccessModule: (moduleKey: SystemModuleKey) => boolean;
  canPerform: (moduleKey: SystemModuleKey, action: CrudAction) => boolean;
  isPortalAuthenticated: boolean;
  loginToUserManagement: (
    identifier: string,
    password: string,
  ) => { ok: boolean; error?: string; employee?: PortalEmployee };
  logoutFromUserManagement: () => void;
  appsScriptConfig: AppsScriptDbConfig;
  appsScriptModalOpen: boolean;
  setAppsScriptModalOpen: (open: boolean) => void;
  discordConfig: DiscordWebhookConfig;
  discordLogs: DiscordDeliveryLog[];
  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
  autoSyncState: 'idle' | 'syncing' | 'error';
  lastSyncError: string | null;
  lastServerCounts: Record<string, number> | null;
  recordServerSyncCounts: (counts: Record<string, number>) => void;
  syncFromDatabaseNow: () => Promise<{ ok: boolean; message: string }>;
  pushChangesNow: (options?: {
    mergeRemoteCustomers?: boolean;
    mergeRemoteExpenses?: boolean;
    onlyTabs?: SheetTabName[];
  }) => Promise<{ ok: boolean; message: string; counts?: Record<string, number> }>;

  // Customer actions
  registerCustomer: (input: NewCustomerInput) => Customer;
  updateCustomerStatusAndDate: (
    customerId: string,
    status: ConnectionStatus,
    connectionDate: string,
  ) => void;
  deleteCustomer: (customerId: string) => void;
  deleteCustomers: (customerIds: string[]) => void;

  // Product distribution & catalog actions
  saveProductDistribution: (input: NewDistributionInput) => ProductDistribution | null;
  deleteProductDistribution: (distId: string) => void;
  updateMaterialCatalog: (catalog: MaterialCatalog) => void;
  addExpenseCategory: (
    type: ExpenseType,
    name: string,
  ) => { ok: boolean; error?: string };
  updateExpenseCategory: (
    type: ExpenseType,
    oldName: string,
    newName: string,
  ) => { ok: boolean; error?: string };
  deleteExpenseCategory: (
    type: ExpenseType,
    name: string,
  ) => { ok: boolean; error?: string };

  // Expense actions
  submitPendingExpense: (input: PendingExpenseInput) => ExpenseEntry;
  addExpense: (
    entry: Omit<
      ExpenseEntry,
      'id' | 'requestId' | 'status' | 'distributedAt' | 'linkedLoanId'
    >,
  ) => void;
  distributePendingExpense: (
    id: string,
    fundingSource: NonNullable<ExpenseEntry['fundingSource']>,
    paymentMethod?: ExpenseEntry['paymentMethod'],
    fundedByEmployeeId?: string,
    fundedByName?: string,
    fundingSplits?: FundingSplit[],
  ) => void;
  rejectPendingExpense: (id: string) => void;
  reopenExpenseToPending: (id: string) => void;
  deleteExpense: (id: string) => void;

  // Loan actions
  addBusinessLoan: (
    loan: Omit<BusinessLoan, 'id' | 'repayments'>,
    options?: AddBusinessLoanOptions,
  ) => void;
  addLoanRepayment: (loanId: string, repayment: Omit<LoanRepayment, 'id'>) => void;
  deleteBusinessLoan: (loanId: string) => void;

  // Service charge transfer actions
  addServiceChargeTransfer: (transfer: Omit<ServiceChargeTransfer, 'id'>) => void;
  deleteServiceChargeTransfer: (id: string) => void;

  // Fund deposit actions
  addFundDeposit: (deposit: Omit<FundDeposit, 'id'>) => FundDeposit;
  deleteFundDeposit: (id: string) => void;

  // Employee actions
  addEmployee: (input: NewEmployeeInput) => PortalEmployee;
  updateEmployee: (
    id: string,
    patch: Partial<Omit<PortalEmployee, 'id' | 'employeeCode'>>,
  ) => void;
  deleteEmployee: (id: string) => void;
  setActiveEmployeeId: (id: string) => void;
  startEmployeePreview: (employeeId: string) => void;
  exitEmployeePreview: () => void;

  // Role & Permission CRUD actions
  addRole: (input: NewRoleInput) => PortalRole;
  updateRole: (id: string, patch: Partial<Omit<PortalRole, 'id'>>) => void;
  deleteRole: (id: string) => { ok: boolean; error?: string };

  // Apps Script Database actions
  updateAppsScriptConfig: (patch: Partial<AppsScriptDbConfig>) => void;
  replaceDatabaseFromAppsScript: (snapshot: Partial<PersistedIspState>) => void;

  // Discord Webhook actions
  saveDiscordChannelUrl: (
    eventKey: DiscordEventKey,
    rawUrl: string,
    enabled?: boolean,
  ) => { ok: boolean; error?: string };
  toggleDiscordChannel: (eventKey: DiscordEventKey, enabled: boolean) => void;
  disconnectDiscordChannel: (eventKey: DiscordEventKey) => void;
  testDiscordChannel: (
    eventKey: DiscordEventKey,
    overrideUrl?: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  clearDiscordLogs: () => void;

  // Utility
  resetDemoData: () => void;
}

const SESSION_STORAGE_KEY = 'speednet_rupsha_session_v1';

const VALID_MAIN_MODULES: ReadonlySet<MainModule> = new Set<MainModule>([
  'portal',
  'registration',
  'expense-entry',
  'users',
]);

const VALID_USER_SECTIONS: ReadonlySet<UserSection> = new Set<UserSection>([
  'overview',
  'schedule',
  'status',
  'completed-connections',
  'add-product',
  'product-ledger',
  'cost-ledger',
  'fund-management',
  'expense-approval',
  'expenses-ledger',
  'business-loan',
  'audit-report',
  'expense-category',
  'employee-management',
  'role-management',
  'discord-webhooks',
]);

interface SavedPortalSession {
  isPortalAuthenticated: boolean;
  activeModule: MainModule;
  userSection: UserSection;
  employeeId?: string;
}

function loadSavedSession(initialState: InternalIspState): SavedPortalSession {
  const fallback: SavedPortalSession = {
    isPortalAuthenticated: false,
    activeModule: 'portal',
    userSection: 'overview',
  };
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SavedPortalSession>;

    const targetEmployeeId = parsed.employeeId || initialState.activeEmployeeId;
    const matchedEmployee = initialState.employees.find(
      (emp) => emp.id === targetEmployeeId && emp.status === 'Active',
    );
    const isAuthenticated = Boolean(parsed.isPortalAuthenticated && matchedEmployee);

    const parsedModule: MainModule =
      parsed.activeModule && VALID_MAIN_MODULES.has(parsed.activeModule)
        ? parsed.activeModule
        : 'portal';
    const safeModule: MainModule =
      parsedModule === 'users' && !isAuthenticated ? 'portal' : parsedModule;

    const safeSection: UserSection =
      parsed.userSection && VALID_USER_SECTIONS.has(parsed.userSection)
        ? parsed.userSection
        : 'overview';

    return {
      isPortalAuthenticated: isAuthenticated,
      activeModule: safeModule,
      userSection: safeSection,
      employeeId: matchedEmployee?.id,
    };
  } catch {
    return fallback;
  }
}

const IspStoreContext = createContext<IspStoreContextValue | null>(null);

export const IspStoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialBootRef = useRef<{
    state: InternalIspState;
    session: SavedPortalSession;
    checkpoint: SyncCheckpoint;
    bootPendingPush: boolean;
  } | null>(null);
  if (!initialBootRef.current) {
    const loadedState = loadInitialState();
    const savedSession = loadSavedSession(loadedState);
    if (savedSession.employeeId && savedSession.employeeId !== loadedState.activeEmployeeId) {
      loadedState.activeEmployeeId = savedSession.employeeId;
    }
    const checkpoint = readSyncCheckpoint();
    const bootFp = JSON.stringify({
      customers: loadedState.customers,
      distributions: loadedState.distributions,
      expenses: loadedState.expenses,
      loans: loadedState.loans,
      transfers: loadedState.transfers,
      fundDeposits: loadedState.fundDeposits,
      catalog: loadedState.catalog,
      expenseCategories: loadedState.expenseCategories,
      employees: loadedState.employees,
      roles: loadedState.roles,
      deletedTombstones: loadedState.deletedTombstones,
      discordConfig: {
        newConnection: {
          url: loadedState.discordConfig.newConnection.url,
          enabled: loadedState.discordConfig.newConnection.enabled,
        },
        connectionCompleted: {
          url: loadedState.discordConfig.connectionCompleted.url,
          enabled: loadedState.discordConfig.connectionCompleted.enabled,
        },
        expenseRequest: {
          url: loadedState.discordConfig.expenseRequest.url,
          enabled: loadedState.discordConfig.expenseRequest.enabled,
        },
        expenseApproved: {
          url: loadedState.discordConfig.expenseApproved.url,
          enabled: loadedState.discordConfig.expenseApproved.enabled,
        },
      },
    });
    const bootPendingPush =
      Boolean(loadedState.appsScriptConfig.webAppUrl) &&
      (checkpoint.pending ||
        (checkpoint.syncedFingerprint !== null && checkpoint.syncedFingerprint !== bootFp));
    initialBootRef.current = {
      state: loadedState,
      session: savedSession,
      checkpoint,
      bootPendingPush,
    };
  }

  const [state, setState] = useState<InternalIspState>(() => initialBootRef.current!.state);
  const [activeModule, setActiveModuleState] = useState<MainModule>(
    () => initialBootRef.current!.session.activeModule,
  );
  const [isPortalAuthenticated, setIsPortalAuthenticated] = useState<boolean>(
    () => initialBootRef.current!.session.isPortalAuthenticated,
  );
  const [userSection, setUserSection] = useState<UserSection>(
    () => initialBootRef.current!.session.userSection,
  );
  const [selectedCustomerForDistribution, setSelectedCustomerForDistribution] = useState<
    string | null
  >(null);
  const [appsScriptModalOpen, setAppsScriptModalOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [adminPreviewOriginId, setAdminPreviewOriginId] = useState<string | null>(null);
  const [autoSyncState, setAutoSyncState] = useState<'idle' | 'syncing' | 'error'>('idle');
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [lastServerCounts, setLastServerCounts] = useState<Record<string, number> | null>(null);

  const recordServerSyncCounts = (counts: Record<string, number>) => {
    setLastServerCounts((prev) => ({ ...(prev || {}), ...counts }));
  };
  const [discordLogs, setDiscordLogs] = useState<DiscordDeliveryLog[]>([]);
  const hasMountedAutoSyncRef = useRef(false);
  const lastSyncedFingerprintRef = useRef<string | null>(
    initialBootRef.current.checkpoint.syncedFingerprint,
  );
  const lastSyncedTabFingerprintsRef = useRef<Partial<Record<SheetTabName, string>>>(
    {},
  );
  const isPullingRef = useRef(false);
  const isPushingRef = useRef(false);
  const activePushSeqRef = useRef(0);
  const inFlightPushPromiseRef = useRef<
    Promise<{ ok: boolean; message: string; counts?: Record<string, number> }> | null
  >(null);
  const hasPendingLocalPushRef = useRef(initialBootRef.current.bootPendingPush);
  const hasCompletedInitialPullRef = useRef(false);
  const localMutationVersionRef = useRef(0);
  const lastLocalMutationAtRef = useRef(0);
  const triggerLivePullRef = useRef<(() => void) | null>(null);
  const lastPullCompletedAtRef = useRef(0);
  const latestStateRef = useRef(state);
  latestStateRef.current = state;

  const commitLocalState = (
    updater: (prev: InternalIspState) => InternalIspState,
  ): InternalIspState => {
    const prev = latestStateRef.current;
    const next = updater(prev);
    if (next === prev) return prev;
    localMutationVersionRef.current += 1;
    lastLocalMutationAtRef.current = Date.now();
    latestStateRef.current = next;
    hasPendingLocalPushRef.current = true;
    writeSyncCheckpoint(true, lastSyncedFingerprintRef.current);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
    setState(next);
    return next;
  };

  const setActiveModule = (mod: MainModule) => {
    setMobileNavOpen(false);
    if (mod === 'users' && !isPortalAuthenticated) {
      setActiveModuleState('portal');
      return;
    }
    setActiveModuleState(mod);
  };

  const loginToUserManagement = (
    identifier: string,
    password: string,
  ): { ok: boolean; error?: string; employee?: PortalEmployee } => {
    const cleanId = identifier.trim().toLowerCase();
    const cleanPass = password.trim();
    if (!cleanId || !cleanPass) {
      return { ok: false, error: 'Please enter both Email / Employee ID and Password.' };
    }
    const matched = state.employees.find(
      (emp) =>
        emp.email.toLowerCase() === cleanId ||
        emp.employeeCode.toLowerCase() === cleanId,
    );
    if (!matched) {
      return { ok: false, error: 'No portal account found with that email or employee code.' };
    }
    if (matched.status !== 'Active') {
      return { ok: false, error: 'This portal account is currently inactive. Contact Super Admin.' };
    }
    if (matched.password !== cleanPass) {
      return { ok: false, error: 'Incorrect password. Please check your credentials and try again.' };
    }

    setAdminPreviewOriginId(null);
    setState((prev) => ({ ...prev, activeEmployeeId: matched.id }));
    setIsPortalAuthenticated(true);
    const matchedRole =
      state.roles.find((r) => r.id === matched.roleId) ??
      state.roles.find((r) => r.name === matched.role) ??
      state.roles[0] ??
      SEED_ROLES[0];
    const perms = resolveEmployeePermissions(matched, matchedRole);
    const firstAllowed =
      ORDERED_USER_SECTIONS.find(
        (sec) => perms[SECTION_MODULE_MAP[sec]]?.view,
      ) ?? 'overview';
    setUserSection(firstAllowed);
    setActiveModuleState('users');
    return { ok: true, employee: matched };
  };

  const logoutFromUserManagement = () => {
    setAdminPreviewOriginId(null);
    setIsPortalAuthenticated(false);
    setActiveModuleState('portal');
    try {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  useEffect(() => {
    try {
      const payload: SavedPortalSession = {
        isPortalAuthenticated,
        activeModule,
        userSection,
        employeeId: isPortalAuthenticated ? state.activeEmployeeId : undefined,
      };
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [isPortalAuthenticated, activeModule, userSection, state.activeEmployeeId]);

  // If the signed-in employee is explicitly marked Inactive (e.g., via remote sync), sign them out
  useEffect(() => {
    if (!isPortalAuthenticated) return;
    const currentEmp = state.employees.find((e) => e.id === state.activeEmployeeId);
    if (currentEmp && currentEmp.status !== 'Active') {
      logoutFromUserManagement();
    }
  }, [isPortalAuthenticated, state.employees, state.activeEmployeeId]);

  const activeEmployee = useMemo(() => {
    return (
      state.employees.find((e) => e.id === state.activeEmployeeId) ??
      state.employees[0] ??
      SEED_EMPLOYEES[0]
    );
  }, [state.employees, state.activeEmployeeId]);

  const activeRole = useMemo(() => {
    return (
      state.roles.find((r) => r.id === activeEmployee.roleId) ??
      state.roles.find((r) => r.name === activeEmployee.role) ??
      state.roles[0] ??
      SEED_ROLES[0]
    );
  }, [state.roles, activeEmployee]);

  const activePermissions = useMemo(
    () => resolveEmployeePermissions(activeEmployee, activeRole),
    [activeEmployee, activeRole],
  );

  const canAccessModule = (moduleKey: SystemModuleKey): boolean => {
    return Boolean(activePermissions[moduleKey]?.view);
  };

  const canPerform = (moduleKey: SystemModuleKey, action: CrudAction): boolean => {
    const mod = activePermissions[moduleKey];
    if (!mod) return false;
    if (action === 'view') return Boolean(mod.view);
    return Boolean(mod.view && mod[action]);
  };

  // Keep userSection on an allowed section whenever logged in or permissions change
  useEffect(() => {
    if (!isPortalAuthenticated || activeModule !== 'users') return;
    const requiredModule = SECTION_MODULE_MAP[userSection];
    if (activePermissions[requiredModule]?.view) return;
    const firstAllowed = ORDERED_USER_SECTIONS.find((sec) =>
      Boolean(activePermissions[SECTION_MODULE_MAP[sec]]?.view),
    );
    if (firstAllowed && firstAllowed !== userSection) {
      setUserSection(firstAllowed);
    }
  }, [isPortalAuthenticated, activeModule, userSection, activePermissions]);

  const jumpToProductDistribution = (customerId: string) => {
    setSelectedCustomerForDistribution(customerId);
    setActiveModule('users');
    setUserSection('product-ledger');
  };

  const clearSelectedDistributionCustomer = () => {
    setSelectedCustomerForDistribution(null);
  };

  const recordDiscordDelivery = (
    eventKey: DiscordEventKey,
    title: string,
    result: { ok: boolean; status?: number; error?: string },
    sentAtIso: string,
  ) => {
    setState((prev) => ({
      ...prev,
      discordConfig: {
        ...prev.discordConfig,
        [eventKey]: {
          ...prev.discordConfig[eventKey],
          lastSentAt: result.ok
            ? sentAtIso
            : prev.discordConfig[eventKey].lastSentAt,
          lastStatus: result.ok ? 'ok' : 'error',
          lastError: result.ok ? null : result.error || 'Delivery failed',
        },
      },
    }));

    setDiscordLogs((prev) => [
      {
        id: `dlog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        eventKey,
        timestamp: sentAtIso,
        title,
        status: result.ok ? 'sent' : 'failed',
        detail: result.ok
          ? `Delivered instantly (HTTP ${result.status ?? 204})`
          : result.error || 'Delivery failed',
      },
      ...prev.slice(0, 39),
    ]);
  };

  const dispatchDiscordEvent = (
    eventKey: DiscordEventKey,
    payload: DiscordWebhookPayload,
    summaryTitle: string,
  ) => {
    const channel = latestStateRef.current.discordConfig[eventKey];
    if (!channel || !channel.enabled || !channel.url) return;
    const targetUrl = channel.url;
    const sentAtIso = new Date().toISOString();

    void sendDiscordWebhook(targetUrl, payload).then((result) => {
      recordDiscordDelivery(eventKey, summaryTitle, result, sentAtIso);
    });
  };

  const registerCustomer = (input: NewCustomerInput): Customer => {
    const currentCustomers = latestStateRef.current.customers;
    const nowMs = Date.now();
    const normName = input.fullName.trim().toLowerCase();
    const normPhone = input.whatsappNumber.trim();
    const normAddress = input.address.trim().toLowerCase();

    // Prevent accidental rapid double-tap duplicate customer creation within 10 seconds
    const recentDuplicate = currentCustomers.find((c) => {
      if (
        c.fullName.trim().toLowerCase() !== normName ||
        c.whatsappNumber.trim() !== normPhone ||
        c.packageId !== input.packageId ||
        c.address.trim().toLowerCase() !== normAddress
      ) {
        return false;
      }
      const match = /^cust-(\d+)/.exec(c.id);
      if (!match) return false;
      const createdMs = Number(match[1]);
      return Number.isFinite(createdMs) && nowMs - createdMs >= 0 && nowMs - createdMs < 10000;
    });
    if (recentDuplicate) {
      return recentDuplicate;
    }

    const maxWorkOrderNum = currentCustomers.reduce((max, c) => {
      const parsed = parseInt(String(c.workOrderId || '').replace(/\D+/g, ''), 10);
      return Number.isFinite(parsed) && parsed > max ? parsed : max;
    }, 261100);
    const nextNum = Math.max(maxWorkOrderNum + 1, 261101 + currentCustomers.length);
    const newCustomer: Customer = {
      ...input,
      id: `cust-${nowMs}-${Math.floor(Math.random() * 1000)
        .toString()
        .padStart(3, '0')}`,
      workOrderId: `WO-${nextNum}`,
      status: 'Pending',
      completedAt: null,
    };

    commitLocalState((prev) => ({
      ...prev,
      customers: [newCustomer, ...prev.customers],
    }));

    dispatchDiscordEvent(
      'newConnection',
      buildNewConnectionEmbed(newCustomer),
      `New Connection · ${newCustomer.workOrderId} (${newCustomer.fullName})`,
    );

    return newCustomer;
  };

  const updateCustomerStatusAndDate = (
    customerId: string,
    status: ConnectionStatus,
    connectionDate: string,
  ) => {
    const currentState = latestStateRef.current;
    const existing = currentState.customers.find(
      (c) => c.id === customerId,
    );
    const shouldNotifyCompleted =
      Boolean(existing) &&
      existing!.status !== 'Completed' &&
      status === 'Completed';
    const completedCustomer: Customer | null =
      shouldNotifyCompleted && existing
        ? {
            ...existing,
            status: 'Completed',
            connectionDate,
            completedAt: existing.completedAt || connectionDate || TODAY_ISO,
          }
        : null;
    const matchingDistribution = completedCustomer
      ? currentState.distributions.find(
          (d) => d.customerId === completedCustomer.id,
        ) ?? null
      : null;

    commitLocalState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => {
        if (c.id !== customerId) return c;
        return {
          ...c,
          status,
          connectionDate,
          completedAt:
            status === 'Completed'
              ? c.completedAt || connectionDate || TODAY_ISO
              : status === 'Pending' || status === 'Processing'
                ? null
                : c.completedAt,
        };
      }),
    }));

    if (completedCustomer) {
      dispatchDiscordEvent(
        'connectionCompleted',
        buildConnectionCompletedEmbed(
          completedCustomer,
          matchingDistribution,
          new Date(),
          currentState.catalog,
        ),
        `Connection Completed · ${completedCustomer.workOrderId} (${completedCustomer.fullName})`,
      );
    }
  };

  const deleteCustomers = (customerIds: string[]) => {
    const idsToDelete = Array.from(
      new Set(customerIds.map((id) => String(id || '').trim()).filter(Boolean)),
    );
    if (idsToDelete.length === 0) return;
    const idSet = new Set(idsToDelete);

    commitLocalState((prev) => {
      const removedDistIds = prev.distributions
        .filter((d) => idSet.has(d.customerId))
        .map((d) => d.id);
      return {
        ...prev,
        customers: prev.customers.filter((c) => !idSet.has(c.id)),
        distributions: prev.distributions.filter((d) => !idSet.has(d.customerId)),
        deletedTombstones: mergeDeletedTombstones(prev.deletedTombstones, {
          customers: idsToDelete,
          distributions: removedDistIds,
        }),
      };
    });
  };

  const deleteCustomer = (customerId: string) => {
    deleteCustomers([customerId]);
  };

  const saveProductDistribution = (
    input: NewDistributionInput,
  ): ProductDistribution | null => {
    const currentSnapshot = latestStateRef.current;
    const customer = currentSnapshot.customers.find(
      (c) => c.id === input.customerId,
    );
    if (!customer) return null;

    const calc = calculateProductDistributionCosts(
      {
        fiberTypeId: input.fiberTypeId,
        fiberMeters: input.fiberMeters,
        tjTypeId: input.tjTypeId,
        tjQty: input.tjQty,
        patchCordTypeId: input.patchCordTypeId,
        patchCordQty: input.patchCordQty,
        serviceChargeCollected: input.serviceChargeCollected,
      },
      currentSnapshot.catalog,
    );

    const record: ProductDistribution = {
      id: `dist-${Date.now()}`,
      customerId: customer.id,
      workOrderId: customer.workOrderId,
      customerName: customer.fullName,
      customerPhone: customer.whatsappNumber,
      customerAddress: customer.address,
      packageName: customer.packageName,
      fiberTypeId: input.fiberTypeId,
      fiberTypeName: calc.fiberTypeName,
      fiberRatePerMeter: calc.fiberRatePerMeter,
      fiberMeters: input.fiberMeters,
      startReading: input.startReading ?? null,
      endReading: input.endReading ?? null,
      patchCordTypeId: input.patchCordTypeId,
      patchCordName: calc.patchCordName,
      patchCordQty: input.patchCordTypeId === 'none' ? 0 : input.patchCordQty,
      patchCordUnitCost: calc.patchCordUnitCost,
      tjTypeId: input.tjTypeId,
      tjName: calc.tjName,
      tjQty: input.tjTypeId === 'none' ? 0 : input.tjQty,
      tjUnitCost: calc.tjUnitCost,
      cableCost: calc.cableCost,
      accessoriesCost: calc.accessoriesCost,
      totalMaterialCost: calc.totalMaterialCost,
      serviceChargeCollected: calc.serviceChargeCollected,
      netProfitLoss: calc.netProfitLoss,
      distributedAt: input.distributedAt,
      source: input.source,
      notes: input.notes,
    };

    const shouldNotifyCompleted =
      Boolean(input.markCustomerCompleted) && customer.status !== 'Completed';

    commitLocalState((prev) => {
      const removedDistIds = prev.distributions
        .filter((d) => d.customerId === customer.id)
        .map((d) => d.id);
      const filtered = prev.distributions.filter(
        (d) => d.customerId !== customer.id,
      );
      const updatedCustomers = input.markCustomerCompleted
        ? prev.customers.map((c) =>
            c.id === customer.id
              ? {
                  ...c,
                  status: 'Completed' as ConnectionStatus,
                  completedAt: input.distributedAt || TODAY_ISO,
                  serviceCharge: input.serviceChargeCollected,
                }
              : c,
          )
        : prev.customers;
      return {
        ...prev,
        customers: updatedCustomers,
        distributions: [record, ...filtered],
        deletedTombstones:
          removedDistIds.length > 0
            ? mergeDeletedTombstones(prev.deletedTombstones, {
                distributions: removedDistIds,
              })
            : prev.deletedTombstones,
      };
    });

    if (shouldNotifyCompleted) {
      const completedCustomer: Customer = {
        ...customer,
        status: 'Completed',
        completedAt: input.distributedAt || TODAY_ISO,
        serviceCharge: input.serviceChargeCollected,
      };
      dispatchDiscordEvent(
        'connectionCompleted',
        buildConnectionCompletedEmbed(completedCustomer, record),
        `Connection Completed · ${completedCustomer.workOrderId} (${completedCustomer.fullName})`,
      );
    }

    return record;
  };

  const deleteProductDistribution = (distId: string) => {
    commitLocalState((prev) => ({
      ...prev,
      distributions: prev.distributions.filter((d) => d.id !== distId),
      deletedTombstones: mergeDeletedTombstones(prev.deletedTombstones, {
        distributions: [distId],
      }),
    }));
  };

  const updateMaterialCatalog = (catalog: MaterialCatalog) => {
    commitLocalState((prev) => ({ ...prev, catalog }));
  };

  const addExpenseCategory = (
    type: ExpenseType,
    name: string,
  ): { ok: boolean; error?: string } => {
    const clean = name.trim();
    if (!clean) {
      return { ok: false, error: 'Please enter a category name.' };
    }
    const key = type === 'Product' ? 'product' : 'daily';
    const current = latestStateRef.current.expenseCategories[key];
    if (current.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      return {
        ok: false,
        error: `"${clean}" already exists under ${type} Expense categories.`,
      };
    }
    commitLocalState((prev) => ({
      ...prev,
      expenseCategories: {
        ...prev.expenseCategories,
        [key]: [...prev.expenseCategories[key], clean],
      },
    }));
    return { ok: true };
  };

  const updateExpenseCategory = (
    type: ExpenseType,
    oldName: string,
    newName: string,
  ): { ok: boolean; error?: string } => {
    const clean = newName.trim();
    if (!clean) {
      return { ok: false, error: 'Category name cannot be empty.' };
    }
    const key = type === 'Product' ? 'product' : 'daily';
    const current = latestStateRef.current.expenseCategories[key];
    if (
      clean.toLowerCase() !== oldName.toLowerCase() &&
      current.some((c) => c.toLowerCase() === clean.toLowerCase())
    ) {
      return {
        ok: false,
        error: `"${clean}" already exists under ${type} Expense categories.`,
      };
    }
    const transferDest = type === 'Product' ? 'Product Stock' : 'Daily Expense';
    commitLocalState((prev) => ({
      ...prev,
      expenseCategories: {
        ...prev.expenseCategories,
        [key]: prev.expenseCategories[key].map((c) => (c === oldName ? clean : c)),
      },
      expenses: prev.expenses.map((exp) =>
        exp.type === type && exp.category === oldName
          ? { ...exp, category: clean }
          : exp,
      ),
      transfers: prev.transfers.map((tr) =>
        tr.destination === transferDest && tr.category === oldName
          ? { ...tr, category: clean }
          : tr,
      ),
    }));
    return { ok: true };
  };

  const deleteExpenseCategory = (
    type: ExpenseType,
    name: string,
  ): { ok: boolean; error?: string } => {
    const key = type === 'Product' ? 'product' : 'daily';
    if (latestStateRef.current.expenseCategories[key].length <= 1) {
      return {
        ok: false,
        error: `At least one ${type} Expense category must remain active.`,
      };
    }
    commitLocalState((prev) => ({
      ...prev,
      expenseCategories: {
        ...prev.expenseCategories,
        [key]: prev.expenseCategories[key].filter((c) => c !== name),
      },
    }));
    return { ok: true };
  };

  const submitPendingExpense = (input: PendingExpenseInput): ExpenseEntry => {
    const currentSnapshot = latestStateRef.current;
    const nextNum = 261101 + currentSnapshot.expenses.length;
    const newEntry: ExpenseEntry = {
      id: `exp-${Date.now()}`,
      requestId: `EXP-${nextNum}`,
      date: input.date || TODAY_ISO,
      type: input.type,
      category: input.category,
      description: input.description,
      amount: input.amount,
      status: 'Pending',
      fundingSource: null,
      paymentMethod: input.paymentMethod,
      submittedBy: input.submittedBy,
      phone: input.phone,
      reference: input.reference,
      distributedAt: null,
    };
    commitLocalState((prev) => ({
      ...prev,
      expenses: [newEntry, ...prev.expenses],
    }));

    dispatchDiscordEvent(
      'expenseRequest',
      buildExpenseRequestEmbed(newEntry),
      `Expense Request · ${newEntry.requestId} (৳ ${newEntry.amount.toLocaleString('en-BD')})`,
    );

    return newEntry;
  };

  const addExpense = (
    entry: Omit<
      ExpenseEntry,
      'id' | 'requestId' | 'status' | 'distributedAt' | 'linkedLoanId'
    >,
  ) => {
    const currentSnapshot = latestStateRef.current;
    const nextNum = 261101 + currentSnapshot.expenses.length;
    const fundingSource = entry.fundingSource ?? 'Office Fund';
    const expenseId = `exp-${Date.now()}`;
    const matchedEmp = entry.fundedByEmployeeId
      ? currentSnapshot.employees.find((emp) => emp.id === entry.fundedByEmployeeId)
      : undefined;
    const resolvedFundedByName =
      fundingSource === 'Employee Pocket'
        ? entry.fundedByName?.trim() ||
          matchedEmp?.fullName ||
          entry.submittedBy ||
          activeEmployee.fullName
        : undefined;
    const resolvedFundedById =
      fundingSource === 'Employee Pocket'
        ? entry.fundedByEmployeeId || matchedEmp?.id
        : undefined;

    const baseEntry: ExpenseEntry = {
      ...entry,
      id: expenseId,
      requestId: `EXP-${nextNum}`,
      status: 'Distributed',
      fundingSource,
      fundedByEmployeeId: resolvedFundedById,
      fundedByName: resolvedFundedByName,
      submittedBy: entry.submittedBy || activeEmployee.fullName,
      distributedAt: entry.date || TODAY_ISO,
    };

    commitLocalState((prev) => {
      let nextLoans = prev.loans;
      let linkedLoanId: string | undefined;

      if (fundingSource === 'Employee Pocket' && resolvedFundedByName) {
        const result = upsertEmployeePocketDueLoan(
          prev.loans,
          baseEntry,
          resolvedFundedByName,
          resolvedFundedById,
        );
        nextLoans = result.loans;
        linkedLoanId = result.loanId;
      }

      return {
        ...prev,
        expenses: [{ ...baseEntry, linkedLoanId }, ...prev.expenses],
        loans: nextLoans,
      };
    });

    dispatchDiscordEvent(
      'expenseApproved',
      buildExpenseApprovedEmbed(baseEntry, activeEmployee.fullName),
      `Expense Approved · ${baseEntry.requestId} (৳ ${baseEntry.amount.toLocaleString('en-BD')})`,
    );
  };

  const distributePendingExpense = (
    id: string,
    fundingSource: NonNullable<ExpenseEntry['fundingSource']>,
    paymentMethod?: ExpenseEntry['paymentMethod'],
    fundedByEmployeeId?: string,
    fundedByName?: string,
    fundingSplits?: FundingSplit[],
  ) => {
    const currentSnapshot = latestStateRef.current;
    const preTarget = currentSnapshot.expenses.find((e) => e.id === id);
    const normalizedSplits: FundingSplit[] | undefined =
      Array.isArray(fundingSplits) && fundingSplits.length > 1
        ? fundingSplits
            .filter((sp) => Number.isFinite(sp.amount) && sp.amount > 0)
            .map((sp) => {
              const matchedEmp =
                sp.source === 'Employee Pocket' && sp.fundedByEmployeeId
                  ? currentSnapshot.employees.find(
                      (emp) => emp.id === sp.fundedByEmployeeId,
                    )
                  : undefined;
              return {
                source: sp.source,
                amount: Math.round(sp.amount * 100) / 100,
                paymentMethod:
                  sp.paymentMethod ?? paymentMethod ?? preTarget?.paymentMethod ?? 'Cash',
                fundedByEmployeeId:
                  sp.source === 'Employee Pocket'
                    ? sp.fundedByEmployeeId || matchedEmp?.id
                    : undefined,
                fundedByName:
                  sp.source === 'Employee Pocket'
                    ? sp.fundedByName?.trim() ||
                      matchedEmp?.fullName ||
                      preTarget?.submittedBy ||
                      activeEmployee.fullName
                    : undefined,
              };
            })
        : undefined;

    const primaryFundingSource: NonNullable<ExpenseEntry['fundingSource']> =
      normalizedSplits && normalizedSplits.length > 0
        ? normalizedSplits[0].source
        : fundingSource;
    const primaryPaymentMethod =
      normalizedSplits && normalizedSplits.length > 0
        ? normalizedSplits[0].paymentMethod ?? paymentMethod ?? preTarget?.paymentMethod ?? 'Cash'
        : paymentMethod ?? preTarget?.paymentMethod ?? 'Cash';

    const preMatchedEmp = fundedByEmployeeId
      ? currentSnapshot.employees.find((emp) => emp.id === fundedByEmployeeId)
      : undefined;
    const prePocketSplit = normalizedSplits?.find(
      (sp) => sp.source === 'Employee Pocket',
    );
    const preResolvedFundedByName = normalizedSplits
      ? prePocketSplit?.fundedByName
      : fundingSource === 'Employee Pocket'
        ? fundedByName?.trim() ||
          preMatchedEmp?.fullName ||
          preTarget?.submittedBy ||
          activeEmployee.fullName
        : undefined;
    const preResolvedFundedById = normalizedSplits
      ? prePocketSplit?.fundedByEmployeeId
      : fundingSource === 'Employee Pocket'
        ? fundedByEmployeeId || preMatchedEmp?.id
        : undefined;

    commitLocalState((prev) => {
      const target = prev.expenses.find((e) => e.id === id);
      if (!target) return prev;

      let nextLoans = removeExpenseFromEmployeePocketLoan(prev.loans, id);
      let linkedLoanId: string | undefined;
      let resolvedSplits: FundingSplit[] | undefined;

      if (normalizedSplits && normalizedSplits.length > 1) {
        resolvedSplits = normalizedSplits.map((sp) => {
          if (sp.source === 'Employee Pocket' && sp.fundedByName) {
            const result = upsertEmployeePocketDueLoan(
              nextLoans,
              { ...target, amount: sp.amount },
              sp.fundedByName,
              sp.fundedByEmployeeId,
            );
            nextLoans = result.loans;
            if (!linkedLoanId) linkedLoanId = result.loanId;
            return { ...sp, linkedLoanId: result.loanId };
          }
          return sp;
        });
      } else {
        const matchedEmp = fundedByEmployeeId
          ? prev.employees.find((emp) => emp.id === fundedByEmployeeId)
          : undefined;
        const resolvedFundedByName =
          fundingSource === 'Employee Pocket'
            ? fundedByName?.trim() ||
              matchedEmp?.fullName ||
              target.submittedBy ||
              activeEmployee.fullName
            : undefined;
        const resolvedFundedById =
          fundingSource === 'Employee Pocket'
            ? fundedByEmployeeId || matchedEmp?.id
            : undefined;

        if (fundingSource === 'Employee Pocket' && resolvedFundedByName) {
          const result = upsertEmployeePocketDueLoan(
            nextLoans,
            target,
            resolvedFundedByName,
            resolvedFundedById,
          );
          nextLoans = result.loans;
          linkedLoanId = result.loanId;
        }
      }

      return {
        ...prev,
        expenses: prev.expenses.map((e) =>
          e.id === id
            ? {
                ...e,
                status: 'Distributed',
                fundingSource: primaryFundingSource,
                fundingSplits: resolvedSplits,
                fundedByEmployeeId: preResolvedFundedById,
                fundedByName: preResolvedFundedByName,
                linkedLoanId,
                paymentMethod: primaryPaymentMethod,
                distributedAt: TODAY_ISO,
              }
            : e,
        ),
        loans: nextLoans,
      };
    });

    if (preTarget) {
      const approvedEntry: ExpenseEntry = {
        ...preTarget,
        status: 'Distributed',
        fundingSource: primaryFundingSource,
        fundingSplits: normalizedSplits,
        fundedByEmployeeId: preResolvedFundedById,
        fundedByName: preResolvedFundedByName,
        paymentMethod: primaryPaymentMethod,
        distributedAt: TODAY_ISO,
      };
      dispatchDiscordEvent(
        'expenseApproved',
        buildExpenseApprovedEmbed(approvedEntry, activeEmployee.fullName),
        `Expense Approved · ${approvedEntry.requestId || approvedEntry.id} (৳ ${approvedEntry.amount.toLocaleString('en-BD')})`,
      );
    }
  };

  const rejectPendingExpense = (id: string) => {
    commitLocalState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) =>
        e.id === id
          ? {
              ...e,
              status: 'Rejected',
              fundingSource: null,
              fundingSplits: undefined,
              fundedByEmployeeId: undefined,
              fundedByName: undefined,
              linkedLoanId: undefined,
              distributedAt: null,
            }
          : e,
      ),
      loans: removeExpenseFromEmployeePocketLoan(prev.loans, id),
    }));
  };

  const reopenExpenseToPending = (id: string) => {
    commitLocalState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) =>
        e.id === id
          ? {
              ...e,
              status: 'Pending',
              fundingSource: null,
              fundingSplits: undefined,
              fundedByEmployeeId: undefined,
              fundedByName: undefined,
              linkedLoanId: undefined,
              distributedAt: null,
            }
          : e,
      ),
      loans: removeExpenseFromEmployeePocketLoan(prev.loans, id),
    }));
  };

  const deleteExpense = (id: string) => {
    commitLocalState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== id),
      loans: removeExpenseFromEmployeePocketLoan(prev.loans, id),
      deletedTombstones: mergeDeletedTombstones(prev.deletedTombstones, {
        expenses: [id],
      }),
    }));
  };

  const addBusinessLoan = (
    loan: Omit<BusinessLoan, 'id' | 'repayments'>,
    options?: AddBusinessLoanOptions,
  ) => {
    const now = Date.now();
    const newLoan: BusinessLoan = {
      ...loan,
      id: `loan-${now}`,
      repayments: [],
    };
    const shouldAddToLoanFund =
      loan.loanType !== 'Employee Pocket Due' &&
      Boolean(options?.addToLoanFund) &&
      loan.principalAmount > 0;

    commitLocalState((prev) => {
      const nextFundDeposits = shouldAddToLoanFund
        ? [
            {
              id: `fund-loan-${now}`,
              date: loan.startDate || TODAY_ISO,
              fundType: 'Loan Fund' as const,
              amount: loan.principalAmount,
              addedBy:
                options?.addedBy || activeEmployee?.fullName || 'Office Treasury',
              paymentMethod: options?.paymentMethod || 'Bank Transfer',
              reference: `LOAN-${String(now).slice(-5)}`,
              description: `Business Loan Added — ${loan.lenderName} (${loan.purpose})`,
              linkedLoanId: newLoan.id,
              sourceLoanName: loan.lenderName,
            },
            ...prev.fundDeposits,
          ]
        : prev.fundDeposits;

      return {
        ...prev,
        loans: [newLoan, ...prev.loans],
        fundDeposits: nextFundDeposits,
      };
    });
  };

  const addLoanRepayment = (
    loanId: string,
    repayment: Omit<LoanRepayment, 'id'>,
  ) => {
    const newRep: LoanRepayment = {
      ...repayment,
      id: `rep-${Date.now()}`,
    };
    commitLocalState((prev) => ({
      ...prev,
      loans: prev.loans.map((loan) =>
        loan.id === loanId
          ? { ...loan, repayments: [newRep, ...loan.repayments] }
          : loan,
      ),
    }));
  };

  const deleteBusinessLoan = (loanId: string) => {
    commitLocalState((prev) => {
      const linkedDepositIds = prev.fundDeposits
        .filter((d) => d.linkedLoanId === loanId)
        .map((d) => d.id);
      return {
        ...prev,
        loans: prev.loans.filter((l) => l.id !== loanId),
        fundDeposits: prev.fundDeposits.filter((d) => d.linkedLoanId !== loanId),
        deletedTombstones: mergeDeletedTombstones(prev.deletedTombstones, {
          loans: [loanId],
          fundDeposits: linkedDepositIds,
        }),
      };
    });
  };

  const addServiceChargeTransfer = (
    transfer: Omit<ServiceChargeTransfer, 'id'>,
  ) => {
    const newTr: ServiceChargeTransfer = {
      ...transfer,
      id: `tr-${Date.now()}`,
    };
    commitLocalState((prev) => ({
      ...prev,
      transfers: [newTr, ...prev.transfers],
    }));
  };

  const deleteServiceChargeTransfer = (id: string) => {
    commitLocalState((prev) => ({
      ...prev,
      transfers: prev.transfers.filter((t) => t.id !== id),
      deletedTombstones: mergeDeletedTombstones(prev.deletedTombstones, {
        transfers: [id],
      }),
    }));
  };

  const addFundDeposit = (deposit: Omit<FundDeposit, 'id'>): FundDeposit => {
    const newDeposit: FundDeposit = {
      ...deposit,
      id: `fund-${Date.now()}`,
      date: deposit.date || TODAY_ISO,
    };
    commitLocalState((prev) => ({
      ...prev,
      fundDeposits: [newDeposit, ...prev.fundDeposits],
    }));
    return newDeposit;
  };

  const deleteFundDeposit = (id: string) => {
    commitLocalState((prev) => ({
      ...prev,
      fundDeposits: prev.fundDeposits.filter((d) => d.id !== id),
      deletedTombstones: mergeDeletedTombstones(prev.deletedTombstones, {
        fundDeposits: [id],
      }),
    }));
  };

  const addEmployee = (input: NewEmployeeInput): PortalEmployee => {
    const current = latestStateRef.current;
    const maxCodeNum = current.employees.reduce((max, emp) => {
      const n = parseInt(String(emp.employeeCode || '').replace(/\D+/g, ''), 10);
      return Number.isFinite(n) && n > max ? n : max;
    }, 0);
    const nextCodeNum = Math.max(maxCodeNum + 1, current.employees.length + 1);
    const assignedRole =
      current.roles.find((r) => r.id === input.roleId) ??
      current.roles[0] ??
      SEED_ROLES[0];
    const isCustom =
      input.permissionMode === 'custom' && Boolean(input.customPermissions);
    const newEmp: PortalEmployee = {
      id: `emp-${Date.now()}`,
      employeeCode: `EMP-${String(nextCodeNum).padStart(3, '0')}`,
      fullName: input.fullName,
      email: input.email,
      password: input.password,
      phone: input.phone,
      designation: input.designation,
      roleId: assignedRole.id,
      role: assignedRole.name,
      permissionMode: isCustom ? 'custom' : 'role',
      customPermissions: isCustom
        ? normalizeRolePermissions(input.customPermissions)
        : undefined,
      status: input.status,
      createdAt: TODAY_ISO,
    };
    commitLocalState((prev) => ({
      ...prev,
      employees: [newEmp, ...prev.employees],
    }));
    return newEmp;
  };

  const updateEmployee = (
    id: string,
    patch: Partial<Omit<PortalEmployee, 'id' | 'employeeCode'>>,
  ) => {
    commitLocalState((prev) => {
      const resolvedRole = patch.roleId
        ? prev.roles.find((r) => r.id === patch.roleId)
        : undefined;
      return {
        ...prev,
        employees: prev.employees.map((emp) => {
          if (emp.id !== id) return emp;
          const nextMode =
            patch.permissionMode ?? emp.permissionMode ?? 'role';
          const nextCustom =
            nextMode === 'custom'
              ? normalizeRolePermissions(
                  patch.customPermissions ?? emp.customPermissions,
                )
              : undefined;
          return {
            ...emp,
            ...patch,
            ...(resolvedRole
              ? { roleId: resolvedRole.id, role: resolvedRole.name }
              : {}),
            permissionMode: nextMode,
            customPermissions: nextCustom,
          };
        }),
      };
    });
  };

  const deleteEmployee = (id: string) => {
    commitLocalState((prev) => {
      if (prev.employees.length <= 1) return prev;
      const remaining = prev.employees.filter((e) => e.id !== id);
      if (remaining.length === 0) return prev;
      const nextActiveId =
        prev.activeEmployeeId === id ? remaining[0].id : prev.activeEmployeeId;
      return {
        ...prev,
        employees: remaining,
        activeEmployeeId: nextActiveId,
        deletedTombstones: mergeDeletedTombstones(prev.deletedTombstones, {
          employees: [id],
        }),
      };
    });
  };

  const setActiveEmployeeId = (id: string) => {
    setState((prev) => ({
      ...prev,
      activeEmployeeId: id,
    }));
  };

  const startEmployeePreview = (employeeId: string) => {
    const target = state.employees.find(
      (e) => e.id === employeeId && e.status === 'Active',
    );
    if (!target) return;
    if (!adminPreviewOriginId) {
      if (!canAccessModule('employeeManagement')) return;
      if (target.id === state.activeEmployeeId) return;
      setAdminPreviewOriginId(state.activeEmployeeId);
    } else if (target.id === adminPreviewOriginId) {
      setState((prev) => ({ ...prev, activeEmployeeId: adminPreviewOriginId }));
      setAdminPreviewOriginId(null);
      setUserSection('employee-management');
      return;
    }
    const targetRole =
      state.roles.find((r) => r.id === target.roleId) ??
      state.roles.find((r) => r.name === target.role) ??
      state.roles[0] ??
      SEED_ROLES[0];
    const targetPerms = resolveEmployeePermissions(target, targetRole);
    const firstAllowed =
      ORDERED_USER_SECTIONS.find((sec) =>
        Boolean(targetPerms[SECTION_MODULE_MAP[sec]]?.view),
      ) ?? 'overview';
    setState((prev) => ({ ...prev, activeEmployeeId: target.id }));
    setUserSection(firstAllowed);
    setActiveModuleState('users');
  };

  const exitEmployeePreview = () => {
    if (!adminPreviewOriginId) return;
    const originEmp = state.employees.find(
      (e) => e.id === adminPreviewOriginId && e.status === 'Active',
    );
    const fallbackAdmin =
      originEmp ??
      state.employees.find(
        (e) => e.roleId === 'role-super-admin' && e.status === 'Active',
      );
    setAdminPreviewOriginId(null);
    if (fallbackAdmin) {
      setState((prev) => ({ ...prev, activeEmployeeId: fallbackAdmin.id }));
      setUserSection('employee-management');
    }
  };

  const addRole = (input: NewRoleInput): PortalRole => {
    const newRole: PortalRole = {
      id: `role-${Date.now()}`,
      name: input.name.trim(),
      description: input.description.trim(),
      isSystem: false,
      createdAt: TODAY_ISO,
      permissions: normalizeRolePermissions(input.permissions),
    };
    commitLocalState((prev) => ({
      ...prev,
      roles: [...prev.roles, newRole],
    }));
    return newRole;
  };

  const updateRole = (id: string, patch: Partial<Omit<PortalRole, 'id'>>) => {
    commitLocalState((prev) => {
      const nextRoles = prev.roles.map((r) =>
        r.id === id
          ? {
              ...r,
              ...patch,
              permissions: patch.permissions
                ? normalizeRolePermissions(patch.permissions)
                : r.permissions,
            }
          : r,
      );
      const updatedRole = nextRoles.find((r) => r.id === id);
      const nextEmployees = updatedRole
        ? prev.employees.map((emp) =>
            emp.roleId === id ? { ...emp, role: updatedRole.name } : emp,
          )
        : prev.employees;
      return {
        ...prev,
        roles: nextRoles,
        employees: nextEmployees,
      };
    });
  };

  const deleteRole = (id: string): { ok: boolean; error?: string } => {
    const current = latestStateRef.current;
    const target = current.roles.find((r) => r.id === id);
    if (!target) return { ok: false, error: 'Role not found.' };
    if (target.isSystem) {
      return { ok: false, error: 'Super Admin is a protected system role and cannot be deleted.' };
    }
    const assignedCount = current.employees.filter((e) => e.roleId === id).length;
    if (assignedCount > 0) {
      return {
        ok: false,
        error: `Cannot delete "${target.name}" while ${assignedCount} employee(s) are assigned to it. Reassign those employees first.`,
      };
    }
    commitLocalState((prev) => ({
      ...prev,
      roles: prev.roles.filter((r) => r.id !== id),
    }));
    return { ok: true };
  };

  const updateAppsScriptConfig = (patch: Partial<AppsScriptDbConfig>) => {
    if (
      patch.webAppUrl !== undefined &&
      patch.webAppUrl !== latestStateRef.current.appsScriptConfig.webAppUrl
    ) {
      lastSyncedTabFingerprintsRef.current = {};
      hasCompletedInitialPullRef.current = false;
    }
    setState((prev) => ({
      ...prev,
      appsScriptConfig: {
        ...prev.appsScriptConfig,
        ...patch,
      },
    }));
  };

  const buildDataFingerprint = (
    data: Pick<
      InternalIspState,
      | 'customers'
      | 'distributions'
      | 'expenses'
      | 'loans'
      | 'transfers'
      | 'fundDeposits'
      | 'catalog'
      | 'expenseCategories'
      | 'employees'
      | 'roles'
      | 'discordConfig'
      | 'deletedTombstones'
    >,
  ): string =>
    JSON.stringify({
      customers: data.customers,
      distributions: data.distributions,
      expenses: data.expenses,
      loans: data.loans,
      transfers: data.transfers,
      fundDeposits: data.fundDeposits,
      catalog: data.catalog,
      expenseCategories: data.expenseCategories,
      employees: data.employees,
      roles: data.roles,
      deletedTombstones: normalizeDeletedTombstones(data.deletedTombstones),
      discordConfig: {
        newConnection: {
          url: data.discordConfig.newConnection.url,
          enabled: data.discordConfig.newConnection.enabled,
        },
        connectionCompleted: {
          url: data.discordConfig.connectionCompleted.url,
          enabled: data.discordConfig.connectionCompleted.enabled,
        },
        expenseRequest: {
          url: data.discordConfig.expenseRequest.url,
          enabled: data.discordConfig.expenseRequest.enabled,
        },
        expenseApproved: {
          url: data.discordConfig.expenseApproved.url,
          enabled: data.discordConfig.expenseApproved.enabled,
        },
      },
    });

  const applyTombstonesToState = (
    target: InternalIspState,
    tombstones: DeletedTombstones,
  ): { state: InternalIspState; changed: boolean } => {
    const custSet = new Set(tombstones.customers);
    const empSet = new Set(tombstones.employees);
    const expSet = new Set(tombstones.expenses);
    const distSet = new Set(tombstones.distributions);
    const loanSet = new Set(tombstones.loans);
    const depSet = new Set(tombstones.fundDeposits);
    const trSet = new Set(tombstones.transfers);

    const nextCustomers = dedupeById(target.customers).filter(
      (c) => !custSet.has(c.id),
    );
    const nextDistributions = dedupeById(target.distributions).filter(
      (d) => !distSet.has(d.id) && !custSet.has(d.customerId),
    );
    const nextExpenses = dedupeById(target.expenses).filter(
      (e) => !expSet.has(e.id),
    );
    const nextLoans = dedupeById(target.loans).filter(
      (l) => !loanSet.has(l.id),
    );
    const nextTransfers = dedupeById(target.transfers).filter(
      (t) => !trSet.has(t.id),
    );
    const nextFundDeposits = dedupeById(target.fundDeposits).filter(
      (d) => !depSet.has(d.id),
    );
    const filteredEmployees = dedupeById(target.employees).filter(
      (e) => !empSet.has(e.id),
    );
    const nextEmployees =
      filteredEmployees.length > 0 ? filteredEmployees : target.employees;
    const nextActiveId = nextEmployees.some(
      (emp) => emp.id === target.activeEmployeeId,
    )
      ? target.activeEmployeeId
      : nextEmployees[0]?.id || target.activeEmployeeId;

    const changed =
      nextCustomers.length !== target.customers.length ||
      nextDistributions.length !== target.distributions.length ||
      nextExpenses.length !== target.expenses.length ||
      nextLoans.length !== target.loans.length ||
      nextTransfers.length !== target.transfers.length ||
      nextFundDeposits.length !== target.fundDeposits.length ||
      nextEmployees.length !== target.employees.length ||
      JSON.stringify(tombstones) !== JSON.stringify(target.deletedTombstones);

    return {
      changed,
      state: {
        ...target,
        customers: nextCustomers,
        distributions: nextDistributions,
        expenses: nextExpenses,
        loans: nextLoans,
        transfers: nextTransfers,
        fundDeposits: nextFundDeposits,
        employees: nextEmployees,
        activeEmployeeId: nextActiveId,
        deletedTombstones: tombstones,
      },
    };
  };

  const mergeAppsScriptSnapshot = (
    prev: InternalIspState,
    snapshot: Partial<PersistedIspState>,
  ): InternalIspState => {
    const mergedTombstones = mergeDeletedTombstones(
      prev.deletedTombstones,
      snapshot.deletedTombstones,
    );
    const deletedCustSet = new Set(mergedTombstones.customers);
    const deletedEmpSet = new Set(mergedTombstones.employees);
    const deletedExpSet = new Set(mergedTombstones.expenses);
    const deletedDistSet = new Set(mergedTombstones.distributions);
    const deletedLoanSet = new Set(mergedTombstones.loans);
    const deletedDepSet = new Set(mergedTombstones.fundDeposits);
    const deletedTrSet = new Set(mergedTombstones.transfers);

    const rawEmployees =
      Array.isArray(snapshot.employees) && snapshot.employees.length > 0
        ? snapshot.employees
        : prev.employees;
    const filteredEmployees = dedupeById(rawEmployees).filter(
      (emp) => !deletedEmpSet.has(emp.id),
    );
    const fallbackPrevEmployees = dedupeById(prev.employees).filter(
      (emp) => !deletedEmpSet.has(emp.id),
    );
    const nextEmployees =
      filteredEmployees.length > 0
        ? filteredEmployees
        : fallbackPrevEmployees.length > 0
          ? fallbackPrevEmployees
          : SEED_EMPLOYEES;

    const preservedActiveId = nextEmployees.some(
      (emp) => emp.id === prev.activeEmployeeId,
    )
      ? prev.activeEmployeeId
      : snapshot.activeEmployeeId &&
          nextEmployees.some((emp) => emp.id === snapshot.activeEmployeeId)
        ? snapshot.activeEmployeeId
        : nextEmployees[0]?.id || prev.activeEmployeeId;

    const mergedDiscordConfig: DiscordWebhookConfig = snapshot.discordConfig
      ? (['newConnection', 'connectionCompleted', 'expenseRequest', 'expenseApproved'] as DiscordEventKey[]).reduce(
          (acc, key) => {
            const incoming = snapshot.discordConfig?.[key];
            const current = prev.discordConfig[key];
            const envFallback = createEnvAwareDiscordConfig()[key];
            const effectiveUrl = incoming?.url || envFallback.url || '';
            const sameUrl = effectiveUrl === current.url;
            acc[key] = {
              url: effectiveUrl,
              enabled: incoming?.url ? Boolean(incoming.enabled) : Boolean(envFallback.url && envFallback.enabled),
              lastSentAt: sameUrl ? current.lastSentAt : null,
              lastStatus: sameUrl ? current.lastStatus : null,
              lastError: sameUrl ? current.lastError : null,
            };
            return acc;
          },
          createDefaultDiscordWebhookConfig(),
        )
      : prev.discordConfig;

    const nextCustomers = dedupeById(
      Array.isArray(snapshot.customers) ? snapshot.customers : prev.customers,
    ).filter((c) => !deletedCustSet.has(c.id));

    const nextDistributions = dedupeById(
      Array.isArray(snapshot.distributions)
        ? snapshot.distributions
        : prev.distributions,
    ).filter((d) => !deletedDistSet.has(d.id) && !deletedCustSet.has(d.customerId));

    const nextExpenses = dedupeById(
      Array.isArray(snapshot.expenses) ? snapshot.expenses : prev.expenses,
    ).filter((e) => !deletedExpSet.has(e.id));

    const nextLoans = dedupeById(
      Array.isArray(snapshot.loans) ? normalizeLoans(snapshot.loans) : prev.loans,
    ).filter((l) => !deletedLoanSet.has(l.id));

    const nextTransfers = dedupeById(
      Array.isArray(snapshot.transfers) ? snapshot.transfers : prev.transfers,
    ).filter((t) => !deletedTrSet.has(t.id));

    const nextFundDeposits = dedupeById(
      Array.isArray(snapshot.fundDeposits)
        ? snapshot.fundDeposits
        : prev.fundDeposits,
    ).filter((d) => !deletedDepSet.has(d.id));

    const nextRoles =
      Array.isArray(snapshot.roles) && snapshot.roles.length > 0
        ? dedupeById(
            snapshot.roles.map((r) => ({
              ...r,
              permissions: normalizeRolePermissions(r.permissions),
            })),
          )
        : prev.roles;

    return {
      ...prev,
      customers: nextCustomers,
      distributions: nextDistributions,
      expenses: nextExpenses,
      loans: nextLoans,
      transfers: nextTransfers,
      fundDeposits: nextFundDeposits,
      catalog: snapshot.catalog ? snapshot.catalog : prev.catalog,
      expenseCategories: snapshot.expenseCategories
        ? normalizeExpenseCategories(snapshot.expenseCategories)
        : prev.expenseCategories,
      roles: nextRoles,
      employees: nextEmployees,
      activeEmployeeId: preservedActiveId,
      deletedTombstones: mergedTombstones,
      discordConfig: mergedDiscordConfig,
      appsScriptConfig: {
        ...prev.appsScriptConfig,
        ...(snapshot.appsScriptConfig || {}),
        lastSyncedAt: new Date().toISOString(),
      },
    };
  };

  const replaceDatabaseFromAppsScript = (snapshot: Partial<PersistedIspState>) => {
    setState((prev) => {
      const merged = mergeAppsScriptSnapshot(prev, snapshot);
      const nextFp = buildDataFingerprint(merged);
      localMutationVersionRef.current += 1;
      latestStateRef.current = merged;
      lastSyncedFingerprintRef.current = nextFp;
      lastSyncedTabFingerprintsRef.current = buildSectionTabFingerprints(merged);
      hasCompletedInitialPullRef.current = true;
      hasPendingLocalPushRef.current = false;
      writeSyncCheckpoint(false, nextFp);
      lastPullCompletedAtRef.current = Date.now();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // Ignore quota errors
      }
      return merged;
    });
  };

  const pushChangesNow = async (options?: {
    mergeRemoteCustomers?: boolean;
    mergeRemoteExpenses?: boolean;
    onlyTabs?: SheetTabName[];
  }): Promise<{
    ok: boolean;
    message: string;
    counts?: Record<string, number>;
  }> => {
    const cfg = latestStateRef.current.appsScriptConfig;
    if (!cfg.webAppUrl) {
      return {
        ok: false,
        message: 'Google Sheet database is not connected.',
      };
    }

    while (inFlightPushPromiseRef.current) {
      await inFlightPushPromiseRef.current.catch(() => undefined);
      // If state already matches the last full synced snapshot and no pending push remains, we're up to date
      const latestFpAfterWait = buildDataFingerprint(latestStateRef.current);
      if (
        latestFpAfterWait === lastSyncedFingerprintRef.current &&
        !hasPendingLocalPushRef.current
      ) {
        return {
          ok: true,
          message: 'Saved to Google Sheet database.',
        };
      }
    }

    const pushSeq = ++activePushSeqRef.current;

    const runPush = async (): Promise<{
      ok: boolean;
      message: string;
      counts?: Record<string, number>;
    }> => {
      isPushingRef.current = true;
      setAutoSyncState('syncing');
      setLastSyncError(null);
      try {
        let snapshotToPush = latestStateRef.current;

        const scopedTabs =
          options?.onlyTabs && options.onlyTabs.length > 0
            ? [...options.onlyTabs]
            : null;

        // Multi-device safety:
        // - If scopedTabs is specified (e.g. mobile Registration/Expense submit), pull ONLY the matching
        //   canonical tab(s) + System_Meta (for deleted tombstones) so unpulled tabs (Fund_Deposits,
        //   Business_Loans, Product_Ledger, etc.) are NEVER overwritten and deleted records are NEVER resurrected!
        // - If doing a full push while initial pull hasn't completed yet, pull all canonical tabs first
        //   and union-merge any missing remote records while respecting merged deletedTombstones.
        const shouldMergeAll = !scopedTabs && !hasCompletedInitialPullRef.current;
        const shouldMergeCustomers =
          shouldMergeAll ||
          Boolean(options?.mergeRemoteCustomers) ||
          Boolean(scopedTabs?.includes('Customers'));
        const shouldMergeExpenses =
          shouldMergeAll ||
          Boolean(options?.mergeRemoteExpenses) ||
          Boolean(scopedTabs?.includes('Expenses'));

        if (shouldMergeAll || shouldMergeCustomers || shouldMergeExpenses) {
          const tabsToMerge: SheetTabName[] | undefined = shouldMergeAll
            ? undefined
            : ([
                ...(shouldMergeCustomers ? (['Customers'] as SheetTabName[]) : []),
                ...(shouldMergeExpenses ? (['Expenses'] as SheetTabName[]) : []),
                'System_Meta',
              ] as SheetTabName[]);

          try {
            const remoteRes = await pullDatabaseFromAppsScript(
              snapshotToPush.appsScriptConfig,
              tabsToMerge,
            );
            let currentLatest = latestStateRef.current;
            const mergedTombstones = mergeDeletedTombstones(
              currentLatest.deletedTombstones,
              remoteRes.snapshot.deletedTombstones,
            );
            const cleaned = applyTombstonesToState(currentLatest, mergedTombstones);
            currentLatest = cleaned.state;
            let didMerge = cleaned.changed;

            const deletedCustSet = new Set(mergedTombstones.customers);
            const deletedExpSet = new Set(mergedTombstones.expenses);
            const deletedDistSet = new Set(mergedTombstones.distributions);
            const deletedLoanSet = new Set(mergedTombstones.loans);
            const deletedDepSet = new Set(mergedTombstones.fundDeposits);
            const deletedTrSet = new Set(mergedTombstones.transfers);
            const deletedEmpSet = new Set(mergedTombstones.employees);

            const remoteCustomers = remoteRes.snapshot.customers;
            if (
              shouldMergeCustomers &&
              Array.isArray(remoteCustomers) &&
              remoteCustomers.length > 0
            ) {
              const localCustomers = currentLatest.customers;
              const localIds = new Set(localCustomers.map((c) => c.id));
              const missingRemote = remoteCustomers.filter(
                (rc) => !localIds.has(rc.id) && !deletedCustSet.has(rc.id),
              );
              if (missingRemote.length > 0) {
                const remoteWorkOrders = new Set(
                  missingRemote.map((rc) => rc.workOrderId),
                );
                let maxWo = [...localCustomers, ...missingRemote].reduce((max, c) => {
                  const n = parseInt(
                    String(c.workOrderId || '').replace(/\D+/g, ''),
                    10,
                  );
                  return Number.isFinite(n) && n > max ? n : max;
                }, 261100);
                const resolvedLocal = localCustomers.map((lc) => {
                  if (!remoteWorkOrders.has(lc.workOrderId)) return lc;
                  maxWo += 1;
                  return { ...lc, workOrderId: `WO-${maxWo}` };
                });
                currentLatest = {
                  ...currentLatest,
                  customers: dedupeById([...resolvedLocal, ...missingRemote]),
                };
                didMerge = true;
              }
            }

            const remoteExpenses = remoteRes.snapshot.expenses;
            if (
              shouldMergeExpenses &&
              Array.isArray(remoteExpenses) &&
              remoteExpenses.length > 0
            ) {
              const localExpenses = currentLatest.expenses;
              const localIds = new Set(localExpenses.map((e) => e.id));
              const missingRemote = remoteExpenses.filter(
                (re) => !localIds.has(re.id) && !deletedExpSet.has(re.id),
              );
              if (missingRemote.length > 0) {
                const remoteReqIds = new Set(
                  missingRemote.map((re) => re.requestId).filter(Boolean),
                );
                let maxExp = [...localExpenses, ...missingRemote].reduce((max, e) => {
                  const n = parseInt(
                    String(e.requestId || '').replace(/\D+/g, ''),
                    10,
                  );
                  return Number.isFinite(n) && n > max ? n : max;
                }, 261100);
                const resolvedLocal = localExpenses.map((le) => {
                  if (!le.requestId || !remoteReqIds.has(le.requestId)) return le;
                  maxExp += 1;
                  return { ...le, requestId: `EXP-${maxExp}` };
                });
                currentLatest = {
                  ...currentLatest,
                  expenses: dedupeById([...resolvedLocal, ...missingRemote]),
                };
                didMerge = true;
              }
            }

            if (shouldMergeAll) {
              const mergeById = <T extends { id: string }>(
                localArr: T[],
                remoteArr: T[] | undefined,
                deletedSet: Set<string>,
              ): { merged: T[]; changed: boolean } => {
                if (!Array.isArray(remoteArr) || remoteArr.length === 0) {
                  return { merged: localArr, changed: false };
                }
                const localIds = new Set(localArr.map((x) => x.id));
                const missing = remoteArr.filter(
                  (x) => !localIds.has(x.id) && !deletedSet.has(x.id),
                );
                if (missing.length === 0) {
                  return { merged: localArr, changed: false };
                }
                return { merged: dedupeById([...localArr, ...missing]), changed: true };
              };

              const distMerge = mergeById(
                currentLatest.distributions,
                remoteRes.snapshot.distributions?.filter(
                  (d) => !deletedCustSet.has(d.customerId),
                ),
                deletedDistSet,
              );
              const loanMerge = mergeById(
                currentLatest.loans,
                remoteRes.snapshot.loans,
                deletedLoanSet,
              );
              const fundMerge = mergeById(
                currentLatest.fundDeposits,
                remoteRes.snapshot.fundDeposits,
                deletedDepSet,
              );
              const trMerge = mergeById(
                currentLatest.transfers,
                remoteRes.snapshot.transfers,
                deletedTrSet,
              );
              const empMerge = mergeById(
                currentLatest.employees,
                remoteRes.snapshot.employees,
                deletedEmpSet,
              );

              if (
                distMerge.changed ||
                loanMerge.changed ||
                fundMerge.changed ||
                trMerge.changed ||
                empMerge.changed
              ) {
                currentLatest = {
                  ...currentLatest,
                  distributions: distMerge.merged,
                  loans: loanMerge.merged,
                  fundDeposits: fundMerge.merged,
                  transfers: trMerge.merged,
                  employees: empMerge.merged,
                };
                didMerge = true;
              }
              hasCompletedInitialPullRef.current = true;
            }

            if (didMerge) {
              snapshotToPush = currentLatest;
              latestStateRef.current = snapshotToPush;
              try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshotToPush));
              } catch {
                // Ignore quota errors
              }
              setState((prev) => ({
                ...prev,
                customers: snapshotToPush.customers,
                distributions: snapshotToPush.distributions,
                expenses: snapshotToPush.expenses,
                loans: snapshotToPush.loans,
                fundDeposits: snapshotToPush.fundDeposits,
                transfers: snapshotToPush.transfers,
                employees: snapshotToPush.employees,
                activeEmployeeId: snapshotToPush.activeEmployeeId,
                deletedTombstones: snapshotToPush.deletedTombstones,
              }));
            }
          } catch {
            // If pre-merge pull fails transiently, continue pushing scoped/local snapshot
          }
        }

        const pushedFp = buildDataFingerprint(snapshotToPush);
        const { changedTabs, nextFingerprints } = diffChangedSheetTabs(
          lastSyncedTabFingerprintsRef.current,
          snapshotToPush,
        );

        const targetTabs = scopedTabs ?? changedTabs;

        if (targetTabs.length === 0) {
          lastSyncedFingerprintRef.current = pushedFp;
          hasPendingLocalPushRef.current = false;
          writeSyncCheckpoint(false, pushedFp);
          setAutoSyncState('idle');
          setLastSyncError(null);
          return {
            ok: true,
            message: 'Saved to Google Sheet database.',
          };
        }

        const onlyTabs =
          targetTabs.length < ALL_SECTION_TABS.length ? targetTabs : undefined;

        const res = await pushDatabaseToAppsScript(
          snapshotToPush.appsScriptConfig,
          snapshotToPush,
          onlyTabs ? { onlyTabs } : undefined,
        );
        if (res.counts) {
          recordServerSyncCounts(res.counts);
        }

        let allChangedCoveredByScope = true;
        if (scopedTabs) {
          const scopedSet = new Set(scopedTabs);
          for (const tab of scopedTabs) {
            lastSyncedTabFingerprintsRef.current[tab] = nextFingerprints[tab];
          }
          allChangedCoveredByScope = changedTabs.every((t) => scopedSet.has(t));
          // Only mark full fingerprint synced if we have a full baseline and all changed tabs were pushed
          if (hasCompletedInitialPullRef.current && allChangedCoveredByScope) {
            lastSyncedFingerprintRef.current = pushedFp;
          }
        } else {
          lastSyncedTabFingerprintsRef.current = nextFingerprints;
          lastSyncedFingerprintRef.current = pushedFp;
        }

        const stillSame = buildDataFingerprint(latestStateRef.current) === pushedFp;
        if (stillSame && allChangedCoveredByScope) {
          hasPendingLocalPushRef.current = false;
          writeSyncCheckpoint(false, lastSyncedFingerprintRef.current);
        } else {
          hasPendingLocalPushRef.current = true;
          writeSyncCheckpoint(true, lastSyncedFingerprintRef.current);
        }
        setAutoSyncState('idle');
        setLastSyncError(null);
        setState((prev) => ({
          ...prev,
          appsScriptConfig: {
            ...prev.appsScriptConfig,
            spreadsheetTitle:
              res.spreadsheetTitle || prev.appsScriptConfig.spreadsheetTitle,
            spreadsheetUrl:
              res.spreadsheetUrl || prev.appsScriptConfig.spreadsheetUrl,
            lastSyncedAt: res.syncedAt || new Date().toISOString(),
          },
        }));
        return {
          ok: true,
          message: 'Saved to Google Sheet database.',
          counts: res.counts,
        };
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Failed to sync changes to Google Sheet.';
        hasPendingLocalPushRef.current = true;
        writeSyncCheckpoint(true, lastSyncedFingerprintRef.current);
        setAutoSyncState('error');
        setLastSyncError(msg);
        return {
          ok: false,
          message: msg,
        };
      } finally {
        if (activePushSeqRef.current === pushSeq) {
          isPushingRef.current = false;
          inFlightPushPromiseRef.current = null;
        }
      }
    };

    const promise = runPush();
    if (isPushingRef.current && activePushSeqRef.current === pushSeq) {
      inFlightPushPromiseRef.current = promise;
    }
    return promise;
  };

  const syncFromDatabaseNow = async (): Promise<{ ok: boolean; message: string }> => {
    const cfg = latestStateRef.current.appsScriptConfig;
    if (!cfg.webAppUrl) {
      if (canAccessModule('googleSheetsSync')) {
        setAppsScriptModalOpen(true);
      }
      return {
        ok: false,
        message: 'Google Sheet database is not connected yet.',
      };
    }

    if (isPullingRef.current) {
      return {
        ok: false,
        message: 'Sync is already in progress.',
      };
    }

    // If a push is currently in flight or local changes haven't pushed yet, flush push first!
    if (inFlightPushPromiseRef.current) {
      await inFlightPushPromiseRef.current;
    }
    if (hasPendingLocalPushRef.current) {
      const pushRes = await pushChangesNow();
      if (!pushRes.ok) {
        return { ok: false, message: pushRes.message };
      }
    }

    isPullingRef.current = true;
    setAutoSyncState('syncing');
    setLastSyncError(null);

    const pullStartMutationVersion = localMutationVersionRef.current;

    try {
      const loaded = await pullDatabaseFromAppsScript(
        latestStateRef.current.appsScriptConfig,
      );
      if (localMutationVersionRef.current !== pullStartMutationVersion) {
        return {
          ok: false,
          message: 'Local edits occurred while syncing; retrying save first.',
        };
      }
      const currentState = latestStateRef.current;
      const nextMerged = mergeAppsScriptSnapshot(currentState, {
        ...loaded.snapshot,
        appsScriptConfig: {
          ...currentState.appsScriptConfig,
          spreadsheetTitle:
            loaded.spreadsheetTitle || currentState.appsScriptConfig.spreadsheetTitle,
          spreadsheetUrl:
            loaded.spreadsheetUrl || currentState.appsScriptConfig.spreadsheetUrl,
          lastSyncedAt: new Date().toISOString(),
        },
      });

      const nextFp = buildDataFingerprint(nextMerged);
      lastSyncedFingerprintRef.current = nextFp;
      lastSyncedTabFingerprintsRef.current = buildSectionTabFingerprints(nextMerged);
      hasCompletedInitialPullRef.current = true;
      lastPullCompletedAtRef.current = Date.now();
      hasPendingLocalPushRef.current = false;
      writeSyncCheckpoint(false, nextFp);
      latestStateRef.current = nextMerged;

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

      setState(nextMerged);
      setAutoSyncState('idle');
      setLastSyncError(null);

      return {
        ok: true,
        message: 'Synced latest data from Google Sheet database.',
      };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to sync from Google Sheet database.';
      setAutoSyncState('error');
      setLastSyncError(msg);
      return { ok: false, message: msg };
    } finally {
      isPullingRef.current = false;
    }
  };

  const dataSyncFingerprint = useMemo(
    () =>
      buildDataFingerprint({
        customers: state.customers,
        distributions: state.distributions,
        expenses: state.expenses,
        loans: state.loans,
        transfers: state.transfers,
        fundDeposits: state.fundDeposits,
        catalog: state.catalog,
        expenseCategories: state.expenseCategories,
        employees: state.employees,
        roles: state.roles,
        discordConfig: state.discordConfig,
        deletedTombstones: state.deletedTombstones,
      }),
    [
      state.customers,
      state.distributions,
      state.expenses,
      state.loans,
      state.transfers,
      state.fundDeposits,
      state.catalog,
      state.expenseCategories,
      state.employees,
      state.roles,
      state.discordConfig,
      state.deletedTombstones,
    ],
  );

  // Live Two-Way Auto-Pull from Google Sheet:
  // 1) Immediate pull on boot / connection
  // 2) Background live polling every 8s while tab is visible
  // 3) Instant refresh when switching back to tab, focusing window, or reconnecting online
  useEffect(() => {
    const webAppUrl = state.appsScriptConfig.webAppUrl;
    const autoSync = state.appsScriptConfig.autoSync;
    if (!webAppUrl) return;

    let cancelled = false;

    const runLivePull = async (isInitial: boolean) => {
      const cfg = latestStateRef.current.appsScriptConfig;
      if (!cfg.webAppUrl) return;
      if (!isInitial && !cfg.autoSync) return;

      // If unsynced local changes exist from before a refresh or recent edit, push them FIRST
      // so initial/background pulls never erase new local registrations or status updates!
      if (hasPendingLocalPushRef.current && !isPushingRef.current) {
        const flushed = await pushChangesNow();
        if (!flushed.ok) {
          return;
        }
      }

      if (
        isPullingRef.current ||
        isPushingRef.current ||
        hasPendingLocalPushRef.current ||
        (!isInitial && Date.now() - lastLocalMutationAtRef.current < 1500)
      ) {
        return;
      }
      if (!isInitial && typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }

      isPullingRef.current = true;
      const pullStartMutationVersion = localMutationVersionRef.current;
      if (isInitial) {
        setAutoSyncState('syncing');
      }

      try {
        const loaded = await pullDatabaseFromAppsScript(cfg);
        if (cancelled) return;

        // If user made any local edit/delete while this pull was in flight, discard stale pull result!
        if (
          isPushingRef.current ||
          hasPendingLocalPushRef.current ||
          localMutationVersionRef.current !== pullStartMutationVersion
        ) {
          return;
        }

        const currentState = latestStateRef.current;
        const mergedTombstones = mergeDeletedTombstones(
          currentState.deletedTombstones,
          loaded.snapshot.deletedTombstones,
        );
        const delCustSet = new Set(mergedTombstones.customers);
        const delDistSet = new Set(mergedTombstones.distributions);
        const delExpSet = new Set(mergedTombstones.expenses);
        const delLoanSet = new Set(mergedTombstones.loans);
        const delDepSet = new Set(mergedTombstones.fundDeposits);
        const delTrSet = new Set(mergedTombstones.transfers);

        const nonDeletedLocalCustomers = currentState.customers.filter(
          (c) => !delCustSet.has(c.id),
        );
        const nonDeletedLocalDistributions = currentState.distributions.filter(
          (d) => !delDistSet.has(d.id) && !delCustSet.has(d.customerId),
        );
        const nonDeletedLocalExpenses = currentState.expenses.filter(
          (e) => !delExpSet.has(e.id),
        );
        const nonDeletedLocalLoans = currentState.loans.filter(
          (l) => !delLoanSet.has(l.id),
        );
        const nonDeletedLocalFundDeposits = currentState.fundDeposits.filter(
          (d) => !delDepSet.has(d.id),
        );
        const nonDeletedLocalTransfers = currentState.transfers.filter(
          (t) => !delTrSet.has(t.id),
        );

        const remoteTotalRecords =
          loaded.counts.customers +
          loaded.counts.distributions +
          loaded.counts.expenses +
          loaded.counts.loans +
          loaded.counts.fundDeposits +
          loaded.counts.transfers;

        const localTotalRecords =
          nonDeletedLocalCustomers.length +
          nonDeletedLocalDistributions.length +
          nonDeletedLocalExpenses.length +
          nonDeletedLocalLoans.length +
          nonDeletedLocalFundDeposits.length +
          nonDeletedLocalTransfers.length;

        // Only preserve local records when remote Sheet is empty IF this browser has unpushed local edits
        // or has never completed a sync before. Once synced, an empty remote collection means records
        // were deleted on another device and MUST NOT be resurrected from stale localStorage!
        const canPreserveMissingRemote =
          isInitial &&
          (hasPendingLocalPushRef.current ||
            lastSyncedFingerprintRef.current === null);

        if (
          canPreserveMissingRemote &&
          remoteTotalRecords === 0 &&
          localTotalRecords > 0 &&
          cfg.autoSync
        ) {
          hasCompletedInitialPullRef.current = true;
          await pushChangesNow();
          return;
        }

        const preservedFromLocal =
          canPreserveMissingRemote &&
          Boolean(
            (loaded.snapshot.customers &&
              loaded.snapshot.customers.length === 0 &&
              nonDeletedLocalCustomers.length > 0) ||
              (loaded.snapshot.distributions &&
                loaded.snapshot.distributions.length === 0 &&
                nonDeletedLocalDistributions.length > 0) ||
              (loaded.snapshot.expenses &&
                loaded.snapshot.expenses.length === 0 &&
                nonDeletedLocalExpenses.length > 0) ||
              (loaded.snapshot.loans &&
                loaded.snapshot.loans.length === 0 &&
                nonDeletedLocalLoans.length > 0) ||
              (loaded.snapshot.fundDeposits &&
                loaded.snapshot.fundDeposits.length === 0 &&
                nonDeletedLocalFundDeposits.length > 0) ||
              (loaded.snapshot.transfers &&
                loaded.snapshot.transfers.length === 0 &&
                nonDeletedLocalTransfers.length > 0),
          );

        const safeSnapshot = canPreserveMissingRemote
          ? {
              ...loaded.snapshot,
              customers:
                loaded.snapshot.customers &&
                loaded.snapshot.customers.length === 0 &&
                nonDeletedLocalCustomers.length > 0
                  ? nonDeletedLocalCustomers
                  : loaded.snapshot.customers,
              distributions:
                loaded.snapshot.distributions &&
                loaded.snapshot.distributions.length === 0 &&
                nonDeletedLocalDistributions.length > 0
                  ? nonDeletedLocalDistributions
                  : loaded.snapshot.distributions,
              expenses:
                loaded.snapshot.expenses &&
                loaded.snapshot.expenses.length === 0 &&
                nonDeletedLocalExpenses.length > 0
                  ? nonDeletedLocalExpenses
                  : loaded.snapshot.expenses,
              loans:
                loaded.snapshot.loans &&
                loaded.snapshot.loans.length === 0 &&
                nonDeletedLocalLoans.length > 0
                  ? nonDeletedLocalLoans
                  : loaded.snapshot.loans,
              fundDeposits:
                loaded.snapshot.fundDeposits &&
                loaded.snapshot.fundDeposits.length === 0 &&
                nonDeletedLocalFundDeposits.length > 0
                  ? nonDeletedLocalFundDeposits
                  : loaded.snapshot.fundDeposits,
              transfers:
                loaded.snapshot.transfers &&
                loaded.snapshot.transfers.length === 0 &&
                nonDeletedLocalTransfers.length > 0
                  ? nonDeletedLocalTransfers
                  : loaded.snapshot.transfers,
            }
          : loaded.snapshot;

        const mergedAppsScriptConfig = {
          ...cfg,
          spreadsheetTitle: loaded.spreadsheetTitle || cfg.spreadsheetTitle,
          spreadsheetUrl: loaded.spreadsheetUrl || cfg.spreadsheetUrl,
          lastSyncedAt: new Date().toISOString(),
        };

        const nextMerged = mergeAppsScriptSnapshot(currentState, {
          ...safeSnapshot,
          appsScriptConfig: mergedAppsScriptConfig,
        });

        const currentFp = buildDataFingerprint(currentState);
        const nextFp = buildDataFingerprint(nextMerged);
        hasCompletedInitialPullRef.current = true;
        lastPullCompletedAtRef.current = Date.now();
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

        if (preservedFromLocal) {
          const remoteBaselineState = mergeAppsScriptSnapshot(currentState, {
            ...loaded.snapshot,
            appsScriptConfig: mergedAppsScriptConfig,
          });
          const remoteBaselineFp = buildDataFingerprint(remoteBaselineState);
          lastSyncedFingerprintRef.current = remoteBaselineFp;
          lastSyncedTabFingerprintsRef.current =
            buildSectionTabFingerprints(remoteBaselineState);
          hasPendingLocalPushRef.current = true;
          writeSyncCheckpoint(true, remoteBaselineFp);
          latestStateRef.current = nextMerged;
        } else {
          lastSyncedFingerprintRef.current = nextFp;
          lastSyncedTabFingerprintsRef.current =
            buildSectionTabFingerprints(nextMerged);
          writeSyncCheckpoint(false, nextFp);
        }

        if (nextFp !== currentFp) {
          latestStateRef.current = nextMerged;
          setState(nextMerged);
        } else if (
          (loaded.spreadsheetTitle &&
            loaded.spreadsheetTitle !== currentState.appsScriptConfig.spreadsheetTitle) ||
          (loaded.spreadsheetUrl &&
            loaded.spreadsheetUrl !== currentState.appsScriptConfig.spreadsheetUrl)
        ) {
          setState((prev) => ({
            ...prev,
            appsScriptConfig: {
              ...prev.appsScriptConfig,
              spreadsheetTitle:
                loaded.spreadsheetTitle || prev.appsScriptConfig.spreadsheetTitle,
              spreadsheetUrl:
                loaded.spreadsheetUrl || prev.appsScriptConfig.spreadsheetUrl,
              lastSyncedAt: new Date().toISOString(),
            },
          }));
        }

        if (preservedFromLocal && cfg.autoSync && !cancelled) {
          isPullingRef.current = false;
          await pushChangesNow();
          return;
        }

        if (!cancelled) {
          setAutoSyncState('idle');
          setLastSyncError(null);
        }
      } catch (err) {
        if (!cancelled && isInitial) {
          setAutoSyncState('error');
          setLastSyncError(
            err instanceof Error ? err.message : 'Failed to pull from Google Sheet.',
          );
        }
      } finally {
        isPullingRef.current = false;
      }
    };

    triggerLivePullRef.current = () => {
      if (!cancelled) {
        void runLivePull(false);
      }
    };

    // Initial pull immediately on mount or newly connected sheet
    if (Date.now() - lastPullCompletedAtRef.current > 2500) {
      void runLivePull(true);
    }

    if (!autoSync) {
      return () => {
        cancelled = true;
        triggerLivePullRef.current = null;
      };
    }

    const POLL_INTERVAL_MS = 8000;
    const FOCUS_THROTTLE_MS = 2000;

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void runLivePull(false);
      }
    }, POLL_INTERVAL_MS);

    const handleResumeSync = () => {
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - lastPullCompletedAtRef.current < FOCUS_THROTTLE_MS) return;
      void runLivePull(false);
    };

    document.addEventListener('visibilitychange', handleResumeSync);
    window.addEventListener('focus', handleResumeSync);
    window.addEventListener('online', handleResumeSync);

    return () => {
      cancelled = true;
      triggerLivePullRef.current = null;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleResumeSync);
      window.removeEventListener('focus', handleResumeSync);
      window.removeEventListener('online', handleResumeSync);
    };
  }, [
    state.appsScriptConfig.webAppUrl,
    state.appsScriptConfig.secretKey,
    state.appsScriptConfig.autoSync,
  ]);

  // Immediately pull latest data when opening User Management or switching operational views
  useEffect(() => {
    if (activeModule !== 'users' || !isPortalAuthenticated) return;
    if (!state.appsScriptConfig.webAppUrl || !state.appsScriptConfig.autoSync) return;
    if (isPushingRef.current || hasPendingLocalPushRef.current) return;
    if (Date.now() - lastLocalMutationAtRef.current < 1500) return;
    if (Date.now() - lastPullCompletedAtRef.current < 2000) return;
    triggerLivePullRef.current?.();
  }, [
    activeModule,
    isPortalAuthenticated,
    userSection,
    state.appsScriptConfig.webAppUrl,
    state.appsScriptConfig.autoSync,
  ]);

  // Live Auto-Push to Google Sheet on every local edit (300ms debounce + immediate on boot if pending + auto-retry)
  useEffect(() => {
    const isInitialMount = !hasMountedAutoSyncRef.current;
    if (isInitialMount) {
      hasMountedAutoSyncRef.current = true;
      if (!hasPendingLocalPushRef.current) {
        return;
      }
    }
    if (
      lastSyncedFingerprintRef.current === dataSyncFingerprint &&
      !hasPendingLocalPushRef.current
    ) {
      return;
    }
    const cfg = latestStateRef.current.appsScriptConfig;
    if (!cfg.autoSync || !cfg.webAppUrl) {
      return;
    }

    let cancelled = false;
    let retryTimer: number | null = null;
    hasPendingLocalPushRef.current = true;
    writeSyncCheckpoint(true, lastSyncedFingerprintRef.current);

    const executePush = async (attempt: number) => {
      if (cancelled) return;
      const snapshotToPush = latestStateRef.current;
      if (
        !snapshotToPush.appsScriptConfig.autoSync ||
        !snapshotToPush.appsScriptConfig.webAppUrl
      ) {
        hasPendingLocalPushRef.current = false;
        writeSyncCheckpoint(false, lastSyncedFingerprintRef.current);
        return;
      }
      if (inFlightPushPromiseRef.current) {
        await inFlightPushPromiseRef.current.catch(() => undefined);
        if (
          cancelled ||
          (lastSyncedFingerprintRef.current ===
            buildDataFingerprint(latestStateRef.current) &&
            !hasPendingLocalPushRef.current)
        ) {
          return;
        }
      }

      const res = await pushChangesNow();
      if (cancelled) return;
      if (!res.ok && attempt < 4) {
        const backoffMs = Math.min(12000, 2500 * attempt);
        retryTimer = window.setTimeout(() => {
          void executePush(attempt + 1);
        }, backoffMs);
      }
    };

    const delayMs = isInitialMount ? 0 : 250;
    const timer = window.setTimeout(() => {
      void executePush(1);
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
      }
    };
  }, [dataSyncFingerprint, state.appsScriptConfig.autoSync, state.appsScriptConfig.webAppUrl]);

  // Warn only if user attempts to close/reload the browser while a Google Sheet save is actively pending/in-flight
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const cfg = latestStateRef.current.appsScriptConfig;
      if (!cfg.webAppUrl || !cfg.autoSync) return;
      if (isPushingRef.current || hasPendingLocalPushRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  const saveDiscordChannelUrl = (
    eventKey: DiscordEventKey,
    rawUrl: string,
    enabled = true,
  ): { ok: boolean; error?: string } => {
    const validation = validateDiscordWebhookUrl(rawUrl);
    if (!validation.valid || !validation.normalizedUrl) {
      return {
        ok: false,
        error: validation.error || 'Please enter a valid Discord Webhook URL.',
      };
    }

    commitLocalState((prev) => ({
      ...prev,
      discordConfig: {
        ...prev.discordConfig,
        [eventKey]: {
          ...prev.discordConfig[eventKey],
          url: validation.normalizedUrl!,
          enabled,
          lastError: null,
        },
      },
    }));

    return { ok: true };
  };

  const toggleDiscordChannel = (
    eventKey: DiscordEventKey,
    enabled: boolean,
  ) => {
    commitLocalState((prev) => {
      const current = prev.discordConfig[eventKey];
      if (!current.url) return prev;
      return {
        ...prev,
        discordConfig: {
          ...prev.discordConfig,
          [eventKey]: {
            ...current,
            enabled,
          },
        },
      };
    });
  };

  const disconnectDiscordChannel = (eventKey: DiscordEventKey) => {
    commitLocalState((prev) => ({
      ...prev,
      discordConfig: {
        ...prev.discordConfig,
        [eventKey]: createEmptyDiscordChannelConfig(),
      },
    }));
  };

  const testDiscordChannel = async (
    eventKey: DiscordEventKey,
    overrideUrl?: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const candidate =
      overrideUrl !== undefined
        ? overrideUrl
        : latestStateRef.current.discordConfig[eventKey].url;
    const validation = validateDiscordWebhookUrl(candidate);
    if (!validation.valid || !validation.normalizedUrl) {
      return {
        ok: false,
        error: validation.error || 'Please paste a valid Discord Webhook URL first.',
      };
    }

    const now = new Date();
    const sentAtIso = now.toISOString();
    const result = await sendDiscordWebhook(
      validation.normalizedUrl,
      buildTestWebhookEmbed(eventKey, now),
    );
    const channelTitle =
      DISCORD_CHANNEL_META.find((m) => m.key === eventKey)?.title || eventKey;
    recordDiscordDelivery(
      eventKey,
      `Connection Test · ${channelTitle}`,
      result,
      sentAtIso,
    );
    return result.ok
      ? { ok: true }
      : { ok: false, error: result.error || 'Test message delivery failed.' };
  };

  const clearDiscordLogs = () => {
    setDiscordLogs([]);
  };

  const resetDemoData = () => {
    const fresh: InternalIspState = {
      customers: SEED_CUSTOMERS,
      distributions: SEED_DISTRIBUTIONS,
      expenses: SEED_EXPENSES,
      loans: SEED_LOANS,
      transfers: SEED_TRANSFERS,
      fundDeposits: SEED_FUND_DEPOSITS,
      catalog: DEFAULT_MATERIAL_CATALOG,
      expenseCategories: DEFAULT_EXPENSE_CATEGORIES,
      employees: SEED_EMPLOYEES,
      roles: SEED_ROLES,
      activeEmployeeId: SEED_EMPLOYEES[0].id,
      deletedTombstones: createEmptyDeletedTombstones(),
      appsScriptConfig: latestStateRef.current.appsScriptConfig,
      discordConfig: latestStateRef.current.discordConfig,
    };
    localMutationVersionRef.current += 1;
    lastSyncedTabFingerprintsRef.current = {};
    latestStateRef.current = fresh;
    hasPendingLocalPushRef.current = false;
    writeSyncCheckpoint(false, null);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // Ignore quota errors
    }
    setState(fresh);
  };

  const value = useMemo<IspStoreContextValue>(
    () => ({
      activeModule,
      setActiveModule,
      userSection,
      setUserSection,
      selectedCustomerForDistribution,
      jumpToProductDistribution,
      clearSelectedDistributionCustomer,
      customers: state.customers,
      distributions: state.distributions,
      expenses: state.expenses,
      loans: state.loans,
      transfers: state.transfers,
      fundDeposits: state.fundDeposits,
      catalog: state.catalog,
      expenseCategories: state.expenseCategories,
      employees: state.employees,
      roles: state.roles,
      activeEmployeeId: state.activeEmployeeId,
      activeEmployee,
      activeRole,
      activePermissions,
      adminPreviewOriginId,
      canAccessModule,
      canPerform,
      isPortalAuthenticated,
      loginToUserManagement,
      logoutFromUserManagement,
      appsScriptConfig: state.appsScriptConfig,
      appsScriptModalOpen,
      setAppsScriptModalOpen,
      discordConfig: state.discordConfig,
      discordLogs,
      mobileNavOpen,
      setMobileNavOpen,
      autoSyncState,
      lastSyncError,
      lastServerCounts,
      recordServerSyncCounts,
      syncFromDatabaseNow,
      pushChangesNow,
      registerCustomer,
      updateCustomerStatusAndDate,
      deleteCustomer,
      deleteCustomers,
      saveProductDistribution,
      deleteProductDistribution,
      updateMaterialCatalog,
      addExpenseCategory,
      updateExpenseCategory,
      deleteExpenseCategory,
      submitPendingExpense,
      addExpense,
      distributePendingExpense,
      rejectPendingExpense,
      reopenExpenseToPending,
      deleteExpense,
      addBusinessLoan,
      addLoanRepayment,
      deleteBusinessLoan,
      addServiceChargeTransfer,
      deleteServiceChargeTransfer,
      addFundDeposit,
      deleteFundDeposit,
      addEmployee,
      updateEmployee,
      deleteEmployee,
      setActiveEmployeeId,
      startEmployeePreview,
      exitEmployeePreview,
      addRole,
      updateRole,
      deleteRole,
      updateAppsScriptConfig,
      replaceDatabaseFromAppsScript,
      saveDiscordChannelUrl,
      toggleDiscordChannel,
      disconnectDiscordChannel,
      testDiscordChannel,
      clearDiscordLogs,
      resetDemoData,
    }),
    [
      activeModule,
      userSection,
      selectedCustomerForDistribution,
      state,
      activeEmployee,
      activeRole,
      activePermissions,
      adminPreviewOriginId,
      isPortalAuthenticated,
      appsScriptModalOpen,
      discordLogs,
      mobileNavOpen,
      autoSyncState,
      lastSyncError,
      lastServerCounts,
    ],
  );

  return (
    <IspStoreContext.Provider value={value}>{children}</IspStoreContext.Provider>
  );
};

export function useIspStore(): IspStoreContextValue {
  const ctx = useContext(IspStoreContext);
  if (!ctx) {
    throw new Error('useIspStore must be used inside IspStoreProvider');
  }
  return ctx;
}
