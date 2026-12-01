import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConnectionCompletedEmbed,
  buildExpenseApprovedEmbed,
  buildExpenseRequestEmbed,
  buildNewConnectionEmbed,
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
  assert.ok(
    newConn.embeds[0].fields.some(
      (f) => f.name === 'Total Payable' && f.value.includes('2,250'),
    ),
  );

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
  assert.ok(
    completed.embeds[0].fields.some(
      (f) => f.name === 'Materials Used' && f.value.includes('60m'),
    ),
  );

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
  assert.ok(
    approvedEmbed.embeds[0].fields.some(
      (f) => f.name === 'Fund From' && f.value.includes('Rakibul Islam'),
    ),
  );
  assert.ok(
    approvedEmbed.embeds[0].fields.some(
      (f) => f.name === 'Approved By' && f.value === 'Abu Bakkar Siddique',
    ),
  );

  const testEmbed = buildTestWebhookEmbed('expenseApproved', fixedNow);
  assert.equal(testEmbed.embeds[0].timestamp, fixedNow.toISOString());
  assert.ok(testEmbed.embeds[0].title.includes('Expense Approved Alert'));
});
