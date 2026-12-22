import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  DatabaseBackup,
  Lock,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  type PaymentProviderStatus,
  type SecurityHealthResult,
  fetchPaymentProviderStatus,
  fetchSecurityHealth,
} from '../../services/ecosystemService';
import {
  deletePlatformExpense,
  logBackupExport,
  recordPlatformExpense,
  saveSystemConfig,
} from '../../services/platformService';
import {
  type ExpenseCategory,
  type PlatformExpenseItem,
  type SystemConfig,
  type UserRole,
} from '../../types/models';
import { formatRelativeTime } from '../../utils/format';

function formatUsd(cents: number): string {
  return `$${(cents < 0 ? '-' : '')}${(Math.abs(cents) / 100).toFixed(2)}`;
}

interface OwnerActor {
  uid: string;
  email: string;
  role: UserRole;
}

type GuardFn = (label: string, action: () => Promise<void>) => void;

export function AdminExpensesPanel({
  expenses,
  verifiedAdRevenueCents,
  realRefundsCents,
  paidCreatorEarningsCents,
  testAdVolumeCents,
  actor,
  onRefresh,
  runGuarded,
}: {
  expenses: PlatformExpenseItem[];
  verifiedAdRevenueCents: number;
  realRefundsCents: number;
  paidCreatorEarningsCents: number;
  testAdVolumeCents: number;
  actor: OwnerActor;
  onRefresh: () => Promise<void>;
  runGuarded: GuardFn;
}) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('infrastructure');
  const [amountUsd, setAmountUsd] = useState('');
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [note, setNote] = useState('');
  const [isTestData, setIsTestData] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  const realExpensesCents = expenses
    .filter((e) => !e.isTestData)
    .reduce((sum, e) => sum + e.amountCents, 0);
  const testExpensesCents = expenses
    .filter((e) => e.isTestData)
    .reduce((sum, e) => sum + e.amountCents, 0);
  const netRevenueCents =
    verifiedAdRevenueCents - realRefundsCents - paidCreatorEarningsCents - realExpensesCents;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const num = Number(amountUsd);
    if (!title.trim() || !Number.isFinite(num) || num <= 0) {
      setFeedback('Enter a valid expense title and amount greater than $0.');
      return;
    }
    runGuarded(`Record Expense (${title.slice(0, 20)})`, async () => {
      setBusy(true);
      setFeedback('');
      try {
        await recordPlatformExpense(
          { title, category, amountUsd: num, currency: 'USD', period, note, isTestData },
          actor,
        );
        setTitle('');
        setAmountUsd('');
        setNote('');
        setFeedback('Platform expense recorded and audited.');
        await onRefresh();
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : 'Failed to record expense.');
      } finally {
        setBusy(false);
      }
    });
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
          <div className="text-xs text-zinc-500">Verified Ad Revenue</div>
          <div className="font-mono-num text-xl font-bold text-emerald-600 mt-1">
            {formatUsd(verifiedAdRevenueCents)}
          </div>
          <div className="text-[11px] text-zinc-500">Actual verified</div>
        </div>
        <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
          <div className="text-xs text-zinc-500">Creator Payouts + Refunds</div>
          <div className="font-mono-num text-xl font-bold mt-1">
            {formatUsd(paidCreatorEarningsCents + realRefundsCents)}
          </div>
          <div className="text-[11px] text-zinc-500">Actual outflows</div>
        </div>
        <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
          <div className="text-xs text-zinc-500">Real Platform Expenses</div>
          <div className="font-mono-num text-xl font-bold mt-1">{formatUsd(realExpensesCents)}</div>
          <div className="text-[11px] text-amber-600">Test: {formatUsd(testExpensesCents)}</div>
        </div>
        <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
          <div className="text-xs text-zinc-500">Net Platform Revenue</div>
          <div
            className={`font-mono-num text-xl font-bold mt-1 ${
              netRevenueCents >= 0 ? 'text-emerald-600' : 'text-red-600'
            }`}
          >
            {formatUsd(netRevenueCents)}
          </div>
          <div className="text-[11px] text-zinc-500">Test Ad Vol: {formatUsd(testAdVolumeCents)}</div>
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-xs font-medium">
          {feedback}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4"
      >
        <h2 className="font-display text-sm font-bold flex items-center gap-2">
          <Plus className="w-4 h-4 text-[#E5484D]" /> Record Platform Expense
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Expense title (e.g. Cloud Hosting)"
            required
            className="min-h-[42px] px-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
            className="min-h-[42px] px-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
          >
            <option value="infrastructure">Infrastructure / Hosting</option>
            <option value="payments">Payment Gateway Fees</option>
            <option value="moderation">Moderation & Safety</option>
            <option value="marketing">Marketing</option>
            <option value="legal">Legal & Compliance</option>
            <option value="other">Other</option>
          </select>
          <input
            type="number"
            min="0.01"
            step="0.01"
            value={amountUsd}
            onChange={(e) => setAmountUsd(e.target.value)}
            placeholder="Amount (USD)"
            required
            className="min-h-[42px] px-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 font-mono-num outline-none"
          />
          <input
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            placeholder="Period (YYYY-MM)"
            className="min-h-[42px] px-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 font-mono-num outline-none"
          />
        </div>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Invoice reference or audit note"
          className="w-full min-h-[42px] px-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300 cursor-pointer">
            <input type="checkbox" checked={isTestData} onChange={(e) => setIsTestData(e.target.checked)} />
            Label as TEST DATA (excluded from actual net revenue)
          </label>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[42px] px-5 rounded-xl bg-[#E5484D] text-white text-xs font-semibold cursor-pointer"
          >
            {busy ? 'Saving…' : 'Save Expense'}
          </button>
        </div>
      </form>

      <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 font-display text-sm font-bold">
          Recorded Expenses ({expenses.length})
        </div>
        {expenses.length === 0 ? (
          <p className="p-6 text-sm text-zinc-500">No platform expenses recorded yet.</p>
        ) : (
          <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
            {expenses.map((exp) => (
              <div key={exp.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="font-bold text-sm flex items-center gap-2">
                    <span>{exp.title}</span>
                    {exp.isTestData && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        TEST DATA
                      </span>
                    )}
                  </div>
                  <div className="text-zinc-500">
                    {exp.category} · {exp.period} · {exp.recordedByEmail} · {formatRelativeTime(exp.createdAt)}
                  </div>
                  {exp.note && <div className="text-zinc-600 dark:text-zinc-300">{exp.note}</div>}
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono-num font-bold text-sm">{formatUsd(exp.amountCents)}</span>
                  <button
                    onClick={() =>
                      runGuarded(`Delete Expense (${exp.title.slice(0, 20)})`, async () => {
                        await deletePlatformExpense(exp.id, exp.title, actor);
                        await onRefresh();
                      })
                    }
                    className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    aria-label="Delete expense"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminSecurityPanel({
  onRequestStepUp,
}: {
  onRequestStepUp: () => void;
}) {
  const { user, is2FAEnrolled, mfaFactorCount, isOwnerStepUpFresh, clearOwnerStepUp } = useAuth();
  const [health, setHealth] = useState<SecurityHealthResult | null>(null);
  const [payStatus, setPayStatus] = useState<PaymentProviderStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const runCheck = async () => {
    setBusy(true);
    setError('');
    try {
      const [h, p] = await Promise.all([fetchSecurityHealth(), fetchPaymentProviderStatus()]);
      setHealth(h);
      setPayStatus(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Security check failed.');
    } finally {
      setBusy(false);
    }
  };

  const renderFlag = (label: string, ok: boolean, note?: string) => (
    <div className="p-3.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 flex items-start justify-between gap-2 text-xs">
      <div className="space-y-0.5">
        <div className="font-semibold">{label}</div>
        {note && <div className="text-[11px] text-zinc-500">{note}</div>}
      </div>
      {ok ? (
        <span className="inline-flex items-center gap-1 text-emerald-600 font-bold shrink-0">
          <CheckCircle2 className="w-4 h-4" /> Active
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 text-amber-600 font-bold shrink-0">
          <XCircle className="w-4 h-4" /> Pending
        </span>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-bold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#E5484D]" /> Founder Security & 2FA Controls
            </h2>
            <p className="text-xs text-zinc-500">
              Only the verified founder email receives owner privileges — never the first registered user.
            </p>
          </div>
          <button
            onClick={() => void runCheck()}
            disabled={busy}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            {busy ? 'Checking…' : 'Run Live Security Check'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {renderFlag(
            'Owner Email Verification',
            Boolean(user?.emailVerified),
            user?.email || 'No email attached',
          )}
          {renderFlag(
            'Firebase 2FA / MFA Factor',
            is2FAEnrolled,
            is2FAEnrolled
              ? `${mfaFactorCount} enrolled factor(s)`
              : 'Enable TOTP/SMS MFA in Firebase Console > Authentication',
          )}
          {renderFlag(
            'Privileged Step-Up Session',
            isOwnerStepUpFresh,
            isOwnerStepUpFresh ? 'Unlocked for sensitive actions (15m window)' : 'Locked — re-auth required for high-risk actions',
          )}
          {renderFlag(
            'Private Messages Isolated',
            true,
            'Administrators cannot read user private chat threads',
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={onRequestStepUp}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#E5484D] text-white text-xs font-semibold cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            {isOwnerStepUpFresh ? 'Refresh Owner Verification' : 'Unlock Owner Session'}
          </button>
          {isOwnerStepUpFresh && (
            <button
              onClick={clearOwnerStepUp}
              className="min-h-[42px] px-4 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold cursor-pointer"
            >
              Lock Session Now
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {(health || payStatus) && (
        <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-3">
          <h3 className="font-display text-sm font-bold">Server & Payment Gateway Posture</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {health && (
              <>
                {renderFlag('Server Token Verification', health.tokenVerificationActive)}
                {renderFlag('No Raw Card / CVV Storage', health.rawCardStorageDisabled)}
                {renderFlag('Screenshot Payment Proof Blocked', health.screenshotPaymentProofBlocked)}
                {renderFlag('API Rate Limiting & Headers', health.rateLimitingActive && health.securityHeadersActive)}
                {renderFlag('Webhook Signature Verification', health.webhookSignatureEnforced, health.webhookSignatureEnforced ? 'HMAC/verif-hash active' : 'Add PAYMENT_WEBHOOK_SECRET or FLUTTERWAVE_SECRET_HASH in Secrets')}
                {renderFlag('Webhook Replay Protection', health.webhookReplayProtectionActive)}
              </>
            )}
            {payStatus && (
              <>
                {renderFlag('MTN Mobile Money Gateway', payStatus.mtnMomoConfigured)}
                {renderFlag('Airtel Money Gateway', payStatus.airtelMoneyConfigured)}
                {renderFlag('Visa / Mastercard Gateway', payStatus.visaMastercardConfigured)}
                {renderFlag('Sandbox Mode Recommended', !payStatus.sandboxModeRecommended, payStatus.sandboxModeRecommended ? 'Live gateway keys not yet set' : 'Ready for live payments')}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminSystemConfigPanel({
  systemConfig,
  backupData,
  actor,
  onRefresh,
  runGuarded,
}: {
  systemConfig: SystemConfig;
  backupData: Record<string, unknown>;
  actor: OwnerActor;
  onRefresh: () => Promise<void>;
  runGuarded: GuardFn;
}) {
  const [draft, setDraft] = useState<SystemConfig>(systemConfig);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    runGuarded('Save System Configuration', async () => {
      setBusy(true);
      setFeedback('');
      try {
        await saveSystemConfig(
          {
            maintenanceMode: draft.maintenanceMode,
            registrationsEnabled: draft.registrationsEnabled,
            adsSubmissionsEnabled: draft.adsSubmissionsEnabled,
            creatorApplicationsEnabled: draft.creatorApplicationsEnabled,
            sandboxPaymentMode: draft.sandboxPaymentMode,
            requireOwner2FA: draft.requireOwner2FA,
            supportEmail: draft.supportEmail,
            defaultCurrency: draft.defaultCurrency,
          },
          actor,
        );
        setFeedback('System configuration saved and logged.');
        await onRefresh();
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : 'Failed to save configuration.');
      } finally {
        setBusy(false);
      }
    });
  };

  const handleBackupDownload = () => {
    runGuarded('Download Operational Database Backup', async () => {
      const payload = {
        exportedAt: new Date().toISOString(),
        exportedBy: actor.email,
        privacyGuarantee: 'Excludes private chat messages and private user PII documents.',
        data: backupData,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `dieudonne-safe-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      await logBackupExport(actor, `Downloaded safe operational JSON backup (${Object.keys(backupData).length} collections)`);
      setFeedback('Safe JSON database backup downloaded (private messages & PII excluded).');
      await onRefresh();
    });
  };

  const toggles: Array<{ key: keyof SystemConfig; label: string; desc: string }> = [
    { key: 'requireOwner2FA', label: 'Require Owner Step-Up / 2FA', desc: 'Prompt identity confirmation before high-risk owner actions' },
    { key: 'sandboxPaymentMode', label: 'Sandbox Payment Mode', desc: 'Display clear Sandbox warning until live payment gateway keys are active' },
    { key: 'registrationsEnabled', label: 'Allow New Registrations', desc: 'Allow new user accounts to sign up' },
    { key: 'adsSubmissionsEnabled', label: 'Allow Ad Submissions', desc: 'Allow advertisers to submit new ad campaigns' },
    { key: 'creatorApplicationsEnabled', label: 'Allow Monetization Applications', desc: 'Allow eligible creators to apply for monetization' },
    { key: 'maintenanceMode', label: 'Maintenance Mode Banner', desc: 'Signal scheduled maintenance across platform notices' },
  ];

  return (
    <div className="space-y-5">
      {feedback && (
        <div className="p-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-xs font-medium">
          {feedback}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4"
      >
        <h2 className="font-display text-sm font-bold flex items-center gap-2">
          <Settings className="w-4 h-4 text-[#E5484D]" /> Platform System Configuration
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {toggles.map((t) => (
            <label
              key={String(t.key)}
              className="p-3.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 flex items-start justify-between gap-3 cursor-pointer"
            >
              <div className="space-y-0.5">
                <div className="text-xs font-bold">{t.label}</div>
                <div className="text-[11px] text-zinc-500">{t.desc}</div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(draft[t.key])}
                onChange={(e) => setDraft((prev) => ({ ...prev, [t.key]: e.target.checked }))}
                className="mt-0.5 w-4 h-4 accent-[#E5484D]"
              />
            </label>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1 block">
            <span className="font-semibold text-zinc-500">Support Contact Email</span>
            <input
              type="email"
              value={draft.supportEmail}
              onChange={(e) => setDraft((prev) => ({ ...prev, supportEmail: e.target.value }))}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
            />
          </label>
          <label className="space-y-1 block">
            <span className="font-semibold text-zinc-500">Default Platform Currency</span>
            <select
              value={draft.defaultCurrency}
              onChange={(e) => setDraft((prev) => ({ ...prev, defaultCurrency: e.target.value }))}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
            >
              <option value="USD">USD ($)</option>
              <option value="RWF">RWF (Fr)</option>
              <option value="EUR">EUR (€)</option>
              <option value="KES">KES (KSh)</option>
            </select>
          </label>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="min-h-[42px] px-5 rounded-xl bg-[#E5484D] text-white text-xs font-semibold cursor-pointer"
        >
          {busy ? 'Saving…' : 'Save System Configuration'}
        </button>
      </form>

      <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="font-display text-sm font-bold flex items-center gap-2">
              <DatabaseBackup className="w-4 h-4 text-[#E5484D]" /> Safe Database Backup Export
            </h3>
            <p className="text-xs text-zinc-500">
              Exports operational records (users, roles, ads, payments, expenses, configs, audit logs) as JSON. Private messages and user PII are automatically excluded.
            </p>
          </div>
          <button
            onClick={handleBackupDownload}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold cursor-pointer shrink-0"
          >
            <DatabaseBackup className="w-4 h-4" /> Download JSON Backup
          </button>
        </div>
      </div>
    </div>
  );
}
