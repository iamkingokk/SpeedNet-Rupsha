import type {
  Customer,
  DiscordChannelConfig,
  DiscordEventKey,
  DiscordWebhookConfig,
  ExpenseEntry,
  ProductDistribution,
} from '../types/isp';
import {
  calculateRegistrationBill,
  formatFundingSourceLabel,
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

export function buildNewConnectionEmbed(
  customer: Customer,
  now: Date = new Date(),
): DiscordWebhookPayload {
  const bill = calculateRegistrationBill(
    customer.monthlyBill,
    customer.billingMonths,
    customer.serviceCharge,
  );
  const phoneLine = customer.alternateNumber
    ? `${customer.whatsappNumber} (Alt: ${customer.alternateNumber})`
    : customer.whatsappNumber;

  const fields: DiscordEmbedField[] = [
    { name: 'Work Order', value: customer.workOrderId, inline: true },
    { name: 'Customer Name', value: truncateText(customer.fullName, 120), inline: true },
    { name: 'Mobile / WhatsApp', value: truncateText(phoneLine, 120), inline: true },
    {
      name: 'Package',
      value: `${customer.packageName} (${customer.speedMbps} Mbps)`,
      inline: true,
    },
    {
      name: 'Monthly Bill',
      value: `${formatBdt(customer.monthlyBill)} × ${customer.billingMonths}m`,
      inline: true,
    },
    {
      name: 'Service Charge',
      value: formatBdt(customer.serviceCharge),
      inline: true,
    },
    {
      name: 'Total Payable',
      value: formatBdt(bill.grandTotal),
      inline: true,
    },
    {
      name: 'Scheduled Date',
      value: customer.connectionDate || 'To Be Scheduled',
      inline: true,
    },
    {
      name: 'Reference',
      value: truncateText(customer.reference || 'Direct', 100),
      inline: true,
    },
    {
      name: 'Address',
      value: truncateText(customer.address, 300),
      inline: false,
    },
    {
      name: 'Instant Time',
      value: formatInstantDhakaTime(now),
      inline: false,
    },
  ];

  return {
    username: 'SpeedNet Rupsha · New Connection',
    embeds: [
      {
        title: `New Connection Request — ${customer.workOrderId}`,
        description: `নতুন ইন্টারনেট কানেকশনের আবেদন জমা পড়েছে (${customer.fullName})।`,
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
): DiscordWebhookPayload {
  const materialsSummary = distribution
    ? [
        distribution.fiberMeters > 0
          ? `${distribution.fiberTypeName} (${distribution.fiberMeters}m)`
          : null,
        distribution.tjQty > 0
          ? `${distribution.tjName} ×${distribution.tjQty}`
          : null,
        distribution.patchCordQty > 0
          ? `${distribution.patchCordName} ×${distribution.patchCordQty}`
          : null,
      ]
        .filter(Boolean)
        .join(' · ') || 'Standard Installation'
    : 'Marked Completed via Status Manager';

  const serviceCharge =
    distribution?.serviceChargeCollected ?? customer.serviceCharge;

  const fields: DiscordEmbedField[] = [
    { name: 'Work Order', value: customer.workOrderId, inline: true },
    { name: 'Customer Name', value: truncateText(customer.fullName, 120), inline: true },
    { name: 'Mobile / WhatsApp', value: truncateText(customer.whatsappNumber, 120), inline: true },
    {
      name: 'Package',
      value: `${customer.packageName} (${customer.speedMbps} Mbps)`,
      inline: true,
    },
    {
      name: 'Service Charge',
      value: formatBdt(serviceCharge),
      inline: true,
    },
    {
      name: 'Completed Date',
      value: customer.completedAt || customer.connectionDate || now.toISOString().slice(0, 10),
      inline: true,
    },
    {
      name: 'Address',
      value: truncateText(customer.address, 300),
      inline: false,
    },
    {
      name: 'Materials Used',
      value: truncateText(materialsSummary, 300),
      inline: false,
    },
    {
      name: 'Instant Time',
      value: formatInstantDhakaTime(now),
      inline: false,
    },
  ];

  return {
    username: 'SpeedNet Rupsha · Connection Complete',
    embeds: [
      {
        title: `Connection Completed — ${customer.workOrderId}`,
        description: `কাস্টমারের ইন্টারনেট কানেকশন সফলভাবে সম্পন্ন হয়েছে (${customer.fullName})।`,
        color: 0x10b981,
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
  const submittedLine = expense.phone
    ? `${expense.submittedBy || 'Staff'} (${expense.phone})`
    : expense.submittedBy || 'Staff';

  const fields: DiscordEmbedField[] = [
    { name: 'Request ID', value: reqId, inline: true },
    { name: 'Amount', value: formatBdt(expense.amount), inline: true },
    { name: 'Expense Type', value: `${expense.type} Expense`, inline: true },
    { name: 'Category', value: truncateText(expense.category, 120), inline: true },
    { name: 'Payment Method', value: expense.paymentMethod, inline: true },
    { name: 'Expense Date', value: expense.date, inline: true },
    { name: 'Submitted By', value: truncateText(submittedLine, 160), inline: true },
    { name: 'Status', value: 'Pending Approval', inline: true },
    {
      name: 'Description',
      value: truncateText(expense.description, 400),
      inline: false,
    },
    {
      name: 'Instant Time',
      value: formatInstantDhakaTime(now),
      inline: false,
    },
  ];

  return {
    username: 'SpeedNet Rupsha · Expense Approval',
    embeds: [
      {
        title: `Expense Approval Request — ${reqId}`,
        description: `নতুন খরচের অনুমোদনের রিকোয়েস্ট জমা পড়েছে (${formatBdt(expense.amount)})।`,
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
  const fundLabel = formatFundingSourceLabel(
    expense.fundingSource,
    expense.fundedByName,
  );

  const fields: DiscordEmbedField[] = [
    { name: 'Request ID', value: reqId, inline: true },
    { name: 'Amount', value: formatBdt(expense.amount), inline: true },
    { name: 'Expense Type', value: `${expense.type} Expense`, inline: true },
    { name: 'Category', value: truncateText(expense.category, 120), inline: true },
    { name: 'Fund From', value: truncateText(fundLabel, 140), inline: true },
    { name: 'Payment Method', value: expense.paymentMethod, inline: true },
    {
      name: 'Submitted By',
      value: truncateText(expense.submittedBy || 'Office Staff', 140),
      inline: true,
    },
    {
      name: 'Approved By',
      value: truncateText(approvedBy || 'Admin', 140),
      inline: true,
    },
    {
      name: 'Description',
      value: truncateText(expense.description, 400),
      inline: false,
    },
    {
      name: 'Instant Time',
      value: formatInstantDhakaTime(now),
      inline: false,
    },
  ];

  return {
    username: 'SpeedNet Rupsha · Expense Approved',
    embeds: [
      {
        title: `Expense Approved & Distributed — ${reqId}`,
        description: `খরচ অনুমোদন ও ডিস্ট্রিবিউট সম্পন্ন হয়েছে (${formatBdt(expense.amount)} · ${fundLabel})।`,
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
        title: `Webhook Connected — ${meta.title}`,
        description: `${meta.titleBn} চ্যানেল সফলভাবে কানেক্ট হয়েছে। এখন থেকে এই ইভেন্টে ইনস্ট্যান্ট মেসেজ আসবে।`,
        color: meta.accentHex,
        fields: [
          { name: 'Channel', value: meta.title, inline: true },
          { name: 'Delivery Mode', value: 'Instant Real-Time', inline: true },
          { name: 'Instant Time', value: formatInstantDhakaTime(now), inline: false },
        ],
        footer: { text: 'SpeedNet Rupsha · Connection Test Verified' },
        timestamp: now.toISOString(),
      },
    ],
  };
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
