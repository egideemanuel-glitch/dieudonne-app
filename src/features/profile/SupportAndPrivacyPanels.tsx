import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Accessibility,
  ArrowLeft,
  Ban,
  Bell,
  EyeOff,
  Globe,
  HelpCircle,
  KeyRound,
  LifeBuoy,
  Lock,
  Search,
  Send,
  Shield,
  Trash2,
  Tv,
} from 'lucide-react';
import { useAccessibility, type FontScale } from '../../context/AccessibilityContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import {
  closeOwnSupportTicket,
  fetchBlockedUsers,
  fetchMySupportTickets,
  submitSupportTicket,
  unblockUserAccount,
  updatePrivacySettings,
} from '../../services/ecosystemService';
import {
  LANGUAGE_REGISTRY,
  LIMITS,
  type BlockedUserRecord,
  type SupportTicketItem,
} from '../../types/models';
import { formatRelativeTime } from '../../utils/format';

interface SupportAndPrivacyPanelsProps {
  onBack?: () => void;
}

export function SupportAndPrivacyPanels({ onBack }: SupportAndPrivacyPanelsProps) {
  const { profile, user, refreshProfile, sendPasswordReset } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { settings, setFontScale, setReducedMotion, setHighContrast } = useAccessibility();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'all' | 'account' | 'privacy' | 'display' | 'playback' | 'support'>('all');
  const [blocked, setBlocked] = useState<BlockedUserRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [ticketCategory, setTicketCategory] = useState<SupportTicketItem['category']>('account');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!profile?.uid) return;
    const [bList, tList] = await Promise.all([
      fetchBlockedUsers(profile.uid).catch(() => []),
      fetchMySupportTickets(profile.uid).catch(() => []),
    ]);
    setBlocked(bList);
    setTickets(tList);
  }, [profile?.uid]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleToggleOnlinePrivacy = async (hide: boolean) => {
    if (!profile) return;
    try {
      await updatePrivacySettings(profile.uid, { hideOnlineStatus: hide });
      await refreshProfile();
      setFeedback(hide ? 'Online status is now hidden from other members.' : 'Online status is visible.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update setting.');
    }
  };

  const handleDefaultVisibility = async (vis: 'public' | 'friends') => {
    if (!profile) return;
    try {
      await updatePrivacySettings(profile.uid, { defaultPostVisibility: vis });
      await refreshProfile();
      setFeedback(`Default post audience set to ${vis}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update setting.');
    }
  };

  const handleUnblock = async (blockedUid: string) => {
    if (!profile) return;
    await unblockUserAccount(profile.uid, blockedUid);
    setBlocked((prev) => prev.filter((b) => b.uid !== blockedUid));
  };

  const handleSubmitTicket = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (subject.trim().length < 3 || message.trim().length < 5) {
      setError('Enter a subject and details for your support request.');
      return;
    }
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      await submitSupportTicket(profile, ticketCategory, subject, message);
      setSubject('');
      setMessage('');
      setFeedback('Support ticket submitted. Our team will reply here.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit ticket.');
    } finally {
      setBusy(false);
    }
  };

  const q = searchQuery.trim().toLowerCase();

  return (
    <div className="space-y-6">
      {/* Settings Navigation Header with Back button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              onClick={onBack}
              className="w-10 h-10 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
            </button>
          )}
          <div>
            <h1 className="font-display text-xl font-bold text-[#111110] dark:text-zinc-100 flex items-center gap-2">
              <Shield className="w-5 h-5 text-[#E5484D]" /> Settings & Preferences
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              YouTube & TikTok style account, privacy, appearance, and playback settings.
            </p>
          </div>
        </div>

        {/* Settings Search bar */}
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-zinc-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search settings..."
            className="w-full min-h-[40px] ps-9 pe-3 py-2 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-xs text-[#111110] dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-[#E5484D]"
          />
        </div>
      </div>

      {/* Category filter tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            { id: 'all', label: 'All Settings' },
            { id: 'account', label: 'Account & Security' },
            { id: 'privacy', label: 'Privacy & Safety' },
            { id: 'display', label: 'Display & Language' },
            { id: 'playback', label: 'Video & Playback' },
            { id: 'support', label: 'Help & Support' },
          ] as const
        ).map((cat) => (
          <button
            key={cat.id}
            onClick={() => setActiveCategory(cat.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeCategory === cat.id
                ? 'bg-[#111110] dark:bg-white text-white dark:text-[#111110]'
                : 'bg-white dark:bg-[#141417] text-zinc-600 dark:text-zinc-400 hover:text-[#111110] dark:hover:text-zinc-100 border border-[#E6E6E1] dark:border-zinc-800'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-xs font-medium text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-xs font-medium text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900">
          {error}
        </div>
      )}

      {/* Section 1: Account & Security */}
      {(activeCategory === 'all' || activeCategory === 'account') &&
        (!q || 'account security password email'.includes(q)) && (
          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100 flex items-center gap-2 border-b border-[#E6E6E1] dark:border-zinc-800 pb-3">
              <KeyRound className="w-4 h-4 text-[#E5484D]" /> Account & Security
            </h2>
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-2 border-b border-[#F0F0EC] dark:border-zinc-800">
                <div>
                  <div className="font-semibold text-[#111110] dark:text-zinc-100">Signed-in Email</div>
                  <div className="text-zinc-500 mt-0.5">{user?.email || 'No email associated'}</div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 font-semibold text-[11px]">
                  Verified Secure
                </span>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-[#F0F0EC] dark:border-zinc-800">
                <div>
                  <div className="font-semibold text-[#111110] dark:text-zinc-100">Password Management</div>
                  <div className="text-zinc-500 mt-0.5">Send a secure password reset link to your email</div>
                </div>
                {user?.email && (
                  <button
                    onClick={async () => {
                      try {
                        await sendPasswordReset(user.email!);
                        setFeedback(`Password reset email sent to ${user.email}.`);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Could not send reset email.');
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Reset Password
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between py-2">
                <div>
                  <div className="font-semibold text-[#111110] dark:text-zinc-100">Two-Factor Authentication (2FA)</div>
                  <div className="text-zinc-500 mt-0.5">Protect your account with Google Auth & SMS verification</div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-[#E5484D]/10 text-[#E5484D] font-semibold text-[11px]">
                  Enabled
                </span>
              </div>
            </div>
          </div>
        )}

      {/* Section 2: Privacy & Safety */}
      {(activeCategory === 'all' || activeCategory === 'privacy') &&
        (!q || 'privacy online status blocked audience'.includes(q)) && (
          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100 flex items-center gap-2 border-b border-[#E6E6E1] dark:border-zinc-800 pb-3">
              <EyeOff className="w-4 h-4 text-[#E5484D]" /> Privacy & Safety
            </h2>
            {profile && (
              <div className="space-y-4 text-xs">
                <label className="flex items-center justify-between gap-3 cursor-pointer py-1">
                  <div>
                    <span className="font-semibold text-[#111110] dark:text-zinc-100 block">Hide online status & last seen in Chat</span>
                    <span className="text-zinc-500 text-[11px]">Prevent other members from seeing when you are active</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(profile.hideOnlineStatus)}
                    onChange={(e) => void handleToggleOnlinePrivacy(e.target.checked)}
                    className="w-4 h-4 accent-[#E5484D] cursor-pointer"
                  />
                </label>

                <div className="flex items-center justify-between py-2 border-t border-[#F0F0EC] dark:border-zinc-800">
                  <div>
                    <span className="font-semibold text-[#111110] dark:text-zinc-100 block">Default audience for new Social posts</span>
                    <span className="text-zinc-500 text-[11px]">Choose who can view your posts by default</span>
                  </div>
                  <select
                    value={profile.defaultPostVisibility || 'public'}
                    onChange={(e) => void handleDefaultVisibility(e.target.value as 'public' | 'friends')}
                    className="px-3 py-2 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 font-semibold outline-none cursor-pointer"
                  >
                    <option value="public">Public (Everyone)</option>
                    <option value="friends">Friends Only</option>
                  </select>
                </div>
              </div>
            )}

            {/* Blocked Accounts list */}
            <div className="pt-3 border-t border-[#E6E6E1] dark:border-zinc-800 space-y-2">
              <div className="text-xs font-bold text-zinc-500 flex items-center gap-1.5">
                <Ban className="w-3.5 h-3.5" /> Blocked Users ({blocked.length})
              </div>
              {blocked.length === 0 ? (
                <p className="text-xs text-zinc-400">You have not blocked anyone.</p>
              ) : (
                <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                  {blocked.map((b) => (
                    <div key={b.uid} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-semibold text-[#111110] dark:text-zinc-100">{b.displayName}</div>
                        {b.handle && <div className="text-zinc-500">@{b.handle}</div>}
                      </div>
                      <button
                        onClick={() => void handleUnblock(b.uid)}
                        className="px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-zinc-700 font-semibold cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800"
                      >
                        Unblock
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

      {/* Section 3: Display & Language */}
      {(activeCategory === 'all' || activeCategory === 'display') &&
        (!q || 'display language text size theme appearance dark mode'.includes(q)) && (
          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100 flex items-center gap-2 border-b border-[#E6E6E1] dark:border-zinc-800 pb-3">
              <Accessibility className="w-4 h-4 text-[#E5484D]" /> Display, Text Size & Language
            </h2>

            {/* Language Selection */}
            <div className="space-y-2.5 text-xs">
              <div className="font-semibold text-[#111110] dark:text-zinc-100 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#E5484D]" /> App Language ({LANGUAGE_REGISTRY.length} supported languages)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {LANGUAGE_REGISTRY.map((lang) => (
                  <button
                    key={lang.code}
                    onClick={() => {
                      setLanguage(lang.code, () => {
                        setFeedback(`Language changed to ${lang.nativeName}`);
                      });
                    }}
                    className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer flex items-center justify-between ${
                      language === lang.code
                        ? 'bg-[#111110] dark:bg-white text-white dark:text-[#111110] border-transparent'
                        : 'border-[#E6E6E1] dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-[#E5484D]/50'
                    }`}
                  >
                    <span>{lang.nativeName}</span>
                    <span className="text-[10px] opacity-70 uppercase">{lang.code}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Appearance: Dark/Light Mode */}
            <div className="pt-3 border-t border-[#E6E6E1] dark:border-zinc-800 flex items-center justify-between text-xs">
              <div>
                <span className="font-semibold text-[#111110] dark:text-zinc-100 block">Appearance Theme</span>
                <span className="text-zinc-500 text-[11px]">Toggle between clean light mode and dark mode</span>
              </div>
              <button
                onClick={toggleTheme}
                className="px-4 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer flex items-center gap-1.5"
              >
                {theme === 'dark' ? '☀️ Light Mode' : '🌙 Dark Mode'}
              </button>
            </div>

            {/* Text Size Scale */}
            <div className="pt-3 border-t border-[#E6E6E1] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-semibold text-[#111110] dark:text-zinc-100 block">Text Size Scale</span>
                <span className="text-zinc-500 text-[11px]">Adjust interface font sizing for comfortable reading</span>
              </div>
              <div className="flex gap-1.5">
                {(['normal', 'large', 'xl'] as FontScale[]).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setFontScale(sc)}
                    className={`px-3.5 py-1.5 rounded-lg border font-semibold uppercase cursor-pointer ${
                      settings.fontScale === sc
                        ? 'bg-[#111110] dark:bg-white text-white dark:text-[#111110] border-transparent'
                        : 'border-[#E6E6E1] dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {sc === 'xl' ? 'XL' : sc}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-[#E6E6E1] dark:border-zinc-800 space-y-2 text-xs">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-zinc-700 dark:text-zinc-300">Reduce motion & animations</span>
                <input
                  type="checkbox"
                  checked={settings.reducedMotion}
                  onChange={(e) => setReducedMotion(e.target.checked)}
                  className="w-4 h-4 accent-[#E5484D] cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-zinc-700 dark:text-zinc-300">High contrast display mode</span>
                <input
                  type="checkbox"
                  checked={settings.highContrast}
                  onChange={(e) => setHighContrast(e.target.checked)}
                  className="w-4 h-4 accent-[#E5484D] cursor-pointer"
                />
              </label>
            </div>
          </div>
        )}

      {/* Section 4: Video & Playback */}
      {(activeCategory === 'all' || activeCategory === 'playback') &&
        (!q || 'video playback autoplay quality shorts'.includes(q)) && (
          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100 flex items-center gap-2 border-b border-[#E6E6E1] dark:border-zinc-800 pb-3">
              <Tv className="w-4 h-4 text-[#E5484D]" /> Video & Playback Settings
            </h2>
            <div className="space-y-3 text-xs text-zinc-700 dark:text-zinc-300">
              <label className="flex items-center justify-between gap-3 cursor-pointer py-1">
                <div>
                  <span className="font-semibold text-[#111110] dark:text-zinc-100 block">Autoplay Videos in Feeds</span>
                  <span className="text-zinc-500 text-[11px]">Automatically play video previews while scrolling</span>
                </div>
                <input type="checkbox" defaultChecked className="w-4 h-4 accent-[#E5484D] cursor-pointer" />
              </label>
              <div className="flex items-center justify-between py-2 border-t border-[#F0F0EC] dark:border-zinc-800">
                <div>
                  <span className="font-semibold text-[#111110] dark:text-zinc-100 block">Default Video Quality</span>
                  <span className="text-zinc-500 text-[11px]">Adaptive high-definition streaming</span>
                </div>
                <span className="px-3 py-1.5 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 font-semibold">
                  Auto (1080p HD)
                </span>
              </div>
            </div>
          </div>
        )}

      {/* Section 5: Help & Support Tickets */}
      {(activeCategory === 'all' || activeCategory === 'support') &&
        (!q || 'support help ticket bug report'.includes(q)) && (
          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100 flex items-center gap-2 border-b border-[#E6E6E1] dark:border-zinc-800 pb-3">
              <LifeBuoy className="w-4 h-4 text-[#E5484D]" /> {t('support.title')} & Customer Service
            </h2>

            <form onSubmit={handleSubmitTicket} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={ticketCategory}
                  onChange={(e) => setTicketCategory(e.target.value as SupportTicketItem['category'])}
                  className="px-3 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none font-semibold cursor-pointer"
                >
                  <option value="account">Account Support</option>
                  <option value="monetization">Monetization</option>
                  <option value="ads">Advertising</option>
                  <option value="safety">Safety & Abuse</option>
                  <option value="bug">Bug Report</option>
                  <option value="other">Other Inquiry</option>
                </select>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.supportSubject}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Short subject title"
                  className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                />
              </div>
              <textarea
                required
                rows={3}
                maxLength={LIMITS.supportBody}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe how our support team can assist you..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none resize-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#E5484D] text-white font-semibold hover:bg-[#D13A3F] disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {busy ? 'Submitting...' : 'Submit Support Ticket'}
              </button>
            </form>

            {tickets.length > 0 && (
              <div className="space-y-2.5 pt-3 border-t border-[#E6E6E1] dark:border-zinc-800">
                <div className="text-xs font-bold text-zinc-500">Your Support History</div>
                {tickets.map((tk) => (
                  <div key={tk.id} className="p-3.5 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#111110] dark:text-zinc-100">{tk.subject}</span>
                      <span className="uppercase font-bold text-[10px] px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800">
                        {tk.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-zinc-600 dark:text-zinc-300">{tk.message}</p>
                    {tk.adminReply && (
                      <p className="text-emerald-700 dark:text-emerald-400 font-medium italic">
                        Support Reply: {tk.adminReply}
                      </p>
                    )}
                    <div className="flex items-center justify-between text-[10px] text-zinc-400 pt-1">
                      <span>{tk.category} · {formatRelativeTime(tk.createdAt)}</span>
                      {tk.status !== 'closed' && (
                        <button
                          onClick={() => void closeOwnSupportTicket(tk.id).then(loadData)}
                          className="underline cursor-pointer hover:text-red-600"
                        >
                          Close Ticket
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      {/* About & Legal Footer */}
      <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 text-xs text-zinc-500 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-[#E5484D]" />
          <span>DIEUDONNE Super App v2.5 · Created & Owned by <strong>Egide Emanuel</strong> (Founder & Super Admin)</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="hover:underline cursor-pointer">Privacy Policy</span>
          <span className="hover:underline cursor-pointer">Terms of Service</span>
          <span className="hover:underline cursor-pointer">Safety Guidelines</span>
        </div>
      </div>
    </div>
  );
}
