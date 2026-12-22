import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { ComprehensiveSettingsData, SettingsCategoryKey } from '../types/models';

const STORAGE_SETTINGS_KEY = 'dieudonne_comprehensive_settings_v1';

export const DEFAULT_SETTINGS: ComprehensiveSettingsData = {
  // 1. Account & Profile
  displayName: 'Egide Emanuel',
  handle: 'egide',
  bio: 'Creator & Founder of DIEUDONNE Super App ecosystem.',
  location: 'Kigali, Rwanda',
  email: 'egideemanuel@gmail.com',
  phone: '+250 788 123 456',
  avatarUrl: '',
  // 2. Security
  twoFactorEnabled: false,
  sessionTimeoutMinutes: 60,
  // 3. Privacy
  profileVisibility: 'public',
  whoCanMessage: 'everyone',
  hideOnlineStatus: false,
  hideLastSeen: false,
  // 4. Notifications
  pushNotifications: true,
  emailDigest: true,
  soundAlerts: true,
  vibrateOnAlert: true,
  // 5. Language
  language: 'en',
  // 6. Appearance
  theme: 'dark',
  accentColor: '#E5484D',
  // 7. Accessibility
  fontScale: 'normal',
  highContrast: false,
  reduceMotion: false,
  screenReaderOptimized: false,
  // 8. Video Preferences
  videoAutoplay: true,
  videoDefaultQuality: '1080p',
  subtitlesDefaultOn: false,
  defaultPlaybackSpeed: 1.0,
  // 9. Shorts Preferences
  shortsAutoAdvance: true,
  shortsLoop: true,
  shortsMuteStart: false,
  shortsDataSaver: false,
  // 10. Live Match Preferences
  liveMatchAutoRefreshSec: 30,
  liveMatchGoalSounds: true,
  liveMatchSpoilerProtection: false,
  favoriteSports: ['football', 'basketball'],
  // 11. Chat Settings
  readReceipts: true,
  enterToSend: true,
  mediaAutoDownloadWifi: true,
  // 12. Social Settings
  defaultPostVisibility: 'public',
  allowTagging: true,
  allowPublicComments: true,
  // 13. Downloads & Storage
  downloadQuality: 'High',
  // 14. Blocked Accounts
  blockedUsers: [],
  // 15. Creator Tools
  defaultContentLicense: 'Standard DIEUDONNE License',
  autoFilterAbuse: true,
  // 16. Ads Preferences
  personalizedAds: true,
  // 17. Wallet & Payment
  preferredPaymentMethod: 'mtn_momo',
  currency: 'USD',
  // 18. Parental Controls
  restrictedMode18Plus: false,
  screenTimeLimitMinutes: 0,
};

function sanitizeSettingsPayload(next: ComprehensiveSettingsData): ComprehensiveSettingsData {
  return {
    displayName: String(next.displayName || '').slice(0, 60),
    handle: String(next.handle || '').toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 32) || 'member',
    bio: String(next.bio || '').slice(0, 240),
    location: String(next.location || '').slice(0, 80),
    email: String(next.email || '').slice(0, 200),
    phone: String(next.phone || '').slice(0, 40),
    avatarUrl: String(next.avatarUrl || '').slice(0, 1000),
    twoFactorEnabled: Boolean(next.twoFactorEnabled),
    sessionTimeoutMinutes: Number(next.sessionTimeoutMinutes) || 60,
    profileVisibility: next.profileVisibility,
    whoCanMessage: next.whoCanMessage,
    hideOnlineStatus: Boolean(next.hideOnlineStatus),
    hideLastSeen: Boolean(next.hideLastSeen),
    pushNotifications: Boolean(next.pushNotifications),
    emailDigest: Boolean(next.emailDigest),
    soundAlerts: Boolean(next.soundAlerts),
    vibrateOnAlert: Boolean(next.vibrateOnAlert),
    language: next.language,
    theme: next.theme,
    accentColor: String(next.accentColor || '#E5484D').slice(0, 24),
    fontScale: next.fontScale,
    highContrast: Boolean(next.highContrast),
    reduceMotion: Boolean(next.reduceMotion),
    screenReaderOptimized: Boolean(next.screenReaderOptimized),
    videoAutoplay: Boolean(next.videoAutoplay),
    videoDefaultQuality: next.videoDefaultQuality,
    subtitlesDefaultOn: Boolean(next.subtitlesDefaultOn),
    defaultPlaybackSpeed: Number(next.defaultPlaybackSpeed) || 1.0,
    shortsAutoAdvance: Boolean(next.shortsAutoAdvance),
    shortsLoop: Boolean(next.shortsLoop),
    shortsMuteStart: Boolean(next.shortsMuteStart),
    shortsDataSaver: Boolean(next.shortsDataSaver),
    liveMatchAutoRefreshSec: Number(next.liveMatchAutoRefreshSec) || 30,
    liveMatchGoalSounds: Boolean(next.liveMatchGoalSounds),
    liveMatchSpoilerProtection: Boolean(next.liveMatchSpoilerProtection),
    favoriteSports: Array.isArray(next.favoriteSports) ? next.favoriteSports.slice(0, 10) : ['football', 'basketball'],
    readReceipts: Boolean(next.readReceipts),
    enterToSend: Boolean(next.enterToSend),
    mediaAutoDownloadWifi: Boolean(next.mediaAutoDownloadWifi),
    defaultPostVisibility: next.defaultPostVisibility,
    allowTagging: Boolean(next.allowTagging),
    allowPublicComments: Boolean(next.allowPublicComments),
    downloadQuality: next.downloadQuality,
    ...(next.cacheClearedTimestamp ? { cacheClearedTimestamp: String(next.cacheClearedTimestamp).slice(0, 40) } : {}),
    blockedUsers: Array.isArray(next.blockedUsers) ? next.blockedUsers.slice(0, 50) : [],
    defaultContentLicense: next.defaultContentLicense,
    autoFilterAbuse: Boolean(next.autoFilterAbuse),
    personalizedAds: Boolean(next.personalizedAds),
    preferredPaymentMethod: next.preferredPaymentMethod,
    currency: String(next.currency || 'USD').slice(0, 8),
    restrictedMode18Plus: Boolean(next.restrictedMode18Plus),
    screenTimeLimitMinutes: Number(next.screenTimeLimitMinutes) || 0,
  };
}

export async function loadComprehensiveSettings(uid?: string): Promise<ComprehensiveSettingsData> {
  let localData: Partial<ComprehensiveSettingsData> = {};
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (raw) {
      localData = JSON.parse(raw);
    }
  } catch {
    // fallback
  }

  if (uid) {
    const path = `user_settings/${uid}`;
    try {
      const snap = await getDoc(doc(db, 'user_settings', uid));
      if (snap.exists()) {
        const firestoreData = snap.data() as Partial<ComprehensiveSettingsData>;
        const merged = { ...DEFAULT_SETTINGS, ...localData, ...firestoreData };
        try {
          localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(merged));
        } catch {}
        return merged;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.GET, path);
      }
    }
  }

  return { ...DEFAULT_SETTINGS, ...localData };
}

export async function saveComprehensiveSettings(
  updated: Partial<ComprehensiveSettingsData>,
  uid?: string,
  allowCloudSync = true,
): Promise<{ success: boolean; savedAt: string; cloudSynced: boolean; settings: ComprehensiveSettingsData }> {
  const current = await loadComprehensiveSettings(uid);
  const next = sanitizeSettingsPayload({ ...current, ...updated });

  try {
    localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }

  let cloudSynced = false;
  if (uid && allowCloudSync) {
    const path = `user_settings/${uid}`;
    try {
      await setDoc(
        doc(db, 'user_settings', uid),
        {
          ...next,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      cloudSynced = true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    }
  }

  return {
    success: true,
    savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    cloudSynced,
    settings: next,
  };
}

export async function resetComprehensiveSettings(uid?: string): Promise<ComprehensiveSettingsData> {
  const res = await saveComprehensiveSettings(DEFAULT_SETTINGS, uid, Boolean(uid));
  return res.settings;
}

export interface SettingsCategoryMeta {
  key: SettingsCategoryKey;
  number: number;
  title: string;
  subtitle: string;
  iconName: string;
}

export const SETTINGS_CATEGORIES: SettingsCategoryMeta[] = [
  { key: 'account', number: 1, title: 'Account and Profile', subtitle: 'Display name, handle, bio, and avatar', iconName: 'User' },
  { key: 'security', number: 2, title: 'Login and Security', subtitle: 'Password, two-factor authentication, and sessions', iconName: 'Lock' },
  { key: 'privacy', number: 3, title: 'Privacy and Permissions', subtitle: 'Profile visibility, message permissions, and online status', iconName: 'Shield' },
  { key: 'notifications', number: 4, title: 'Notifications', subtitle: 'Push alerts, email digests, and sound effects', iconName: 'Bell' },
  { key: 'language', number: 5, title: 'Language', subtitle: 'Select app language and multilingual interface', iconName: 'Globe' },
  { key: 'appearance', number: 6, title: 'Appearance and Themes', subtitle: 'Dark mode, light mode, and accent colors', iconName: 'Moon' },
  { key: 'accessibility', number: 7, title: 'Text Size and Accessibility', subtitle: 'Font scaling, high contrast, and screen reader mode', iconName: 'Eye' },
  { key: 'video_prefs', number: 8, title: 'Video Preferences', subtitle: 'Default quality, autoplay, and subtitles', iconName: 'PlaySquare' },
  { key: 'shorts_prefs', number: 9, title: 'Shorts Preferences', subtitle: 'Auto-advance, loop playback, and data saver', iconName: 'Clapperboard' },
  { key: 'live_match_prefs', number: 10, title: 'Live Match Preferences', subtitle: 'Score refresh rate, goal sounds, and favorite sports', iconName: 'Trophy' },
  { key: 'chat_settings', number: 11, title: 'Chat Settings', subtitle: 'Read receipts, enter to send, and media auto-download', iconName: 'MessageCircle' },
  { key: 'social_settings', number: 12, title: 'Social Settings', subtitle: 'Post visibility, tags, and comments moderation', iconName: 'Users' },
  { key: 'downloads_storage', number: 13, title: 'Downloads and Storage', subtitle: 'Cache management and offline quality', iconName: 'HardDrive' },
  { key: 'blocked_accounts', number: 14, title: 'Blocked Accounts', subtitle: 'Manage restricted or blocked users', iconName: 'UserX' },
  { key: 'creator_tools', number: 15, title: 'Creator Tools', subtitle: 'Monetization policies, licensing, and Studio controls', iconName: 'BarChart3' },
  { key: 'ads_prefs', number: 16, title: 'Advertising Preferences', subtitle: 'Ad personalization and advertiser campaign management', iconName: 'Megaphone' },
  { key: 'wallet_payment', number: 17, title: 'Wallet and Payment History', subtitle: 'MTN MoMo, Airtel Money, cards, and transaction records', iconName: 'Wallet' },
  { key: 'parental_controls', number: 18, title: 'Parental and Safety Controls', subtitle: 'Restricted mode (18+) and screen time management', iconName: 'UserCheck' },
  { key: 'help_support', number: 19, title: 'Help and Customer Support', subtitle: 'FAQ, help guides, and live customer service', iconName: 'HelpCircle' },
  { key: 'report_problem', number: 20, title: 'Report a Problem', subtitle: 'Submit bug diagnostics and feedback to DIEUDONNE engineers', iconName: 'AlertCircle' },
  { key: 'terms_privacy', number: 21, title: 'Terms and Privacy Policy', subtitle: 'Broadcasting rights, terms of service, and user rights', iconName: 'FileText' },
  { key: 'about', number: 22, title: 'About DIEUDONNE', subtitle: 'Version 4.5.0 Pro, Egide Emanuel founder & architect credits', iconName: 'Info' },
  { key: 'logout_deletion', number: 23, title: 'Log Out and Account Deletion', subtitle: 'Sign out or permanently erase account & cloud records', iconName: 'LogOut' },
];
