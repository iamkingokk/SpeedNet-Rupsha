import type {
  Customer,
  DiscordChannelConfig,
  DiscordEventKey,
  DiscordWebhookConfig,
  ExpenseEntry,
  MaterialCatalog,
  ProductDistribution,
} from '../types/isp';
import {
  calculateFiberMeters,
  calculateProductDistributionCosts,
  formatExpenseFundingLabel,
} from '../utils/calculations';

export interface DiscordEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface DiscordEmbed {
  title: string;
  description?: string;
  color: number;
  fields: DiscordEmbedField[];
  footer: { text: string };
  timestamp: string; // ISO UTC for native Discord live local time
}

export interface DiscordWebhookPayload {
  username: string;
  embeds: DiscordEmbed[];
}

export interface DiscordChannelMeta {
  key: DiscordEventKey;
  title: string;
  titleBn: string;
  triggerLabel: string;
  descriptionBn: string;
  accentHex: number;
}

export const DISCORD_CHANNEL_META: ReadonlyArray<DiscordChannelMeta> = [
  {
    key: 'newConnection',
    title: 'New Connection Alert',
    titleBn: 'নতুন কানেকশন আসলে মেসেজ',
    triggerLabel: 'Triggers instantly on Customer Registration',
    descriptionBn:
      'রেজিস্ট্রেশন ফর্ম থেকে নতুন কাস্টমার আবেদন সাবমিট হওয়ার সাথে সাথেই এই চ্যানেলে মেসেজ যাবে।',
    accentHex: 0x2563eb,
  },
  {
    key: 'connectionCompleted',
    title: 'Connection Complete Alert',
    titleBn: 'কানেকশন কমপ্লিট হয়ে গেলে মেসেজ',
    triggerLabel: 'Triggers instantly when Status becomes Completed',
    descriptionBn:
      'Status Manager বা Product Ledger থেকে কাস্টমারের কানেকশন Completed করার সাথে সাথেই মেসেজ যাবে।',
    accentHex: 0x10b981,
  },
  {
    key: 'expenseRequest',
    title: 'Expense Approval Request',
    titleBn: 'এক্সপেন্স এপ্রুভাল রিকোয়েস্ট মেসেজ',
    triggerLabel: 'Triggers instantly on New Pending Expense Entry',
    descriptionBn:
      'Expense Entry Form থেকে স্টাফ নতুন খরচের রিকোয়েস্ট সাবমিট করলেই এই চ্যানেলে মেসেজ যাবে।',
    accentHex: 0xf59e0b,
  },
  {
    key: 'expenseApproved',
    title: 'Expense Approved Alert',
    titleBn: 'এক্সপেন্স এপ্রুভ হয়ে গেলে মেসেজ',
    triggerLabel: 'Triggers instantly when Expense is Approved & Distributed',
    descriptionBn:
      'Expense Approval থেকে খরচ অনুমোদন ও ফান্ড ডিস্ট্রিবিউট হওয়ার সাথে সাথেই এই চ্যানেলে মেসেজ যাবে।',
    accentHex: 0x059669,
  },
];

const ALLOWED_DISCORD_HOSTS = new Set([
  'discord.com',
  'discordapp.com',
  'ptb.discord.com',
  'canary.discord.com',
]);

const DISCORD_WEBHOOK_PATH_RE =
  /^\/api\/webhooks\/\d{15,22}\/[A-Za-z0-9._-]{20,160}\/?$/;

export function createEmptyDiscordChannelConfig(): DiscordChannelConfig {
  return {
    url: '',
    enabled: false,
    lastSentAt: null,
    lastStatus: null,
    lastError: null,
  };
}

export function createDefaultDiscordWebhookConfig(): DiscordWebhookConfig {
  return {
    newConnection: createEmptyDiscordChannelConfig(),
    connectionCompleted: createEmptyDiscordChannelConfig(),
    expenseRequest: createEmptyDiscordChannelConfig(),
    expenseApproved: createEmptyDiscordChannelConfig(),
  };
}

export function normalizeDiscordWebhookConfig(
  raw?: Partial<DiscordWebhookConfig> | null,
): DiscordWebhookConfig {
  const base = createDefaultDiscordWebhookConfig();
  if (!raw || typeof raw !== 'object') return base;

  const keys: DiscordEventKey[] = [
    'newConnection',
    'connectionCompleted',
    'expenseRequest',
    'expenseApproved',
  ];

  for (const key of keys) {
    const ch = raw[key];
    if (ch && typeof ch === 'object') {
      const url = typeof ch.url === 'string' ? ch.url.trim() : '';
      const validation = url ? validateDiscordWebhookUrl(url) : null;
      base[key] = {
        url: validation?.valid && validation.normalizedUrl ? validation.normalizedUrl : '',
        enabled: Boolean(ch.enabled) && Boolean(validation?.valid),
        lastSentAt: typeof ch.lastSentAt === 'string' ? ch.lastSentAt : null,
        lastStatus:
          ch.lastStatus === 'ok' || ch.lastStatus === 'error'
            ? ch.lastStatus
            : null,
        lastError: typeof ch.lastError === 'string' ? ch.lastError : null,
      };
    }
  }

  return base;
}

export function validateDiscordWebhookUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Please paste a Discord Webhook URL.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      error:
        'Invalid URL format. Paste a Discord Webhook URL like https://discord.com/api/webhooks/...',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      error: 'Discord Webhook URL must start with https://',
    };
  }

  if (parsed.username || parsed.password || parsed.port) {
    return {
      valid: false,
      error: 'Webhook URL must not contain embedded credentials or custom ports.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_DISCORD_HOSTS.has(host)) {
    return {
      valid: false,
      error:
        'Only official Discord Webhook URLs (discord.com / discordapp.com) are allowed.',
    };
  }

  if (!DISCORD_WEBHOOK_PATH_RE.test(parsed.pathname)) {
    return {
      valid: false,
      error:
        'Webhook path must match /api/webhooks/<webhook-id>/<webhook-token>.',
    };
  }

  const cleanPath = parsed.pathname.replace(/\/$/, '');
  return {
    valid: true,
    normalizedUrl: `https://${host}${cleanPath}`,
  };
}

export function formatInstantDhakaTime(date: Date = new Date()): string {
  try {
    const formatted = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(date);
    return `${formatted} (BST)`;
  } catch {
    return date.toISOString();
  }
}

function formatBdt(amount: number): string {
  const num = Number.isFinite(amount) ? amount : 0;
  return `৳ ${num.toLocaleString('en-BD')}`;
}

function truncateText(text: string | undefined | null, max = 900): string {
  const clean = (text || '').trim();
  if (!clean) return '—';
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return 'To Be Scheduled';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return iso;
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const day = String(Number(match[3]));
  return `${day} ${months[monthIdx] || match[2]} ${year}`;
}

function formatPackageNameOnly(customer: Customer): string {
  const pkg = customer.packageName.trim();
  return /mbps/i.test(pkg) ? pkg : `${pkg} (${customer.speedMbps} Mbps)`;
}

function formatFundColorDot(
  fundingSource?: ExpenseEntry['fundingSource'] | null,
): string {
  if (fundingSource === 'Service Charge Pool') return '🟣';
  if (fundingSource === 'Office Fund' || fundingSource === 'Business Cash') return '🔵';
  if (fundingSource === 'Loan Fund') return '🟡';
  if (fundingSource === 'Employee Pocket') return '🟠';
  return '⚪';
}

export function buildNewConnectionEmbed(
  customer: Customer,
  now: Date = new Date(),
): DiscordWebhookPayload {
  const fields: DiscordEmbedField[] = [
    { name: 'Work Order', value: `\`${customer.workOrderId}\``, inline: true },
    { name: 'Customer', value: truncateText(customer.fullName, 60), inline: true },
    { name: 'Package', value: `🔵 ${formatPackageNameOnly(customer)}`, inline: true },
    { name: 'Mobile', value: truncateText(customer.whatsappNumber, 30), inline: true },
    {
      name: 'Alternate Mobile',
      value: customer.alternateNumber?.trim()
        ? truncateText(customer.alternateNumber, 30)
        : '—',
      inline: true,
    },
    {
      name: 'Reference',
      value: truncateText(customer.reference || 'Direct', 40),
      inline: true,
    },
    {
      name: 'Monthly Bill',
      value: `${formatBdt(customer.monthlyBill)} / mo`,
      inline: true,
    },
    {
      name: 'Service Charge',
      value: `🟢 **${formatBdt(customer.serviceCharge)}**`,
      inline: true,
    },
    {
      name: 'Schedule Date',
      value: formatShortDate(customer.connectionDate),
      inline: true,
    },
    {
      name: 'Address',
      value: truncateText(customer.address, 220),
      inline: false,
    },
    {
      name: 'Application Date',
      value: formatShortDate(customer.applicationDate),
      inline: true,
    },
    {
      name: 'Instant Time',
      value: `🕒 ${formatInstantDhakaTime(now)}`,
      inline: true,
    },
  ];

  return {
    username: 'SpeedNet Rupsha · New Connection',
    embeds: [
      {
        title: `🔵 New Connection Request — ${customer.workOrderId}`,
        description: 'New broadband connection order submitted & queued for installation.',
        color: 0x2563eb,
        fields,
        footer: { text: 'SpeedNet Rupsha Operations · Instant Alert' },
        timestamp: now.toISOString(),
      },
    ],
  };
}

export function buildConnectionCompletedEmbed(
  customer: Customer,
  distribution?: ProductDistribution | null,
  now: Date = new Date(),
  catalog?: MaterialCatalog,
): DiscordWebhookPayload {
  let serviceCharge = customer.serviceCharge;
  let totalProductCost = 0;
  let fiberText = '';
  let tjText = '';
  let patchCordText = '';

  if (distribution) {
    serviceCharge = distribution.serviceChargeCollected;
    totalProductCost = distribution.totalMaterialCost;
    if (distribution.fiberMeters > 0) {
      fiberText = `${distribution.fiberTypeName} · ${distribution.fiberMeters}m (${formatBdt(distribution.cableCost)})`;
    }
    if (distribution.tjQty > 0) {
      tjText = `${distribution.tjName} ×${distribution.tjQty}`;
    }
    if (distribution.patchCordQty > 0) {
      patchCordText = `${distribution.patchCordName} ×${distribution.patchCordQty}`;
    }
  } else if (customer.preAssignedMaterials && catalog) {
    const pre = customer.preAssignedMaterials;
    const meters = calculateFiberMeters(
      pre.fiberMeters,
      pre.startReading,
      pre.endReading,
    );
    const calc = calculateProductDistributionCosts(
      {
        fiberTypeId: pre.fiberTypeId,
        fiberMeters: meters,
        tjTypeId: pre.tjTypeId,
        tjQty: pre.tjQty,
        patchCordTypeId: pre.patchCordTypeId,
        patchCordQty: pre.patchCordQty,
        serviceChargeCollected: customer.serviceCharge,
      },
      catalog,
    );
    totalProductCost = calc.totalMaterialCost;
    if (meters > 0) {
      fiberText = `${calc.fiberTypeName} · ${meters}m (${formatBdt(calc.cableCost)})`;
    }
    if (pre.tjQty > 0 && pre.tjTypeId !== 'none') {
      tjText = `${calc.tjName} ×${pre.tjQty}`;
    }
    if (pre.patchCordQty > 0 && pre.patchCordTypeId !== 'none') {
      patchCordText = `${calc.patchCordName} ×${pre.patchCordQty}`;
    }
  }

  const netProfitLoss = Math.round((serviceCharge - totalProductCost) * 100) / 100;
  const profitLossText =
    netProfitLoss > 0
      ? `🟢 **Profit ${formatBdt(netProfitLoss)}**`
      : netProfitLoss < 0
        ? `🔴 **Loss ${formatBdt(Math.abs(netProfitLoss))}**`
        : '⚪ **Break-even (৳ 0)**';
  const embedColor = netProfitLoss < 0 ? 0xe11d48 : 0x10b981;
  const titleDot = netProfitLoss < 0 ? '🔴' : '🟢';

  const fields: DiscordEmbedField[] = [
    { name: 'Work Order', value: `\`${customer.workOrderId}\``, inline: true },
    { name: 'Customer', value: truncateText(customer.fullName, 60), inline: true },
    { name: 'Mobile', value: truncateText(customer.whatsappNumber, 30), inline: true },
    { name: 'Package', value: `🔵 ${formatPackageNameOnly(customer)}`, inline: true },
    {
      name: 'Monthly Bill',
      value: `${formatBdt(customer.monthlyBill)} / mo`,
      inline: true,
    },
    {
      name: 'Completed Date',
      value: formatShortDate(
        customer.completedAt || customer.connectionDate || now.toISOString().slice(0, 10),
      ),
      inline: true,
    },
    {
      name: 'Service Charge',
      value: `🔵 **${formatBdt(serviceCharge)}**`,
      inline: true,
    },
    {
      name: 'Total Product Cost',
      value: `🟠 **${formatBdt(totalProductCost)}**`,
      inline: true,
    },
    {
      name: 'Profit / Loss',
      value: profitLossText,
      inline: true,
    },
    {
      name: 'Address',
      value: truncateText(customer.address, 220),
      inline: false,
    },
  ];

  if (fiberText) {
    fields.push({ name: 'Fiber Cable', value: fiberText, inline: false });
  }
  if (tjText) {
    fields.push({ name: 'TJ Box', value: tjText, inline: true });
  }
  if (patchCordText) {
    fields.push({ name: 'Patch Cord', value: patchCordText, inline: true });
  }

  fields.push({
    name: 'Instant Time',
    value: `🕒 ${formatInstantDhakaTime(now)}`,
    inline: false,
  });

  return {
    username: 'SpeedNet Rupsha · Connection Complete',
    embeds: [
      {
        title: `${titleDot} Connection Completed — ${customer.workOrderId}`,
        description:
          'Broadband installation completed with product cost & profit/loss summary.',
        color: embedColor,
        fields,
        footer: { text: 'SpeedNet Rupsha Operations · Instant Alert' },
        timestamp: now.toISOString(),
      },
    ],
  };
}

export function buildExpenseRequestEmbed(
  expense: ExpenseEntry,
  now: Date = new Date(),
): DiscordWebhookPayload {
  const reqId = expense.requestId || expense.id;
  const fields: DiscordEmbedField[] = [
    { name: 'Request ID', value: `\`${reqId}\``, inline: true },
    { name: 'Status', value: '🟡 **Pending Approval**', inline: true },
    { name: 'Amount', value: `🟠 **${formatBdt(expense.amount)}**`, inline: true },
    { name: 'Expense Type', value: `${expense.type} Expense`, inline: true },
    { name: 'Payment Method', value: expense.paymentMethod, inline: true },
    { name: 'Expense Date', value: formatShortDate(expense.date), inline: true },
    {
      name: 'Category',
      value: `🟣 ${truncateText(expense.category, 100)}`,
      inline: false,
    },
    {
      name: 'Submitted By',
      value: truncateText(
        expense.phone?.trim()
          ? `${expense.submittedBy || 'Staff'} · ${expense.phone}`
          : expense.submittedBy || 'Staff',
        120,
      ),
      inline: false,
    },
    {
      name: 'Description',
      value: truncateText(expense.description, 240),
      inline: false,
    },
    {
      name: 'Instant Time',
      value: `🕒 ${formatInstantDhakaTime(now)}`,
      inline: false,
    },
  ];

  return {
    username: 'SpeedNet Rupsha · Expense Approval',
    embeds: [
      {
        title: `🟡 Expense Approval Request — ${reqId}`,
        description: 'New staff expense voucher submitted and awaiting admin approval.',
        color: 0xf59e0b,
        fields,
        footer: { text: 'SpeedNet Rupsha Treasury · Instant Alert' },
        timestamp: now.toISOString(),
      },
    ],
  };
}

export function buildExpenseApprovedEmbed(
  expense: ExpenseEntry,
  approvedBy: string,
  now: Date = new Date(),
): DiscordWebhookPayload {
  const reqId = expense.requestId || expense.id;
  const fundLabel = formatExpenseFundingLabel(expense);
  const isSplit = Boolean(expense.fundingSplits && expense.fundingSplits.length > 1);
  const fundDot = isSplit ? '🟣' : formatFundColorDot(expense.fundingSource);

  const fields: DiscordEmbedField[] = [
    { name: 'Request ID', value: `\`${reqId}\``, inline: true },
    { name: 'Status', value: '🟢 **Approved & Paid**', inline: true },
    { name: 'Amount', value: `🟢 **${formatBdt(expense.amount)}**`, inline: true },
    { name: 'Expense Type', value: `${expense.type} Expense`, inline: true },
    { name: 'Payment Method', value: expense.paymentMethod, inline: true },
    { name: 'Expense Date', value: formatShortDate(expense.date), inline: true },
    {
      name: 'Fund From',
      value: `${fundDot} **${truncateText(fundLabel, 100)}**`,
      inline: false,
    },
    {
      name: 'Submitted By',
      value: truncateText(expense.submittedBy || 'Office Staff', 60),
      inline: true,
    },
    {
      name: 'Approved By',
      value: `🟢 ${truncateText(approvedBy || 'Admin', 60)}`,
      inline: true,
    },
    {
      name: 'Category',
      value: `🟣 ${truncateText(expense.category, 100)}`,
      inline: false,
    },
    {
      name: 'Description',
      value: truncateText(expense.description, 240),
      inline: false,
    },
    {
      name: 'Instant Time',
      value: `🕒 ${formatInstantDhakaTime(now)}`,
      inline: false,
    },
  ];

  return {
    username: 'SpeedNet Rupsha · Expense Approved',
    embeds: [
      {
        title: `🟢 Expense Approved & Distributed — ${reqId}`,
        description: 'Expense voucher approved and disbursed from treasury.',
        color: 0x059669,
        fields,
        footer: { text: 'SpeedNet Rupsha Treasury · Instant Alert' },
        timestamp: now.toISOString(),
      },
    ],
  };
}

export function buildTestWebhookEmbed(
  eventKey: DiscordEventKey,
  now: Date = new Date(),
): DiscordWebhookPayload {
  const meta =
    DISCORD_CHANNEL_META.find((m) => m.key === eventKey) ||
    DISCORD_CHANNEL_META[0];

  return {
    username: `SpeedNet Rupsha · ${meta.title}`,
    embeds: [
      {
        title: `🟢 Webhook Connected — ${meta.title}`,
        description: `Instant real-time Discord notifications are now active for **${meta.title}**.`,
        color: meta.accentHex,
        fields: [
          { name: 'Channel', value: meta.title, inline: true },
          { name: 'Delivery Mode', value: '🔵 Instant Real-Time', inline: true },
          { name: 'Status', value: '🟢 Connected', inline: true },
          {
            name: 'Instant Time',
            value: `🕒 ${formatInstantDhakaTime(now)}`,
            inline: false,
          },
        ],
        footer: { text: 'SpeedNet Rupsha · Connection Test Verified' },
        timestamp: now.toISOString(),
      },
    ],
  };
}

export interface DiscordPreviewContext {
  customers: Customer[];
  distributions: ProductDistribution[];
  expenses: ExpenseEntry[];
  catalog?: MaterialCatalog;
  approverName?: string;
}

export function buildPreviewPayloadForChannel(
  eventKey: DiscordEventKey,
  ctx: DiscordPreviewContext,
  now: Date = new Date(),
): DiscordWebhookPayload {
  const sampleDate = now.toISOString().slice(0, 10);

  if (eventKey === 'newConnection') {
    const customer: Customer = ctx.customers[0] ?? {
      id: 'preview-cust-1',
      workOrderId: 'WO-261199',
      fullName: 'Mahmudul Hasan',
      whatsappNumber: '01715442210',
      alternateNumber: '01911223344',
      address: 'House 14, Rupsha Stand Road, Khulna',
      packageId: 'super-50',
      packageName: 'Super 50 Mbps',
      speedMbps: 50,
      monthlyBill: 525,
      billingMonths: 1,
      connectionDate: sampleDate,
      applicationDate: sampleDate,
      serviceCharge: 1200,
      reference: 'Direct Walk-in',
      status: 'Pending',
    };
    return buildNewConnectionEmbed(customer, now);
  }

  if (eventKey === 'connectionCompleted') {
    const completedCustomer: Customer =
      ctx.customers.find((c) => c.status === 'Completed') ??
      ctx.customers[0] ?? {
        id: 'preview-cust-2',
        workOrderId: 'WO-261105',
        fullName: 'Nusrat Jahan',
        whatsappNumber: '01612445566',
        address: 'House 8, Tutpara Main Road, Khulna',
        packageId: 'turbo-100',
        packageName: 'Turbo 100 Mbps',
        speedMbps: 100,
        monthlyBill: 1050,
        billingMonths: 1,
        connectionDate: sampleDate,
        applicationDate: sampleDate,
        serviceCharge: 1500,
        status: 'Completed',
        completedAt: sampleDate,
      };
    const matchedDist =
      ctx.distributions.find((d) => d.customerId === completedCustomer.id) ??
      ctx.distributions[0] ??
      null;
    return buildConnectionCompletedEmbed(
      {
        ...completedCustomer,
        status: 'Completed',
        completedAt: completedCustomer.completedAt || sampleDate,
      },
      matchedDist,
      now,
      ctx.catalog,
    );
  }

  if (eventKey === 'expenseRequest') {
    const pendingExpense: ExpenseEntry =
      ctx.expenses.find((e) => e.status === 'Pending') ??
      ctx.expenses[0] ?? {
        id: 'preview-exp-1',
        requestId: 'EXP-261109',
        date: sampleDate,
        type: 'Daily',
        category: 'Technician Fuel & Transport',
        description: 'Emergency bike fuel & bridge toll for Bagmara zone fault repair',
        amount: 420,
        status: 'Pending',
        fundingSource: null,
        paymentMethod: 'Cash',
        submittedBy: 'Rakibul Islam (Field Technician)',
        distributedAt: null,
      };
    return buildExpenseRequestEmbed(pendingExpense, now);
  }

  const approvedExpense: ExpenseEntry =
    ctx.expenses.find((e) => e.status === 'Distributed') ??
    ctx.expenses[0] ?? {
      id: 'preview-exp-2',
      requestId: 'EXP-261101',
      date: sampleDate,
      type: 'Daily',
      category: 'Technician Fuel & Transport',
      description: 'Field technician motorcycle fuel for Rupsha zone drops',
      amount: 650,
      status: 'Distributed',
      fundingSource: 'Service Charge Pool',
      paymentMethod: 'Cash',
      submittedBy: 'Rakibul Islam',
      distributedAt: sampleDate,
    };

  return buildExpenseApprovedEmbed(
    {
      ...approvedExpense,
      status: 'Distributed',
      fundingSource: approvedExpense.fundingSource ?? 'Office Fund',
    },
    ctx.approverName || 'Abu Bakkar Siddique',
    now,
  );
}

export async function sendDiscordWebhook(
  rawUrl: string,
  payload: DiscordWebhookPayload,
): Promise<{ ok: boolean; status?: number; error?: string }> {
  const validation = validateDiscordWebhookUrl(rawUrl);
  if (!validation.valid || !validation.normalizedUrl) {
    return {
      ok: false,
      error: validation.error || 'Invalid Discord Webhook URL.',
    };
  }

  try {
    const res = await fetch(validation.normalizedUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      return { ok: true, status: res.status };
    }

    if (res.status === 401 || res.status === 404) {
      return {
        ok: false,
        status: res.status,
        error: `Discord rejected the webhook (HTTP ${res.status}). Check that the webhook still exists in your Discord channel.`,
      };
    }

    if (res.status === 429) {
      return {
        ok: false,
        status: res.status,
        error: 'Discord rate limit reached (HTTP 429). Please wait a few seconds and retry.',
      };
    }

    return {
      ok: false,
      status: res.status,
      error: `Discord returned HTTP ${res.status}.`,
    };
  } catch {
    return {
      ok: false,
      error:
        'Network error while sending to Discord. Check internet access or browser extensions blocking discord.com.',
    };
  }
}
