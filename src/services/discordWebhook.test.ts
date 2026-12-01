import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConnectionCompletedEmbed,
  buildExpenseApprovedEmbed,
  buildExpenseRequestEmbed,
  buildNewConnectionEmbed,
  buildPreviewPayloadForChannel,
  buildTestWebhookEmbed,
  formatInstantDhakaTime,
  normalizeDiscordWebhookConfig,
  validateDiscordWebhookUrl,
} from './discordWebhook';
import type { Customer, ExpenseEntry, ProductDistribution } from '../types/isp';

const SAMPLE_VALID_URL =
  'https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz1234567890_ABC-xyz';

test('validateDiscordWebhookUrl accepts official Discord HTTPS webhook URLs', () => {
  const standard = validateDiscordWebhookUrl(`${SAMPLE_VALID_URL}/`);
  assert.equal(standard.valid, true);
  assert.equal(standard.normalizedUrl, SAMPLE_VALID_URL);

  const legacyHost = validateDiscordWebhookUrl(
    'https://discordapp.com/api/webhooks/987654321098765432/token_value_1234567890_abcdef',
  );
  assert.equal(legacyHost.valid, true);

  const ptbHost = validateDiscordWebhookUrl(
    'https://ptb.discord.com/api/webhooks/987654321098765432/token_value_1234567890_abcdef?wait=true',
  );
  assert.equal(ptbHost.valid, true);
  assert.equal(
    ptbHost.normalizedUrl,
    'https://ptb.discord.com/api/webhooks/987654321098765432/token_value_1234567890_abcdef',
  );
});

test('validateDiscordWebhookUrl rejects non-HTTPS, non-Discord, and malformed URLs', () => {
  assert.equal(validateDiscordWebhookUrl('').valid, false);
  assert.equal(
    validateDiscordWebhookUrl(
      'http://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz12345',
    ).valid,
    false,
  );
  assert.equal(
    validateDiscordWebhookUrl(
      'https://evil.example.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz12345',
    ).valid,
    false,
  );
  assert.equal(
    validateDiscordWebhookUrl('https://localhost/api/webhooks/123456789012345678/abcdefghijklmno123456').valid,
    false,
  );
  assert.equal(
    validateDiscordWebhookUrl('https://discord.com/channels/123456789012345678/9876543210').valid,
    false,
  );
  assert.equal(validateDiscordWebhookUrl('javascript:alert(1)').valid, false);
});

test('normalizeDiscordWebhookConfig strips invalid stored URLs safely', () => {
  const normalized = normalizeDiscordWebhookConfig({
    newConnection: {
      url: SAMPLE_VALID_URL,
      enabled: true,
      lastSentAt: null,
      lastStatus: null,
      lastError: null,
    },
    expenseRequest: {
      url: 'http://127.0.0.1:8080/hook',
      enabled: true,
      lastSentAt: null,
      lastStatus: null,
      lastError: null,
    },
  });

  assert.equal(normalized.newConnection.url, SAMPLE_VALID_URL);
  assert.equal(normalized.newConnection.enabled, true);
  assert.equal(normalized.expenseRequest.url, '');
  assert.equal(normalized.expenseRequest.enabled, false);
  assert.equal(normalized.connectionCompleted.url, '');
  assert.equal(normalized.expenseApproved.url, '');
});

test('embed builders produce structured payloads with instant UTC & Dhaka timestamps', () => {
  const fixedNow = new Date('2026-11-30T14:25:36.000Z');
  const dhakaLabel = formatInstantDhakaTime(fixedNow);
  assert.ok(dhakaLabel.includes('BST'));

  const customer: Customer = {
    id: 'cust-1',
    workOrderId: 'WO-261199',
    fullName: 'Kamal Uddin',
    whatsappNumber: '01711223344',
    address: 'Rupsha Bazar, Khulna',
    packageId: 'super-50',
    packageName: 'Super 50 Mbps',
    speedMbps: 50,
    monthlyBill: 525,
    billingMonths: 2,
    connectionDate: '2026-12-01',
    applicationDate: '2026-11-30',
    serviceCharge: 1200,
    status: 'Pending',
  };

  const newConn = buildNewConnectionEmbed(customer, fixedNow);
  assert.equal(newConn.embeds.length, 1);
  assert.equal(newConn.embeds[0].timestamp, fixedNow.toISOString());
  assert.ok(newConn.embeds[0].title.includes('WO-261199'));
  assert.ok(newConn.embeds[0].fields.some((f) => f.name === 'Work Order' && f.value.includes('WO-261199')));
  assert.ok(newConn.embeds[0].fields.some((f) => f.name === 'Service Charge' && f.value.includes('৳ 1,200')));
  assert.equal(newConn.embeds[0].fields.some((f) => f.name === 'Total Payable'), false);
  assert.ok(newConn.embeds[0].fields.some((f) => f.name === 'Instant Time' && f.value.includes('BST')));

  const dist: ProductDistribution = {
    id: 'dist-1',
    customerId: 'cust-1',
    workOrderId: 'WO-261199',
    customerName: 'Kamal Uddin',
    customerPhone: '01711223344',
    customerAddress: 'Rupsha Bazar, Khulna',
    packageName: 'Super 50 Mbps',
    fiberTypeId: 'fiber-2c',
    fiberTypeName: '2-Core Drop Fiber Cable',
    fiberRatePerMeter: 12,
    fiberMeters: 60,
    patchCordTypeId: 'pc-sc-upc',
    patchCordName: 'SC-UPC Patch Cord (3m)',
    patchCordQty: 1,
    patchCordUnitCost: 120,
    tjTypeId: 'tj-2c',
    tjName: '2-Core TJ Box',
    tjQty: 1,
    tjUnitCost: 180,
    cableCost: 720,
    accessoriesCost: 300,
    totalMaterialCost: 1020,
    serviceChargeCollected: 1200,
    netProfitLoss: 180,
    distributedAt: '2026-11-30',
    source: 'manual',
  };

  const completed = buildConnectionCompletedEmbed(
    { ...customer, status: 'Completed', completedAt: '2026-11-30' },
    dist,
    fixedNow,
  );
  assert.equal(completed.embeds[0].timestamp, fixedNow.toISOString());
  assert.ok(completed.embeds[0].fields.some((f) => f.name === 'Fiber Cable' && f.value.includes('2-Core Drop Fiber Cable · 60m')));
  assert.ok(completed.embeds[0].fields.some((f) => f.name === 'Total Product Cost' && f.value.includes('৳ 1,020')));
  assert.ok(completed.embeds[0].fields.some((f) => f.name === 'Profit / Loss' && f.value.includes('Profit ৳ 180')));

  const pendingExp: ExpenseEntry = {
    id: 'exp-1',
    requestId: 'EXP-261150',
    date: '2026-11-30',
    type: 'Daily',
    category: 'Technician Fuel & Transport',
    description: 'Fuel for field visit',
    amount: 450,
    status: 'Pending',
    fundingSource: null,
    paymentMethod: 'Cash',
    submittedBy: 'Rakibul Islam',
    distributedAt: null,
  };

  const reqEmbed = buildExpenseRequestEmbed(pendingExp, fixedNow);
  assert.equal(reqEmbed.embeds[0].timestamp, fixedNow.toISOString());
  assert.ok(reqEmbed.embeds[0].title.includes('EXP-261150'));
  assert.ok(reqEmbed.embeds[0].fields.some((f) => f.name === 'Category' && f.value.includes('Technician Fuel & Transport')));

  const approvedEmbed = buildExpenseApprovedEmbed(
    {
      ...pendingExp,
      status: 'Distributed',
      fundingSource: 'Employee Pocket',
      fundedByName: 'Rakibul Islam',
      distributedAt: '2026-11-30',
    },
    'Abu Bakkar Siddique',
    fixedNow,
  );
  assert.equal(approvedEmbed.embeds[0].timestamp, fixedNow.toISOString());
  assert.ok(approvedEmbed.embeds[0].fields.some((f) => f.name === 'Fund From' && f.value.includes('Employee Pocket — Rakibul Islam (Due)')));
  assert.ok(approvedEmbed.embeds[0].fields.some((f) => f.name === 'Approved By' && f.value.includes('Abu Bakkar Siddique')));

  const testEmbed = buildTestWebhookEmbed('expenseApproved', fixedNow);
  assert.equal(testEmbed.embeds[0].timestamp, fixedNow.toISOString());
  assert.ok(testEmbed.embeds[0].title.includes('Expense Approved Alert'));
});

test('buildPreviewPayloadForChannel produces valid Discord embeds for all 4 channels even with empty data', () => {
  const fixedNow = new Date('2026-11-30T15:00:00.000Z');
  const emptyCtx = { customers: [], distributions: [], expenses: [] };

  const newConn = buildPreviewPayloadForChannel('newConnection', emptyCtx, fixedNow);
  assert.ok(newConn.embeds[0].title.includes('New Connection Request'));
  assert.equal(newConn.embeds[0].timestamp, fixedNow.toISOString());

  const completed = buildPreviewPayloadForChannel('connectionCompleted', emptyCtx, fixedNow);
  assert.ok(completed.embeds[0].title.includes('Connection Completed'));

  const expReq = buildPreviewPayloadForChannel('expenseRequest', emptyCtx, fixedNow);
  assert.ok(expReq.embeds[0].title.includes('Expense Approval Request'));

  const expOk = buildPreviewPayloadForChannel('expenseApproved', emptyCtx, fixedNow);
  assert.ok(expOk.embeds[0].title.includes('Expense Approved'));
});

test('buildConnectionCompletedEmbed reports exact Total Product Cost and Profit or Loss', () => {
  const fixedNow = new Date('2026-11-30T16:00:00.000Z');
  const baseCustomer: Customer = {
    id: 'cust-pl',
    workOrderId: 'WO-261201',
    fullName: 'Tariqul Islam',
    whatsappNumber: '01711002233',
    address: 'Rupsha, Khulna',
    packageId: 'super-50',
    packageName: 'Super 50 Mbps',
    speedMbps: 50,
    monthlyBill: 525,
    billingMonths: 1,
    connectionDate: '2026-11-30',
    applicationDate: '2026-11-30',
    serviceCharge: 500,
    status: 'Completed',
    completedAt: '2026-11-30',
  };

  const makeDist = (serviceChargeCollected: number, totalMaterialCost: number): ProductDistribution => ({
    id: 'dist-pl',
    customerId: 'cust-pl',
    workOrderId: 'WO-261201',
    customerName: 'Tariqul Islam',
    customerPhone: '01711002233',
    customerAddress: 'Rupsha, Khulna',
    packageName: 'Super 50 Mbps',
    fiberTypeId: 'fiber-2c',
    fiberTypeName: '2-Core Drop Fiber Cable',
    fiberRatePerMeter: 10,
    fiberMeters: 50,
    patchCordTypeId: 'none',
    patchCordName: 'None',
    patchCordQty: 0,
    patchCordUnitCost: 0,
    tjTypeId: 'none',
    tjName: 'None',
    tjQty: 0,
    tjUnitCost: 0,
    cableCost: totalMaterialCost,
    accessoriesCost: 0,
    totalMaterialCost,
    serviceChargeCollected,
    netProfitLoss: serviceChargeCollected - totalMaterialCost,
    distributedAt: '2026-11-30',
    source: 'manual',
  });

  // Case 1: Service Charge 500, Product Cost 1000 -> Loss 500
  const lossPayload = buildConnectionCompletedEmbed(
    baseCustomer,
    makeDist(500, 1000),
    fixedNow,
  );
  assert.ok(lossPayload.embeds[0].fields.some((f) => f.name === 'Service Charge' && f.value.includes('৳ 500')));
  assert.ok(lossPayload.embeds[0].fields.some((f) => f.name === 'Total Product Cost' && f.value.includes('৳ 1,000')));
  assert.ok(lossPayload.embeds[0].fields.some((f) => f.name === 'Profit / Loss' && f.value.includes('Loss ৳ 500')));
  assert.equal(lossPayload.embeds[0].color, 0xe11d48);

  // Case 2: Service Charge 1000, Product Cost 500 -> Profit 500
  const profitPayload = buildConnectionCompletedEmbed(
    { ...baseCustomer, serviceCharge: 1000 },
    makeDist(1000, 500),
    fixedNow,
  );
  assert.ok(profitPayload.embeds[0].fields.some((f) => f.name === 'Service Charge' && f.value.includes('৳ 1,000')));
  assert.ok(profitPayload.embeds[0].fields.some((f) => f.name === 'Total Product Cost' && f.value.includes('৳ 500')));
  assert.ok(profitPayload.embeds[0].fields.some((f) => f.name === 'Profit / Loss' && f.value.includes('Profit ৳ 500')));
  assert.equal(profitPayload.embeds[0].color, 0x10b981);

  // Case 3: Equal -> Break-even
  const evenPayload = buildConnectionCompletedEmbed(
    { ...baseCustomer, serviceCharge: 800 },
    makeDist(800, 800),
    fixedNow,
  );
  assert.ok(
    evenPayload.embeds[0].fields.some((f) => f.name === 'Profit / Loss' && f.value.includes('Break-even (৳ 0)')),
  );
});

test('buildExpenseApprovedEmbed formats split funding breakdown clearly', () => {
  const fixedNow = new Date('2026-11-30T17:00:00.000Z');
  const splitApproved: ExpenseEntry = {
    id: 'exp-sp-1',
    requestId: 'EXP-261400',
    date: '2026-11-30',
    type: 'Daily',
    category: 'Technician Fuel & Transport',
    description: 'Split payout test',
    amount: 500,
    status: 'Distributed',
    fundingSource: 'Service Charge Pool',
    fundingSplits: [
      { source: 'Service Charge Pool', amount: 300, paymentMethod: 'Cash' },
      { source: 'Office Fund', amount: 200, paymentMethod: 'bKash' },
    ],
    paymentMethod: 'Cash',
    submittedBy: 'Rakibul Islam',
    distributedAt: '2026-11-30',
  };

  const payload = buildExpenseApprovedEmbed(splitApproved, 'Abu Bakkar Siddique', fixedNow);
  assert.ok(
    payload.embeds[0].fields.some(
      (f) =>
        f.name === 'Fund From' &&
        f.value.includes('Split: Service Charge Pool ৳ 300 + Office Fund ৳ 200'),
    ),
  );
});


