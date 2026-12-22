import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Gift, Scale, Send, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  fetchMyAppeals,
  submitMonetizationAppeal,
} from '../../services/ecosystemService';
import {
  LIMITS,
  type MonetizationAppealItem,
  type MonetizationConfig,
} from '../../types/models';
import { formatRelativeTime } from '../../utils/format';

interface CreatorAppealsPanelProps {
  config: MonetizationConfig;
}

export function CreatorAppealsPanel({ config }: CreatorAppealsPanelProps) {
  const { profile } = useAuth();
  const [appeals, setAppeals] = useState<MonetizationAppealItem[]>([]);
  const [previousStatus, setPreviousStatus] = useState<MonetizationAppealItem['previousStatus']>('rejected');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!profile?.uid) return;
    try {
      setAppeals(await fetchMyAppeals(profile.uid));
    } catch {
      // non-fatal
    }
  }, [profile?.uid]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (message.trim().length < 10) {
      setError('Please write at least 10 characters explaining your appeal.');
      return;
    }
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      await submitMonetizationAppeal(profile, previousStatus, message);
      setMessage('');
      setFeedback('Appeal submitted for Super Admin review.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit appeal.');
    } finally {
      setBusy(false);
    }
  };

  const creatorSharePercent = Math.max(0, 100 - config.platformFeePercent);

  return (
    <div className="space-y-5">
      {/* Transparent Policy & Ad Revenue Sharing */}
      <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-3">
        <h2 className="font-display text-sm font-bold flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#E5484D]" /> Transparent Monetization Policy & Ad Revenue Share
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 space-y-1">
            <div className="font-semibold text-[#111110] dark:text-zinc-100">Creator Revenue Split</div>
            <p className="text-zinc-500">
              Creators retain <strong className="font-mono-num text-[#111110] dark:text-zinc-100">{creatorSharePercent}%</strong> of net eligible ad & view earnings; platform infrastructure fee is <strong className="font-mono-num">{config.platformFeePercent}%</strong>.
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 space-y-1">
            <div className="font-semibold text-[#111110] dark:text-zinc-100 flex items-center gap-1">
              <Gift className="w-3.5 h-3.5 text-[#E5484D]" /> Creator Rewards
            </div>
            <p className="text-zinc-500">
              Bonus engagement rewards (<strong className="font-mono-num">${config.engagementBonusPerActionUsd.toFixed(3)}</strong>/action) apply strictly to verified, non-flagged traffic. No earnings are fabricated or guaranteed.
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 space-y-1">
            <div className="font-semibold text-[#111110] dark:text-zinc-100">Fair Review & Payouts</div>
            <p className="text-zinc-500">
              Only admin-verified ledger entries enter your withdrawable balance. Invalid/bot traffic is automatically flagged for manual review before payouts.
            </p>
          </div>
        </div>
      </div>

      {/* Monetization Appeal Submission */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-3"
        >
          <h3 className="font-display text-sm font-bold flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#E5484D]" /> Submit Monetization Appeal
          </h3>
          <p className="text-xs text-zinc-500">
            Disagree with a rejection, suspension, or invalid-traffic hold? Send context for founder/Super Admin review.
          </p>
          <div>
            <label className="block text-xs font-semibold mb-1">Appeal Topic</label>
            <select
              value={previousStatus}
              onChange={(e) => setPreviousStatus(e.target.value as MonetizationAppealItem['previousStatus'])}
              className="w-full px-3 py-2 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
            >
              <option value="rejected">Application Rejected</option>
              <option value="suspended">Monetization Suspended</option>
              <option value="held_fraud">Earnings Held for Traffic Review</option>
              <option value="other">Other Monetization Review</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Explanation & Evidence</label>
            <textarea
              required
              rows={3}
              maxLength={LIMITS.appealMessage}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Explain why your traffic and content comply with DIEUDONNE policies..."
              className="w-full px-3 py-2 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none resize-none"
            />
          </div>
          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
          {feedback && <p className="text-xs text-emerald-700 dark:text-emerald-400">{feedback}</p>}
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            {busy ? 'Submitting...' : 'Submit Appeal'}
          </button>
        </form>

        <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-3">
          <h3 className="font-display text-sm font-bold">My Appeals ({appeals.length})</h3>
          {appeals.length === 0 ? (
            <p className="text-xs text-zinc-500">No monetization appeals submitted.</p>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto">
              {appeals.map((a) => (
                <div
                  key={a.id}
                  className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold capitalize">{a.previousStatus.replace('_', ' ')}</span>
                    <span className="uppercase font-bold text-[10px] px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800">
                      {a.status}
                    </span>
                  </div>
                  <p className="text-zinc-600 dark:text-zinc-300">{a.message}</p>
                  {a.adminNote && (
                    <p className="text-emerald-700 dark:text-emerald-400 italic">Admin reply: {a.adminNote}</p>
                  )}
                  <div className="text-[10px] text-zinc-400">{formatRelativeTime(a.createdAt)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
