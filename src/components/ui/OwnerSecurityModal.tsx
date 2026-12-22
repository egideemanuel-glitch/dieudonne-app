import { useState, type FormEvent } from 'react';
import { Lock, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export function OwnerSecurityModal({
  open,
  actionLabel,
  onClose,
  onVerified,
}: {
  open: boolean;
  actionLabel: string;
  onClose: () => void;
  onVerified: () => void;
}) {
  const { user, is2FAEnrolled, mfaFactorCount, reauthenticateOwnerWithGoogle, reauthenticateOwnerWithPassword } =
    useAuth();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const hasPasswordProvider = Boolean(user?.providerData.some((p) => p.providerId === 'password'));

  const handleGoogleReauth = async () => {
    setBusy(true);
    setError('');
    try {
      await reauthenticateOwnerWithGoogle();
      setPassword('');
      onVerified();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google verification failed. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReauth = async (e: FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setBusy(true);
    setError('');
    try {
      await reauthenticateOwnerWithPassword(password);
      setPassword('');
      onVerified();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password verification failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#E5484D]/10 text-[#E5484D] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#111110] dark:text-white">
                Owner Step-Up Verification
              </h2>
              <p className="text-xs text-zinc-500">Required before sensitive owner actions</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            aria-label="Close security modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Pending Action</span>
            <span className="text-[#E5484D] font-bold">{actionLabel}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">Account</span>
            <span className="font-mono-num truncate max-w-[200px]">{user?.email || 'Owner'}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">Firebase 2FA / MFA</span>
            <span
              className={`font-semibold ${
                is2FAEnrolled ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {is2FAEnrolled ? `Active (${mfaFactorCount} factor)` : 'Not enrolled in Console'}
            </span>
          </div>
        </div>

        <p className="text-[11px] text-zinc-500 leading-relaxed">
          Confirm your identity to unlock privileged owner controls for 15 minutes. DIEUDONNE never stores your
          password, payment card numbers, or security codes. Enable TOTP or SMS MFA inside Firebase Authentication for
          full hardware/app-based 2FA enforcement.
        </p>

        {error && (
          <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGoogleReauth()}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-sm font-semibold disabled:opacity-50 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            {busy ? 'Verifying…' : 'Verify Owner Session with Google'}
          </button>

          {hasPasswordProvider && (
            <form onSubmit={handlePasswordReauth} className="space-y-2.5 pt-2 border-t border-[#E6E6E1] dark:border-zinc-800">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-zinc-500">Or confirm with account password</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none"
                />
              </label>
              <button
                type="submit"
                disabled={busy || !password}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#E5484D] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
              >
                Confirm & Unlock (15 min)
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
