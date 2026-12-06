import type {
  BusinessLoan,
  Customer,
  ExpenseCategoryCatalog,
  ExpenseEntry,
  FundDeposit,
  InternetPackage,
  MaterialCatalog,
  ModuleCrudPermission,
  PortalEmployee,
  PortalRole,
  ProductDistribution,
  RoleModulePermissions,
  ServiceChargeTransfer,
  SystemModuleKey,
  UserSection,
} from '../types/isp';

function cleanEnv(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().replace(/^["']|["']$/g, '').trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

const ENV_ADMIN_NAME = cleanEnv(
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env.VITE_ADMIN_NAME
    : undefined,
);
const ENV_ADMIN_EMAIL = cleanEnv(
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env.VITE_ADMIN_EMAIL
    : undefined,
);
const ENV_ADMIN_PASSWORD = cleanEnv(
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env.VITE_ADMIN_PASSWORD
    : undefined,
);
const ENV_ADMIN_PHONE = cleanEnv(
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env.VITE_ADMIN_PHONE
    : undefined,
);

export function getTodayIso(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export const TODAY_ISO = getTodayIso();

export const INTERNET_PACKAGES: InternetPackage[] = [
  {
    id: 'super-50',
    code: 'SUPER',
    name: 'Super 50 Mbps',
    speedLabel: '50 Mbps',
    speedMbps: 50,
    monthlyPrice: 525,
    descriptionBn: 'দৈনন্দিন ব্রাউজিং, সোশ্যাল মিডিয়া ও ইউটিউব',
    popular: true,
    accentColor: '#2563EB',
  },
  {
    id: 'nextgen-65',
    code: 'NEXTGEN',
    name: 'NextGen 65 Mbps',
    speedLabel: '65 Mbps',
    speedMbps: 65,
    monthlyPrice: 630,
    descriptionBn: 'ফুল এইচডি ভিডিও স্ট্রিমিং ও দ্রুত বাফারিং',
    accentColor: '#0D9488',
  },
  {
    id: 'hyper-80',
    code: 'HYPER',
    name: 'Hyper 80 Mbps',
    speedLabel: '80 Mbps',
    speedMbps: 80,
    monthlyPrice: 785,
    descriptionBn: 'ফ্যামিলি শেয়ারিং, এইচডি মুভি ও স্মুথ গেমিং',
    accentColor: '#D97706',
  },
  {
    id: 'turbo-100',
    code: 'TURBO',
    name: 'Turbo 100 Mbps',
    speedLabel: '100 Mbps',
    speedMbps: 100,
    monthlyPrice: 1050,
    descriptionBn: 'বাফারলেস 4K স্ট্রিমিং ও হেভি অনলাইন গেমিং',
    accentColor: '#2563EB',
  },
  {
    id: 'velocity-150',
    code: 'VELOCITY',
    name: 'Velocity 150 Mbps',
    speedLabel: '150 Mbps',
    speedMbps: 150,
    monthlyPrice: 1200,
    descriptionBn: 'হাই-ডিমান্ড আল্ট্রা ফাস্ট ডাউনলোডিং ও মাল্টি-ডিভাইস',
    accentColor: '#7C3AED',
  },
  {
    id: 'swift-200',
    code: 'SWIFT',
    name: 'Swift 200 Mbps',
    speedLabel: '200 Mbps',
    speedMbps: 200,
    monthlyPrice: 1750,
    descriptionBn: 'অফিস, কর্পোরেট ও এক্সট্রিম পারফরম্যান্স',
    accentColor: '#E11D48',
  },
];

export const DEFAULT_MATERIAL_CATALOG: MaterialCatalog = {
  fiberOptions: [
    { id: 'fiber-2c', name: '2-Core Drop Fiber Cable', ratePerMeter: 12 },
    { id: 'fiber-4c', name: '4-Core Armored Fiber Cable', ratePerMeter: 18 },
    { id: 'fiber-8c', name: '8-Core Distribution Fiber', ratePerMeter: 26 },
  ],
  tjOptions: [
    { id: 'none', name: 'None', unitPrice: 0 },
    { id: 'tj-2c', name: '2-Core TJ Box', unitPrice: 180 },
    { id: 'tj-4c', name: '4-Core TJ Box', unitPrice: 260 },
    { id: 'tj-8c', name: '8-Core TJ Enclosure', unitPrice: 420 },
  ],
  patchCordOptions: [
    { id: 'none', name: 'None', unitPrice: 0 },
    { id: 'pc-sc-upc', name: 'SC-UPC Patch Cord (3m)', unitPrice: 120 },
    { id: 'pc-sc-apc', name: 'SC-APC Patch Cord (3m)', unitPrice: 150 },
    { id: 'pc-dual', name: 'Dual SC-UPC Patch Cord', unitPrice: 220 },
  ],
};

export const PRODUCT_EXPENSE_CATEGORIES = [
  'Fiber Cable Roll',
  'TJ Box & Splice Tray',
  'Patch Cord & Connectors',
  'ONU / Router Hardware',
  'Splicing Tools & Consumables',
  'Pole Clips & Tension Clamps',
];

export const DAILY_EXPENSE_CATEGORIES = [
  'Technician Fuel & Transport',
  'Staff Tea & Snacks',
  'Office Rent & Maintenance',
  'Electricity & Utility Bill',
  'Upstream Bandwidth Bill',
  'Marketing & Print Flyers',
  'Misc Field Expense',
];

export const DEFAULT_EXPENSE_CATEGORIES: ExpenseCategoryCatalog = {
  daily: DAILY_EXPENSE_CATEGORIES,
  product: PRODUCT_EXPENSE_CATEGORIES,
};

export interface SystemModuleMeta {
  key: SystemModuleKey;
  label: string;
  group:
    | 'User Operations'
    | 'Store Management'
    | 'Expense Management'
    | 'Banking'
    | 'Employee & Access'
    | 'Database';
  description: string;
}

export const SYSTEM_MODULES: SystemModuleMeta[] = [
  {
    key: 'customerOverview',
    label: 'Customer Overview',
    group: 'User Operations',
    description: 'View customer registrations, search, edit details & delete records',
  },
  {
    key: 'connectionSchedule',
    label: 'Connection Schedule',
    group: 'User Operations',
    description: 'Manage daily connection queue, schedule dates & technician handoff',
  },
  {
    key: 'statusManager',
    label: 'Status Manager',
    group: 'User Operations',
    description: 'Update Pending, Processing, Completed & Cancelled connection statuses',
  },
  {
    key: 'completedConnections',
    label: 'Completed Connection',
    group: 'User Operations',
    description: 'View completed customer connections, preview 1-page handover form & print',
  },
  {
    key: 'addProduct',
    label: 'Add Product',
    group: 'Store Management',
    description: 'Add and price Fiber Cable, TJ Box & Patch Cord catalog products',
  },
  {
    key: 'productLedger',
    label: 'Product Ledger',
    group: 'Store Management',
    description: 'Log material distribution per customer and track cable/accessories',
  },
  {
    key: 'costLedger',
    label: 'Cost Ledger & Reports',
    group: 'Store Management',
    description: 'Inspect installation material costs, service charges & profit/loss',
  },
  {
    key: 'fundManagement',
    label: 'Fund Management',
    group: 'Banking',
    description: 'Manage Service Charge, Office Fund & Loan Fund balances, deposits & running statements',
  },
  {
    key: 'expenseApproval',
    label: 'Expense Approval',
    group: 'Expense Management',
    description: 'Approve pending expense entries, assign funding source & distribute',
  },
  {
    key: 'expenseReport',
    label: 'Expense Report',
    group: 'Expense Management',
    description: 'Review and log daily & product expense reports across periods',
  },
  {
    key: 'businessLoan',
    label: 'Business Loan',
    group: 'Banking',
    description: 'Track business loans, principal repayments & monthly fixed extra',
  },
  {
    key: 'expenseAudit',
    label: 'Expense Audit Report',
    group: 'Expense Management',
    description: 'Audit service charge inflows, outflows & remaining pool balance',
  },
  {
    key: 'expenseCategory',
    label: 'Expense Category',
    group: 'Expense Management',
    description: 'Add, rename and organize daily & product expense categories',
  },
  {
    key: 'employeeManagement',
    label: 'Employee Management',
    group: 'Employee & Access',
    description: 'Create staff portal accounts, reset passwords & assign roles',
  },
  {
    key: 'roleManagement',
    label: 'Role Management',
    group: 'Employee & Access',
    description: 'Create custom roles and configure View/Add/Edit/Delete module rights',
  },
  {
    key: 'googleSheetsSync',
    label: 'Apps Script Database',
    group: 'Database',
    description: 'Connect Google Apps Script Web App URL & sync every section to separate Google Sheet tabs',
  },
  {
    key: 'discordWebhooks',
    label: 'Discord Webhook',
    group: 'Database',
    description: 'Connect 4 separate Discord Webhook URLs for instant connection & expense alerts',
  },
];

export const SECTION_MODULE_MAP: Record<UserSection, SystemModuleKey> = {
  overview: 'customerOverview',
  schedule: 'connectionSchedule',
  status: 'statusManager',
  'completed-connections': 'completedConnections',
  'add-product': 'addProduct',
  'product-ledger': 'productLedger',
  'cost-ledger': 'costLedger',
  'fund-management': 'fundManagement',
  'expense-approval': 'expenseApproval',
  'expenses-ledger': 'expenseReport',
  'business-loan': 'businessLoan',
  'audit-report': 'expenseAudit',
  'expense-category': 'expenseCategory',
  'employee-management': 'employeeManagement',
  'role-management': 'roleManagement',
  'discord-webhooks': 'discordWebhooks',
};

export const ORDERED_USER_SECTIONS: UserSection[] = [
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
];

const crud = (
  view: boolean,
  add = false,
  edit = false,
  del = false,
): ModuleCrudPermission => ({
  view,
  add: view && add,
  edit: view && edit,
  delete: view && del,
});

export function createEmptyRolePermissions(): RoleModulePermissions {
  return {
    customerOverview: crud(false),
    connectionSchedule: crud(false),
    statusManager: crud(false),
    completedConnections: crud(false),
    addProduct: crud(false),
    productLedger: crud(false),
    costLedger: crud(false),
    fundManagement: crud(false),
    expenseApproval: crud(false),
    expenseReport: crud(false),
    businessLoan: crud(false),
    expenseAudit: crud(false),
    expenseCategory: crud(false),
    employeeManagement: crud(false),
    roleManagement: crud(false),
    googleSheetsSync: crud(false),
    discordWebhooks: crud(false),
  };
}

export function createFullRolePermissions(): RoleModulePermissions {
  return {
    customerOverview: crud(true, true, true, true),
    connectionSchedule: crud(true, true, true, true),
    statusManager: crud(true, true, true, true),
    completedConnections: crud(true, true, true, true),
    addProduct: crud(true, true, true, true),
    productLedger: crud(true, true, true, true),
    costLedger: crud(true, true, true, true),
    fundManagement: crud(true, true, true, true),
    expenseApproval: crud(true, true, true, true),
    expenseReport: crud(true, true, true, true),
    businessLoan: crud(true, true, true, true),
    expenseAudit: crud(true, true, true, true),
    expenseCategory: crud(true, true, true, true),
    employeeManagement: crud(true, true, true, true),
    roleManagement: crud(true, true, true, true),
    googleSheetsSync: crud(true, true, true, true),
    discordWebhooks: crud(true, true, true, true),
  };
}

export function normalizeRolePermissions(
  raw?: Partial<RoleModulePermissions>,
): RoleModulePermissions {
  const base = createEmptyRolePermissions();
  if (!raw) return base;
  for (const mod of SYSTEM_MODULES) {
    const entry = raw[mod.key];
    if (entry && typeof entry === 'object') {
      const view = Boolean(entry.view);
      base[mod.key] = {
        view,
        add: view && Boolean(entry.add),
        edit: view && Boolean(entry.edit),
        delete: view && Boolean(entry.delete),
      };
    }
  }
  // Backfill newly introduced Completed Connection module for legacy saved roles
  if (!raw.completedConnections) {
    const inherited = raw.statusManager ?? raw.customerOverview;
    if (inherited?.view) {
      base.completedConnections = crud(
        true,
        Boolean(inherited.add),
        Boolean(inherited.edit),
        Boolean(inherited.delete),
      );
    }
  }
  // Backfill newly introduced Expense Category module for legacy saved roles
  if (!raw.expenseCategory) {
    const inherited = raw.expenseReport ?? raw.expenseApproval;
    if (inherited?.view) {
      base.expenseCategory = crud(
        true,
        Boolean(inherited.add),
        Boolean(inherited.edit),
        Boolean(inherited.delete),
      );
    }
  }
  // Backfill newly introduced Discord Webhook module for legacy saved roles
  if (!raw.discordWebhooks) {
    const inherited = raw.googleSheetsSync;
    if (inherited?.view) {
      base.discordWebhooks = crud(
        true,
        Boolean(inherited.add),
        Boolean(inherited.edit),
        Boolean(inherited.delete),
      );
    }
  }
  return base;
}

export function cloneRolePermissions(
  perms: RoleModulePermissions,
): RoleModulePermissions {
  const normalized = normalizeRolePermissions(perms);
  const copy = createEmptyRolePermissions();
  for (const mod of SYSTEM_MODULES) {
    copy[mod.key] = { ...normalized[mod.key] };
  }
  return copy;
}

export function resolveEmployeePermissions(
  employee?: Pick<PortalEmployee, 'permissionMode' | 'customPermissions'> | null,
  role?: Pick<PortalRole, 'permissions'> | null,
): RoleModulePermissions {
  if (employee?.permissionMode === 'custom' && employee.customPermissions) {
    return normalizeRolePermissions(employee.customPermissions);
  }
  if (role?.permissions) {
    return normalizeRolePermissions(role.permissions);
  }
  return createEmptyRolePermissions();
}

export const SEED_ROLES: PortalRole[] = [
  {
    id: 'role-super-admin',
    name: 'Super Admin',
    description: 'Full unrestricted View, Add, Edit & Delete access across every module.',
    isSystem: true,
    createdAt: TODAY_ISO,
    permissions: createFullRolePermissions(),
  },
  {
    id: 'role-ops-manager',
    name: 'Operations Manager',
    description: 'Full customer & store operations control plus expense approval & audit viewing.',
    createdAt: TODAY_ISO,
    permissions: {
      customerOverview: crud(true, true, true, true),
      connectionSchedule: crud(true, true, true, false),
      statusManager: crud(true, true, true, false),
      completedConnections: crud(true, true, true, false),
      addProduct: crud(true, true, true, false),
      productLedger: crud(true, true, true, true),
      costLedger: crud(true, false, false, false),
      fundManagement: crud(true, true, false, false),
      expenseApproval: crud(true, true, true, false),
      expenseReport: crud(true, true, false, false),
      businessLoan: crud(false),
      expenseAudit: crud(true, false, false, false),
      expenseCategory: crud(true, true, false, false),
      employeeManagement: crud(true, false, false, false),
      roleManagement: crud(false),
      googleSheetsSync: crud(true, true, false, false),
      discordWebhooks: crud(true, true, true, false),
    },
  },
  {
    id: 'role-accounts',
    name: 'Accounts Officer',
    description: 'Full treasury control over funds, expenses, approvals, business loans & financial audits.',
    createdAt: TODAY_ISO,
    permissions: {
      customerOverview: crud(true, false, false, false),
      connectionSchedule: crud(false),
      statusManager: crud(false),
      completedConnections: crud(true, false, false, false),
      addProduct: crud(true, false, false, false),
      productLedger: crud(true, false, false, false),
      costLedger: crud(true, false, false, false),
      fundManagement: crud(true, true, true, true),
      expenseApproval: crud(true, true, true, true),
      expenseReport: crud(true, true, true, true),
      businessLoan: crud(true, true, true, true),
      expenseAudit: crud(true, true, false, false),
      expenseCategory: crud(true, true, true, true),
      employeeManagement: crud(false),
      roleManagement: crud(false),
      googleSheetsSync: crud(true, true, false, false),
      discordWebhooks: crud(true, false, false, false),
    },
  },
  {
    id: 'role-store-keeper',
    name: 'Store Keeper',
    description: 'Manages fiber cable, TJ box & patch cord catalog and customer material distributions.',
    createdAt: TODAY_ISO,
    permissions: {
      customerOverview: crud(true, false, false, false),
      connectionSchedule: crud(true, false, false, false),
      statusManager: crud(false),
      completedConnections: crud(true, false, false, false),
      addProduct: crud(true, true, true, true),
      productLedger: crud(true, true, true, true),
      costLedger: crud(true, false, false, false),
      fundManagement: crud(false),
      expenseApproval: crud(false),
      expenseReport: crud(true, false, false, false),
      businessLoan: crud(false),
      expenseAudit: crud(false),
      expenseCategory: crud(false),
      employeeManagement: crud(false),
      roleManagement: crud(false),
      googleSheetsSync: crud(false),
      discordWebhooks: crud(false),
    },
  },
  {
    id: 'role-field-tech',
    name: 'Field Technician',
    description: 'Views customer schedule, updates connection statuses & inspects assigned materials.',
    createdAt: TODAY_ISO,
    permissions: {
      customerOverview: crud(true, false, false, false),
      connectionSchedule: crud(true, false, true, false),
      statusManager: crud(true, false, true, false),
      completedConnections: crud(true, false, false, false),
      addProduct: crud(false),
      productLedger: crud(true, true, false, false),
      costLedger: crud(false),
      fundManagement: crud(false),
      expenseApproval: crud(false),
      expenseReport: crud(false),
      businessLoan: crud(false),
      expenseAudit: crud(false),
      expenseCategory: crud(false),
      employeeManagement: crud(false),
      roleManagement: crud(false),
      googleSheetsSync: crud(false),
      discordWebhooks: crud(false),
    },
  },
];

// Initial Super Admin account for fresh production deployments.
// Override via Vercel Environment Variables (VITE_ADMIN_NAME, VITE_ADMIN_EMAIL, VITE_ADMIN_PASSWORD, VITE_ADMIN_PHONE)
// or manage staff accounts inside Employee Management / Google Sheets Sync.
export const SEED_EMPLOYEES: PortalEmployee[] = [
  {
    id: 'emp-1',
    employeeCode: 'EMP-001',
    fullName: ENV_ADMIN_NAME || 'Abu Bakkar Siddique',
    email: ENV_ADMIN_EMAIL || 'admin@speednetrupsha.net',
    password: ENV_ADMIN_PASSWORD || 'admin123',
    phone: ENV_ADMIN_PHONE || '01914106656',
    designation: 'Managing Director',
    roleId: 'role-super-admin',
    role: 'Super Admin',
    status: 'Active',
    createdAt: TODAY_ISO,
  },
];

// Clean production defaults — no mock transactional records
export const SEED_CUSTOMERS: Customer[] = [];
export const SEED_DISTRIBUTIONS: ProductDistribution[] = [];
export const SEED_EXPENSES: ExpenseEntry[] = [];
export const SEED_LOANS: BusinessLoan[] = [];
export const SEED_TRANSFERS: ServiceChargeTransfer[] = [];
export const SEED_FUND_DEPOSITS: FundDeposit[] = [];
