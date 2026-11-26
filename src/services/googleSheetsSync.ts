import type { PersistedIspState } from '../context/IspStoreContext';
import {
  normalizeRolePermissions,
  SEED_ROLES,
  TODAY_ISO,
} from '../data/seedData';
import type {
  BusinessLoan,
  Customer,
  ExpenseEntry,
  FundAccountType,
  FundDeposit,
  MaterialCatalog,
  PortalEmployee,
  PortalRole,
  ProductDistribution,
  ServiceChargeTransfer,
} from '../types/isp';

export const REQUIRED_SHEET_TABS = [
  'Customers',
  'Products_Catalog',
  'Product_Ledger',
  'Expenses',
  'Business_Loans',
  'Service_Charge_Transfers',
  'Fund_Deposits',
  'Employees',
  'Roles',
] as const;

export type RequiredSheetTab = (typeof REQUIRED_SHEET_TABS)[number];

export interface SpreadsheetInfo {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  createdTabs: string[];
  wasNewlyCreated: boolean;
}

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

async function sheetsFetch<T>(
  url: string,
  accessToken: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errBody = (await res.json()) as {
        error?: { message?: string };
      };
      if (errBody.error?.message) detail = errBody.error.message;
    } catch {
      // ignore parse error
    }
    throw new Error(`Google Sheets API error: ${detail}`);
  }
  return (await res.json()) as T;
}

export async function createIspSpreadsheet(
  accessToken: string,
  title = 'SpeedNet Rupsha — ISP Database',
): Promise<SpreadsheetInfo> {
  const created = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties: { title: string };
  }>(SHEETS_API_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title },
      sheets: REQUIRED_SHEET_TABS.map((sheetTitle) => ({
        properties: { title: sheetTitle },
      })),
    }),
  });

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetTitle: created.properties?.title || title,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}`,
    createdTabs: [...REQUIRED_SHEET_TABS],
    wasNewlyCreated: true,
  };
}

export async function ensureRequiredSheetsExist(
  accessToken: string,
  spreadsheetId: string,
): Promise<SpreadsheetInfo> {
  const meta = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties: { title: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`,
    accessToken,
  );

  const existingTitles = new Set(
    (meta.sheets || [])
      .map((s) => s.properties?.title)
      .filter((t): t is string => Boolean(t)),
  );

  const missingTabs = REQUIRED_SHEET_TABS.filter((t) => !existingTitles.has(t));

  if (missingTabs.length > 0) {
    await sheetsFetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: { properties: { title } },
          })),
        }),
      },
    );
  }

  return {
    spreadsheetId: meta.spreadsheetId || spreadsheetId,
    spreadsheetTitle: meta.properties?.title || 'SpeedNet Rupsha — ISP Database',
    spreadsheetUrl:
      meta.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}`,
    createdTabs: missingTabs,
    wasNewlyCreated: false,
  };
}

function buildSheetRows(state: PersistedIspState): Record<RequiredSheetTab, (string | number)[][]> {
  const customerRows: (string | number)[][] = [
    [
      'ID',
      'Work Order',
      'Full Name',
      'WhatsApp',
      'Alt Phone',
      'Address',
      'Package ID',
      'Package Name',
      'Speed Mbps',
      'Monthly Bill',
      'Billing Months',
      'Connection Date',
      'Application Date',
      'Service Charge',
      'Reference',
      'Status',
      'Completed At',
      'PreAssigned JSON',
    ],
    ...state.customers.map((c) => [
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
      c.connectionDate || '',
      c.applicationDate,
      c.serviceCharge,
      c.reference || '',
      c.status,
      c.completedAt || '',
      c.preAssignedMaterials ? JSON.stringify(c.preAssignedMaterials) : '',
    ]),
  ];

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
      'Reference',
      'Distributed At',
      'Funded By Employee ID',
      'Funded By Name',
      'Linked Loan ID',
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
      e.reference || '',
      e.distributedAt || '',
      e.fundedByEmployeeId || '',
      e.fundedByName || '',
      e.linkedLoanId || '',
    ]),
  ];

  const loanRows: (string | number)[][] = [
    [
      'ID',
      'Lender Name',
      'Purpose',
      'Principal Amount',
      'Monthly Extra Amount',
      'Start Date',
      'Notes',
      'Repayments JSON',
      'Loan Type',
      'Employee ID',
      'Pocket Advances JSON',
    ],
    ...state.loans.map((l) => [
      l.id,
      l.lenderName,
      l.purpose,
      l.principalAmount,
      l.monthlyExtraAmount,
      l.startDate,
      l.notes || '',
      JSON.stringify(l.repayments),
      l.loanType || 'Business Loan',
      l.employeeId || '',
      l.pocketAdvances ? JSON.stringify(l.pocketAdvances) : '',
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

  const employeeRows: (string | number)[][] = [
    [
      'ID',
      'Employee Code',
      'Full Name',
      'Email',
      'Phone',
      'Designation',
      'Role ID',
      'Role Name',
      'Status',
      'Created At',
    ],
    ...state.employees.map((emp) => [
      emp.id,
      emp.employeeCode,
      emp.fullName,
      emp.email,
      emp.phone || '',
      emp.designation,
      emp.roleId,
      emp.role,
      emp.status,
      emp.createdAt,
    ]),
  ];

  const roleRows: (string | number)[][] = [
    ['ID', 'Role Name', 'Description', 'Is System', 'Created At', 'Permissions JSON'],
    ...state.roles.map((r) => [
      r.id,
      r.name,
      r.description,
      r.isSystem ? 'true' : 'false',
      r.createdAt,
      JSON.stringify(r.permissions),
    ]),
  ];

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

  return {
    Customers: customerRows,
    Products_Catalog: productRows,
    Product_Ledger: ledgerRows,
    Expenses: expenseRows,
    Business_Loans: loanRows,
    Service_Charge_Transfers: transferRows,
    Fund_Deposits: fundDepositRows,
    Employees: employeeRows,
    Roles: roleRows,
  };
}

export async function syncDatabaseToGoogleSheets(
  accessToken: string,
  state: PersistedIspState,
  existingSpreadsheetId?: string | null,
): Promise<SpreadsheetInfo> {
  let info: SpreadsheetInfo;

  if (existingSpreadsheetId && existingSpreadsheetId.trim()) {
    try {
      info = await ensureRequiredSheetsExist(
        accessToken,
        existingSpreadsheetId.trim(),
      );
    } catch {
      // If spreadsheet was deleted or inaccessible, auto-create a fresh one
      info = await createIspSpreadsheet(accessToken);
    }
  } else {
    info = await createIspSpreadsheet(accessToken);
  }

  const sheetData = buildSheetRows(state);

  // Clear existing ranges before writing fresh tables
  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(info.spreadsheetId)}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: REQUIRED_SHEET_TABS.map((tab) => `${tab}!A1:AZ2000`),
      }),
    },
  );

  // Batch write all 7 database tabs
  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(info.spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: REQUIRED_SHEET_TABS.map((tab) => ({
          range: `${tab}!A1`,
          values: sheetData[tab],
        })),
      }),
    },
  );

  return info;
}

function safeJsonParse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function loadDatabaseFromGoogleSheets(
  accessToken: string,
  spreadsheetId: string,
): Promise<{
  info: SpreadsheetInfo;
  snapshot: Partial<PersistedIspState>;
  counts: Record<RequiredSheetTab, number>;
}> {
  const info = await ensureRequiredSheetsExist(accessToken, spreadsheetId.trim());

  const rangesQuery = REQUIRED_SHEET_TABS.map(
    (tab) => `ranges=${encodeURIComponent(`${tab}!A1:AZ2000`)}`,
  ).join('&');

  const res = await sheetsFetch<{
    valueRanges?: Array<{ range?: string; values?: string[][] }>;
  }>(
    `${SHEETS_API_BASE}/${encodeURIComponent(info.spreadsheetId)}/values:batchGet?${rangesQuery}`,
    accessToken,
  );

  const byTab: Record<string, string[][]> = {};
  (res.valueRanges || []).forEach((vr, idx) => {
    const tabName = REQUIRED_SHEET_TABS[idx];
    byTab[tabName] = vr.values || [];
  });

  const customers: Customer[] = (byTab.Customers || [])
    .slice(1)
    .filter((r) => r[0] && r[2])
    .map((r) => ({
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
      connectionDate: r[11] || '',
      applicationDate: r[12] || TODAY_ISO,
      serviceCharge: Number(r[13]) || 0,
      reference: r[14] || undefined,
      status: (r[15] as Customer['status']) || 'Pending',
      completedAt: r[16] || null,
      preAssignedMaterials: safeJsonParse(r[17], null),
    }));

  const rawProducts = (byTab.Products_Catalog || []).slice(1).filter((r) => r[1] && r[2]);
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
    if (fiberOptions.length > 0 && tjOptions.length > 0 && patchCordOptions.length > 0) {
      catalog = { fiberOptions, tjOptions, patchCordOptions };
    }
  }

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

  const expenses: ExpenseEntry[] = (byTab.Expenses || [])
    .slice(1)
    .filter((r) => r[0] && r[5])
    .map((r) => ({
      id: r[0],
      requestId: r[1] || undefined,
      date: r[2] || TODAY_ISO,
      type: r[3] === 'Product' ? 'Product' : 'Daily',
      category: r[4] || 'Misc Field Expense',
      description: r[5],
      amount: Number(r[6]) || 0,
      status: (r[7] as ExpenseEntry['status']) || 'Distributed',
      fundingSource: (r[8] || null) as ExpenseEntry['fundingSource'],
      paymentMethod: (r[9] as ExpenseEntry['paymentMethod']) || 'Cash',
      submittedBy: r[10] || undefined,
      reference: r[11] || undefined,
      distributedAt: r[12] || null,
      fundedByEmployeeId: r[13] || undefined,
      fundedByName: r[14] || undefined,
      linkedLoanId: r[15] || undefined,
    }));

  const loans: BusinessLoan[] = (byTab.Business_Loans || [])
    .slice(1)
    .filter((r) => r[0] && r[1])
    .map((r) => ({
      id: r[0],
      lenderName: r[1],
      purpose: r[2] || '',
      principalAmount: Number(r[3]) || 0,
      monthlyExtraAmount: Number(r[4]) || 0,
      startDate: r[5] || TODAY_ISO,
      notes: r[6] || undefined,
      repayments: safeJsonParse(r[7], []),
      loanType:
        r[8] === 'Employee Pocket Due' ? 'Employee Pocket Due' : 'Business Loan',
      employeeId: r[9] || undefined,
      pocketAdvances: r[10] ? safeJsonParse(r[10], undefined) : undefined,
    }));

  const transfers: ServiceChargeTransfer[] = (byTab.Service_Charge_Transfers || [])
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

  const roles: PortalRole[] = (byTab.Roles || [])
    .slice(1)
    .filter((r) => r[0] && r[1])
    .map((r) => ({
      id: r[0],
      name: r[1],
      description: r[2] || '',
      isSystem: r[3] === 'true',
      createdAt: r[4] || TODAY_ISO,
      permissions: normalizeRolePermissions(safeJsonParse(r[5], undefined)),
    }));

  const effectiveRoles = roles.length > 0 ? roles : SEED_ROLES;

  const employees: PortalEmployee[] = (byTab.Employees || [])
    .slice(1)
    .filter((r) => r[0] && r[2])
    .map((r) => {
      const matchedRole =
        effectiveRoles.find((ro) => ro.id === r[6] || ro.name === r[7] || ro.name === r[6]) ||
        effectiveRoles[effectiveRoles.length - 1];
      const roleName = matchedRole?.name || r[7] || r[6] || 'Field Technician';
      return {
        id: r[0],
        employeeCode: r[1] || 'EMP-001',
        fullName: r[2],
        email: r[3] || '',
        password: roleName === 'Super Admin' ? 'admin123' : '123456',
        phone: r[4] || undefined,
        designation: r[5] || roleName,
        roleId: matchedRole?.id || 'role-field-tech',
        role: roleName,
        status: r[8] === 'Inactive' || r[7] === 'Inactive' ? 'Inactive' : 'Active',
        createdAt: r[9] || r[8] || TODAY_ISO,
      };
    });

  const fundDeposits: FundDeposit[] = (byTab.Fund_Deposits || [])
    .slice(1)
    .filter((r) => r[0] && r[2])
    .map((r) => ({
      id: r[0],
      date: r[1] || TODAY_ISO,
      fundType: (
        ['Service Charge Pool', 'Office Fund', 'Loan Fund'].includes(r[2])
          ? r[2]
          : 'Office Fund'
      ) as FundAccountType,
      amount: Number(r[3]) || 0,
      addedBy: r[4] || 'Office Treasury',
      paymentMethod: (r[5] as FundDeposit['paymentMethod']) || 'Cash',
      reference: r[6] || undefined,
      description: r[7] || 'Fund Deposit',
      linkedLoanId: r[8] || undefined,
      sourceLoanName: r[9] || undefined,
    }));

  return {
    info,
    snapshot: {
      customers,
      catalog,
      distributions,
      expenses,
      loans,
      transfers,
      fundDeposits: fundDeposits.length > 0 ? fundDeposits : undefined,
      employees,
      roles: roles.length > 0 ? roles : undefined,
      sheetsConfig: {
        spreadsheetId: info.spreadsheetId,
        spreadsheetTitle: info.spreadsheetTitle,
        spreadsheetUrl: info.spreadsheetUrl,
        lastSyncedAt: new Date().toISOString(),
      },
    },
    counts: {
      Customers: customers.length,
      Products_Catalog: rawProducts.length,
      Product_Ledger: distributions.length,
      Expenses: expenses.length,
      Business_Loans: loans.length,
      Service_Charge_Transfers: transfers.length,
      Fund_Deposits: fundDeposits.length,
      Employees: employees.length,
      Roles: roles.length,
    },
  };
}
