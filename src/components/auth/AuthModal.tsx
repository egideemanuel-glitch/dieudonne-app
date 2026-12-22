import { useState, type FormEvent } from 'react';
import { ArrowLeft, MailCheck, Phone, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { DieudonneLogo } from '../ui/DieudonneLogo';

export function AuthModal() {
  const {
    authModalOpen,
    closeAuthModal,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPhoneOtp,
    verifyPhoneOtp,
    sendPasswordReset,
  } = useAuth();
  const { t } = useLanguage();
  const [mode, setMode] = useState<'signin' | 'signup' | 'phone' | 'reset'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('+250');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  if (!authModalOpen) return null;

  const formatAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('auth/operation-not-allowed')) {
      return 'This sign-in provider is not yet enabled in Firebase Console. Use Google Sign-In now, or enable Email/Password & Phone under Authentication → Sign-in method.';
    }
    if (msg.includes('auth/invalid-phone-number')) {
      return 'Enter a valid international phone number including country code (e.g., +250780000000).';
    }
    if (msg.includes('auth/invalid-verification-code')) {
      return 'Invalid 6-digit OTP code. Please check and try again.';
    }
    if (msg.includes('auth/captcha-check-failed')) {
      return 'Security verification failed. Ensure your domain is authorized in Firebase Console.';
    }
    if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
      return 'Invalid email or password. Please check and try again.';
    }
    if (msg.includes('auth/email-already-in-use')) {
      return 'An account with this email already exists. Try signing in instead.';
    }
    if (msg.includes('auth/weak-password')) {
      return 'Password must be at least 6 characters long.';
    }
    if (msg.includes('auth/user-not-found')) {
      return 'No account found with that email address.';
    }
    if (msg.includes('auth/popup-closed-by-user')) {
      return 'Sign-in window was closed before completing.';
    }
    return msg;
  };

  const resetMessages = () => {
    setError('');
    setNotice('');
  };

  const handleGoogle = async () => {
    setBusy(true);
    resetMessages();
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    resetMessages();
    try {
      if (mode === 'reset') {
        await sendPasswordReset(email);
        setNotice('Password reset link sent. Check your inbox and spam folder.');
      } else if (mode === 'signup') {
        await signUpWithEmail(email, password, displayName);
      } else {
        await signInWithEmail(email, password);
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    resetMessages();
    try {
      await sendPhoneOtp(phoneNumber, 'dieudonne-recaptcha');
      setOtpSent(true);
      setNotice('OTP verification code sent via SMS.');
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    resetMessages();
    try {
      await verifyPhoneOtp(otpCode, displayName);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden shadow-xl animate-fade-in">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E6E1] dark:border-zinc-800">
          <DieudonneLogo size={26} />
          <button
            onClick={closeAuthModal}
            aria-label="Close sign in dialog"
            className="w-9 h-9 rounded-full flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {mode === 'reset' ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  resetMessages();
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-[#111110] dark:hover:text-zinc-100 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Sign In
              </button>
              <div>
                <h2 className="font-display text-lg font-bold text-[#111110] dark:text-zinc-100">
                  Reset your password
                </h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
                  Enter the email address for your DIEUDONNE account and we will send a reset link.
                </p>
              </div>
              <form onSubmit={handleEmailSubmit} className="space-y-3">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-transparent focus:border-[#E5484D] text-sm text-[#111110] dark:text-zinc-100 placeholder:text-zinc-500 outline-none"
                />
                {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
                {notice && <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">{notice}</p>}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#E5484D] text-white text-sm font-semibold hover:bg-[#D13A3F] disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Sending...' : 'Send Reset Link'}
                </button>
              </form>
            </>
          ) : (
            <>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('auth.subtitle')}</p>

              <button
                type="button"
                onClick={handleGoogle}
                disabled={busy}
                className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                {t('auth.google')}
              </button>

              <div className="flex items-center gap-3 text-xs text-zinc-400">
                <div className="flex-1 h-px bg-[#E6E6E1] dark:bg-zinc-800" />
                <span>{t('auth.emailTab')} / {t('auth.phoneTab')}</span>
                <div className="flex-1 h-px bg-[#E6E6E1] dark:bg-zinc-800" />
              </div>

              <div className="grid grid-cols-3 p-1 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    resetMessages();
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    mode === 'signin'
                      ? 'bg-white dark:bg-zinc-800 text-[#111110] dark:text-zinc-100 shadow-xs'
                      : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  {t('action.signIn')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    resetMessages();
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-white dark:bg-zinc-800 text-[#111110] dark:text-zinc-100 shadow-xs'
                      : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  Register
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('phone');
                    resetMessages();
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1 cursor-pointer ${
                    mode === 'phone'
                      ? 'bg-white dark:bg-zinc-800 text-[#111110] dark:text-zinc-100 shadow-xs'
                      : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  <Phone className="w-3 h-3" />
                  OTP
                </button>
              </div>

              {mode === 'phone' ? (
                <div className="space-y-3">
                  {!otpSent ? (
                    <form onSubmit={handleSendOtp} className="space-y-3">
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Display name (optional)"
                        maxLength={60}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-transparent focus:border-[#E5484D] text-sm text-[#111110] dark:text-zinc-100 placeholder:text-zinc-500 outline-none"
                      />
                      <input
                        type="tel"
                        required
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder="+250780000000"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-transparent focus:border-[#E5484D] text-sm font-mono-num text-[#111110] dark:text-zinc-100 placeholder:text-zinc-500 outline-none"
                      />
                      {error && <p className="text-xs text-red-600 dark:text-red-400 leading-relaxed">{error}</p>}
                      {notice && <p className="text-xs text-emerald-700 dark:text-emerald-400">{notice}</p>}
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full py-2.5 px-4 rounded-xl bg-[#E5484D] text-white text-sm font-semibold hover:bg-[#D13A3F] disabled:opacity-50 cursor-pointer"
                      >
                        {busy ? 'Sending...' : t('auth.sendOtp')}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleVerifyOtp} className="space-y-3">
                      <p className="text-xs text-zinc-500">
                        Enter the 6-digit SMS code sent to <strong className="font-mono-num">{phoneNumber}</strong>
                      </p>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        inputMode="numeric"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="123456"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-transparent focus:border-[#E5484D] text-center tracking-[0.4em] text-base font-mono-num text-[#111110] dark:text-zinc-100 outline-none"
                      />
                      {error && <p className="text-xs text-red-600 dark:text-red-400 leading-relaxed">{error}</p>}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setOtpSent(false);
                            setOtpCode('');
                          }}
                          className="px-4 py-2.5 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                        >
                          Back
                        </button>
                        <button
                          type="submit"
                          disabled={busy || otpCode.length < 6}
                          className="flex-1 py-2.5 px-4 rounded-xl bg-[#E5484D] text-white text-sm font-semibold hover:bg-[#D13A3F] disabled:opacity-50 cursor-pointer"
                        >
                          {busy ? 'Verifying...' : t('auth.verifyOtp')}
                        </button>
                      </div>
                    </form>
                  )}
                  <div id="dieudonne-recaptcha" />
                </div>
              ) : (
                <form onSubmit={handleEmailSubmit} className="space-y-3">
                  {mode === 'signup' && (
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Display name"
                      maxLength={60}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-transparent focus:border-[#E5484D] text-sm text-[#111110] dark:text-zinc-100 placeholder:text-zinc-500 outline-none"
                    />
                  )}
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-transparent focus:border-[#E5484D] text-sm text-[#111110] dark:text-zinc-100 placeholder:text-zinc-500 outline-none"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password (min. 6 characters)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-transparent focus:border-[#E5484D] text-sm text-[#111110] dark:text-zinc-100 placeholder:text-zinc-500 outline-none"
                  />

                  {mode === 'signin' && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setMode('reset');
                          resetMessages();
                        }}
                        className="text-xs font-semibold text-[#E5484D] hover:underline cursor-pointer"
                      >
                        {t('auth.forgot')}
                      </button>
                    </div>
                  )}

                  {error && (
                    <p className="text-xs text-red-600 dark:text-red-400 leading-relaxed">{error}</p>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#E5484D] text-white text-sm font-semibold hover:bg-[#D13A3F] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {busy
                      ? 'Please wait...'
                      : mode === 'signin'
                        ? t('action.signIn')
                        : 'Create Account'}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function VerificationBanner() {
  const { user, isVerified, resendVerificationEmail, refreshVerification, logout } = useAuth();
  const [notice, setNotice] = useState('');

  if (!user || isVerified) return null;

  return (
    <div className="bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-900 px-4 py-3">
      <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-sm text-amber-900 dark:text-amber-100">
          <MailCheck className="w-4 h-4 shrink-0" />
          <span>
            Verify your email ({user.email}) to unlock posting, liking, live streaming, and messaging.
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <button
            onClick={async () => {
              await resendVerificationEmail();
              setNotice('Verification email sent.');
            }}
            className="px-3 py-1.5 rounded-lg bg-amber-900 text-white dark:bg-amber-200 dark:text-amber-950 cursor-pointer"
          >
            Resend
          </button>
          <button
            onClick={async () => {
              const verified = await refreshVerification();
              setNotice(verified ? 'Verified!' : 'Not verified yet.');
            }}
            className="px-3 py-1.5 rounded-lg border border-amber-900/20 dark:border-amber-200/30 text-amber-900 dark:text-amber-100 cursor-pointer"
          >
            I verified
          </button>
          <button
            onClick={logout}
            className="px-2 py-1.5 text-amber-800 dark:text-amber-200 underline cursor-pointer"
          >
            Sign out
          </button>
          {notice && <span className="text-amber-800 dark:text-amber-200">{notice}</span>}
        </div>
      </div>
    </div>
  );
}
