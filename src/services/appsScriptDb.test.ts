import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_MATERIAL_CATALOG,
  SEED_EMPLOYEES,
  SEED_ROLES,
} from '../data/seedData';
import type { PersistedIspState } from '../context/IspStoreContext';
import {
  buildAllSectionSheetData,
  CANONICAL_DB_TABS,
  pullDatabaseFromAppsScript,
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
