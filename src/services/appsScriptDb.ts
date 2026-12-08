import type { PersistedIspState } from '../context/IspStoreContext';
import {
  INTERNET_PACKAGES,
  normalizeRolePermissions,
  SEED_ROLES,
  SYSTEM_MODULES,
  TODAY_ISO,
} from '../data/seedData';
import type {
  AppsScriptDbConfig,
  BusinessLoan,
  Customer,
  DeletedTombstones,
  DiscordWebhookConfig,
  ExpenseCategoryCatalog,
  ExpenseEntry,
  FundAccountType,
  FundDeposit,
  MaterialCatalog,
  PortalEmployee,
  PortalRole,
  ProductDistribution,
  RoleModulePermissions,
  ServiceChargeTransfer,
} from '../types/isp';
import { normalizeDiscordWebhookConfig } from './discordWebhook';
import {
  calculateExpenseAuditFlow,
  calculateFiberMeters,
  calculateLiveFundBalances,
  calculateLoanSummary,
  calculateRegistrationBill,
  formatFundingSourceLabel,
} from '../utils/calculations';

export const CANONICAL_DB_TABS = [
  'Customers',
  'Products_Catalog',
  'Product_Ledger',
  'Expenses',
  'Expense_Categories',
  'Business_Loans',
  'Loan_Repayments',
  'Fund_Deposits',
  'Service_Charge_Transfers',
  'Employees',
  'Roles',
  'System_Meta',
] as const;

export const SECTION_VIEW_TABS = [
  'Connection_Schedule',
  'Completed_Connections',
  'Cost_Ledger',
  'Expense_Audit_Statement',
  'Fund_Balances_Summary',
] as const;

export const ALL_SECTION_TABS = [
  ...CANONICAL_DB_TABS,
  ...SECTION_VIEW_TABS,
] as const;

export type SheetTabName = (typeof ALL_SECTION_TABS)[number];

export interface SheetTabMeta {
  tab: SheetTabName;
  section: string;
  kind: 'Database' | 'Section View';
}

export const SECTION_TAB_CATALOG: SheetTabMeta[] = [
  { tab: 'Customers', section: 'Customer Overview & Status Manager', kind: 'Database' },
  { tab: 'Connection_Schedule', section: 'Connection Schedule', kind: 'Section View' },
  { tab: 'Completed_Connections', section: 'Completed Connection', kind: 'Section View' },
  { tab: 'Products_Catalog', section: 'Add Product (Store Catalog)', kind: 'Database' },
  { tab: 'Product_Ledger', section: 'Product Ledger', kind: 'Database' },
  { tab: 'Cost_Ledger', section: 'Cost Ledger & Reports', kind: 'Section View' },
  { tab: 'Expenses', section: 'Expense Entry, Approval & Report', kind: 'Database' },
  { tab: 'Expense_Categories', section: 'Expense Category', kind: 'Database' },
  { tab: 'Expense_Audit_Statement', section: 'Expense Audit Report', kind: 'Section View' },
  { tab: 'Fund_Deposits', section: 'Fund Management (Deposits)', kind: 'Database' },
  { tab: 'Fund_Balances_Summary', section: 'Fund Management (Live Summary)', kind: 'Section View' },
  { tab: 'Service_Charge_Transfers', section: 'Direct SC Transfers', kind: 'Database' },
  { tab: 'Business_Loans', section: 'Business Loan', kind: 'Database' },
  { tab: 'Loan_Repayments', section: 'Loan Repayments & Pocket Advances', kind: 'Database' },
  { tab: 'Employees', section: 'Employee Management', kind: 'Database' },
  { tab: 'Roles', section: 'Role Management', kind: 'Database' },
  { tab: 'System_Meta', section: 'System Settings & Packages', kind: 'Database' },
];

export interface AppsScriptResponseBase {
  ok: boolean;
  error?: string;
  spreadsheetTitle?: string;
  spreadsheetUrl?: string;
}

export interface AppsScriptPingResult extends AppsScriptResponseBase {
  sheetsCount?: number;
  sheetNames?: string[];
  timestamp?: string;
}

export interface AppsScriptPushResult extends AppsScriptResponseBase {
  syncedTabs?: string[];
  counts?: Record<string, number>;
  syncedAt?: string;
}

interface AppsScriptPullRawResult extends AppsScriptResponseBase {
  tabs?: Record<string, string[][]>;
  pulledAt?: string;
}

function safeJsonParse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const MAX_TOMBSTONES_PER_TYPE = 500;

export function createEmptyDeletedTombstones(): DeletedTombstones {
  return {
    customers: [],
    employees: [],
    expenses: [],
    distributions: [],
    loans: [],
    fundDeposits: [],
    transfers: [],
  };
}

function cleanIdList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const id = String(item ?? '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out.length > MAX_TOMBSTONES_PER_TYPE
    ? out.slice(out.length - MAX_TOMBSTONES_PER_TYPE)
    : out;
}

export function normalizeDeletedTombstones(
  raw?: Partial<DeletedTombstones> | null,
): DeletedTombstones {
  if (!raw || typeof raw !== 'object') {
    return createEmptyDeletedTombstones();
  }
  return {
    customers: cleanIdList(raw.customers),
    employees: cleanIdList(raw.employees),
    expenses: cleanIdList(raw.expenses),
    distributions: cleanIdList(raw.distributions),
    loans: cleanIdList(raw.loans),
    fundDeposits: cleanIdList(raw.fundDeposits),
    transfers: cleanIdList(raw.transfers),
  };
}

export function mergeDeletedTombstones(
  local?: Partial<DeletedTombstones> | null,
  remote?: Partial<DeletedTombstones> | null,
): DeletedTombstones {
  const a = normalizeDeletedTombstones(local);
  const b = normalizeDeletedTombstones(remote);
  return {
    customers: cleanIdList([...a.customers, ...b.customers]),
    employees: cleanIdList([...a.employees, ...b.employees]),
    expenses: cleanIdList([...a.expenses, ...b.expenses]),
    distributions: cleanIdList([...a.distributions, ...b.distributions]),
    loans: cleanIdList([...a.loans, ...b.loans]),
    fundDeposits: cleanIdList([...a.fundDeposits, ...b.fundDeposits]),
    transfers: cleanIdList([...a.transfers, ...b.transfers]),
  };
}

export function hasAnyDeletedTombstones(
  tombstones?: Partial<DeletedTombstones> | null,
): boolean {
  if (!tombstones) return false;
  return Boolean(
    (tombstones.customers && tombstones.customers.length > 0) ||
      (tombstones.employees && tombstones.employees.length > 0) ||
      (tombstones.expenses && tombstones.expenses.length > 0) ||
      (tombstones.distributions && tombstones.distributions.length > 0) ||
      (tombstones.loans && tombstones.loans.length > 0) ||
      (tombstones.fundDeposits && tombstones.fundDeposits.length > 0) ||
      (tombstones.transfers && tombstones.transfers.length > 0),
  );
}

export function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const id = String(item?.id ?? '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(item);
  }
  return out;
}

function summarizePreAssigned(
  c: Customer,
  catalog: MaterialCatalog,
): string {
  const pre = c.preAssignedMaterials;
  if (!pre) return 'None';
  const parts: string[] = [];
  const meters = calculateFiberMeters(
    pre.fiberMeters,
    pre.startReading,
    pre.endReading,
  );
  if (meters > 0) {
    const fiber = catalog.fiberOptions.find((f) => f.id === pre.fiberTypeId);
    parts.push(`${fiber?.name || 'Fiber'} ${meters}m`);
  }
  if (pre.tjQty > 0 && pre.tjTypeId !== 'none') {
    const tj = catalog.tjOptions.find((t) => t.id === pre.tjTypeId);
    parts.push(`${tj?.name || 'TJ'} x${pre.tjQty}`);
  }
  if (pre.patchCordQty > 0 && pre.patchCordTypeId !== 'none') {
    const pc = catalog.patchCordOptions.find((p) => p.id === pre.patchCordTypeId);
    parts.push(`${pc?.name || 'Patch'} x${pre.patchCordQty}`);
  }
  return parts.length > 0 ? parts.join(' | ') : 'None';
}

export function buildAllSectionSheetData(
  state: PersistedIspState,
  timestampIso?: string,
): Record<SheetTabName, (string | number)[][]> {
  const nowIso = timestampIso ?? new Date().toISOString();

  // 1. Customers (Customer Overview + Status Manager + Pre-assigned details)
  const customerRows: (string | number)[][] = [
    [
      'ID',
      'Work Order',
      'Full Name',
      'WhatsApp Number',
      'Alternate Number',
      'Address',
      'Package ID',
      'Package Name',
      'Speed (Mbps)',
      'Monthly Bill (BDT)',
      'Billing Months',
      'Package Total (BDT)',
      'Service Charge (BDT)',
      'Grand Total (BDT)',
      'Connection Date',
      'Application Date',
      'Reference',
      'Status',
      'Completed At',
      'Pre-Fiber Type ID',
      'Pre-Fiber Meters',
      'Pre-Start Reading',
      'Pre-End Reading',
      'Pre-TJ Type ID',
      'Pre-TJ Qty',
      'Pre-Patch Cord ID',
      'Pre-Patch Cord Qty',
      'PreAssigned Materials JSON',
    ],
    ...state.customers.map((c) => {
      const bill = calculateRegistrationBill(
        c.monthlyBill,
        c.billingMonths,
        c.serviceCharge,
      );
      const pre = c.preAssignedMaterials;
      return [
        c.id,
        c.workOrderId,
        c.fullName,
        c.whatsappNumber,
        c.alternateNumber || '',
        c.address,
        c.packageId,
        c.packageName,
        c.speedMbps,
        c.monthlyBill,
        c.billingMonths,
        bill.packageTotal,
        bill.serviceCharge,
        bill.grandTotal,
        c.connectionDate || '',
        c.applicationDate,
        c.reference || '',
        c.status,
        c.completedAt || '',
        pre?.fiberTypeId || '',
        pre?.fiberMeters ?? '',
        pre?.startReading ?? '',
        pre?.endReading ?? '',
        pre?.tjTypeId || '',
        pre?.tjQty ?? '',
        pre?.patchCordTypeId || '',
        pre?.patchCordQty ?? '',
        pre ? JSON.stringify(pre) : '',
      ];
    }),
  ];

  // 2. Connection_Schedule (Pending & Processing schedule queue)
  const scheduleRows: (string | number)[][] = [
    [
      'Work Order',
      'Customer Name',
      'WhatsApp Number',
      'Address',
      'Package',
      'Billing Months',
      'Monthly Bill (BDT)',
      'Service Charge (BDT)',
      'Grand Total (BDT)',
      'Status',
      'Scheduled Connection Date',
      'Application Date',
      'Pre-Assigned Materials',
      'Reference',
    ],
    ...state.customers
      .filter((c) => c.status === 'Pending' || c.status === 'Processing')
      .map((c) => {
        const bill = calculateRegistrationBill(
          c.monthlyBill,
          c.billingMonths,
          c.serviceCharge,
        );
        return [
          c.workOrderId,
          c.fullName,
          c.whatsappNumber,
          c.address,
          c.packageName,
          c.billingMonths,
          c.monthlyBill,
          c.serviceCharge,
          bill.grandTotal,
          c.status,
          c.connectionDate || 'Unscheduled',
          c.applicationDate,
          summarizePreAssigned(c, state.catalog),
          c.reference || '',
        ];
      }),
  ];

  // 3. Completed_Connections (Completed Connection handover records)
  const completedRows: (string | number)[][] = [
    [
      'Work Order',
      'Customer Name',
      'WhatsApp Number',
      'Alternate Number',
      'Address',
      'Package',
      'Speed (Mbps)',
      'Monthly Bill (BDT)',
      'Billing Months',
      'Service Charge (BDT)',
      'Application Date',
      'Connection Date',
      'Completed At',
      'Material Source',
      'Fiber Used',
      'TJ Box',
      'Patch Cord',
      'Notes',
    ],
    ...state.customers
      .filter((c) => c.status === 'Completed')
      .map((c) => {
        const dist = state.distributions.find((d) => d.customerId === c.id);
        let source = 'None';
        let fiberText = 'None';
        let tjText = 'None';
        let patchText = 'None';
        let notes = '';

        if (dist) {
          source = `Product Ledger (${dist.distributedAt})`;
          fiberText = `${dist.fiberTypeName} · ${dist.fiberMeters}m`;
          tjText = dist.tjQty > 0 ? `${dist.tjName} (x${dist.tjQty})` : 'None';
          patchText =
            dist.patchCordQty > 0
              ? `${dist.patchCordName} (x${dist.patchCordQty})`
              : 'None';
          notes = dist.notes || '';
        } else if (c.preAssignedMaterials) {
          source = 'Registration Pre-Assignment';
          const pre = c.preAssignedMaterials;
          const meters = calculateFiberMeters(
            pre.fiberMeters,
            pre.startReading,
            pre.endReading,
          );
          const fiberOpt = state.catalog.fiberOptions.find(
            (f) => f.id === pre.fiberTypeId,
          );
          const tjOpt = state.catalog.tjOptions.find(
            (t) => t.id === pre.tjTypeId,
          );
          const pcOpt = state.catalog.patchCordOptions.find(
            (p) => p.id === pre.patchCordTypeId,
          );
          fiberText =
            meters > 0 ? `${fiberOpt?.name || 'Fiber'} · ${meters}m` : 'None';
          tjText =
            pre.tjQty > 0 && pre.tjTypeId !== 'none'
              ? `${tjOpt?.name || 'TJ Box'} (x${pre.tjQty})`
              : 'None';
          patchText =
            pre.patchCordQty > 0 && pre.patchCordTypeId !== 'none'
              ? `${pcOpt?.name || 'Patch Cord'} (x${pre.patchCordQty})`
              : 'None';
        }

        return [
          c.workOrderId,
          c.fullName,
          c.whatsappNumber,
          c.alternateNumber || '',
          c.address,
          c.packageName,
          c.speedMbps,
          c.monthlyBill,
          c.billingMonths,
          c.serviceCharge,
          c.applicationDate,
          c.connectionDate || '',
          c.completedAt || '',
          source,
          fiberText,
          tjText,
          patchText,
          notes,
        ];
      }),
  ];

  // 4. Products_Catalog (Add Product)
  const productRows: (string | number)[][] = [
    ['Category', 'Product ID', 'Product Name', 'Unit Price (BDT)', 'Unit'],
    ...state.catalog.fiberOptions.map((f) => [
      'Fiber Cable',
      f.id,
      f.name,
      f.ratePerMeter,
      'per meter',
    ]),
    ...state.catalog.tjOptions.map((t) => [
      'TJ Box',
      t.id,
      t.name,
      t.unitPrice,
      'per piece',
    ]),
    ...state.catalog.patchCordOptions.map((p) => [
      'Patch Cord',
      p.id,
      p.name,
      p.unitPrice,
      'per piece',
    ]),
  ];

  // 5. Product_Ledger (All 29 ProductDistribution fields)
  const ledgerRows: (string | number)[][] = [
    [
      'ID',
      'Customer ID',
      'Work Order',
      'Customer Name',
      'Phone',
      'Address',
      'Package',
      'Fiber Type ID',
      'Fiber Name',
      'Fiber Rate',
      'Fiber Meters',
      'Start Reading',
      'End Reading',
      'TJ Type ID',
      'TJ Name',
      'TJ Qty',
      'TJ Unit Cost',
      'Patch Cord ID',
      'Patch Cord Name',
      'Patch Qty',
      'Patch Unit Cost',
      'Cable Cost',
      'Accessories Cost',
      'Total Material Cost',
      'Service Charge',
      'Net Profit/Loss',
      'Distributed At',
      'Source',
      'Notes',
    ],
    ...state.distributions.map((d) => [
      d.id,
      d.customerId,
      d.workOrderId,
      d.customerName,
      d.customerPhone,
      d.customerAddress,
      d.packageName,
      d.fiberTypeId,
      d.fiberTypeName,
      d.fiberRatePerMeter,
      d.fiberMeters,
      d.startReading ?? '',
      d.endReading ?? '',
      d.tjTypeId,
      d.tjName,
      d.tjQty,
      d.tjUnitCost,
      d.patchCordTypeId,
      d.patchCordName,
      d.patchCordQty,
      d.patchCordUnitCost,
      d.cableCost,
      d.accessoriesCost,
      d.totalMaterialCost,
      d.serviceChargeCollected,
      d.netProfitLoss,
      d.distributedAt,
      d.source,
      d.notes || '',
    ]),
  ];

  // 6. Cost_Ledger (Cost Ledger & Financial Reports section)
  const costLedgerRows: (string | number)[][] = [
    [
      'Work Order',
      'Customer Name',
      'Distributed Date',
      'Fiber Type',
      'Fiber Calculation',
      'Cable Cost (BDT)',
      'TJ Box',
      'Patch Cord',
      'Accessories Cost (BDT)',
      'Gross Material Cost (BDT)',
      'Service Fee Collected (BDT)',
      'Net Profit / Loss (BDT)',
      'Settlement Status',
      'Recovery Ratio (%)',
    ],
    ...state.distributions.map((d) => {
      const recovery =
        d.totalMaterialCost > 0
          ? Math.round((d.serviceChargeCollected / d.totalMaterialCost) * 1000) /
            10
          : 100;
      return [
        d.workOrderId,
        d.customerName,
        d.distributedAt,
        d.fiberTypeName,
        `${d.fiberMeters}m x ${d.fiberRatePerMeter} = ${d.cableCost}`,
        d.cableCost,
        d.tjQty > 0 ? `${d.tjName} (x${d.tjQty})` : 'None',
        d.patchCordQty > 0 ? `${d.patchCordName} (x${d.patchCordQty})` : 'None',
        d.accessoriesCost,
        d.totalMaterialCost,
        d.serviceChargeCollected,
        d.netProfitLoss,
        d.netProfitLoss >= 0 ? 'Profit' : 'Deficit',
        recovery,
      ];
    }),
  ];

  // 7. Expenses (Includes phone + all fields)
  const expenseRows: (string | number)[][] = [
    [
      'ID',
      'Request ID',
      'Date',
      'Type',
      'Category',
      'Description',
      'Amount',
      'Status',
      'Funding Source',
      'Payment Method',
      'Submitted By',
      'Phone',
      'Reference',
      'Distributed At',
      'Funded By Employee ID',
      'Funded By Name',
      'Linked Loan ID',
      'Funding Splits JSON',
    ],
    ...state.expenses.map((e) => [
      e.id,
      e.requestId || '',
      e.date,
      e.type,
      e.category,
      e.description,
      e.amount,
      e.status,
      e.fundingSource || '',
      e.paymentMethod,
      e.submittedBy || '',
      e.phone || '',
      e.reference || '',
      e.distributedAt || '',
      e.fundedByEmployeeId || '',
      e.fundedByName || '',
      e.linkedLoanId || '',
      e.fundingSplits && e.fundingSplits.length > 1
        ? JSON.stringify(e.fundingSplits)
        : '',
    ]),
  ];

  // 8. Business_Loans & 9. Loan_Repayments
  const loanSummary = calculateLoanSummary(state.loans);
  const loanRows: (string | number)[][] = [
    [
      'ID',
      'Loan Type',
      'Employee ID',
      'Lender / Employee Name',
      'Purpose',
      'Principal Amount (BDT)',
      'Monthly Extra Amount (BDT)',
      'Start Date',
      'Total Repaid Principal (BDT)',
      'Remaining Principal (BDT)',
      'Total Extra Paid (BDT)',
      'Notes',
      'Repayments JSON',
      'Pocket Advances JSON',
    ],
    ...state.loans.map((l) => {
      const repaidPrincipal = l.repayments.reduce(
        (s, r) => s + r.principalPaid,
        0,
      );
      const extraPaid = l.repayments.reduce((s, r) => s + r.extraPaid, 0);
      const remaining = Math.max(0, l.principalAmount - repaidPrincipal);
      return [
        l.id,
        l.loanType || 'Business Loan',
        l.employeeId || '',
        l.lenderName,
        l.purpose,
        l.principalAmount,
        l.monthlyExtraAmount,
        l.startDate,
        repaidPrincipal,
        remaining,
        extraPaid,
        l.notes || '',
        JSON.stringify(l.repayments),
        l.pocketAdvances ? JSON.stringify(l.pocketAdvances) : '',
      ];
    }),
  ];

  const loanRepaymentRows: (string | number)[][] = [
    [
      'Loan ID',
      'Loan Type',
      'Lender / Employee Name',
      'Entry Kind',
      'Entry ID',
      'Date',
      'Principal / Advance Amount (BDT)',
      'Extra Paid (BDT)',
      'Payment Method',
      'Category / Note',
    ],
    ...state.loans.flatMap((l) => {
      const repRows = l.repayments.map((r) => [
        l.id,
        l.loanType || 'Business Loan',
        l.lenderName,
        'Repayment',
        r.id,
        r.date,
        r.principalPaid,
        r.extraPaid,
        r.paymentMethod,
        r.note || '',
      ]);
      const advRows = (l.pocketAdvances || []).map((a) => [
        l.id,
        l.loanType || 'Employee Pocket Due',
        l.lenderName,
        'Pocket Advance',
        a.id,
        a.date,
        a.amount,
        0,
        'Employee Pocket',
        `${a.category}: ${a.description}`,
      ]);
      return [...repRows, ...advRows];
    }),
  ];

  // 10. Fund_Deposits & 11. Service_Charge_Transfers
  const fundDepositRows: (string | number)[][] = [
    [
      'ID',
      'Date',
      'Fund Type',
      'Amount',
      'Added By',
      'Payment Method',
      'Reference',
      'Description',
      'Linked Loan ID',
      'Source Loan Name',
    ],
    ...(state.fundDeposits || []).map((d) => [
      d.id,
      d.date,
      d.fundType,
      d.amount,
      d.addedBy,
      d.paymentMethod,
      d.reference || '',
      d.description,
      d.linkedLoanId || '',
      d.sourceLoanName || '',
    ]),
  ];

  const transferRows: (string | number)[][] = [
    ['ID', 'Date', 'Amount', 'Destination', 'Category', 'Description', 'Note'],
    ...state.transfers.map((t) => [
      t.id,
      t.date,
      t.amount,
      t.destination,
      t.category,
      t.description,
      t.note || '',
    ]),
  ];

  // 12. Expense_Audit_Statement & 13. Fund_Balances_Summary
  const auditFlow = calculateExpenseAuditFlow(
    state.customers,
    state.distributions,
    state.expenses,
    state.transfers,
    'All',
    TODAY_ISO,
    undefined,
    undefined,
    state.fundDeposits,
  );

  const auditStatementRows: (string | number)[][] = [
    [
      'Date',
      'Type',
      'Direction',
      'Person',
      'Funding Source',
      'Particulars',
      'Details',
      'Added (+) (BDT)',
      'Deducted (-) (BDT)',
      'Running Balance (BDT)',
    ],
    ...auditFlow.ledger.map((item) => [
      item.date,
      item.sourceType,
      item.direction,
      item.personName || 'Office Staff',
      item.fundFromLabel ||
        formatFundingSourceLabel(item.fundingSource, item.fundedByName),
      item.title,
      item.subtitle,
      item.direction === 'inflow' ? item.amount : '',
      item.direction === 'outflow' ? item.amount : '',
      item.runningBalance,
    ]),
  ];

  const liveBalances = calculateLiveFundBalances(
    state.customers,
    state.distributions,
    state.expenses,
    state.transfers,
    state.fundDeposits,
  );

  const businessLoanOnly = state.loans.filter(
    (l) => l.loanType !== 'Employee Pocket Due',
  );
  const employeePocketLoans = state.loans.filter(
    (l) => l.loanType === 'Employee Pocket Due',
  );
  const businessPrincipal = businessLoanOnly.reduce(
    (s, l) => s + l.principalAmount,
    0,
  );
  const businessRepaid = businessLoanOnly.reduce(
    (s, l) => s + l.repayments.reduce((rs, r) => rs + r.principalPaid, 0),
    0,
  );
  const businessRemaining = Math.max(
    0,
    Math.round((businessPrincipal - businessRepaid) * 100) / 100,
  );

  const fundSummaryRows: (string | number)[][] = [
    [
      'Fund / Account',
      'Total Inflow / Principal (BDT)',
      'Total Outflow / Repaid (BDT)',
      'Current Balance / Remaining (BDT)',
      'Count',
      'As Of',
    ],
    [
      'Service Charge Pool',
      liveBalances.serviceCharge.totalAdded,
      liveBalances.serviceCharge.totalDeducted,
      liveBalances.serviceCharge.balance,
      auditFlow.serviceChargeStatement.length,
      nowIso,
    ],
    [
      'Office Fund',
      liveBalances.officeFund.totalAdded,
      liveBalances.officeFund.totalDeducted,
      liveBalances.officeFund.balance,
      auditFlow.officeFundStatement.length,
      nowIso,
    ],
    [
      'Loan Fund',
      liveBalances.loanFund.totalAdded,
      liveBalances.loanFund.totalDeducted,
      liveBalances.loanFund.balance,
      auditFlow.loanFundStatement.length,
      nowIso,
    ],
    [
      'Business Loans Payable',
      businessPrincipal,
      businessRepaid,
      businessRemaining,
      businessLoanOnly.length,
      nowIso,
    ],
    [
      'Employee Pocket Due',
      loanSummary.totalEmployeePocketDue,
      loanSummary.employeePocketPaid,
      loanSummary.employeePocketRemaining,
      employeePocketLoans.length,
      nowIso,
    ],
    [
      'Total Available Liquidity',
      liveBalances.serviceCharge.totalAdded +
        liveBalances.officeFund.totalAdded +
        liveBalances.loanFund.totalAdded,
      liveBalances.serviceCharge.totalDeducted +
        liveBalances.officeFund.totalDeducted +
        liveBalances.loanFund.totalDeducted,
      liveBalances.totalAvailableLiquidity,
      state.fundDeposits.length,
      nowIso,
    ],
  ];

  // 14. Employees (Includes password + optional per-employee custom permissions!)
  const employeeRows: (string | number)[][] = [
    [
      'ID',
      'Employee Code',
      'Full Name',
      'Email',
      'Password',
      'Phone',
      'Designation',
      'Role ID',
      'Role Name',
      'Status',
      'Created At',
      'Permission Mode',
      'Custom Permissions JSON',
    ],
    ...state.employees.map((emp) => {
      const isCustom =
        emp.permissionMode === 'custom' && Boolean(emp.customPermissions);
      return [
        emp.id,
        emp.employeeCode,
        emp.fullName,
        emp.email,
        emp.password,
        emp.phone || '',
        emp.designation,
        emp.roleId,
        emp.role,
        emp.status,
        emp.createdAt,
        isCustom ? 'custom' : 'role',
        isCustom
          ? JSON.stringify(normalizeRolePermissions(emp.customPermissions))
          : '',
      ];
    }),
  ];

  // 15. Roles
  const roleRows: (string | number)[][] = [
    [
      'ID',
      'Role Name',
      'Description',
      'Is System',
      'Created At',
      'Enabled Modules Summary',
      'Permissions JSON',
    ],
    ...state.roles.map((r) => {
      const enabledSummary = SYSTEM_MODULES.filter(
        (m) => r.permissions[m.key]?.view,
      )
        .map((m) => m.label)
        .join(', ');
      return [
        r.id,
        r.name,
        r.description,
        r.isSystem ? 'true' : 'false',
        r.createdAt,
        enabledSummary,
        JSON.stringify(r.permissions),
      ];
    }),
  ];

  // 16. System_Meta
  const syncableDiscord = state.discordConfig
    ? {
        newConnection: {
          url: state.discordConfig.newConnection.url,
          enabled: state.discordConfig.newConnection.enabled,
        },
        connectionCompleted: {
          url: state.discordConfig.connectionCompleted.url,
          enabled: state.discordConfig.connectionCompleted.enabled,
        },
        expenseRequest: {
          url: state.discordConfig.expenseRequest.url,
          enabled: state.discordConfig.expenseRequest.enabled,
        },
        expenseApproved: {
          url: state.discordConfig.expenseApproved.url,
          enabled: state.discordConfig.expenseApproved.enabled,
        },
      }
    : null;

  const normalizedTombstones = normalizeDeletedTombstones(state.deletedTombstones);

  const metaRows: (string | number)[][] = [
    ['Key', 'Value'],
    ['activeEmployeeId', state.activeEmployeeId],
    ['schemaVersion', 'apps-script-v1'],
    ['lastSyncedAt', nowIso],
    ['internetPackagesJson', JSON.stringify(INTERNET_PACKAGES)],
    ['expenseCategoriesJson', JSON.stringify(state.expenseCategories)],
    ...(syncableDiscord
      ? [['discordWebhooksJson', JSON.stringify(syncableDiscord)]]
      : []),
    ...(hasAnyDeletedTombstones(normalizedTombstones)
      ? [['deletedTombstonesJson', JSON.stringify(normalizedTombstones)]]
      : []),
  ];

  // 16b. Expense_Categories (dedicated readable & syncable tab)
  const expenseCategoryRows: (string | number)[][] = [
    ['Type', 'Category Name', 'Sort Order'],
    ...(state.expenseCategories?.daily || []).map((label, idx) => [
      'Daily',
      label,
      idx + 1,
    ]),
    ...(state.expenseCategories?.product || []).map((label, idx) => [
      'Product',
      label,
      idx + 1,
    ]),
  ];

  return {
    Customers: customerRows,
    Products_Catalog: productRows,
    Product_Ledger: ledgerRows,
    Expenses: expenseRows,
    Expense_Categories: expenseCategoryRows,
    Business_Loans: loanRows,
    Loan_Repayments: loanRepaymentRows,
    Fund_Deposits: fundDepositRows,
    Service_Charge_Transfers: transferRows,
    Employees: employeeRows,
    Roles: roleRows,
    System_Meta: metaRows,
    Connection_Schedule: scheduleRows,
    Completed_Connections: completedRows,
    Cost_Ledger: costLedgerRows,
    Expense_Audit_Statement: auditStatementRows,
    Fund_Balances_Summary: fundSummaryRows,
  };
}

export function validateAppsScriptUrl(rawUrl: string): string {
  const trimmed = rawUrl
    .replace(/[\u200B-\u200D\uFEFF\r\n\t]+/g, '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
  if (!trimmed) {
    throw new Error('Please enter your Google Apps Script Web App URL.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid URL format. Paste the full https://script.google.com/macros/s/.../exec URL.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Apps Script Web App URL must start with https://');
  }
  if (parsed.pathname.endsWith('/dev')) {
    throw new Error(
      'You pasted a /dev test URL. Click Deploy -> New deployment (or Manage deployments) and copy the /exec Web App URL instead.',
    );
  }
  return parsed.toString();
}

const ACCESS_HELP_MESSAGE =
  'Apps Script blocked the request (redirected to Google Sign-In). In Google Apps Script, click Deploy -> Manage deployments -> Edit (pencil icon), set "Execute as: Me" and "Who has access: Anyone", choose "New version", and click Deploy.';

async function fetchAppsScriptJson<T extends AppsScriptResponseBase>(
  url: string,
  init?: RequestInit,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      redirect: 'follow',
    });
  } catch {
    throw new Error(ACCESS_HELP_MESSAGE);
  }

  if (res.url && res.url.includes('accounts.google.com')) {
    throw new Error(ACCESS_HELP_MESSAGE);
  }

  const text = await res.text();
  if (!res.ok) {
    throw new Error(
      `Apps Script returned HTTP ${res.status}. Ensure deployment "Who has access" is set to "Anyone".`,
    );
  }

  const trimmed = text.trim();
  if (trimmed.startsWith('<')) {
    throw new Error(ACCESS_HELP_MESSAGE);
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error(
      'Apps Script did not return valid JSON. Make sure you pasted our Code.gs script and deployed a New version.',
    );
  }
}

export async function pingAppsScriptDatabase(
  webAppUrl: string,
  secretKey?: string | null,
): Promise<AppsScriptPingResult> {
  const url = new URL(validateAppsScriptUrl(webAppUrl));
  url.searchParams.set('action', 'ping');
  if (secretKey?.trim()) {
    url.searchParams.set('secret', secretKey.trim());
  }

  const data = await fetchAppsScriptJson<AppsScriptPingResult>(url.toString(), {
    method: 'GET',
  });
  if (!data.ok) {
    throw new Error(data.error || 'Apps Script connection check failed.');
  }
  return data;
}

export function buildSectionTabFingerprints(
  state: PersistedIspState,
): Record<SheetTabName, string> {
  const stableTabs = buildAllSectionSheetData(state, '__stable__');
  const fingerprints = {} as Record<SheetTabName, string>;
  for (const tabName of ALL_SECTION_TABS) {
    fingerprints[tabName] = JSON.stringify(stableTabs[tabName]);
  }
  return fingerprints;
}

export function diffChangedSheetTabs(
  prevFingerprints: Partial<Record<SheetTabName, string>>,
  nextState: PersistedIspState,
): {
  changedTabs: SheetTabName[];
  nextFingerprints: Record<SheetTabName, string>;
} {
  const nextFingerprints = buildSectionTabFingerprints(nextState);
  const hasFullBaseline = ALL_SECTION_TABS.every(
    (tab) => typeof prevFingerprints[tab] === 'string',
  );
  if (!hasFullBaseline) {
    return {
      changedTabs: [...ALL_SECTION_TABS],
      nextFingerprints,
    };
  }
  const changedTabs = ALL_SECTION_TABS.filter(
    (tab) => prevFingerprints[tab] !== nextFingerprints[tab],
  );
  return {
    changedTabs,
    nextFingerprints,
  };
}

export async function pushDatabaseToAppsScript(
  config: AppsScriptDbConfig,
  state: PersistedIspState,
  options?: { onlyTabs?: SheetTabName[] },
): Promise<AppsScriptPushResult> {
  if (!config.webAppUrl) {
    throw new Error('Connect a Google Apps Script Web App URL first.');
  }
  const url = validateAppsScriptUrl(config.webAppUrl);
  const allTabs = buildAllSectionSheetData(state);
  const targetTabs: SheetTabName[] =
    options?.onlyTabs && options.onlyTabs.length > 0
      ? options.onlyTabs
      : [...ALL_SECTION_TABS];

  const payloadTabs = {} as Record<SheetTabName, (string | number)[][]>;
  for (const tabName of targetTabs) {
    payloadTabs[tabName] = allTabs[tabName];
  }

  const data = await fetchAppsScriptJson<AppsScriptPushResult>(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'push',
      secret: config.secretKey?.trim() || '',
      tabOrder: targetTabs,
      tabs: payloadTabs,
    }),
  });

  if (!data.ok) {
    throw new Error(data.error || 'Failed to sync sections to Google Sheet.');
  }
  return data;
}

function normalizeCustomerStatus(raw: unknown): Customer['status'] {
  const clean = String(raw ?? '').trim().toLowerCase();
  if (clean === 'processing') return 'Processing';
  if (clean === 'completed' || clean === 'complete') return 'Completed';
  if (clean === 'cancelled' || clean === 'canceled') return 'Cancelled';
  return 'Pending';
}

export async function pullDatabaseFromAppsScript(
  config: AppsScriptDbConfig,
  onlyTabs?: SheetTabName[],
): Promise<{
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  snapshot: Partial<PersistedIspState>;
  counts: {
    customers: number;
    products: number;
    distributions: number;
    expenses: number;
    expenseCategories: number;
    loans: number;
    fundDeposits: number;
    transfers: number;
    employees: number;
    roles: number;
  };
}> {
  if (!config.webAppUrl) {
    throw new Error('Connect a Google Apps Script Web App URL first.');
  }
  const baseUrl = validateAppsScriptUrl(config.webAppUrl);
  const secret = config.secretKey?.trim() || '';
  const requestedTabs =
    onlyTabs && onlyTabs.length > 0 ? [...onlyTabs] : [...CANONICAL_DB_TABS];

  // Use POST action="pull" with explicit CANONICAL_DB_TABS so even older deployed
  // Code.gs versions (whose hardcoded CANONICAL_TABS lacked Fund_Deposits) still
  // read and return Fund_Deposits, Business_Loans, and every canonical tab.
  let data: AppsScriptPullRawResult;
  try {
    data = await fetchAppsScriptJson<AppsScriptPullRawResult>(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'pull',
        secret,
        tabs: requestedTabs,
      }),
    });
  } catch {
    const url = new URL(baseUrl);
    url.searchParams.set('action', 'pull');
    url.searchParams.set('tabs', requestedTabs.join(','));
    if (secret) {
      url.searchParams.set('secret', secret);
    }
    data = await fetchAppsScriptJson<AppsScriptPullRawResult>(url.toString(), {
      method: 'GET',
    });
  }

  if (!data.ok || !data.tabs) {
    throw new Error(data.error || 'Failed to load data from Google Sheet.');
  }

  const byTab = data.tabs;
  const hasTab = (tabName: string): boolean =>
    Object.prototype.hasOwnProperty.call(byTab, tabName);

  // Customers (header-aware with fallback to 28-col extended & 18-col legacy layouts)
  const rawCustomerRows = byTab.Customers || [];
  const customerHeader = (rawCustomerRows[0] || []).map((h) =>
    String(h ?? '').trim().toLowerCase(),
  );
  const findCustomerCol = (candidates: string[]): number => {
    for (const candidate of candidates) {
      const idx = customerHeader.indexOf(candidate);
      if (idx !== -1) return idx;
    }
    return -1;
  };
  const statusHeaderIdx = findCustomerCol(['status']);
  const connDateHeaderIdx = findCustomerCol(['connection date']);
  const appDateHeaderIdx = findCustomerCol(['application date']);
  const serviceChargeHeaderIdx = findCustomerCol(['service charge (bdt)', 'service charge']);
  const referenceHeaderIdx = findCustomerCol(['reference']);
  const completedAtHeaderIdx = findCustomerCol(['completed at']);
  const preJsonHeaderIdx = findCustomerCol(['preassigned materials json', 'pre-assigned materials json']);
  const preFiberHeaderIdx = findCustomerCol(['pre-fiber type id']);
  const customerHeaderIsExtended =
    statusHeaderIdx >= 17 || preFiberHeaderIdx >= 19 || customerHeader.length >= 20;

  const customers: Customer[] = rawCustomerRows
    .slice(1)
    .filter((r) => r[0] && r[2])
    .map((r) => {
      const isExtended = customerHeaderIsExtended || r.length >= 20;
      const preJsonIdx = preJsonHeaderIdx !== -1 ? preJsonHeaderIdx : isExtended ? 27 : 17;
      const fiberTypeIdx = preFiberHeaderIdx !== -1 ? preFiberHeaderIdx : 19;
      const connDateIdx = connDateHeaderIdx !== -1 ? connDateHeaderIdx : isExtended ? 14 : 11;
      const appDateIdx = appDateHeaderIdx !== -1 ? appDateHeaderIdx : isExtended ? 15 : 12;
      const serviceChargeIdx =
        serviceChargeHeaderIdx !== -1 ? serviceChargeHeaderIdx : isExtended ? 12 : 13;
      const referenceIdx = referenceHeaderIdx !== -1 ? referenceHeaderIdx : isExtended ? 16 : 14;
      const statusIdx = statusHeaderIdx !== -1 ? statusHeaderIdx : isExtended ? 17 : 15;
      const completedAtIdx = completedAtHeaderIdx !== -1 ? completedAtHeaderIdx : isExtended ? 18 : 16;

      const preJson = r[preJsonIdx];
      let preAssigned = safeJsonParse<Customer['preAssignedMaterials']>(
        preJson,
        null,
      );
      if (!preAssigned && isExtended && r[fiberTypeIdx]) {
        preAssigned = {
          fiberTypeId: r[fiberTypeIdx],
          fiberMeters: Number(r[fiberTypeIdx + 1]) || 0,
          startReading: r[fiberTypeIdx + 2] ? Number(r[fiberTypeIdx + 2]) : null,
          endReading: r[fiberTypeIdx + 3] ? Number(r[fiberTypeIdx + 3]) : null,
          tjTypeId: r[fiberTypeIdx + 4] || 'none',
          tjQty: Number(r[fiberTypeIdx + 5]) || 0,
          patchCordTypeId: r[fiberTypeIdx + 6] || 'none',
          patchCordQty: Number(r[fiberTypeIdx + 7]) || 0,
        };
      }
      return {
        id: r[0],
        workOrderId: r[1] || 'WO-000',
        fullName: r[2],
        whatsappNumber: r[3] || '',
        alternateNumber: r[4] || undefined,
        address: r[5] || '',
        packageId: r[6] || 'super-50',
        packageName: r[7] || 'Super 50 Mbps',
        speedMbps: Number(r[8]) || 50,
        monthlyBill: Number(r[9]) || 0,
        billingMonths: ([1, 2, 3].includes(Number(r[10]))
          ? Number(r[10])
          : 1) as 1 | 2 | 3,
        connectionDate: r[connDateIdx] || '',
        applicationDate: r[appDateIdx] || TODAY_ISO,
        serviceCharge: Number(r[serviceChargeIdx]) || 0,
        reference: r[referenceIdx] || undefined,
        status: normalizeCustomerStatus(r[statusIdx]),
        completedAt: r[completedAtIdx] || null,
        preAssignedMaterials: preAssigned,
      };
    });

  // Products_Catalog
  const rawProducts = (byTab.Products_Catalog || [])
    .slice(1)
    .filter((r) => r[1] && r[2]);
  let catalog: MaterialCatalog | undefined;
  if (rawProducts.length > 0) {
    const fiberOptions = rawProducts
      .filter((r) => r[0] === 'Fiber Cable')
      .map((r) => ({ id: r[1], name: r[2], ratePerMeter: Number(r[3]) || 0 }));
    const tjOptions = rawProducts
      .filter((r) => r[0] === 'TJ Box')
      .map((r) => ({ id: r[1], name: r[2], unitPrice: Number(r[3]) || 0 }));
    const patchCordOptions = rawProducts
      .filter((r) => r[0] === 'Patch Cord')
      .map((r) => ({ id: r[1], name: r[2], unitPrice: Number(r[3]) || 0 }));
    if (tjOptions.length > 0 || patchCordOptions.length > 0 || fiberOptions.length > 0) {
      catalog = {
        fiberOptions,
        tjOptions:
          tjOptions.length > 0
            ? tjOptions
            : [{ id: 'none', name: 'None', unitPrice: 0 }],
        patchCordOptions:
          patchCordOptions.length > 0
            ? patchCordOptions
            : [{ id: 'none', name: 'None', unitPrice: 0 }],
      };
    }
  }

  // Product_Ledger
  const distributions: ProductDistribution[] = (byTab.Product_Ledger || [])
    .slice(1)
    .filter((r) => r[0] && r[1])
    .map((r) => ({
      id: r[0],
      customerId: r[1],
      workOrderId: r[2] || '',
      customerName: r[3] || '',
      customerPhone: r[4] || '',
      customerAddress: r[5] || '',
      packageName: r[6] || '',
      fiberTypeId: r[7] || 'fiber-2c',
      fiberTypeName: r[8] || '',
      fiberRatePerMeter: Number(r[9]) || 0,
      fiberMeters: Number(r[10]) || 0,
      startReading: r[11] ? Number(r[11]) : null,
      endReading: r[12] ? Number(r[12]) : null,
      tjTypeId: r[13] || 'none',
      tjName: r[14] || 'None',
      tjQty: Number(r[15]) || 0,
      tjUnitCost: Number(r[16]) || 0,
      patchCordTypeId: r[17] || 'none',
      patchCordName: r[18] || 'None',
      patchCordQty: Number(r[19]) || 0,
      patchCordUnitCost: Number(r[20]) || 0,
      cableCost: Number(r[21]) || 0,
      accessoriesCost: Number(r[22]) || 0,
      totalMaterialCost: Number(r[23]) || 0,
      serviceChargeCollected: Number(r[24]) || 0,
      netProfitLoss: Number(r[25]) || 0,
      distributedAt: r[26] || TODAY_ISO,
      source: r[27] === 'auto' ? 'auto' : 'manual',
      notes: r[28] || undefined,
    }));

  // Expenses (supports 18-col with Funding Splits JSON, 17-col with Phone, and legacy 16-col)
  const expenses: ExpenseEntry[] = (byTab.Expenses || [])
    .slice(1)
    .filter((r) => r[0] && r[5])
    .map((r) => {
      const hasPhoneCol = r.length >= 17;
      let parsedSplits: ExpenseEntry['fundingSplits'];
      if (r.length >= 18 && r[17]) {
        try {
          const maybe = JSON.parse(r[17]);
          if (Array.isArray(maybe) && maybe.length > 1) {
            parsedSplits = maybe;
          }
        } catch {
          parsedSplits = undefined;
        }
      }
      return {
        id: r[0],
        requestId: r[1] || undefined,
        date: r[2] || TODAY_ISO,
        type: r[3] === 'Product' ? 'Product' : 'Daily',
        category: r[4] || 'Misc Field Expense',
        description: r[5],
        amount: Number(r[6]) || 0,
        status: (r[7] as ExpenseEntry['status']) || 'Distributed',
        fundingSource: (r[8] || null) as ExpenseEntry['fundingSource'],
        fundingSplits: parsedSplits,
        paymentMethod: (r[9] as ExpenseEntry['paymentMethod']) || 'Cash',
        submittedBy: r[10] || undefined,
        phone: hasPhoneCol ? r[11] || undefined : undefined,
        reference: (hasPhoneCol ? r[12] : r[11]) || undefined,
        distributedAt: (hasPhoneCol ? r[13] : r[12]) || null,
        fundedByEmployeeId: (hasPhoneCol ? r[14] : r[13]) || undefined,
        fundedByName: (hasPhoneCol ? r[15] : r[14]) || undefined,
        linkedLoanId: (hasPhoneCol ? r[16] : r[15]) || undefined,
      };
    });

  // Business_Loans (supports new 14-col layout and legacy 11-col layout)
  const rawLoanTab = byTab.Business_Loans || [];
  const loanHeader = rawLoanTab[0] || [];
  const loanHeaderIsExtended =
    String(loanHeader[1] || '').trim().toLowerCase() === 'loan type';
  const loans: BusinessLoan[] = rawLoanTab
    .slice(1)
    .filter((r) => String(r[0] || '').trim() && (String(r[1] || '').trim() || String(r[3] || '').trim()))
    .map((r) => {
      const isExtended = loanHeaderIsExtended || r.length >= 13;
      if (isExtended) {
        return {
          id: String(r[0]).trim(),
          loanType:
            String(r[1] || '').trim() === 'Employee Pocket Due'
              ? 'Employee Pocket Due'
              : 'Business Loan',
          employeeId: String(r[2] || '').trim() || undefined,
          lenderName: String(r[3] || '').trim() || 'Lender',
          purpose: String(r[4] || '').trim(),
          principalAmount: Number(r[5]) || 0,
          monthlyExtraAmount: Number(r[6]) || 0,
          startDate: String(r[7] || '').trim() || TODAY_ISO,
          notes: String(r[11] || '').trim() || undefined,
          repayments: safeJsonParse(r[12], []),
          pocketAdvances: r[13] ? safeJsonParse(r[13], undefined) : undefined,
        };
      }
      return {
        id: String(r[0]).trim(),
        lenderName: String(r[1] || '').trim() || 'Lender',
        purpose: String(r[2] || '').trim(),
        principalAmount: Number(r[3]) || 0,
        monthlyExtraAmount: Number(r[4]) || 0,
        startDate: String(r[5] || '').trim() || TODAY_ISO,
        notes: String(r[6] || '').trim() || undefined,
        repayments: safeJsonParse(r[7], []),
        loanType:
          String(r[8] || '').trim() === 'Employee Pocket Due'
            ? 'Employee Pocket Due'
            : 'Business Loan',
        employeeId: String(r[9] || '').trim() || undefined,
        pocketAdvances: r[10] ? safeJsonParse(r[10], undefined) : undefined,
      };
    });

  // Fund_Deposits
  const fundDeposits: FundDeposit[] = (byTab.Fund_Deposits || [])
    .slice(1)
    .filter((r) => String(r[0] || '').trim() && String(r[2] || '').trim())
    .map((r) => {
      const normalizedType = String(r[2] || '').trim();
      return {
        id: String(r[0]).trim(),
        date: String(r[1] || '').trim() || TODAY_ISO,
        fundType: (
          ['Service Charge Pool', 'Office Fund', 'Loan Fund'].includes(normalizedType)
            ? normalizedType
            : 'Office Fund'
        ) as FundAccountType,
        amount: Number(r[3]) || 0,
        addedBy: String(r[4] || '').trim() || 'Office Treasury',
        paymentMethod: (String(r[5] || '').trim() as FundDeposit['paymentMethod']) || 'Cash',
        reference: String(r[6] || '').trim() || undefined,
        description: String(r[7] || '').trim() || 'Fund Deposit',
        linkedLoanId: String(r[8] || '').trim() || undefined,
        sourceLoanName: String(r[9] || '').trim() || undefined,
      };
    });

  // Service_Charge_Transfers
  const transfers: ServiceChargeTransfer[] = (
    byTab.Service_Charge_Transfers || []
  )
    .slice(1)
    .filter((r) => r[0] && r[5])
    .map((r) => ({
      id: r[0],
      date: r[1] || TODAY_ISO,
      amount: Number(r[2]) || 0,
      destination:
        r[3] === 'Product Stock' ? 'Product Stock' : 'Daily Expense',
      category: r[4] || 'Misc Field Expense',
      description: r[5],
      note: r[6] || undefined,
    }));

  // Roles (supports new 7-col layout and legacy 6-col layout)
  const roles: PortalRole[] = (byTab.Roles || [])
    .slice(1)
    .filter((r) => r[0] && r[1])
    .map((r) => {
      const jsonCol = r.length >= 7 ? r[6] : r[5];
      return {
        id: r[0],
        name: r[1],
        description: r[2] || '',
        isSystem: r[3] === 'true',
        createdAt: r[4] || TODAY_ISO,
        permissions: normalizeRolePermissions(safeJsonParse(jsonCol, undefined)),
      };
    });

  const effectiveRoles = roles.length > 0 ? roles : SEED_ROLES;

  // Employees (supports 13-col with custom permissions, 11-col with Password, and legacy 10-col layout)
  const employees: PortalEmployee[] = (byTab.Employees || [])
    .slice(1)
    .filter((r) => r[0] && r[2])
    .map((r) => {
      const hasPasswordCol = r.length >= 11;
      const hasCustomPermsCols = r.length >= 13;
      const roleIdVal = hasPasswordCol ? r[7] : r[6];
      const roleNameVal = hasPasswordCol ? r[8] : r[7];
      const matchedRole =
        effectiveRoles.find(
          (ro) =>
            ro.id === roleIdVal ||
            ro.name === roleNameVal ||
            ro.name === roleIdVal,
        ) || effectiveRoles[effectiveRoles.length - 1];
      const roleName =
        matchedRole?.name || roleNameVal || roleIdVal || 'Field Technician';
      const rawPermMode = hasCustomPermsCols
        ? String(r[11] || '').trim().toLowerCase()
        : '';
      const rawCustomJson = hasCustomPermsCols ? r[12] : '';
      const parsedCustom = rawCustomJson
        ? safeJsonParse<Partial<RoleModulePermissions> | undefined>(
            rawCustomJson,
            undefined,
          )
        : undefined;
      const isCustom = rawPermMode === 'custom' && Boolean(parsedCustom);
      return {
        id: r[0],
        employeeCode: r[1] || 'EMP-001',
        fullName: r[2],
        email: r[3] || '',
        password:
          (hasPasswordCol ? r[4] : '') ||
          (roleName === 'Super Admin' ? 'admin123' : '123456'),
        phone: (hasPasswordCol ? r[5] : r[4]) || undefined,
        designation: (hasPasswordCol ? r[6] : r[5]) || roleName,
        roleId: matchedRole?.id || 'role-field-tech',
        role: roleName,
        permissionMode: isCustom ? 'custom' : 'role',
        customPermissions: isCustom
          ? normalizeRolePermissions(parsedCustom)
          : undefined,
        status:
          (hasPasswordCol ? r[9] : r[8]) === 'Inactive'
            ? 'Inactive'
            : 'Active',
        createdAt: (hasPasswordCol ? r[10] : r[9]) || TODAY_ISO,
      };
    });

  // Expense_Categories (dedicated tab preferred; falls back to System_Meta expenseCategoriesJson)
  const rawCategoryRows = (byTab.Expense_Categories || [])
    .slice(1)
    .filter((r) => String(r[0] || '').trim() && String(r[1] || '').trim());
  const tabDailyCats: string[] = [];
  const tabProductCats: string[] = [];
  for (const r of rawCategoryRows) {
    const kind = String(r[0] || '').trim().toLowerCase();
    const label = String(r[1] || '').trim();
    if (!label) continue;
    if (kind === 'product') {
      if (!tabProductCats.some((c) => c.toLowerCase() === label.toLowerCase())) {
        tabProductCats.push(label);
      }
    } else if (kind === 'daily') {
      if (!tabDailyCats.some((c) => c.toLowerCase() === label.toLowerCase())) {
        tabDailyCats.push(label);
      }
    }
  }

  // System_Meta
  const metaRows = (byTab.System_Meta || []).slice(1);
  const metaMap = new Map<string, string>(
    metaRows.filter((r) => r[0]).map((r) => [r[0], r[1] || '']),
  );
  const activeEmployeeId = metaMap.get('activeEmployeeId') || undefined;
  const rawExpenseCategories = safeJsonParse<Partial<ExpenseCategoryCatalog> | undefined>(
    metaMap.get('expenseCategoriesJson') || '',
    undefined,
  );
  const metaExpenseCategories =
    rawExpenseCategories &&
    Array.isArray(rawExpenseCategories.daily) &&
    Array.isArray(rawExpenseCategories.product)
      ? {
          daily: rawExpenseCategories.daily.map((c) => String(c).trim()).filter(Boolean),
          product: rawExpenseCategories.product.map((c) => String(c).trim()).filter(Boolean),
        }
      : undefined;

  const expenseCategories =
    tabDailyCats.length > 0 || tabProductCats.length > 0
      ? {
          daily:
            tabDailyCats.length > 0
              ? tabDailyCats
              : metaExpenseCategories?.daily || [],
          product:
            tabProductCats.length > 0
              ? tabProductCats
              : metaExpenseCategories?.product || [],
        }
      : metaExpenseCategories;

  const rawDiscordWebhooks = safeJsonParse<Partial<DiscordWebhookConfig> | undefined>(
    metaMap.get('discordWebhooksJson') || '',
    undefined,
  );
  const discordConfig = rawDiscordWebhooks
    ? normalizeDiscordWebhookConfig(rawDiscordWebhooks)
    : undefined;

  const rawTombstonesJson = metaMap.get('deletedTombstonesJson') || '';
  const parsedTombstones = rawTombstonesJson
    ? normalizeDeletedTombstones(
        safeJsonParse<Partial<DeletedTombstones> | undefined>(
          rawTombstonesJson,
          undefined,
        ),
      )
    : undefined;

  const deletedCustomerSet = new Set(parsedTombstones?.customers || []);
  const deletedEmployeeSet = new Set(parsedTombstones?.employees || []);
  const deletedExpenseSet = new Set(parsedTombstones?.expenses || []);
  const deletedDistSet = new Set(parsedTombstones?.distributions || []);
  const deletedLoanSet = new Set(parsedTombstones?.loans || []);
  const deletedDepositSet = new Set(parsedTombstones?.fundDeposits || []);
  const deletedTransferSet = new Set(parsedTombstones?.transfers || []);

  const cleanCustomers = dedupeById(customers).filter(
    (c) => !deletedCustomerSet.has(c.id),
  );
  const cleanDistributions = dedupeById(distributions).filter(
    (d) => !deletedDistSet.has(d.id) && !deletedCustomerSet.has(d.customerId),
  );
  const cleanExpenses = dedupeById(expenses).filter(
    (e) => !deletedExpenseSet.has(e.id),
  );
  const cleanLoans = dedupeById(loans).filter(
    (l) => !deletedLoanSet.has(l.id),
  );
  const cleanTransfers = dedupeById(transfers).filter(
    (t) => !deletedTransferSet.has(t.id),
  );
  const cleanFundDeposits = dedupeById(fundDeposits).filter(
    (d) => !deletedDepositSet.has(d.id),
  );
  const cleanRoles = dedupeById(roles);
  const cleanEmployees = dedupeById(employees).filter(
    (e) => !deletedEmployeeSet.has(e.id),
  );

  return {
    spreadsheetTitle: data.spreadsheetTitle || 'SpeedNet Rupsha — Sheet Database',
    spreadsheetUrl: data.spreadsheetUrl || '',
    snapshot: {
      customers: hasTab('Customers') ? cleanCustomers : undefined,
      catalog: hasTab('Products_Catalog') ? catalog : undefined,
      expenseCategories,
      distributions: hasTab('Product_Ledger') ? cleanDistributions : undefined,
      expenses: hasTab('Expenses') ? cleanExpenses : undefined,
      loans: hasTab('Business_Loans') ? cleanLoans : undefined,
      transfers: hasTab('Service_Charge_Transfers') ? cleanTransfers : undefined,
      fundDeposits: hasTab('Fund_Deposits') ? cleanFundDeposits : undefined,
      employees:
        hasTab('Employees') && cleanEmployees.length > 0
          ? cleanEmployees
          : undefined,
      roles: hasTab('Roles') && cleanRoles.length > 0 ? cleanRoles : undefined,
      activeEmployeeId,
      discordConfig,
      deletedTombstones: parsedTombstones,
      appsScriptConfig: {
        ...config,
        spreadsheetTitle: data.spreadsheetTitle || config.spreadsheetTitle || null,
        spreadsheetUrl: data.spreadsheetUrl || config.spreadsheetUrl || null,
        lastSyncedAt: data.pulledAt || new Date().toISOString(),
      },
    },
    counts: {
      customers: cleanCustomers.length,
      products: rawProducts.length,
      distributions: cleanDistributions.length,
      expenses: cleanExpenses.length,
      expenseCategories:
        rawCategoryRows.length > 0
          ? rawCategoryRows.length
          : expenseCategories
            ? expenseCategories.daily.length + expenseCategories.product.length
            : 0,
      loans: cleanLoans.length,
      fundDeposits: cleanFundDeposits.length,
      transfers: cleanTransfers.length,
      employees: cleanEmployees.length,
      roles: cleanRoles.length,
    },
  };
}
