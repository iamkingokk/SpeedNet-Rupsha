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
  X,
  Zap,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import {
  buildPreviewPayloadForChannel,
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
    customers,
    distributions,
    expenses,
    catalog,
    activeEmployee,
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
  const [previewChannel, setPreviewChannel] = useState<DiscordEventKey | null>(
    null,
  );

  useEffect(() => {
    if (!previewChannel) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewChannel(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewChannel]);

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

  const previewPayload = useMemo(() => {
    if (!previewChannel) return null;
    return buildPreviewPayloadForChannel(previewChannel, {
      customers,
      distributions,
      expenses,
      catalog,
      approverName: activeEmployee?.fullName,
    });
  }, [
    previewChannel,
    customers,
    distributions,
    expenses,
    catalog,
    activeEmployee?.fullName,
  ]);

  const previewMeta = previewChannel
    ? DISCORD_CHANNEL_META.find((m) => m.key === previewChannel) ?? null
    : null;

  return (
    <div className="space-y-5">
      {/* Header Panel */}
      <section className="glass-panel rounded-2xl sm:rounded-3xl p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3 sm:gap-3.5">
            <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-indigo-600/12 border border-indigo-200/80 text-indigo-700 flex items-center justify-center shrink-0">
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

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
            <button
              type="button"
              onClick={() => setPreviewChannel('newConnection')}
              data-testid="discord-open-preview-btn"
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 rounded-xl text-xs font-semibold text-white glass-btn-primary cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-4 h-4" aria-hidden="true" />
              Message Preview
            </button>
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              aria-expanded={showGuide}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 rounded-xl text-xs font-semibold text-slate-700 glass-btn-secondary cursor-pointer whitespace-nowrap"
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
              className="glass-panel rounded-2xl sm:rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-4"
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
                      className="w-full pl-3.5 pr-11 py-2.5 min-h-[44px] sm:min-h-0 text-sm sm:text-xs rounded-xl glass-input font-mono text-slate-800 placeholder:text-slate-400"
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
                      className="absolute right-1.5 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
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
                  <p className="text-xs sm:text-[11px] text-rose-700 flex items-center gap-1.5">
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
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white glass-btn-primary rounded-xl disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                    {isSaved && !isDirty ? 'Connected' : 'Save & Connect'}
                  </button>

                  <button
                    type="button"
                    disabled={(!draft.trim() && !isSaved) || isTesting}
                    onClick={() => handleSendTest(meta)}
                    data-testid={`discord-test-${meta.key}`}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-700 glass-btn-secondary rounded-xl disabled:opacity-45 cursor-pointer whitespace-nowrap"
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

                  <button
                    type="button"
                    onClick={() => setPreviewChannel(meta.key)}
                    data-testid={`discord-preview-${meta.key}`}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-700 glass-btn-secondary rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                    Preview
                  </button>

                  {isSaved && canEdit && (
                    <button
                      type="button"
                      onClick={() => handleDisconnect(meta)}
                      data-testid={`discord-disconnect-${meta.key}`}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/80 rounded-xl cursor-pointer whitespace-nowrap sm:ml-auto"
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
      <section className="glass-panel rounded-2xl sm:rounded-3xl p-4 sm:p-6">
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
              className="inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-600 hover:text-slate-900 glass-btn-secondary rounded-xl cursor-pointer"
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
          <div className="md:overflow-x-auto mt-3">
            <table className="w-full text-left border-collapse text-xs block md:table">
              <thead className="hidden md:table-header-group">
                <tr className="border-b border-slate-200/80 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4 font-semibold">Instant Time</th>
                  <th className="py-2.5 pr-4 font-semibold">Channel</th>
                  <th className="py-2.5 pr-4 font-semibold">Event Summary</th>
                  <th className="py-2.5 pr-4 font-semibold">Status</th>
                  <th className="py-2.5 font-semibold">Detail</th>
                </tr>
              </thead>
              <tbody className="block md:table-row-group space-y-2.5 md:space-y-0 md:divide-y md:divide-slate-200/60">
                {discordLogs.map((log) => (
                  <tr
                    key={log.id}
                    className="block md:table-row rounded-2xl md:rounded-none border border-slate-200/80 md:border-0 bg-white/75 md:bg-transparent p-3.5 md:p-0 md:hover:bg-slate-50/60"
                  >
                    <td className="flex items-center justify-between gap-2 md:table-cell pb-1.5 mb-1.5 border-b border-slate-100 md:border-0 md:mb-0 md:py-2.5 md:pr-4 font-mono text-xs md:text-[11px] text-slate-600 whitespace-nowrap tabular-nums">
                      <span>{formatInstantDhakaTime(new Date(log.timestamp))}</span>
                      <span
                        className={`md:hidden font-sans text-xs font-semibold ${
                          log.status === 'sent'
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {log.status === 'sent' ? 'Sent' : 'Failed'}
                      </span>
                    </td>
                    <td className="flex items-center justify-between gap-2 md:table-cell py-0.5 md:py-2.5 md:pr-4 font-semibold text-slate-800 whitespace-nowrap">
                      <span className="text-xs font-medium text-slate-500 md:hidden">
                        Channel
                      </span>
                      <span>{getChannelTitle(log.eventKey)}</span>
                    </td>
                    <td className="flex items-center justify-between gap-2 md:table-cell py-0.5 md:py-2.5 md:pr-4 text-slate-700">
                      <span className="text-xs font-medium text-slate-500 md:hidden shrink-0">
                        Event
                      </span>
                      <span className="text-right md:text-left">{log.title}</span>
                    </td>
                    <td className="hidden md:table-cell py-2.5 pr-4 whitespace-nowrap">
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
                    <td className="flex items-center justify-between gap-2 md:table-cell py-0.5 md:py-2.5 text-slate-500">
                      <span className="text-xs font-medium text-slate-500 md:hidden shrink-0">
                        Detail
                      </span>
                      <span className="text-right md:text-left">{log.detail || '—'}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Discord Message Preview Modal */}
      {previewChannel && previewPayload && previewMeta && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="discord-preview-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewChannel(null);
          }}
        >
          <div className="glass-modal rounded-2xl sm:rounded-3xl w-full max-w-2xl p-4 sm:p-6 space-y-4 my-auto max-h-[92dvh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-slate-200/70">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
                  Live Discord Embed Preview
                </p>
                <h2
                  id="discord-preview-modal-title"
                  className="text-base sm:text-lg font-bold text-slate-900 mt-0.5"
                >
                  How Your Discord Message Looks
                </h2>
                <p className="font-bengali text-xs text-slate-500 mt-0.5">
                  নিচে প্রতিটি চ্যানেল সিলেক্ট করে দেখুন ডিসকর্ডে ঠিক কীভাবে মেসেজটি যাবে
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewChannel(null)}
                aria-label="Close Discord message preview"
                className="p-2 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center text-slate-400 hover:text-slate-800 rounded-xl hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Channel Switcher Tabs */}
            <div
              role="tablist"
              aria-label="Discord preview channels"
              className="grid grid-cols-2 sm:grid-cols-4 gap-2"
            >
              {(
                [
                  { key: 'newConnection', label: 'New Connection' },
                  { key: 'connectionCompleted', label: 'Connection Complete' },
                  { key: 'expenseRequest', label: 'Expense Request' },
                  { key: 'expenseApproved', label: 'Expense Approved' },
                ] as const
              ).map((item) => {
                const active = item.key === previewChannel;
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`discord-preview-tab-${item.key}`}
                    onClick={() => setPreviewChannel(item.key)}
                    className={`px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 rounded-xl text-xs font-semibold text-center cursor-pointer whitespace-nowrap truncate ${
                      active
                        ? 'glass-btn-primary text-white'
                        : 'bg-white hover:bg-slate-50 text-slate-800 border border-slate-200/90'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Realistic Discord Channel Dark Message Canvas */}
            <div
              data-testid="discord-preview-canvas"
              className="rounded-2xl bg-[#313338] text-[#dbdee1] p-4 sm:p-5 border border-slate-800"
            >
              <div className="flex items-center justify-between gap-2 pb-3 mb-3.5 border-b border-white/10 text-xs text-[#949ba4]">
                <span className="font-mono font-semibold text-[#f2f3f5]">
                  #
                  {previewChannel === 'newConnection'
                    ? 'new-connection'
                    : previewChannel === 'connectionCompleted'
                      ? 'connection-complete'
                      : previewChannel === 'expenseRequest'
                        ? 'expense-approval'
                        : 'expense-approved'}
                </span>
                <span className="text-[11px]">Instant Webhook Delivery</span>
              </div>

              <div className="flex items-start gap-3">
                {/* Bot Avatar */}
                <div className="w-10 h-10 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Zap className="w-5 h-5" aria-hidden="true" />
                </div>

                {/* Bot Message Content */}
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold text-white">
                      {previewPayload.username}
                    </span>
                    <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded bg-[#5865f2] text-white leading-none">
                      APP
                    </span>
                    <span className="text-[11px] text-[#949ba4] ml-0.5">
                      Today at{' '}
                      {new Intl.DateTimeFormat('en-US', {
                        timeZone: 'Asia/Dhaka',
                        hour: 'numeric',
                        minute: '2-digit',
                        hour12: true,
                      }).format(new Date())}
                    </span>
                  </div>

                  {/* Discord Embed Card */}
                  {previewPayload.embeds.map((embed, idx) => {
                    const accentHex = `#${embed.color.toString(16).padStart(6, '0')}`;

                    // Group fields into visual rows matching Discord layout:
                    // consecutive inline runs split into rows of 3 (or 2 when exactly 2 inline fields sit together),
                    // and inline:false renders as its own full-width row.
                    const fieldRows: { cols: 1 | 2 | 3; items: typeof embed.fields }[] = [];
                    let cursor = 0;
                    while (cursor < embed.fields.length) {
                      const current = embed.fields[cursor];
                      if (!current.inline) {
                        fieldRows.push({ cols: 1, items: [current] });
                        cursor += 1;
                        continue;
                      }
                      const inlineRun: typeof embed.fields = [];
                      while (cursor < embed.fields.length && embed.fields[cursor].inline) {
                        inlineRun.push(embed.fields[cursor]);
                        cursor += 1;
                      }
                      for (let i = 0; i < inlineRun.length; i += 3) {
                        const slice = inlineRun.slice(i, i + 3);
                        const cols: 1 | 2 | 3 =
                          slice.length === 1 ? 1 : slice.length === 2 ? 2 : 3;
                        fieldRows.push({ cols, items: slice });
                      }
                    }

                    const getFieldStyle = (name: string, rawVal: string) => {
                      const cleanVal = rawVal.replace(/\*\*/g, '').replace(/`/g, '');
                      if (name === 'Profit / Loss') {
                        if (cleanVal.includes('Profit')) {
                          return {
                            card: 'bg-emerald-500/12 border-emerald-500/35',
                            label: 'text-emerald-300',
                            value: 'text-emerald-300 font-bold',
                          };
                        }
                        if (cleanVal.includes('Loss')) {
                          return {
                            card: 'bg-rose-500/12 border-rose-500/35',
                            label: 'text-rose-300',
                            value: 'text-rose-300 font-bold',
                          };
                        }
                      }
                      if (name === 'Service Charge (Receivable)' || name === 'Service Charge') {
                        return {
                          card: 'bg-sky-500/10 border-sky-400/25',
                          label: 'text-sky-300',
                          value: 'text-sky-200 font-bold',
                        };
                      }
                      if (name === 'Total Product Cost') {
                        return {
                          card: 'bg-amber-500/10 border-amber-400/25',
                          label: 'text-amber-300',
                          value: 'text-amber-200 font-bold',
                        };
                      }
                      if (name === 'Amount') {
                        const isApproved = cleanVal.includes('🟢');
                        return {
                          card: isApproved
                            ? 'bg-emerald-500/12 border-emerald-400/30'
                            : 'bg-amber-500/12 border-amber-400/30',
                          label: isApproved ? 'text-emerald-300' : 'text-amber-300',
                          value: isApproved
                            ? 'text-emerald-300 font-bold'
                            : 'text-amber-200 font-bold',
                        };
                      }
                      if (name === 'Status') {
                        const isPending = cleanVal.includes('Pending');
                        return {
                          card: isPending
                            ? 'bg-amber-500/10 border-amber-400/25'
                            : 'bg-emerald-500/10 border-emerald-400/25',
                          label: isPending ? 'text-amber-300' : 'text-emerald-300',
                          value: isPending
                            ? 'text-amber-200 font-semibold'
                            : 'text-emerald-300 font-semibold',
                        };
                      }
                      if (name === 'Fund From' || name === 'Category') {
                        return {
                          card: 'bg-violet-500/10 border-violet-400/25',
                          label: 'text-violet-300',
                          value: 'text-violet-100 font-semibold',
                        };
                      }
                      if (name === 'Package') {
                        return {
                          card: 'bg-blue-500/10 border-blue-400/25',
                          label: 'text-blue-300',
                          value: 'text-blue-200 font-semibold',
                        };
                      }
                      if (name === 'Work Order' || name === 'Request ID') {
                        return {
                          card: 'bg-indigo-500/10 border-indigo-400/25',
                          label: 'text-indigo-300',
                          value: 'text-indigo-200 font-mono font-semibold',
                        };
                      }
                      return {
                        card: 'bg-[#1e1f22]/75 border-white/[0.07]',
                        label: 'text-[#949ba4]',
                        value: 'text-[#f2f3f5] font-medium',
                      };
                    };

                    const formatFieldDisplay = (rawVal: string) =>
                      rawVal.replace(/\*\*/g, '').replace(/`/g, '');

                    return (
                      <div
                        key={idx}
                        style={{ borderLeftColor: accentHex }}
                        className="rounded-lg bg-[#2b2d31] border-l-4 p-4 space-y-3 w-full"
                      >
                        <div>
                          <p className="text-sm font-bold text-white leading-snug">
                            {embed.title}
                          </p>
                          {embed.description && (
                            <p className="text-xs text-[#b5bac1] mt-1 leading-snug">
                              {formatFieldDisplay(embed.description)}
                            </p>
                          )}
                        </div>

                        {fieldRows.length > 0 && (
                          <div className="space-y-1.5">
                            {fieldRows.map((row, rIdx) => (
                              <div
                                key={rIdx}
                                className={`grid gap-1.5 ${
                                  row.cols === 3
                                    ? 'grid-cols-1 sm:grid-cols-3'
                                    : row.cols === 2
                                      ? 'grid-cols-1 sm:grid-cols-2'
                                      : 'grid-cols-1'
                                }`}
                              >
                                {row.items.map((field, fIdx) => {
                                  const displayVal = formatFieldDisplay(field.value);
                                  const styles = getFieldStyle(field.name, field.value);
                                  return (
                                    <div
                                      key={fIdx}
                                      data-testid="discord-preview-field"
                                      className={`rounded-lg border px-2.5 py-1.5 min-w-0 ${styles.card}`}
                                    >
                                      <p
                                        className={`text-[10px] font-bold uppercase tracking-wider leading-none whitespace-nowrap truncate ${styles.label}`}
                                        title={field.name}
                                      >
                                        {field.name}
                                      </p>
                                      <p
                                        className={`text-xs mt-1 leading-tight whitespace-nowrap truncate ${styles.value}`}
                                        title={displayVal}
                                      >
                                        {displayVal}
                                      </p>
                                    </div>
                                  );
                                })}
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Embed Footer */}
                        <div className="pt-2 border-t border-white/10 text-[11px] text-[#949ba4]">
                          {embed.footer.text} • {formatInstantDhakaTime()}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Preview shows the exact layout Discord receives using live workspace data.
              </p>
              <button
                type="button"
                onClick={() => setPreviewChannel(null)}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white glass-btn-primary rounded-xl cursor-pointer shrink-0 whitespace-nowrap"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
