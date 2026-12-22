import { useState, type FormEvent } from 'react';
import { Flag, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { submitReport } from '../../services/platformService';
import { LIMITS, type ReportItem } from '../../types/models';

export interface ReportTarget {
  targetType: ReportItem['targetType'];
  targetId: string;
  targetOwnerUid?: string;
  label: string;
}

const REASONS: Array<{ value: ReportItem['reason']; label: string }> = [
  { value: 'spam', label: 'Spam or misleading' },
  { value: 'fraud', label: 'Invalid traffic / monetization fraud' },
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'hate_speech', label: 'Hate speech' },
  { value: 'copyright', label: 'Copyright infringement' },
  { value: 'unsafe', label: 'Unsafe content' },
  { value: 'other', label: 'Other' },
];

export function ReportModal({
  target,
  onClose,
}: {
  target: ReportTarget | null;
  onClose: () => void;
}) {
  const { profile, requireAuth } = useAuth();
  const [reason, setReason] = useState<ReportItem['reason']>('spam');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  if (!target) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!requireAuth() || !profile) return;
    setBusy(true);
    setError('');
    try {
      await submitReport(profile, {
        targetType: target.targetType,
        targetId: target.targetId,
        targetOwnerUid: target.targetOwnerUid,
        reason,
        details: details.trim(),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit report.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl shadow-xl overflow-hidden animate-fade-in">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E6E6E1] dark:border-zinc-800">
          <div className="flex items-center gap-2 font-display text-sm font-bold">
            <Flag className="w-4 h-4 text-[#E5484D]" />
            Report {target.targetType}
          </div>
          <button
            onClick={onClose}
            aria-label="Close report dialog"
            className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          {done ? (
            <div className="space-y-4 text-center py-4">
              <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                Report submitted to the moderation team.
              </p>
              <button
                onClick={onClose}
                className="px-5 py-2 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-sm font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <p className="text-xs text-zinc-500 truncate">Reporting: {target.label}</p>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-500">Reason</label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value as ReportItem['reason'])}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none"
                >
                  {REASONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-500">Details (optional)</label>
                <textarea
                  rows={3}
                  maxLength={LIMITS.reportDetails}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Share context so moderators can review accurately..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none resize-none"
                />
              </div>
              {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-zinc-500 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-xl bg-[#E5484D] text-white text-sm font-semibold hover:bg-[#D13A3F] disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
