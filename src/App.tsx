/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  ChevronDown,
  Clapperboard,
  Compass,
  Globe,
  GraduationCap,
  LayoutGrid,
  Megaphone,
  MessageCircle,
  Moon,
  PlaySquare,
  Radio,
  Scissors,
  Search,
  Settings as SettingsIcon,
  Shield,
  ShoppingBag,
  Sparkles,
  Sun,
  Trophy,
  Truck,
  User,
  Users,
  X,
} from 'lucide-react';
import { AuthModal, VerificationBanner } from './components/auth/AuthModal';
import { OfflineIndicator, PWAInstallButton } from './components/pwa/PWAInstallButton';
import { AiAssistantDrawer } from './components/ui/AiAssistantDrawer';
import { CreatorProfileModal } from './components/ui/CreatorProfileModal';
import { DieudonneLogo } from './components/ui/DieudonneLogo';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { LanguageOnboarding } from './components/ui/LanguageOnboarding';
import { Avatar } from './components/ui/MediaThumb';
import { SearchModal } from './components/ui/SearchModal';
import { ShareModal } from './components/ui/ShareModal';
import { SplashScreen } from './components/ui/SplashScreen';
import { AccessibilityProvider } from './context/AccessibilityContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { VideoSection } from './features/video/VideoSection';
import { saveUserLanguage } from './services/ecosystemService';
import {
  LANGUAGE_REGISTRY,
  type AppLanguage,
  type AppSection,
  type SharePayload,
} from './types/models';

const AdminDashboardSection = lazy(() =>
  import('./features/admin/AdminDashboardSection').then((m) => ({ default: m.AdminDashboardSection })),
);
const AdsSection = lazy(() =>
  import('./features/ads/AdsSection').then((m) => ({ default: m.AdsSection })),
);
const BusinessSection = lazy(() =>
  import('./features/business/BusinessSection').then((m) => ({ default: m.BusinessSection })),
);
const ChatSection = lazy(() =>
  import('./features/chat/ChatSection').then((m) => ({ default: m.ChatSection })),
);
const CreatorStudioSection = lazy(() =>
  import('./features/creator/CreatorStudioSection').then((m) => ({ default: m.CreatorStudioSection })),
);
const DeliverySection = lazy(() =>
  import('./features/delivery/DeliverySection').then((m) => ({ default: m.DeliverySection })),
);
const ExploreSection = lazy(() =>
  import('./features/explore/ExploreSection').then((m) => ({ default: m.ExploreSection })),
);
const LearningSection = lazy(() =>
  import('./features/learning/LearningSection').then((m) => ({ default: m.LearningSection })),
);
const LiveSection = lazy(() =>
  import('./features/live/LiveSection').then((m) => ({ default: m.LiveSection })),
);
const MarketplaceSection = lazy(() =>
  import('./features/marketplace/MarketplaceSection').then((m) => ({ default: m.MarketplaceSection })),
);
const NotificationsSection = lazy(() =>
  import('./features/notifications/NotificationsSection').then((m) => ({ default: m.NotificationsSection })),
);
const ProfileSection = lazy(() =>
  import('./features/profile/ProfileSection').then((m) => ({ default: m.ProfileSection })),
);
const RoleDashboardsSection = lazy(() =>
  import('./features/roles/RoleDashboardsSection').then((m) => ({ default: m.RoleDashboardsSection })),
);
const SettingsCenterSection = lazy(() =>
  import('./features/settings/SettingsCenterSection').then((m) => ({ default: m.SettingsCenterSection })),
);
const ShortsSection = lazy(() =>
  import('./features/shorts/ShortsSection').then((m) => ({ default: m.ShortsSection })),
);
const SocialSection = lazy(() =>
  import('./features/social/SocialSection').then((m) => ({ default: m.SocialSection })),
);
const LiveMatchSection = lazy(() =>
  import('./features/sports/LiveMatchSection').then((m) => ({ default: m.LiveMatchSection })),
);
const StudioSection = lazy(() =>
  import('./features/studio/StudioSection').then((m) => ({ default: m.StudioSection })),
);
const WorkSection = lazy(() =>
  import('./features/work/WorkSection').then((m) => ({ default: m.WorkSection })),
);

function DieudonneShell() {
  const {
    user,
    profile,
    isVerified,
    isModerator,
    unreadNotificationsCount,
    liveToast,
    dismissLiveToast,
    openAuthModal,
  } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { language, hasSelectedLanguage, setLanguage, syncAccountLanguage, t } = useLanguage();
  const [section, setSection] = useState<AppSection>(() => {
    try {
      const param = new URLSearchParams(window.location.search).get('section');
      const allowed: AppSection[] = [
        'video', 'shorts', 'live_match', 'social', 'live', 'chat', 'explore',
        'notifications', 'marketplace', 'business', 'work', 'delivery', 'roles',
        'learning', 'ads', 'studio', 'creator', 'admin', 'settings', 'profile',
      ];
      return param && allowed.includes(param as AppSection) ? (param as AppSection) : 'video';
    } catch {
      return 'video';
    }
  });
  const [profileTab, setProfileTab] = useState<'overview' | 'notifications' | 'friends' | 'privacy'>('overview');
  const [focusVideoId, setFocusVideoId] = useState<string | null>(null);
  const [focusShortId, setFocusShortId] = useState<string | null>(null);
  const [focusChatId, setFocusChatId] = useState<string | null>(null);
  const [focusMatchId, setFocusMatchId] = useState<string | null>(null);
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null);
  const [creatorUid, setCreatorUid] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const syncedUidRef = useRef<string | null>(null);

  // Sync saved language from the signed-in user's account once per session login
  useEffect(() => {
    if (!user?.uid || !profile) {
      syncedUidRef.current = null;
      return;
    }
    if (syncedUidRef.current === user.uid) return;
    syncedUidRef.current = user.uid;
    if (profile.preferredLanguage) {
      syncAccountLanguage(profile.preferredLanguage);
    }
  }, [user?.uid, profile, syncAccountLanguage]);

  // Close More dropdown on outside click
  useEffect(() => {
    if (!moreOpen) return;
    const onClick = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [moreOpen]);

  const handleLanguageChange = useCallback(
    (lang: AppLanguage) => {
      setLanguage(lang, (selected) => {
        if (user?.uid && isVerified && profile) {
          void saveUserLanguage(user.uid, selected).catch(() => {});
        }
      });
    },
    [setLanguage, user?.uid, isVerified, profile],
  );

  const handleOpenSection = useCallback((target: AppSection, focusId?: string) => {
    setSection(target);
    setMoreOpen(false);
    setMobileMoreOpen(false);
    if (target === 'video' && focusId) setFocusVideoId(focusId);
    if (target === 'shorts' && focusId) setFocusShortId(focusId);
    if (target === 'chat' && focusId) setFocusChatId(focusId);
    if (target === 'live_match' && focusId) setFocusMatchId(focusId);
  }, []);

  const handleOpenChat = useCallback((conversationId: string) => {
    setFocusChatId(conversationId);
    setSection('chat');
  }, []);

  // Core primary destinations on top bar
  const primarySections: { id: AppSection; label: string; icon: typeof PlaySquare; liveDot?: boolean }[] = [
    { id: 'video', label: 'Home / Video', icon: PlaySquare },
    { id: 'shorts', label: t('nav.shorts'), icon: Clapperboard },
    { id: 'live_match', label: 'Live Match', icon: Trophy, liveDot: true },
    { id: 'social', label: t('nav.social'), icon: Users },
    { id: 'chat', label: t('nav.chat'), icon: MessageCircle },
    { id: 'explore', label: 'Explore', icon: Compass },
  ];

  // Secondary destinations neatly grouped under "More"
  const secondarySections: { id: AppSection; label: string; icon: typeof PlaySquare; accent?: boolean }[] = [
    { id: 'studio', label: 'Studio (Video & Audio)', icon: Scissors, accent: true },
    { id: 'marketplace', label: 'Marketplace', icon: ShoppingBag },
    { id: 'business', label: 'Business Portal', icon: Building2 },
    { id: 'learning', label: 'Learning & Jobs', icon: GraduationCap },
    { id: 'live', label: t('nav.live'), icon: Radio, accent: true },
    { id: 'work', label: 'Employee Workspace', icon: Briefcase },
    { id: 'delivery', label: 'Delivery & Logistics', icon: Truck },
    { id: 'roles', label: 'Role Dashboards (9)', icon: Users },
    { id: 'creator', label: t('nav.creator'), icon: BarChart3 },
    { id: 'ads', label: t('nav.ads'), icon: Megaphone },
    { id: 'settings', label: 'Settings (23)', icon: SettingsIcon },
    ...(isModerator ? [{ id: 'admin' as const, label: t('nav.admin'), icon: Shield, accent: true }] : []),
  ];

  const mobileNav: { id: AppSection | 'more_drawer'; label: string; icon: typeof PlaySquare; liveDot?: boolean }[] = [
    { id: 'video', label: 'Home', icon: PlaySquare },
    { id: 'shorts', label: 'Shorts', icon: Clapperboard },
    { id: 'live_match', label: 'Live Match', icon: Trophy, liveDot: true },
    { id: 'explore', label: 'Explore', icon: Compass },
    { id: 'more_drawer', label: 'More', icon: LayoutGrid },
  ];

  const isSecondaryActive = secondarySections.some((item) => item.id === section);
  const showQuickSearchBar =
    section !== 'shorts' && section !== 'chat' && section !== 'admin' && section !== 'settings';

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7F5] dark:bg-[#0B0B0D] text-[#111110] dark:text-[#F4F4F2]">
      {/* Sticky Top Header: Logo | Primary Nav + More | Search, AI, Notifications, Settings (⚙️), Profile */}
      <header className="sticky top-0 z-30 pt-safe bg-white/95 dark:bg-[#111114]/95 backdrop-blur-md border-b border-[#E6E6E1] dark:border-zinc-800 px-safe">
        <div className="h-[56px] lg:h-16 px-3 sm:px-6 max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-3">
          <button
            onClick={() => handleOpenSection('video')}
            className="whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] flex items-center"
            aria-label="DIEUDONNE home"
          >
            <DieudonneLogo size={26} />
          </button>

          {/* Desktop Primary Navigation + More Menu */}
          <nav className="hidden lg:flex items-center gap-1" aria-label="Primary navigation">
            {primarySections.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleOpenSection(item.id)}
                  className={`min-h-[40px] px-3 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-[#E5484D]/10 text-[#E5484D]'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 hover:text-[#111110] dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" strokeWidth={active ? 2.4 : 1.9} />
                  <span>{item.label}</span>
                  {item.liveDot && (
                    <span className="w-2 h-2 rounded-full bg-[#E5484D] animate-pulse" />
                  )}
                </button>
              );
            })}

            <div ref={moreMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setMoreOpen((v) => !v)}
                aria-expanded={moreOpen}
                className={`min-h-[40px] px-3 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1 ${
                  isSecondaryActive
                    ? 'bg-[#E5484D]/10 text-[#E5484D]'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 hover:text-[#111110] dark:hover:text-white'
                }`}
              >
                <span>{t('nav.more')}</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
              </button>

              {moreOpen && (
                <div className="absolute end-0 mt-2 w-60 rounded-2xl bg-white dark:bg-[#18181D] border border-[#E6E6E1] dark:border-zinc-800 shadow-xl p-1.5 z-40 animate-fade-in max-h-[75vh] overflow-y-auto">
                  {secondarySections.map((item) => {
                    const Icon = item.icon;
                    const active = section === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleOpenSection(item.id)}
                        className={`w-full min-h-[42px] px-3 rounded-xl text-sm font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#E5484D]/10 text-[#E5484D]'
                            : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <Icon className={`w-4 h-4 shrink-0 ${item.accent ? 'text-[#E5484D]' : ''}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>

          {/* Right-Aligned Utility Cluster (Search, AI, Notifications, Settings ⚙️, Profile) */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              onClick={() => setSearchOpen(true)}
              aria-label={t('action.search')}
              className="w-10 h-10 rounded-full flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <Search className="w-[18px] h-[18px]" />
            </button>

            <button
              onClick={() => setAiOpen(true)}
              aria-label={t('action.assistant')}
              className="hidden sm:flex w-10 h-10 rounded-full items-center justify-center text-[#E5484D] hover:bg-[#E5484D]/10 transition-colors cursor-pointer"
            >
              <Sparkles className="w-[18px] h-[18px]" />
            </button>

            <button
              onClick={() => handleOpenSection('notifications')}
              aria-label={t('action.notifications')}
              className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                section === 'notifications'
                  ? 'bg-[#E5484D]/10 text-[#E5484D]'
                  : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Bell className="w-[18px] h-[18px]" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1.5 end-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#E5484D] text-white text-[10px] font-mono-num font-bold flex items-center justify-center">
                  {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                </span>
              )}
            </button>

            {/* Settings Gear Icon (⚙️) — Top Row Right-Aligned, Accessible From Every Section */}
            <button
              onClick={() => handleOpenSection('settings')}
              aria-label="Settings"
              title="Settings Center (23 Categories)"
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                section === 'settings'
                  ? 'bg-[#E5484D] text-white shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <SettingsIcon className="w-[18px] h-[18px]" />
            </button>

            <div className="hidden md:flex items-center relative">
              <Globe className="w-3.5 h-3.5 text-zinc-400 pointer-events-none absolute start-2.5" />
              <select
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value as AppLanguage)}
                aria-label={t('action.changeLanguage')}
                className="h-9 ps-7 pe-2 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-xs font-semibold outline-none cursor-pointer"
              >
                {LANGUAGE_REGISTRY.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.code.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>

            <div className="hidden md:block">
              <PWAInstallButton compact />
            </div>

            <button
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t('action.lightMode') : t('action.darkMode')}
              className="hidden sm:flex w-10 h-10 rounded-full items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>

            {user ? (
              <button
                onClick={() => {
                  setProfileTab('overview');
                  handleOpenSection('profile');
                }}
                className={`relative inline-flex items-center p-1 rounded-full transition-colors cursor-pointer shrink-0 ${
                  section === 'profile'
                    ? 'ring-2 ring-[#E5484D]'
                    : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
                aria-label={t('nav.profile')}
              >
                <Avatar
                  src={profile?.avatarUrl || user.photoURL || ''}
                  name={profile?.displayName || user.displayName || 'User'}
                  size="sm"
                />
              </button>
            ) : (
              <button
                onClick={openAuthModal}
                className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t('action.signIn')}
              </button>
            )}
          </div>
        </div>
      </header>

      <VerificationBanner />

      {/* Clean Single Universal Search Bar (Zero duplicate button strips) */}
      {showQuickSearchBar && (
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-3.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex-1 min-h-[42px] px-4 rounded-2xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 flex items-center gap-3 text-start text-sm text-zinc-500 dark:text-zinc-400 hover:border-[#E5484D]/50 transition-colors cursor-pointer shadow-xs"
            >
              <Search className="w-4 h-4 shrink-0 text-[#E5484D]" />
              <span className="truncate">{t('home.searchPlaceholder')}</span>
            </button>

            <button
              type="button"
              onClick={() => setAiOpen(true)}
              aria-label={t('action.assistant')}
              className="sm:hidden min-w-[42px] min-h-[42px] rounded-2xl bg-[#E5484D]/10 text-[#E5484D] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className={`flex-1 ${section === 'shorts' || section === 'chat' ? '' : 'pb-24 lg:pb-10'}`}>
        <Suspense
          fallback={
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 flex items-center justify-center">
              <div className="px-4 py-2 rounded-xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 text-xs font-semibold text-zinc-500">
                Loading section…
              </div>
            </div>
          }
        >
          {section === 'video' && (
            <VideoSection
              onShare={setSharePayload}
              onOpenCreator={setCreatorUid}
              onOpenSection={handleOpenSection}
              focusId={focusVideoId}
              onClearFocus={() => setFocusVideoId(null)}
            />
          )}
          {section === 'shorts' && (
            <ShortsSection
              onShare={setSharePayload}
              onOpenCreator={setCreatorUid}
              focusId={focusShortId}
              onClearFocus={() => setFocusShortId(null)}
            />
          )}
          {section === 'live_match' && (
            <LiveMatchSection
              onBack={() => handleOpenSection('video')}
              onOpenSection={handleOpenSection}
              focusMatchId={focusMatchId}
              onClearFocus={() => setFocusMatchId(null)}
            />
          )}
          {section === 'social' && (
            <SocialSection
              onShare={setSharePayload}
              onOpenCreator={setCreatorUid}
              onOpenSection={handleOpenSection}
              onOpenChat={handleOpenChat}
              onBack={() => handleOpenSection('video')}
            />
          )}
          {section === 'live' && (
            <LiveSection
              onOpenCreator={setCreatorUid}
              onOpenSection={handleOpenSection}
              onBack={() => handleOpenSection('video')}
            />
          )}
          {section === 'chat' && (
            <ChatSection
              focusConversationId={focusChatId}
              onClearFocus={() => setFocusChatId(null)}
              onOpenSection={handleOpenSection}
            />
          )}
          {section === 'explore' && (
            <ExploreSection
              onOpenSection={handleOpenSection}
              onOpenCreator={setCreatorUid}
              onBack={() => handleOpenSection('video')}
            />
          )}
          {section === 'notifications' && (
            <NotificationsSection
              onOpenSection={handleOpenSection}
              onBack={() => handleOpenSection('video')}
            />
          )}
          {section === 'marketplace' && (
            <MarketplaceSection
              onBack={() => handleOpenSection('video')}
              onOpenSection={handleOpenSection}
            />
          )}
          {section === 'business' && (
            <BusinessSection
              onOpenSection={handleOpenSection}
              onBack={() => handleOpenSection('video')}
            />
          )}
          {section === 'work' && (
            <WorkSection
              onOpenSection={handleOpenSection}
              onBack={() => handleOpenSection('video')}
            />
          )}
          {section === 'delivery' && (
            <DeliverySection
              onBack={() => handleOpenSection('video')}
              onOpenSection={handleOpenSection}
            />
          )}
          {section === 'roles' && (
            <RoleDashboardsSection
              onOpenSection={handleOpenSection}
              onBack={() => handleOpenSection('video')}
            />
          )}
          {section === 'learning' && (
            <LearningSection
              onBack={() => handleOpenSection('video')}
              onOpenSection={handleOpenSection}
            />
          )}
          {section === 'ads' && <AdsSection />}
          {section === 'studio' && <StudioSection onOpenSection={handleOpenSection} />}
          {section === 'creator' && <CreatorStudioSection onOpenSection={handleOpenSection} />}
          {section === 'admin' && <AdminDashboardSection />}
          {section === 'settings' && (
            <SettingsCenterSection
              onBack={() => handleOpenSection('video')}
              onOpenSection={handleOpenSection}
            />
          )}
          {section === 'profile' && (
            <ProfileSection
              onOpenSection={handleOpenSection}
              initialTab={profileTab}
            />
          )}
        </Suspense>
      </main>

      {/* Clean Mobile Bottom Navigation Bar (4 Core Destinations + More Drawer) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 pb-safe bg-white/95 dark:bg-[#111114]/95 backdrop-blur-md border-t border-[#E6E6E1] dark:border-zinc-800 px-safe"
      >
        <div className="grid grid-cols-5 items-center h-[60px]">
          {mobileNav.map((item) => {
            const Icon = item.icon;
            const isDrawer = item.id === 'more_drawer';
            const active = isDrawer ? mobileMoreOpen || isSecondaryActive || section === 'social' || section === 'chat' : section === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  if (item.id === 'more_drawer') {
                    setMobileMoreOpen((v) => !v);
                  } else {
                    handleOpenSection(item.id);
                  }
                }}
                className={`relative flex flex-col items-center justify-center min-h-[48px] transition-colors cursor-pointer ${
                  active
                    ? 'text-[#E5484D]'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-[#111110] dark:hover:text-zinc-100'
                }`}
              >
                <Icon className="w-[21px] h-[21px]" strokeWidth={active ? 2.4 : 1.9} />
                <span className="text-[10px] font-semibold tracking-tight mt-0.5 truncate max-w-full px-1">
                  {item.label}
                </span>
                {item.liveDot && (
                  <span className="absolute top-1.5 end-[28%] w-2 h-2 rounded-full bg-[#E5484D]" />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mobile "More" Drawer for Social, Chat, Business, Marketplace, Learning, Work, Settings, etc. */}
      {mobileMoreOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-xs">
          <div className="w-full max-h-[82vh] overflow-y-auto bg-white dark:bg-[#141417] border-t border-[#E6E6E1] dark:border-zinc-800 rounded-t-3xl p-5 pb-8 space-y-4 animate-fade-in">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold">All DIEUDONNE Modules</h2>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                aria-label="Close More menu"
                className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: 'social' as AppSection, label: t('nav.social'), icon: Users },
                { id: 'chat' as AppSection, label: t('nav.chat'), icon: MessageCircle },
                { id: 'marketplace' as AppSection, label: 'Marketplace', icon: ShoppingBag },
                { id: 'business' as AppSection, label: 'Business', icon: Building2 },
                { id: 'learning' as AppSection, label: 'Learning & Jobs', icon: GraduationCap },
                { id: 'live' as AppSection, label: 'Live Broadcast', icon: Radio },
                { id: 'work' as AppSection, label: 'Workspace', icon: Briefcase },
                { id: 'delivery' as AppSection, label: 'Delivery', icon: Truck },
                { id: 'roles' as AppSection, label: 'Role Dashboards', icon: Shield },
                { id: 'creator' as AppSection, label: 'Creator Studio', icon: BarChart3 },
                { id: 'studio' as AppSection, label: 'Studio (Video & Audio)', icon: Scissors },
                { id: 'ads' as AppSection, label: 'Ads Center', icon: Megaphone },
                { id: 'settings' as AppSection, label: 'Settings (23)', icon: SettingsIcon },
                { id: 'profile' as AppSection, label: 'Profile', icon: User },
                ...(isModerator ? [{ id: 'admin' as AppSection, label: 'Admin', icon: Shield }] : []),
              ].map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleOpenSection(item.id)}
                    className={`flex items-center gap-2.5 p-3 rounded-2xl border text-start text-xs font-bold cursor-pointer ${
                      active
                        ? 'border-[#E5484D] bg-[#E5484D]/10 text-[#E5484D]'
                        : 'border-[#E6E6E1] dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0 text-[#E5484D]" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[#E6E6E1] dark:border-zinc-800">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="flex-1 py-2.5 px-3 rounded-xl border border-[#E6E6E1] dark:border-zinc-800 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  <span>{theme === 'dark' ? t('action.lightMode') : t('action.darkMode')}</span>
                </button>
                <select
                  value={language}
                  onChange={(e) => handleLanguageChange(e.target.value as AppLanguage)}
                  aria-label={t('action.changeLanguage')}
                  className="py-2.5 px-3 rounded-xl border border-[#E6E6E1] dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-semibold outline-none"
                >
                  {LANGUAGE_REGISTRY.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.nativeName}
                    </option>
                  ))}
                </select>
              </div>
              <PWAInstallButton fullWidth />
            </div>
          </div>
        </div>
      )}

      {/* Live Notification Toast (RTL-aware) */}
      {liveToast && (
        <div className="fixed top-[calc(4.25rem+env(safe-area-inset-top))] end-4 z-50 max-w-xs w-[calc(100%-2rem)] bg-white dark:bg-[#18181D] border border-[#E6E6E1] dark:border-zinc-700 rounded-2xl shadow-xl p-3.5 flex items-start gap-3 animate-fade-in">
          <div className="w-8 h-8 rounded-full bg-[#E5484D]/12 text-[#E5484D] flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4" />
          </div>
          <button
            onClick={() => {
              handleOpenSection(liveToast.targetSection, liveToast.targetId || undefined);
              dismissLiveToast();
            }}
            className="text-start min-w-0 flex-1 cursor-pointer"
          >
            <div className="text-xs font-bold text-[#111110] dark:text-zinc-100 truncate">
              {liveToast.actorName}
            </div>
            <div className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2">
              {liveToast.text}
            </div>
          </button>
          <button
            onClick={dismissLiveToast}
            aria-label={t('action.dismiss')}
            className="text-zinc-400 hover:text-zinc-600 cursor-pointer min-w-[28px] min-h-[28px] flex items-center justify-center"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <OfflineIndicator />
      <AuthModal />
      <SearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onOpenSection={handleOpenSection}
        onOpenCreator={setCreatorUid}
      />
      <AiAssistantDrawer open={aiOpen} onClose={() => setAiOpen(false)} />
      <ShareModal payload={sharePayload} onClose={() => setSharePayload(null)} />
      <CreatorProfileModal
        creatorUid={creatorUid}
        onClose={() => setCreatorUid(null)}
        onOpenSection={handleOpenSection}
        onOpenChat={handleOpenChat}
      />
      {showSplash && <SplashScreen onDone={() => setShowSplash(false)} />}
      {!showSplash && !hasSelectedLanguage && (
        <LanguageOnboarding
          onComplete={(selectedLang) => {
            if (user?.uid && isVerified && profile) {
              void saveUserLanguage(user.uid, selectedLang).catch(() => {});
            }
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AccessibilityProvider>
          <LanguageProvider>
            <AuthProvider>
              <DieudonneShell />
            </AuthProvider>
          </LanguageProvider>
        </AccessibilityProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
