import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createEmptyRolePermissions,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_MATERIAL_CATALOG,
  resolveEmployeePermissions,
  SEED_EMPLOYEES,
  SEED_ROLES,
} from '../data/seedData';
import type { PersistedIspState } from '../context/IspStoreContext';
import {
  buildAllSectionSheetData,
  buildSectionTabFingerprints,
  CANONICAL_DB_TABS,
  diffChangedSheetTabs,
  pullDatabaseFromAppsScript,
  pushDatabaseToAppsScript,
} from './appsScriptDb';
import { createDefaultDiscordWebhookConfig } from './discordWebhook';

function createSampleState(): PersistedIspState {
  const discordConfig = createDefaultDiscordWebhookConfig();
  discordConfig.newConnection = {
    url: 'https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz123456',
    enabled: true,
    lastSentAt: null,
    lastStatus: null,
    lastError: null,
  };

  return {
    customers: [],
    distributions: [],
    expenses: [],
    loans: [
      {
        id: 'loan-901',
        loanType: 'Business Loan',
        lenderName: 'Islami Bank SME',
        purpose: 'OLT & Main Fiber Expansion',
        principalAmount: 150000,
        monthlyExtraAmount: 1500,
        startDate: '2026-12-01',
        notes: '12 month flexible repayment',
        repayments: [
          {
            id: 'rep-901',
            date: '2026-12-04',
            principalPaid: 25000,
            extraPaid: 1500,
            paymentMethod: 'Bank Transfer',
            note: 'First installment',
          },
        ],
      },
    ],
    transfers: [],
    fundDeposits: [
      {
        id: 'fund-office-1',
        date: '2026-12-04',
        fundType: 'Office Fund',
        amount: 50000,
        addedBy: 'Abu Bakkar Siddique',
        paymentMethod: 'Cash',
        reference: 'OF-1204',
        description: 'Opening Office Fund capital',
      },
      {
        id: 'fund-loan-901',
        date: '2026-12-01',
        fundType: 'Loan Fund',
        amount: 150000,
        addedBy: 'Abu Bakkar Siddique',
        paymentMethod: 'Bank Transfer',
        reference: 'LOAN-901',
        description: 'Business Loan Added — Islami Bank SME',
        linkedLoanId: 'loan-901',
        sourceLoanName: 'Islami Bank SME',
      },
    ],
    catalog: DEFAULT_MATERIAL_CATALOG,
    expenseCategories: {
      daily: [...DEFAULT_EXPENSE_CATEGORIES.daily, 'Office Internet Backup'],
      product: [...DEFAULT_EXPENSE_CATEGORIES.product, 'OLT SFP Module'],
    },
    employees: SEED_EMPLOYEES,
    roles: SEED_ROLES,
    activeEmployeeId: SEED_EMPLOYEES[0].id,
    appsScriptConfig: {
      webAppUrl: 'https://script.google.com/macros/s/AKfycbTestDeployment/exec',
      secretKey: null,
      spreadsheetTitle: 'SpeedNet Live Sheet',
      spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/test/edit',
      autoSync: true,
      lastSyncedAt: null,
    },
    discordConfig,
  };
}

test('buildAllSectionSheetData and pullDatabaseFromAppsScript round-trip Business Loans, Office Fund, Loan Fund, and Discord webhooks', async () => {
  const sample = createSampleState();
  const builtTabs = buildAllSectionSheetData(sample);

  assert.equal(builtTabs.Business_Loans.length, 2);
  assert.equal(builtTabs.Fund_Deposits.length, 3);
  assert.equal(
    builtTabs.Expense_Categories.length,
    1 + sample.expenseCategories.daily.length + sample.expenseCategories.product.length,
  );

  // Convert built tabs to string[][] just like Code.gs serializeCell_ does
  const serializedTabs: Record<string, string[][]> = {};
  for (const [tabName, rows] of Object.entries(builtTabs)) {
    serializedTabs[tabName] = rows.map((row) => row.map((cell) => String(cell ?? '')));
  }

  let capturedMethod = '';
  const captured: { body: { action?: string; tabs?: string[] } | null } = {
    body: null,
  };
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    capturedMethod = init?.method || 'GET';
    captured.body = init?.body ? JSON.parse(String(init.body)) : null;
    const requested = Array.isArray(captured.body?.tabs)
      ? captured.body.tabs
      : [...CANONICAL_DB_TABS];
    const responseTabs: Record<string, string[][]> = {};
    for (const tab of requested) {
      responseTabs[tab] = serializedTabs[tab] || [];
    }
    return new Response(
      JSON.stringify({
        ok: true,
        action: 'pull',
        spreadsheetTitle: 'SpeedNet Live Sheet',
        spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/test/edit',
        tabs: responseTabs,
        pulledAt: '2026-12-04T12:00:00.000Z',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const pulled = await pullDatabaseFromAppsScript(sample.appsScriptConfig);
    assert.equal(capturedMethod, 'POST');
    assert.equal(captured.body?.action, 'pull');
    assert.ok(
      Array.isArray(captured.body?.tabs) &&
        captured.body.tabs.includes('Fund_Deposits') &&
        captured.body.tabs.includes('Business_Loans'),
    );

    assert.equal(pulled.counts.loans, 1);
    assert.equal(pulled.counts.fundDeposits, 2);
    assert.equal(pulled.snapshot.loans?.[0]?.lenderName, 'Islami Bank SME');
    assert.equal(pulled.snapshot.loans?.[0]?.principalAmount, 150000);
    assert.equal(pulled.snapshot.loans?.[0]?.repayments.length, 1);

    const officeFund = pulled.snapshot.fundDeposits?.find(
      (d) => d.fundType === 'Office Fund',
    );
    const loanFund = pulled.snapshot.fundDeposits?.find(
      (d) => d.fundType === 'Loan Fund',
    );
    assert.equal(officeFund?.amount, 50000);
    assert.equal(loanFund?.amount, 150000);
    assert.equal(loanFund?.linkedLoanId, 'loan-901');
    assert.equal(
      pulled.snapshot.discordConfig?.newConnection.url,
      sample.discordConfig?.newConnection.url,
    );
    assert.equal(
      pulled.snapshot.discordConfig?.newConnection.enabled,
      true,
    );
    assert.ok(
      pulled.snapshot.expenseCategories?.daily.includes('Office Internet Backup'),
    );
    assert.ok(
      pulled.snapshot.expenseCategories?.product.includes('OLT SFP Module'),
    );
    assert.equal(
      pulled.counts.expenseCategories,
      sample.expenseCategories.daily.length + sample.expenseCategories.product.length,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('pullDatabaseFromAppsScript leaves missing tabs undefined instead of wiping local Fund Deposits', async () => {
  const sample = createSampleState();
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async () => {
    // Simulate a legacy script response that omitted Fund_Deposits
    return new Response(
      JSON.stringify({
        ok: true,
        action: 'pull',
        spreadsheetTitle: 'Legacy Sheet',
        spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/legacy/edit',
        tabs: {
          Customers: [['ID', 'Work Order ID', 'Full Name']],
          Business_Loans: [['ID', 'Loan Type']],
        },
        pulledAt: '2026-12-04T12:00:00.000Z',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const pulled = await pullDatabaseFromAppsScript(sample.appsScriptConfig);
    assert.equal(pulled.snapshot.fundDeposits, undefined);
    assert.deepEqual(pulled.snapshot.loans, []);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('diffChangedSheetTabs and pushDatabaseToAppsScript send only Customers when a Pending registration is added', async () => {
  const base = createSampleState();
  const baseline = buildSectionTabFingerprints(base);

  const afterReg: PersistedIspState = {
    ...base,
    customers: [
      {
        id: 'cust-new-1',
        workOrderId: 'WO-261101',
        fullName: 'Tanvir Ahmed',
        whatsappNumber: '01711000000',
        address: 'Rupsha, Khulna',
        packageId: 'super-50',
        packageName: 'Super 50 Mbps',
        speedMbps: 50,
        monthlyBill: 525,
        billingMonths: 1,
        connectionDate: '2026-12-06',
        applicationDate: '2026-12-05',
        serviceCharge: 500,
        preAssignedMaterials: null,
        status: 'Pending',
        completedAt: null,
      },
    ],
  };

  const { changedTabs } = diffChangedSheetTabs(baseline, afterReg);
  assert.deepEqual(changedTabs, ['Customers', 'Connection_Schedule']);

  const originalFetch = globalThis.fetch;
  const capturedPush: {
    body: { tabOrder?: string[]; tabs?: Record<string, unknown> } | null;
  } = { body: null };

  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    capturedPush.body = init?.body ? JSON.parse(String(init.body)) : null;
    return new Response(
      JSON.stringify({
        ok: true,
        action: 'push',
        counts: { Customers: 1, Connection_Schedule: 1 },
        syncedAt: '2026-12-05T10:00:00.000Z',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const res = await pushDatabaseToAppsScript(afterReg.appsScriptConfig, afterReg, {
      onlyTabs: changedTabs,
    });
    assert.equal(res.counts?.Customers, 1);
    assert.deepEqual(capturedPush.body?.tabOrder, [
      'Customers',
      'Connection_Schedule',
    ]);
    assert.deepEqual(Object.keys(capturedPush.body?.tabs || {}), [
      'Customers',
      'Connection_Schedule',
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('diffChangedSheetTabs isolates Pending expense submission to only Expenses tab', () => {
  const base = createSampleState();
  const baseline = buildSectionTabFingerprints(base);

  const afterExpense: PersistedIspState = {
    ...base,
    expenses: [
      {
        id: 'exp-new-1',
        requestId: 'EXP-261101',
        date: '2026-12-05',
        type: 'Daily',
        category: 'Technician Fuel & Transport',
        description: 'Bike fuel',
        amount: 200,
        status: 'Pending',
        fundingSource: null,
        paymentMethod: 'Cash',
        submittedBy: 'Staff',
        distributedAt: null,
      },
    ],
  };

  const { changedTabs } = diffChangedSheetTabs(baseline, afterExpense);
  assert.deepEqual(changedTabs, ['Expenses']);
});

test('pullDatabaseFromAppsScript supports selective Customers pull and normalizes status casing/whitespace', async () => {
  const sample = createSampleState();
  const originalFetch = globalThis.fetch;
  const captured: { tabs?: string[] } = {};

  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    captured.tabs = body.tabs;
    return new Response(
      JSON.stringify({
        ok: true,
        action: 'pull',
        spreadsheetTitle: 'SpeedNet Live Sheet',
        spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/test/edit',
        tabs: {
          Customers: [
            ['ID', 'Work Order', 'Full Name', 'WhatsApp', 'Alt', 'Addr', 'PkgId', 'PkgName', 'Mbps', 'Bill', 'Months', 'PkgTotal', 'SC', 'Grand', 'ConnDate', 'AppDate', 'Ref', 'Status', 'CompletedAt', 'F1'],
            ['cust-1', 'WO-261101', 'Abu Bakkar', '01914106656', '', 'Rupsha', 'super-50', 'Super 50 Mbps', '50', '525', '1', '525', '500', '1025', '2026-12-05', '2026-12-05', '', ' pending ', '', ''],
          ],
        },
        pulledAt: '2026-12-05T10:15:00.000Z',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const pulled = await pullDatabaseFromAppsScript(sample.appsScriptConfig, ['Customers']);
    assert.deepEqual(captured.tabs, ['Customers']);
    assert.equal(pulled.snapshot.customers?.length, 1);
    assert.equal(pulled.snapshot.customers?.[0]?.fullName, 'Abu Bakkar');
    assert.equal(pulled.snapshot.customers?.[0]?.status, 'Pending');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('per-employee customPermissions round-trip cleanly via Employees tab and override base role permissions', async () => {
  const customPerms = createEmptyRolePermissions();
  customPerms.customerOverview = { view: true, add: true, edit: false, delete: false };
  customPerms.fundManagement = { view: true, add: false, edit: false, delete: false };

  const base = createSampleState();
  const withCustomEmp: PersistedIspState = {
    ...base,
    employees: [
      ...base.employees,
      {
        id: 'emp-custom-2',
        employeeCode: 'EMP-002',
        fullName: 'Sabbir',
        email: 'sabbir',
        password: '123456',
        designation: 'Officer',
        roleId: 'role-field-tech',
        role: 'Field Technician',
        permissionMode: 'custom',
        customPermissions: customPerms,
        status: 'Active',
        createdAt: '2026-12-06',
      },
    ],
  };

  // Verify resolveEmployeePermissions uses custom permissions over base role
  const fieldTechRole = SEED_ROLES.find((r) => r.id === 'role-field-tech');
  const resolvedCustom = resolveEmployeePermissions(
    withCustomEmp.employees[1],
    fieldTechRole,
  );
  assert.equal(resolvedCustom.fundManagement.view, true);
  assert.equal(resolvedCustom.customerOverview.add, true);
  assert.equal(resolvedCustom.statusManager.view, false);

  const resolvedDefault = resolveEmployeePermissions(
    { permissionMode: 'role' },
    fieldTechRole,
  );
  assert.equal(resolvedDefault.fundManagement.view, false);
  assert.equal(resolvedDefault.statusManager.view, true);

  // Round-trip through buildAllSectionSheetData + pullDatabaseFromAppsScript
  const built = buildAllSectionSheetData(withCustomEmp);
  const serializedEmployees = built.Employees.map((row) =>
    row.map((cell) => String(cell ?? '')),
  );
  const serializedRoles = built.Roles.map((row) =>
    row.map((cell) => String(cell ?? '')),
  );

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    return new Response(
      JSON.stringify({
        ok: true,
        action: 'pull',
        spreadsheetTitle: 'SpeedNet Live Sheet',
        spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/test/edit',
        tabs: {
          Employees: serializedEmployees,
          Roles: serializedRoles,
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const pulled = await pullDatabaseFromAppsScript(withCustomEmp.appsScriptConfig, [
      'Employees',
      'Roles',
    ]);
    const pulledEmp = pulled.snapshot.employees?.find(
      (e) => e.id === 'emp-custom-2',
    );
    assert.ok(pulledEmp);
    assert.equal(pulledEmp.permissionMode, 'custom');
    assert.equal(pulledEmp.customPermissions?.fundManagement.view, true);
    assert.equal(pulledEmp.customPermissions?.customerOverview.add, true);
    assert.equal(pulledEmp.customPermissions?.statusManager.view, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('deletedTombstones round-trips through System_Meta, filters stale deleted customers/employees, and deduplicates duplicate IDs', async () => {
  const base = createSampleState();
  const stateWithTombstones: PersistedIspState = {
    ...base,
    customers: [
      {
        id: 'cust-keep-1',
        workOrderId: 'WO-261101',
        fullName: 'Valid User',
        whatsappNumber: '01711000001',
        address: 'Rupsha',
        packageId: 'super-50',
        packageName: 'Super 50 Mbps',
        speedMbps: 50,
        monthlyBill: 525,
        billingMonths: 1,
        connectionDate: '2026-12-06',
        applicationDate: '2026-12-05',
        serviceCharge: 500,
        preAssignedMaterials: null,
        status: 'Pending',
        completedAt: null,
      },
    ],
    deletedTombstones: {
      customers: ['cust-insan-deleted'],
      employees: ['emp-deleted-2'],
      expenses: [],
      distributions: [],
      loans: [],
      fundDeposits: [],
      transfers: [],
    },
  };

  const baseline = buildSectionTabFingerprints(base);
  const { changedTabs } = diffChangedSheetTabs(baseline, stateWithTombstones);
  assert.ok(changedTabs.includes('Customers'));
  assert.ok(changedTabs.includes('System_Meta'));

  const built = buildAllSectionSheetData(stateWithTombstones);
  const serializedMeta = built.System_Meta.map((row) =>
    row.map((cell) => String(cell ?? '')),
  );
  assert.ok(
    serializedMeta.some((r) => r[0] === 'deletedTombstonesJson' && r[1].includes('cust-insan-deleted')),
  );

  // Simulate another stale device/tab response still containing deleted rows and duplicate IDs
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    return new Response(
      JSON.stringify({
        ok: true,
        action: 'pull',
        spreadsheetTitle: 'SpeedNet Live Sheet',
        spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/test/edit',
        tabs: {
          Customers: [
            built.Customers[0].map(String),
            ['cust-keep-1', 'WO-261101', 'Valid User', '01711000001', '', 'Rupsha', 'super-50', 'Super 50 Mbps', '50', '525', '1', '525', '500', '1025', '2026-12-06', '2026-12-05', '', 'Pending', '', ''],
            ['cust-keep-1', 'WO-261101', 'Valid User', '01711000001', '', 'Rupsha', 'super-50', 'Super 50 Mbps', '50', '525', '1', '525', '500', '1025', '2026-12-06', '2026-12-05', '', 'Pending', '', ''],
            ['cust-insan-deleted', 'WO-261102', 'insan', '01900000000', '', 'Rupsha', 'super-50', 'Super 50 Mbps', '50', '525', '1', '525', '500', '1025', '2026-12-06', '2026-12-05', '', 'Pending', '', ''],
          ],
          Employees: [
            built.Employees[0].map(String),
            ...built.Employees.slice(1).map((r) => r.map(String)),
            ['emp-deleted-2', 'EMP-002', 'insan', 'insan@test', '123456', '', 'Staff', 'role-field-tech', 'Field Technician', 'Active', '2026-12-06', 'role', ''],
          ],
          System_Meta: serializedMeta,
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const pulled = await pullDatabaseFromAppsScript(
      stateWithTombstones.appsScriptConfig,
      ['Customers', 'Employees', 'System_Meta'],
    );
    assert.equal(pulled.snapshot.customers?.length, 1);
    assert.equal(pulled.snapshot.customers?.[0]?.id, 'cust-keep-1');
    assert.ok(!pulled.snapshot.employees?.some((e) => e.id === 'emp-deleted-2'));
    assert.deepEqual(pulled.snapshot.deletedTombstones?.customers, [
      'cust-insan-deleted',
    ]);
    assert.deepEqual(pulled.snapshot.deletedTombstones?.employees, [
      'emp-deleted-2',
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Customers status transition from Pending to Processing diffs cleanly and round-trips even with trimmed trailing columns', async () => {
  const pendingCustomer = {
    id: 'cust-proc-1',
    workOrderId: 'WO-261199',
    fullName: 'Tushar',
    whatsappNumber: '01401028686',
    address: 'Nondonpur',
    packageId: 'super-50',
    packageName: 'Super 50 Mbps',
    speedMbps: 50,
    monthlyBill: 525,
    billingMonths: 1 as const,
    connectionDate: '2026-12-19',
    applicationDate: '2026-12-06',
    serviceCharge: 0,
    reference: 'sabbir',
    status: 'Pending' as const,
    completedAt: null,
    preAssignedMaterials: null,
  };

  const base = createSampleState();
  base.customers = [pendingCustomer];

  const updated: PersistedIspState = {
    ...base,
    customers: [{ ...pendingCustomer, status: 'Processing' }],
  };

  const baseline = buildSectionTabFingerprints(base);
  const { changedTabs } = diffChangedSheetTabs(baseline, updated);
  assert.ok(changedTabs.includes('Customers'));
  assert.ok(changedTabs.includes('Connection_Schedule'));

  const built = buildAllSectionSheetData(updated);
  // Simulate trimmed trailing empty cells (< 20 cols) while keeping the 28-col header row intact
  const trimmedRow = built.Customers[1].slice(0, 19).map((c) => String(c ?? ''));

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    return new Response(
      JSON.stringify({
        ok: true,
        action: 'pull',
        spreadsheetTitle: 'SpeedNet Live Sheet',
        spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/test/edit',
        tabs: {
          Customers: [built.Customers[0].map(String), trimmedRow],
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const pulled = await pullDatabaseFromAppsScript(updated.appsScriptConfig, [
      'Customers',
    ]);
    assert.equal(pulled.snapshot.customers?.length, 1);
    assert.equal(pulled.snapshot.customers?.[0]?.status, 'Processing');
    assert.equal(
      pulled.snapshot.customers?.[0]?.connectionDate,
      '2026-12-19',
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

