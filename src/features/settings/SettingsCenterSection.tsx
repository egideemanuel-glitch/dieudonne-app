import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bell,
  Check,
  CheckCircle2,
  ChevronRight,
  Clapperboard,
  Download,
  Eye,
  FileText,
  Globe,
  HardDrive,
  HelpCircle,
  Info,
  Lock,
  LogOut,
  Megaphone,
  MessageCircle,
  Moon,
  PlaySquare,
  RefreshCw,
  Search,
  Shield,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Trophy,
  User,
  UserCheck,
  Users,
  UserX,
  Volume2,
  Wallet,
  X,
} from 'lucide-react';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import {
  fetchBlockedUsers,
  submitSupportTicket,
  unblockUserAccount,
} from '../../services/ecosystemService';
import {
  DEFAULT_SETTINGS,
  loadComprehensiveSettings,
  resetComprehensiveSettings,
  saveComprehensiveSettings,
  SETTINGS_CATEGORIES,
} from '../../services/settingsService';
import { updateUserProfile } from '../../services/socialService';
import {
  LANGUAGE_REGISTRY,
  type AppSection,
  type BlockedUserRecord,
  type ComprehensiveSettingsData,
  type SettingsCategoryKey,
} from '../../types/models';

interface SettingsCenterSectionProps {
  onBack?: () => void;
  onOpenSection?: (section: AppSection, focusId?: string) => void;
  initialCategory?: SettingsCategoryKey;
}

const ICON_MAP: Record<string, any> = {
  User,
  Lock,
  Shield,
  Bell,
  Globe,
  Moon,
  Eye,
  PlaySquare,
  Clapperboard,
  Trophy,
  MessageCircle,
  Users,
  HardDrive,
  UserX,
  BarChart3,
  Megaphone,
  Wallet,
  UserCheck,
  HelpCircle,
  AlertCircle,
  FileText,
  Info,
  LogOut,
};

export function SettingsCenterSection({
  onBack,
  onOpenSection,
  initialCategory = 'account',
}: SettingsCenterSectionProps) {
  const { user, profile, isVerified, logout, deleteAccountAndData, sendPasswordReset, refreshProfile } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { language, setLanguage } = useLanguage();
  const {
    settings: a11ySettings,
    setFontScale: setA11yFontScale,
    setHighContrast: setA11yHighContrast,
    setReducedMotion: setA11yReducedMotion,
  } = useAccessibility();

  const [settings, setSettings] = useState<ComprehensiveSettingsData>(DEFAULT_SETTINGS);
  const [activeCategory, setActiveCategory] = useState<SettingsCategoryKey>(initialCategory);
  const [searchQuery, setSearchQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [cloudBlocked, setCloudBlocked] = useState<BlockedUserRecord[]>([]);
  const [bugCategory, setBugCategory] = useState<'bug' | 'account' | 'safety' | 'ads' | 'other'>('bug');
  const [bugDescription, setBugDescription] = useState('');
  const [submittingBug, setSubmittingBug] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  // Load persisted settings + blocked users on mount
  useEffect(() => {
    loadComprehensiveSettings(user?.uid).then((data) => {
      if (profile) {
        setSettings({
          ...data,
          displayName: profile.displayName || data.displayName,
          handle: profile.handle || data.handle,
          bio: profile.bio ?? data.bio,
          location: profile.location ?? data.location,
        });
      } else {
        setSettings(data);
      }
    });
    if (user?.uid) {
      fetchBlockedUsers(user.uid)
        .then(setCloudBlocked)
        .catch(() => setCloudBlocked([]));
    } else {
      setCloudBlocked([]);
    }
  }, [user?.uid, profile]);

  // Sync contextual settings to state
  useEffect(() => {
    if (language) {
      setSettings((prev) => ({ ...prev, language }));
    }
  }, [language]);

  const showError = (msg: string) => {
    setErrorBanner(msg);
    setTimeout(() => setErrorBanner(null), 4000);
  };

  const updateSetting = async <K extends keyof ComprehensiveSettingsData>(
    key: K,
    val: ComprehensiveSettingsData[K],
  ) => {
    const next = { ...settings, [key]: val };
    setSettings(next);
    setSaving(true);
    setErrorBanner(null);
    try {
      const res = await saveComprehensiveSettings({ [key]: val }, user?.uid, Boolean(user?.uid && isVerified));
      setSavedBanner(`Saved at ${res.savedAt}`);
      setTimeout(() => setSavedBanner(null), 3000);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Could not save preference.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfileChanges = async () => {
    const trimmedName = settings.displayName.trim();
    const trimmedHandle = settings.handle.trim().toLowerCase();
    if (trimmedName.length < 2) {
      showError('Display name must be at least 2 characters.');
      return;
    }
    if (!/^[a-z0-9_.]{2,32}$/.test(trimmedHandle)) {
      showError('Handle must be 2-32 lowercase letters, numbers, dots, or underscores.');
      return;
    }
    setSaving(true);
    setErrorBanner(null);
    try {
      await saveComprehensiveSettings(
        {
          displayName: trimmedName,
          handle: trimmedHandle,
          bio: settings.bio.trim(),
          location: settings.location.trim(),
        },
        user?.uid,
        Boolean(user?.uid && isVerified),
      );
      if (profile && isVerified) {
        await updateUserProfile(profile.uid, {
          displayName: trimmedName,
          handle: trimmedHandle,
          bio: settings.bio.trim(),
          location: settings.location.trim(),
        });
        await refreshProfile();
      }
      setSavedBanner('Profile details validated and saved');
      setTimeout(() => setSavedBanner(null), 3500);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    setSaving(true);
    try {
      const defaults = await resetComprehensiveSettings(user?.uid && isVerified ? user.uid : undefined);
      setSettings(defaults);
      setSavedBanner('Preferences restored to DIEUDONNE defaults');
      setTimeout(() => setSavedBanner(null), 3500);
    } finally {
      setSaving(false);
    }
  };

  // Filter categories by search query
  const filteredCategories = useMemo(() => {
    if (!searchQuery.trim()) return SETTINGS_CATEGORIES;
    const q = searchQuery.toLowerCase().trim();
    return SETTINGS_CATEGORIES.filter(
      (cat) =>
        cat.title.toLowerCase().includes(q) ||
        cat.subtitle.toLowerCase().includes(q) ||
        String(cat.number).includes(q) ||
        cat.key.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  const currentCategoryMeta = useMemo(() => {
    return SETTINGS_CATEGORIES.find((c) => c.key === activeCategory) || SETTINGS_CATEGORIES[0];
  }, [activeCategory]);

  const handlePasswordReset = async () => {
    if (!user?.email) {
      showError('Sign in with an email account to send a password reset link.');
      return;
    }
    try {
      await sendPasswordReset(user.email);
      setSavedBanner(`Password reset instructions sent to ${user.email}`);
      setTimeout(() => setSavedBanner(null), 4000);
    } catch {
      showError('Could not send password reset email.');
    }
  };

  const handleClearCache = () => {
    try {
      localStorage.removeItem('dieudonne_live_matches_cache');
      void updateSetting('cacheClearedTimestamp', new Date().toISOString());
      setSavedBanner('Local media and sports cache cleared');
      setTimeout(() => setSavedBanner(null), 3500);
    } catch {
      // ignore
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') return;
    setDeleting(true);
    try {
      await deleteAccountAndData();
      if (onBack) onBack();
    } catch {
      setDeleting(false);
      showError('Could not delete account. Re-authenticate first.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-6">
      {/* Save & error confirmation floating toasts */}
      {savedBanner && (
        <div className="fixed bottom-20 md:bottom-8 start-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-zinc-900/95 dark:bg-white/95 text-white dark:text-zinc-900 text-xs font-semibold shadow-2xl backdrop-blur-md flex items-center gap-2 animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-[#E5484D]" />
          <span>{savedBanner}</span>
        </div>
      )}
      {errorBanner && (
        <div className="fixed bottom-20 md:bottom-8 start-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-red-600 text-white text-xs font-semibold shadow-2xl flex items-center gap-2 animate-fade-in">
          <AlertCircle className="w-4 h-4" />
          <span>{errorBanner}</span>
        </div>
      )}

      {/* Header with Back, Title, Reset, and Search Bar */}
      <div className="space-y-4 pb-3 border-b border-[#E6E6E1] dark:border-zinc-800">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Back"
                className="w-9 h-9 rounded-xl bg-white dark:bg-[#18181D] border border-[#E6E6E1] dark:border-zinc-800 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-[#111110] dark:hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
              </button>
            )}
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#111110] dark:text-zinc-100 tracking-tight flex items-center gap-2">
                Settings Center
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#E5484D]/10 text-[#E5484D] font-mono-num font-bold">
                  23 CATEGORIES
                </span>
              </h1>
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
                Organized preferences for your account, videos, live sports, privacy, language, and security.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            {saving && (
              <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#E5484D]" />
                <span>Saving...</span>
              </div>
            )}
            <button
              type="button"
              onClick={handleResetDefaults}
              className="px-3 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-800 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Reset Defaults
            </button>
          </div>
        </div>

        {/* Settings Search Field */}
        <div className="relative max-w-xl">
          <Search className="w-4 h-4 text-zinc-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search all 23 settings categories (e.g. quality, theme, language, match, password)..."
            className="w-full h-11 ps-9 pe-4 rounded-xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 text-xs sm:text-sm font-medium outline-none focus:border-[#E5484D]/50 transition-colors shadow-xs"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute end-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Categories Sidebar (23 categories) */}
        <div className="lg:col-span-5 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden divide-y divide-[#E6E6E1] dark:divide-zinc-800 max-h-[78vh] overflow-y-auto no-scrollbar shadow-xs">
          {filteredCategories.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-400">
              No settings category matching "{searchQuery}".
            </div>
          ) : (
            filteredCategories.map((cat) => {
              const active = activeCategory === cat.key;
              const Icon = ICON_MAP[cat.iconName] || Info;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setActiveCategory(cat.key)}
                  className={`w-full p-3 sm:p-3.5 flex items-center justify-between gap-3 text-start transition-all cursor-pointer ${
                    active
                      ? 'bg-[#E5484D]/10 text-[#E5484D]'
                      : 'hover:bg-zinc-50 dark:hover:bg-zinc-900/60 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-[#E5484D] text-white shadow-xs'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono-num font-bold text-zinc-400">
                          {cat.number}.
                        </span>
                        <span className="text-xs sm:text-sm font-bold truncate">
                          {cat.title}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 truncate">
                        {cat.subtitle}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className={`w-4 h-4 shrink-0 transition-transform ${active ? 'text-[#E5484D] translate-x-0.5' : 'text-zinc-400'}`} />
                </button>
              );
            })
          )}
        </div>

        {/* Right Active Category Setting Panel */}
        <div className="lg:col-span-7 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-6">
          {/* Panel Category Header */}
          <div className="flex items-center gap-3 pb-4 border-b border-[#E6E6E1] dark:border-zinc-800">
            <div className="w-10 h-10 rounded-2xl bg-[#E5484D]/10 text-[#E5484D] flex items-center justify-center shrink-0">
              {(() => {
                const Icon = ICON_MAP[currentCategoryMeta.iconName] || Info;
                return <Icon className="w-5 h-5" />;
              })()}
            </div>
            <div>
              <div className="text-xs font-mono font-bold text-[#E5484D] uppercase tracking-wider">
                Category {currentCategoryMeta.number} of 23
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#111110] dark:text-zinc-100">
                {currentCategoryMeta.title}
              </h2>
            </div>
          </div>

          {/* 1. Account and Profile */}
          {activeCategory === 'account' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-zinc-500">Display Name</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={settings.displayName}
                    onChange={(e) => setSettings((prev) => ({ ...prev, displayName: e.target.value }))}
                    className="w-full h-10 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-sm outline-none focus:border-[#E5484D]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-zinc-500">Handle / Username</label>
                  <input
                    type="text"
                    maxLength={32}
                    value={settings.handle}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        handle: e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''),
                      }))
                    }
                    className="w-full h-10 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-sm outline-none font-mono focus:border-[#E5484D]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-500">Bio</label>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={settings.bio}
                  onChange={(e) => setSettings((prev) => ({ ...prev, bio: e.target.value }))}
                  className="w-full p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-sm outline-none resize-none focus:border-[#E5484D]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-zinc-500">Location</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={settings.location}
                    onChange={(e) => setSettings((prev) => ({ ...prev, location: e.target.value }))}
                    className="w-full h-10 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-sm outline-none focus:border-[#E5484D]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-zinc-500">Email Address</label>
                  <input
                    type="text"
                    disabled
                    value={user?.email || settings.email}
                    className="w-full h-10 px-3.5 rounded-xl bg-zinc-100 dark:bg-zinc-800/60 text-zinc-500 text-sm outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <p className="text-xs text-zinc-500">
                  {profile ? 'Syncs directly with your verified DIEUDONNE profile.' : 'Sign in to sync profile details across devices.'}
                </p>
                <button
                  type="button"
                  onClick={handleSaveProfileChanges}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-bold hover:bg-[#D13A3F] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Profile Changes'}
                </button>
              </div>
            </div>
          )}

          {/* 2. Login and Security */}
          {activeCategory === 'security' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#111110] dark:text-zinc-100">
                      Two-Factor Authentication (2FA)
                    </h3>
                    <p className="text-xs text-zinc-500">
                      Require verified security approval when signing in from an unrecognized device.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.twoFactorEnabled}
                    onChange={(e) => updateSetting('twoFactorEnabled', e.target.checked)}
                    className="w-4 h-4 accent-[#E5484D] cursor-pointer"
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800 space-y-2">
                <h3 className="text-sm font-bold text-[#111110] dark:text-zinc-100">
                  Password & Credentials
                </h3>
                <p className="text-xs text-zinc-500">
                  Send a secured reset link to your registered email account to update your password.
                </p>
                <button
                  type="button"
                  onClick={handlePasswordReset}
                  className="px-4 py-2 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold cursor-pointer"
                >
                  Send Password Reset Email
                </button>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-500">Session Timeout (Minutes)</label>
                <select
                  value={settings.sessionTimeoutMinutes}
                  onChange={(e) => updateSetting('sessionTimeoutMinutes', Number(e.target.value))}
                  className="w-full h-10 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-sm outline-none cursor-pointer"
                >
                  <option value={15}>15 Minutes</option>
                  <option value={30}>30 Minutes</option>
                  <option value={60}>1 Hour</option>
                  <option value={1440}>24 Hours</option>
                  <option value={10080}>7 Days</option>
                </select>
              </div>
            </div>
          )}

          {/* 3. Privacy and Permissions */}
          {activeCategory === 'privacy' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-500">Profile Visibility</label>
                <select
                  value={settings.profileVisibility}
                  onChange={(e) => updateSetting('profileVisibility', e.target.value as any)}
                  className="w-full h-10 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-sm outline-none cursor-pointer"
                >
                  <option value="public">Public (Everyone can discover your profile)</option>
                  <option value="friends">Friends Only</option>
                  <option value="private">Private (Restricted)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-500">Who Can Send Direct Messages</label>
                <select
                  value={settings.whoCanMessage}
                  onChange={(e) => updateSetting('whoCanMessage', e.target.value as any)}
                  className="w-full h-10 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-sm outline-none cursor-pointer"
                >
                  <option value="everyone">Everyone</option>
                  <option value="friends">Friends Only</option>
                  <option value="none">Nobody</option>
                </select>
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800">
                <div>
                  <h4 className="text-xs font-bold text-[#111110] dark:text-zinc-100">Hide Online Status</h4>
                  <p className="text-[11px] text-zinc-500">Do not display the green active indicator to other users.</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.hideOnlineStatus}
                  onChange={(e) => updateSetting('hideOnlineStatus', e.target.checked)}
                  className="w-4 h-4 accent-[#E5484D] cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800">
                <div>
                  <h4 className="text-xs font-bold text-[#111110] dark:text-zinc-100">Hide Last Seen</h4>
                  <p className="text-[11px] text-zinc-500">Conceal timestamp of your last active session.</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.hideLastSeen}
                  onChange={(e) => updateSetting('hideLastSeen', e.target.checked)}
                  className="w-4 h-4 accent-[#E5484D] cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* 4. Notifications */}
          {activeCategory === 'notifications' && (
            <div className="space-y-3">
              {[
                { key: 'pushNotifications', title: 'Push Notifications', desc: 'Receive instant alerts on match starts, comments and followers.' },
                { key: 'emailDigest', title: 'Email Digest', desc: 'Periodic summary of top trending videos and network updates.' },
                { key: 'soundAlerts', title: 'Sound Effects', desc: 'Play pleasant audible notification chime on incoming actions.' },
                { key: 'vibrateOnAlert', title: 'Vibration Haptics', desc: 'Trigger device haptic feedback on urgent alerts.' },
              ].map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800"
                >
                  <div>
                    <h4 className="text-xs font-bold text-[#111110] dark:text-zinc-100">{item.title}</h4>
                    <p className="text-[11px] text-zinc-500">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(settings[item.key as keyof ComprehensiveSettingsData])}
                    onChange={(e) => updateSetting(item.key as keyof ComprehensiveSettingsData, e.target.checked as any)}
                    className="w-4 h-4 accent-[#E5484D] cursor-pointer"
                  />
                </div>
              ))}
            </div>
          )}

          {/* 5. Language */}
          {activeCategory === 'language' && (
            <div className="space-y-4">
              <p className="text-xs text-zinc-500">
                Select your preferred native language for navigation, subtitles, buttons and AI assistant interactions:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {LANGUAGE_REGISTRY.map((lang) => {
                  const selected = language === lang.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => {
                        setLanguage(lang.code);
                        updateSetting('language', lang.code);
                      }}
                      className={`p-3 rounded-xl border text-start flex items-center justify-between transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#E5484D] bg-[#E5484D]/10 text-[#E5484D]'
                          : 'border-[#E6E6E1] dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      <div>
                        <span className="text-xs font-bold block">{lang.nativeName}</span>
                        <span className="text-[10px] text-zinc-400">{lang.name} ({lang.region})</span>
                      </div>
                      {selected && <Check className="w-4 h-4" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 6. Appearance and Themes */}
          {activeCategory === 'appearance' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (theme !== 'dark') toggleTheme();
                    updateSetting('theme', 'dark');
                  }}
                  className={`p-4 rounded-2xl border text-center space-y-2 cursor-pointer transition-all ${
                    theme === 'dark'
                      ? 'border-[#E5484D] bg-[#E5484D]/10'
                      : 'border-[#E6E6E1] dark:border-zinc-800'
                  }`}
                >
                  <Moon className="w-6 h-6 mx-auto text-[#E5484D]" />
                  <span className="text-xs font-bold block text-zinc-100">Dark Mode</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (theme !== 'light') toggleTheme();
                    updateSetting('theme', 'light');
                  }}
                  className={`p-4 rounded-2xl border text-center space-y-2 cursor-pointer transition-all ${
                    theme === 'light'
                      ? 'border-[#E5484D] bg-[#E5484D]/10'
                      : 'border-[#E6E6E1] dark:border-zinc-800'
                  }`}
                >
                  <Sun className="w-6 h-6 mx-auto text-[#E5484D]" />
                  <span className="text-xs font-bold block text-zinc-900">Light Mode</span>
                </button>
              </div>
            </div>
          )}

          {/* 7. Text Size and Accessibility */}
          {activeCategory === 'accessibility' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-500">Text Size (Font Scale)</label>
                <div className="grid grid-cols-4 gap-2">
                  {(['small', 'normal', 'large', 'extra-large'] as const).map((scale) => {
                    const active = settings.fontScale === scale;
                    return (
                      <button
                        key={scale}
                        type="button"
                        onClick={() => {
                          setA11yFontScale(
                            scale === 'extra-large' ? 'xl' : scale === 'large' ? 'large' : 'normal',
                          );
                          updateSetting('fontScale', scale);
                        }}
                        className={`py-2 px-2 rounded-xl text-xs font-bold capitalize transition-colors cursor-pointer border ${
                          active
                            ? 'bg-[#E5484D] text-white border-[#E5484D]'
                            : 'bg-zinc-50 dark:bg-zinc-900 border-[#E6E6E1] dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                        }`}
                      >
                        {scale.replace('-', ' ')}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800">
                <div>
                  <h4 className="text-xs font-bold text-[#111110] dark:text-zinc-100">High Contrast Mode</h4>
                  <p className="text-[11px] text-zinc-500">Sharper borders and enhanced color contrast for clarity.</p>
                </div>
                <input
                  type="checkbox"
                  checked={a11ySettings.highContrast}
                  onChange={() => {
                    const nextVal = !a11ySettings.highContrast;
                    setA11yHighContrast(nextVal);
                    updateSetting('highContrast', nextVal);
                  }}
                  className="w-4 h-4 accent-[#E5484D] cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800">
                <div>
                  <h4 className="text-xs font-bold text-[#111110] dark:text-zinc-100">Reduce Motion</h4>
                  <p className="text-[11px] text-zinc-500">Disable smooth transitions and animated elements.</p>
                </div>
                <input
                  type="checkbox"
                  checked={a11ySettings.reducedMotion}
                  onChange={() => {
                    const nextVal = !a11ySettings.reducedMotion;
                    setA11yReducedMotion(nextVal);
                    updateSetting('reduceMotion', nextVal);
                  }}
                  className="w-4 h-4 accent-[#E5484D] cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* 8. Video Preferences */}
          {activeCategory === 'video_prefs' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-500">Default Video Quality</label>
                <select
                  value={settings.videoDefaultQuality}
                  onChange={(e) => updateSetting('videoDefaultQuality', e.target.value as any)}
                  className="w-full h-10 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-sm outline-none cursor-pointer"
                >
                  <option value="Auto">Auto (Adaptive bitrate)</option>
                  <option value="4K (2160p)">4K Ultra HD (2160p)</option>
                  <option value="1080p">Full HD (1080p)</option>
                  <option value="720p">HD (720p)</option>
                  <option value="480p">Data Saver (480p)</option>
                </select>
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800">
                <div>
                  <h4 className="text-xs font-bold text-[#111110] dark:text-zinc-100">Autoplay Next Video</h4>
                  <p className="text-[11px] text-zinc-500">Automatically start the next related video when finishing.</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.videoAutoplay}
                  onChange={(e) => updateSetting('videoAutoplay', e.target.checked)}
                  className="w-4 h-4 accent-[#E5484D] cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800">
                <div>
                  <h4 className="text-xs font-bold text-[#111110] dark:text-zinc-100">Captions & Subtitles Default On</h4>
                  <p className="text-[11px] text-zinc-500">Always render subtitles when available.</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.subtitlesDefaultOn}
                  onChange={(e) => updateSetting('subtitlesDefaultOn', e.target.checked)}
                  className="w-4 h-4 accent-[#E5484D] cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* 9. Shorts Preferences */}
          {activeCategory === 'shorts_prefs' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800">
                <div>
                  <h4 className="text-xs font-bold text-[#111110] dark:text-zinc-100">Auto-Advance on Completion</h4>
                  <p className="text-[11px] text-zinc-500">Swipe to next Short automatically when the clip finishes.</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.shortsAutoAdvance}
                  onChange={(e) => updateSetting('shortsAutoAdvance', e.target.checked)}
                  className="w-4 h-4 accent-[#E5484D] cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800">
                <div>
                  <h4 className="text-xs font-bold text-[#111110] dark:text-zinc-100">Data Saver Mode</h4>
                  <p className="text-[11px] text-zinc-500">Stream Shorts in optimized 720p to conserve mobile bandwidth.</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.shortsDataSaver}
                  onChange={(e) => updateSetting('shortsDataSaver', e.target.checked)}
                  className="w-4 h-4 accent-[#E5484D] cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* 10. Live Match Preferences */}
          {activeCategory === 'live_match_prefs' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-500">Score Auto-Refresh Interval</label>
                <select
                  value={settings.liveMatchAutoRefreshSec}
                  onChange={(e) => updateSetting('liveMatchAutoRefreshSec', Number(e.target.value))}
                  className="w-full h-10 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-sm outline-none cursor-pointer"
                >
                  <option value={15}>Every 15 Seconds (Ultra fast)</option>
                  <option value={30}>Every 30 Seconds (Recommended)</option>
                  <option value={60}>Every 60 Seconds (Data saving)</option>
                </select>
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800">
                <div>
                  <h4 className="text-xs font-bold text-[#111110] dark:text-zinc-100">Goal Sound Effects</h4>
                  <p className="text-[11px] text-zinc-500">Play a stadium cheer chime when a goal or basket is scored.</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.liveMatchGoalSounds}
                  onChange={(e) => updateSetting('liveMatchGoalSounds', e.target.checked)}
                  className="w-4 h-4 accent-[#E5484D] cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800">
                <div>
                  <h4 className="text-xs font-bold text-[#111110] dark:text-zinc-100">Spoiler Protection</h4>
                  <p className="text-[11px] text-zinc-500">Hide live scores by default until tapped to avoid spoilers.</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.liveMatchSpoilerProtection}
                  onChange={(e) => updateSetting('liveMatchSpoilerProtection', e.target.checked)}
                  className="w-4 h-4 accent-[#E5484D] cursor-pointer"
                />
              </div>

              {onOpenSection && (
                <button
                  type="button"
                  onClick={() => onOpenSection('live_match')}
                  className="w-full py-2.5 rounded-xl bg-[#E5484D] text-white text-xs font-bold hover:bg-[#D13A3F] transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Trophy className="w-4 h-4" />
                  <span>Open Live Match Sports Hub</span>
                </button>
              )}
            </div>
          )}

          {/* 11. Chat Settings */}
          {activeCategory === 'chat_settings' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800">
                <div>
                  <h4 className="text-xs font-bold text-[#111110] dark:text-zinc-100">Read Receipts (Blue Ticks)</h4>
                  <p className="text-[11px] text-zinc-500">Show when you have read messages in direct chats.</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.readReceipts}
                  onChange={(e) => updateSetting('readReceipts', e.target.checked)}
                  className="w-4 h-4 accent-[#E5484D] cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800">
                <div>
                  <h4 className="text-xs font-bold text-[#111110] dark:text-zinc-100">Enter Key to Send</h4>
                  <p className="text-[11px] text-zinc-500">Pressing Enter immediately sends message.</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.enterToSend}
                  onChange={(e) => updateSetting('enterToSend', e.target.checked)}
                  className="w-4 h-4 accent-[#E5484D] cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* 12. Social Settings */}
          {activeCategory === 'social_settings' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-500">Default Post Visibility</label>
                <select
                  value={settings.defaultPostVisibility}
                  onChange={(e) => updateSetting('defaultPostVisibility', e.target.value as any)}
                  className="w-full h-10 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-sm outline-none cursor-pointer"
                >
                  <option value="public">Public (Everyone on DIEUDONNE)</option>
                  <option value="friends">Friends Only</option>
                </select>
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800">
                <div>
                  <h4 className="text-xs font-bold text-[#111110] dark:text-zinc-100">Allow Tagging</h4>
                  <p className="text-[11px] text-zinc-500">Allow friends to tag your profile in posts and stories.</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.allowTagging}
                  onChange={(e) => updateSetting('allowTagging', e.target.checked)}
                  className="w-4 h-4 accent-[#E5484D] cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* 13. Downloads and Storage */}
          {activeCategory === 'downloads_storage' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-[#111110] dark:text-zinc-100">Cached Media Data</h4>
                    <p className="text-xs text-zinc-500">Cached video previews, match rosters, and thumbnails.</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearCache}
                    className="px-3.5 py-1.5 rounded-xl bg-zinc-200 dark:bg-zinc-800 text-xs font-semibold hover:bg-zinc-300 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                  >
                    Clear Cache
                  </button>
                </div>
                {settings.cacheClearedTimestamp && (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                    Last cleared: {new Date(settings.cacheClearedTimestamp).toLocaleDateString()}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* 14. Blocked Accounts */}
          {activeCategory === 'blocked_accounts' && (
            <div className="space-y-3">
              <p className="text-xs text-zinc-500">
                Blocked users cannot send you messages, comment on your videos, or discover your posts.
              </p>
              {cloudBlocked.length === 0 && settings.blockedUsers.length === 0 ? (
                <div className="p-8 text-center rounded-xl bg-zinc-50 dark:bg-zinc-900/40 border border-[#E6E6E1] dark:border-zinc-800 text-xs text-zinc-400">
                  You have not blocked any accounts.
                </div>
              ) : (
                <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                  {cloudBlocked.map((b) => (
                    <div key={b.uid} className="py-2.5 flex items-center justify-between">
                      <div>
                        <span className="text-xs font-semibold block">{b.displayName}</span>
                        <span className="text-[11px] text-zinc-400">@{b.handle}</span>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!user?.uid) return;
                          try {
                            await unblockUserAccount(user.uid, b.uid);
                            setCloudBlocked((prev) => prev.filter((item) => item.uid !== b.uid));
                            setSavedBanner(`Unblocked @${b.handle}`);
                            setTimeout(() => setSavedBanner(null), 3000);
                          } catch {
                            showError('Could not unblock account.');
                          }
                        }}
                        className="text-xs text-[#E5484D] font-bold cursor-pointer"
                      >
                        Unblock
                      </button>
                    </div>
                  ))}
                  {settings.blockedUsers
                    .filter((local) => !cloudBlocked.some((c) => c.uid === local.uid))
                    .map((b) => (
                      <div key={b.uid} className="py-2.5 flex items-center justify-between">
                        <span className="text-xs font-semibold">@{b.handle}</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateSetting(
                              'blockedUsers',
                              settings.blockedUsers.filter((u) => u.uid !== b.uid),
                            )
                          }
                          className="text-xs text-[#E5484D] font-bold cursor-pointer"
                        >
                          Unblock
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {/* 15. Creator Tools */}
          {activeCategory === 'creator_tools' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-500">Default Upload License</label>
                <select
                  value={settings.defaultContentLicense}
                  onChange={(e) => updateSetting('defaultContentLicense', e.target.value as any)}
                  className="w-full h-10 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-sm outline-none cursor-pointer"
                >
                  <option value="Standard DIEUDONNE License">Standard DIEUDONNE Creator License</option>
                  <option value="Creative Commons (BY-NC)">Creative Commons (Attribution Non-Commercial)</option>
                </select>
              </div>

              {onOpenSection && (
                <button
                  type="button"
                  onClick={() => onOpenSection('creator')}
                  className="w-full py-2.5 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-bold cursor-pointer flex items-center justify-center gap-2"
                >
                  <BarChart3 className="w-4 h-4" />
                  <span>Open Advanced Creator Studio</span>
                </button>
              )}
            </div>
          )}

          {/* 16. Advertising Preferences */}
          {activeCategory === 'ads_prefs' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800">
                <div>
                  <h4 className="text-xs font-bold text-[#111110] dark:text-zinc-100">Personalized Ads</h4>
                  <p className="text-[11px] text-zinc-500">Allow advertisements tailored to your viewing history.</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.personalizedAds}
                  onChange={(e) => updateSetting('personalizedAds', e.target.checked)}
                  className="w-4 h-4 accent-[#E5484D] cursor-pointer"
                />
              </div>

              {onOpenSection && (
                <button
                  type="button"
                  onClick={() => onOpenSection('ads')}
                  className="w-full py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold cursor-pointer flex items-center justify-center gap-2"
                >
                  <Megaphone className="w-4 h-4" />
                  <span>Manage Brand Campaigns in Advertiser Hub</span>
                </button>
              )}
            </div>
          )}

          {/* 17. Wallet and Payment History */}
          {activeCategory === 'wallet_payment' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-500">Preferred Payment Channel</label>
                <select
                  value={settings.preferredPaymentMethod}
                  onChange={(e) => updateSetting('preferredPaymentMethod', e.target.value as any)}
                  className="w-full h-10 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-sm outline-none cursor-pointer"
                >
                  <option value="mtn_momo">MTN Mobile Money (*182# Rwanda)</option>
                  <option value="airtel_money">Airtel Money</option>
                  <option value="card">Visa / Mastercard (Stripe Verified)</option>
                  <option value="wallet">DIEUDONNE Cloud Wallet Balance</option>
                </select>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Zero Card Data Storage
                </p>
                <p className="text-[11px]">
                  DIEUDONNE never stores raw debit card numbers or CVV codes. All payments are encrypted via direct gateway tokenization.
                </p>
              </div>
            </div>
          )}

          {/* 18. Parental and Safety Controls */}
          {activeCategory === 'parental_controls' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800">
                <div>
                  <h4 className="text-xs font-bold text-[#111110] dark:text-zinc-100">Restricted Mode (18+)</h4>
                  <p className="text-[11px] text-zinc-500">Filter out potentially mature videos and live discussions.</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.restrictedMode18Plus}
                  onChange={(e) => updateSetting('restrictedMode18Plus', e.target.checked)}
                  className="w-4 h-4 accent-[#E5484D] cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-500">Daily Screen Time Reminder (Minutes)</label>
                <select
                  value={settings.screenTimeLimitMinutes}
                  onChange={(e) => updateSetting('screenTimeLimitMinutes', Number(e.target.value))}
                  className="w-full h-10 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-sm outline-none cursor-pointer"
                >
                  <option value={0}>Off (No reminder)</option>
                  <option value={60}>60 Minutes (1 Hour)</option>
                  <option value={120}>120 Minutes (2 Hours)</option>
                  <option value={180}>180 Minutes (3 Hours)</option>
                </select>
              </div>
            </div>
          )}

          {/* 19. Help and Customer Support */}
          {activeCategory === 'help_support' && (
            <div className="space-y-4">
              <div className="space-y-2">
                {[
                  { q: 'How do I watch Live Matches on DIEUDONNE?', a: 'Navigate to Live Match in the top or bottom bar to see real-time scores. Matches with authorized rights show a red Watch Live button.' },
                  { q: 'How does creator monetization work?', a: 'Creators who reach 1,000 views and subscribers can apply in Creator Studio for verified ad-revenue sharing.' },
                  { q: 'Is my payment information secure?', a: 'Yes. We support MTN MoMo, Airtel Money, and Stripe tokenized cards with zero raw storage.' },
                ].map((faq, i) => (
                  <div key={i} className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800 space-y-1">
                    <h4 className="text-xs font-bold text-[#111110] dark:text-zinc-100">{faq.q}</h4>
                    <p className="text-xs text-zinc-500 leading-relaxed">{faq.a}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 20. Report a Problem */}
          {activeCategory === 'report_problem' && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const desc = bugDescription.trim();
                if (desc.length < 8) {
                  showError('Please provide at least 8 characters describing the problem.');
                  return;
                }
                setSubmittingBug(true);
                try {
                  if (profile && isVerified) {
                    await submitSupportTicket(
                      profile,
                      bugCategory,
                      `Settings Diagnostics (${bugCategory})`,
                      desc,
                    );
                    setSavedBanner('Support diagnostic ticket saved and sent to DIEUDONNE team.');
                  } else {
                    setSavedBanner('Diagnostic note recorded locally. Sign in with a verified email to send tickets to Support.');
                  }
                  setBugDescription('');
                  setTimeout(() => setSavedBanner(null), 4000);
                } catch (err) {
                  showError(err instanceof Error ? err.message : 'Could not submit report.');
                } finally {
                  setSubmittingBug(false);
                }
              }}
              className="space-y-3"
            >
              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-500">Issue Category</label>
                <select
                  value={bugCategory}
                  onChange={(e) => setBugCategory(e.target.value as typeof bugCategory)}
                  className="w-full h-10 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-sm outline-none"
                >
                  <option value="bug">Video, Shorts & Live Sports Playback</option>
                  <option value="account">Account, Login & Security</option>
                  <option value="ads">Advertising & Payments</option>
                  <option value="safety">Safety & Abuse Report</option>
                  <option value="other">Other / Suggestions</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-500">Problem Description</label>
                <textarea
                  required
                  rows={3}
                  maxLength={1500}
                  value={bugDescription}
                  onChange={(e) => setBugDescription(e.target.value)}
                  placeholder="Describe what occurred, your device model, and steps to reproduce..."
                  className="w-full p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-sm outline-none resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={submittingBug}
                className="w-full py-2.5 rounded-xl bg-[#E5484D] text-white text-xs font-bold cursor-pointer hover:bg-[#D13A3F] disabled:opacity-50 transition-colors"
              >
                {submittingBug ? 'Submitting...' : 'Submit Problem Report'}
              </button>
            </form>
          )}

          {/* 21. Terms and Privacy Policy */}
          {activeCategory === 'terms_privacy' && (
            <div className="space-y-3 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800 space-y-1">
                <h4 className="font-bold text-[#111110] dark:text-white">Broadcasting Rights & Sports Integrity</h4>
                <p>
                  DIEUDONNE strictly respects international sports broadcasting rights and regional syndication laws. Authorized streams are shown only when licensed agreements are in place. Gambling, betting or unregulated predictions are prohibited.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800 space-y-1">
                <h4 className="font-bold text-[#111110] dark:text-white">Privacy & User Safety</h4>
                <p>
                  User communications, private chats, and identity verification credentials are protected with end-to-end security rules. Content violating harassment or safety guidelines is removed upon review.
                </p>
              </div>
            </div>
          )}

          {/* 22. About DIEUDONNE */}
          {activeCategory === 'about' && (
            <div className="space-y-4">
              <div className="p-5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800 space-y-3 text-center">
                <div className="font-display text-2xl font-black text-[#111110] dark:text-white">
                  DIEUDONNE <span className="text-[#E5484D]">PRO</span>
                </div>
                <p className="text-xs text-zinc-500 max-w-sm mx-auto">
                  Version 4.5.0 Pro Edition • Built as a world-class Super App uniting 4K Videos, TikTok-style Shorts, Live Sports Match Center, Social Community, Enterprise Business & Learning.
                </p>
                <div className="pt-2 border-t border-[#E6E6E1] dark:border-zinc-800 text-xs font-mono">
                  <span className="text-zinc-400">Chief Architect & Founder: </span>
                  <strong className="text-[#111110] dark:text-white">Egide Emanuel</strong>
                </div>
              </div>
            </div>
          )}

          {/* 23. Log Out and Account Deletion */}
          {activeCategory === 'logout_deletion' && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800 space-y-2">
                <h4 className="text-sm font-bold text-[#111110] dark:text-zinc-100">Sign Out Session</h4>
                <p className="text-xs text-zinc-500">
                  Safely log out from this browser. Your preferences and saved content will remain in the cloud.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    if (onBack) onBack();
                  }}
                  className="px-4 py-2 rounded-xl bg-zinc-200 dark:bg-zinc-800 text-xs font-bold hover:bg-zinc-300 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                >
                  Sign Out
                </button>
              </div>

              <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 space-y-3">
                <div className="flex items-center gap-2 text-red-600 dark:text-red-400 font-bold text-sm">
                  <AlertTriangle className="w-4 h-4" />
                  Permanent Account Deletion
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Permanently deletes your user profile, uploaded videos, shorts, chats, and saved favorites. This action cannot be reversed.
                </p>
                <div className="space-y-2 pt-2">
                  <label className="text-[11px] font-bold text-zinc-500">
                    Type "DELETE" below to confirm:
                  </label>
                  <input
                    type="text"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="Type DELETE"
                    className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#141417] border border-red-300 dark:border-red-900/50 text-sm font-mono outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleDeleteAccount}
                    disabled={deleteConfirmText.trim().toUpperCase() !== 'DELETE' || deleting}
                    className="w-full py-2.5 rounded-xl bg-red-600 text-white text-xs font-bold disabled:opacity-40 hover:bg-red-700 transition-colors cursor-pointer"
                  >
                    {deleting ? 'Deleting account...' : 'Permanently Delete My Account'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
