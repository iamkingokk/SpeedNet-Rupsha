import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  HelpCircle,
  Link2,
  Link2Off,
  Receipt,
  RefreshCw,
  Send,
  Trash2,
  UserCheck,
  UserPlus,
  Webhook,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import {
  DISCORD_CHANNEL_META,
  formatInstantDhakaTime,
  type DiscordChannelMeta,
} from '../../services/discordWebhook';
import type { DiscordEventKey } from '../../types/isp';

const CHANNEL_ICON_MAP: Record<
  DiscordEventKey,
  { Icon: React.FC<{ className?: string }>; iconTone: string }
> = {
  newConnection: {
    Icon: UserPlus,
    iconTone: 'bg-blue-600/10 text-blue-700 border-blue-200/70',
  },
  connectionCompleted: {
    Icon: UserCheck,
    iconTone: 'bg-emerald-600/10 text-emerald-700 border-emerald-200/70',
  },
  expenseRequest: {
    Icon: Receipt,
    iconTone: 'bg-amber-600/10 text-amber-700 border-amber-200/70',
  },
  expenseApproved: {
    Icon: ClipboardCheck,
    iconTone: 'bg-teal-600/10 text-teal-700 border-teal-200/70',
  },
};

interface ChannelFeedback {
  kind: 'success' | 'error';
  text: string;
}

export const DiscordWebhookPage: React.FC = () => {
  const {
    discordConfig,
    discordLogs,
    saveDiscordChannelUrl,
    toggleDiscordChannel,
    disconnectDiscordChannel,
    testDiscordChannel,
    clearDiscordLogs,
    canPerform,
  } = useIspStore();

  const canEdit =
    canPerform('discordWebhooks', 'edit') ||
    canPerform('discordWebhooks', 'add');

  const [draftUrls, setDraftUrls] = useState<Record<DiscordEventKey, string>>({
    newConnection: discordConfig.newConnection.url,
    connectionCompleted: discordConfig.connectionCompleted.url,
    expenseRequest: discordConfig.expenseRequest.url,
    expenseApproved: discordConfig.expenseApproved.url,
  });

  const [revealed, setRevealed] = useState<Record<DiscordEventKey, boolean>>({
    newConnection: !discordConfig.newConnection.url,
    connectionCompleted: !discordConfig.connectionCompleted.url,
    expenseRequest: !discordConfig.expenseRequest.url,
    expenseApproved: !discordConfig.expenseApproved.url,
  });

  const [testingKey, setTestingKey] = useState<DiscordEventKey | null>(null);
  const [feedbackMap, setFeedbackMap] = useState<
    Partial<Record<DiscordEventKey, ChannelFeedback>>
  >({});
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    setDraftUrls({
      newConnection: discordConfig.newConnection.url,
      connectionCompleted: discordConfig.connectionCompleted.url,
      expenseRequest: discordConfig.expenseRequest.url,
      expenseApproved: discordConfig.expenseApproved.url,
    });
  }, [
    discordConfig.newConnection.url,
    discordConfig.connectionCompleted.url,
    discordConfig.expenseRequest.url,
    discordConfig.expenseApproved.url,
  ]);

  const stats = useMemo(() => {
    const keys: DiscordEventKey[] = [
      'newConnection',
      'connectionCompleted',
      'expenseRequest',
      'expenseApproved',
    ];
    let connected = 0;
    let active = 0;
    for (const k of keys) {
      if (discordConfig[k].url) {
        connected += 1;
        if (discordConfig[k].enabled) active += 1;
      }
    }
    const sent = discordLogs.filter((l) => l.status === 'sent').length;
    const failed = discordLogs.filter((l) => l.status === 'failed').length;
    return { connected, active, sent, failed };
  }, [discordConfig, discordLogs]);

  const setChannelFeedback = (
    key: DiscordEventKey,
    fb: ChannelFeedback | null,
  ) => {
    setFeedbackMap((prev) => {
      const next = { ...prev };
      if (!fb) {
        delete next[key];
      } else {
        next[key] = fb;
      }
      return next;
    });
  };

  const handleSaveChannel = (e: React.FormEvent, meta: DiscordChannelMeta) => {
    e.preventDefault();
    if (!canEdit) {
      setChannelFeedback(meta.key, {
        kind: 'error',
        text: 'Your role does not have permission to edit Discord Webhook URLs.',
      });
      return;
    }

    const res = saveDiscordChannelUrl(meta.key, draftUrls[meta.key], true);
    if (!res.ok) {
      setChannelFeedback(meta.key, {
        kind: 'error',
        text: res.error || 'Please paste a valid Discord Webhook URL.',
      });
      return;
    }

    setRevealed((prev) => ({ ...prev, [meta.key]: false }));
    setChannelFeedback(meta.key, {
      kind: 'success',
      text: `${meta.title} connected & active — instant Discord notifications enabled.`,
    });
  };

  const handleSendTest = async (meta: DiscordChannelMeta) => {
    setChannelFeedback(meta.key, null);
    setTestingKey(meta.key);
    try {
      const urlToTest = draftUrls[meta.key].trim() || discordConfig[meta.key].url;
      const res = await testDiscordChannel(meta.key, urlToTest);
      if (res.ok) {
        setChannelFeedback(meta.key, {
          kind: 'success',
          text: `Test alert sent instantly to Discord (${formatInstantDhakaTime()}).`,
        });
      } else {
        setChannelFeedback(meta.key, {
          kind: 'error',
          text: res.error || 'Failed to deliver test alert to Discord.',
        });
      }
    } finally {
      setTestingKey(null);
    }
  };

  const handleDisconnect = (meta: DiscordChannelMeta) => {
    if (!canEdit) return;
    disconnectDiscordChannel(meta.key);
    setDraftUrls((prev) => ({ ...prev, [meta.key]: '' }));
    setRevealed((prev) => ({ ...prev, [meta.key]: true }));
    setChannelFeedback(meta.key, {
      kind: 'success',
      text: `${meta.title} disconnected. No messages will be sent to this channel.`,
    });
  };

  const getChannelTitle = (key: DiscordEventKey) =>
    DISCORD_CHANNEL_META.find((m) => m.key === key)?.title || key;

  return (
    <div className="space-y-5">
      {/* Header Panel */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="w-11 h-11 rounded-2xl bg-indigo-600/12 border border-indigo-200/80 text-indigo-700 flex items-center justify-center shrink-0">
              <Webhook className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
                Integrations · Instant Discord Alerts
              </p>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
                Discord Webhook Notifications
              </h1>
              <p className="font-bengali text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                প্রতিটি ইভেন্টের জন্য আলাদা আলাদা Discord Webhook URL পেস্ট করে কানেক্ট করুন —
                নতুন কানেকশন, কানেকশন কমপ্লিট, এক্সপেন্স রিকোয়েস্ট ও এপ্রুভ হওয়ার সাথে সাথেই
                ইনস্ট্যান্ট মেসেজ যাবে
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              aria-expanded={showGuide}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 glass-btn-secondary cursor-pointer whitespace-nowrap"
            >
              <HelpCircle className="w-4 h-4 text-indigo-600" aria-hidden="true" />
              {showGuide ? 'Hide Setup Guide' : 'How to Get Webhook URL'}
            </button>
          </div>
        </div>

        {/* Clean 3-column summary strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5 pt-4 border-t border-slate-200/70">
          <div className="rounded-2xl glass-subpanel px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Active Channels
            </p>
            <p
              data-testid="discord-active-count"
              className="font-mono text-xl font-bold text-slate-900 tabular-nums mt-0.5"
            >
              {stats.active} / 4
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {stats.connected} URL{stats.connected === 1 ? '' : 's'} saved across separate channels
            </p>
          </div>

          <div className="rounded-2xl glass-subpanel px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Delivery Timing
            </p>
            <p className="text-xl font-bold text-indigo-700 mt-0.5">
              Instant Live
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Real-time dispatch with Bangladesh time (Asia/Dhaka)
            </p>
          </div>

          <div className="rounded-2xl glass-subpanel px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Session Delivery Status
            </p>
            <p className="font-mono text-xl font-bold text-slate-900 tabular-nums mt-0.5">
              {stats.sent} Sent
              {stats.failed > 0 && (
                <span className="text-rose-600 text-sm font-semibold ml-2">
                  · {stats.failed} Failed
                </span>
              )}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Every message runs directly to your Discord channel
            </p>
          </div>
        </div>

        {showGuide && (
          <div className="mt-4 rounded-2xl bg-indigo-50/75 border border-indigo-200/80 p-4 text-xs text-slate-700 space-y-2">
            <p className="font-bold text-indigo-950">
              How to create separate Discord Webhook URLs (1-minute setup):
            </p>
            <ol className="list-decimal list-inside space-y-1 text-slate-700 leading-relaxed">
              <li>
                Open your Discord Server and go to the target channel (for example{' '}
                <span className="font-mono font-semibold">#new-connection</span>,{' '}
                <span className="font-mono font-semibold">#connection-complete</span>,{' '}
                <span className="font-mono font-semibold">#expense-approval</span>,{' '}
                <span className="font-mono font-semibold">#expense-approved</span>).
              </li>
              <li>
                Click <strong>Edit Channel (Gear Icon)</strong> →{' '}
                <strong>Integrations</strong> → <strong>Webhooks</strong> →{' '}
                <strong>New Webhook</strong> → <strong>Copy Webhook URL</strong>.
              </li>
              <li>
                Paste each URL into its matching card below, click{' '}
                <strong>Save &amp; Connect</strong>, and press{' '}
                <strong>Send Test</strong> to confirm instant arrival in Discord.
              </li>
            </ol>
          </div>
        )}
      </section>

      {/* 4 Separate Discord Channel Cards */}
      <section
        aria-label="Discord Webhook Channels"
        className="grid grid-cols-1 xl:grid-cols-2 gap-4"
      >
        {DISCORD_CHANNEL_META.map((meta) => {
          const channel = discordConfig[meta.key];
          const isSaved = Boolean(channel.url);
          const isActive = isSaved && channel.enabled;
          const draft = draftUrls[meta.key] ?? '';
          const isDirty = draft.trim() !== channel.url;
          const isTesting = testingKey === meta.key;
          const feedback = feedbackMap[meta.key];
          const { Icon, iconTone } = CHANNEL_ICON_MAP[meta.key];
          const inputId = `discord-url-${meta.key}`;
          const toggleId = `discord-toggle-${meta.key}`;

          return (
            <form
              key={meta.key}
              onSubmit={(e) => handleSaveChannel(e, meta)}
              data-testid={`discord-card-${meta.key}`}
              className="glass-panel rounded-3xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3.5">
                {/* Card Title & Active Toggle */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${iconTone}`}
                    >
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-slate-900 leading-snug">
                        {meta.title}
                      </h2>
                      <p className="font-bengali text-xs font-medium text-slate-600 mt-0.5">
                        {meta.titleBn}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      data-testid={`discord-status-${meta.key}`}
                      className={`text-[11px] font-semibold ${
                        isActive
                          ? 'text-emerald-700'
                          : isSaved
                            ? 'text-amber-700'
                            : 'text-slate-400'
                      }`}
                    >
                      {isActive
                        ? 'Connected'
                        : isSaved
                          ? 'Paused'
                          : 'Not Connected'}
                    </span>

                    {isSaved && (
                      <label
                        htmlFor={toggleId}
                        className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer select-none pl-2 border-l border-slate-200"
                      >
                        <input
                          id={toggleId}
                          type="checkbox"
                          checked={channel.enabled}
                          disabled={!canEdit}
                          onChange={(e) => {
                            toggleDiscordChannel(meta.key, e.target.checked);
                            setChannelFeedback(meta.key, {
                              kind: 'success',
                              text: e.target.checked
                                ? `${meta.title} resumed — instant messages active.`
                                : `${meta.title} paused — URL kept saved.`,
                            });
                          }}
                          className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        />
                        <span>Live</span>
                      </label>
                    )}
                  </div>
                </div>

                {/* Trigger Explanation */}
                <div className="rounded-xl glass-subpanel px-3.5 py-2.5 space-y-0.5">
                  <p className="text-[11px] font-semibold text-slate-700 flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-indigo-600 shrink-0" aria-hidden="true" />
                    <span>{meta.triggerLabel}</span>
                  </p>
                  <p className="font-bengali text-[11px] text-slate-500 leading-relaxed">
                    {meta.descriptionBn}
                  </p>
                </div>

                {/* Webhook URL Input */}
                <div>
                  <label
                    htmlFor={inputId}
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    {meta.title} Webhook URL
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id={inputId}
                      type={revealed[meta.key] ? 'url' : 'password'}
                      value={draft}
                      disabled={!canEdit}
                      onChange={(e) => {
                        setDraftUrls((prev) => ({
                          ...prev,
                          [meta.key]: e.target.value,
                        }));
                        if (feedback?.kind === 'error') {
                          setChannelFeedback(meta.key, null);
                        }
                      }}
                      placeholder="https://discord.com/api/webhooks/..."
                      autoComplete="off"
                      spellCheck={false}
                      className="w-full pl-3.5 pr-10 py-2.5 text-xs rounded-xl glass-input font-mono text-slate-800 placeholder:text-slate-400"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setRevealed((prev) => ({
                          ...prev,
                          [meta.key]: !prev[meta.key],
                        }))
                      }
                      aria-label={
                        revealed[meta.key]
                          ? `Hide ${meta.title} webhook URL`
                          : `Show ${meta.title} webhook URL`
                      }
                      className="absolute right-2.5 p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                    >
                      {revealed[meta.key] ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Inline Validation / Test Feedback */}
                {feedback && (
                  <div
                    role={feedback.kind === 'error' ? 'alert' : 'status'}
                    className={`rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-start gap-2 border ${
                      feedback.kind === 'error'
                        ? 'bg-rose-50/90 border-rose-200 text-rose-900'
                        : 'bg-emerald-50/90 border-emerald-200 text-emerald-900'
                    }`}
                  >
                    {feedback.kind === 'error' ? (
                      <AlertCircle
                        className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <CheckCircle2
                        className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                    <span>{feedback.text}</span>
                  </div>
                )}

                {!feedback && channel.lastStatus === 'error' && channel.lastError && (
                  <p className="text-[11px] text-rose-700 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Last delivery error: {channel.lastError}</span>
                  </p>
                )}
              </div>

              {/* Card Footer Actions */}
              <div className="pt-3 border-t border-slate-200/70 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={!canEdit || !draft.trim()}
                    data-testid={`discord-save-${meta.key}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white glass-btn-primary rounded-xl disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                    {isSaved && !isDirty ? 'Connected' : 'Save & Connect'}
                  </button>

                  <button
                    type="button"
                    disabled={(!draft.trim() && !isSaved) || isTesting}
                    onClick={() => handleSendTest(meta)}
                    data-testid={`discord-test-${meta.key}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 glass-btn-secondary rounded-xl disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    {isTesting ? (
                      <RefreshCw
                        className="w-3.5 h-3.5 animate-spin text-indigo-600"
                        aria-hidden="true"
                      />
                    ) : (
                      <Send className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                    )}
                    {isTesting ? 'Sending...' : 'Send Test'}
                  </button>

                  {isSaved && canEdit && (
                    <button
                      type="button"
                      onClick={() => handleDisconnect(meta)}
                      data-testid={`discord-disconnect-${meta.key}`}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/80 rounded-xl cursor-pointer whitespace-nowrap ml-auto"
                    >
                      <Link2Off className="w-3.5 h-3.5" aria-hidden="true" />
                      Disconnect
                    </button>
                  )}
                </div>

                {channel.lastSentAt && (
                  <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    <span>
                      Last instant delivery:{' '}
                      <strong className="text-slate-700 font-mono">
                        {formatInstantDhakaTime(new Date(channel.lastSentAt))}
                      </strong>
                    </span>
                  </p>
                )}
              </div>
            </form>
          );
        })}
      </section>

      {/* Recent Instant Delivery Log */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-200/70">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Recent Instant Delivery Log
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live status of Discord messages triggered during this session
            </p>
          </div>
          {discordLogs.length > 0 && (
            <button
              type="button"
              onClick={clearDiscordLogs}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 glass-btn-secondary rounded-xl cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Clear Log
            </button>
          )}
        </div>

        {discordLogs.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            No Discord messages dispatched yet in this session. Connect any webhook
            above and click <strong>Send Test</strong> or trigger a live event.
          </div>
        ) : (
          <div className="overflow-x-auto mt-3">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4 font-semibold">Instant Time</th>
                  <th className="py-2.5 pr-4 font-semibold">Channel</th>
                  <th className="py-2.5 pr-4 font-semibold">Event Summary</th>
                  <th className="py-2.5 pr-4 font-semibold">Status</th>
                  <th className="py-2.5 font-semibold">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60">
                {discordLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/60">
                    <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-600 whitespace-nowrap tabular-nums">
                      {formatInstantDhakaTime(new Date(log.timestamp))}
                    </td>
                    <td className="py-2.5 pr-4 font-semibold text-slate-800 whitespace-nowrap">
                      {getChannelTitle(log.eventKey)}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-700">{log.title}</td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          log.status === 'sent'
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {log.status === 'sent' ? 'Sent' : 'Failed'}
                      </span>
                    </td>
                    <td className="py-2.5 text-slate-500">{log.detail || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
