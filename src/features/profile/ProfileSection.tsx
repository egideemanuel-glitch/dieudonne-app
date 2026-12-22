import { useEffect, useState, type FormEvent } from 'react';
import {
  BarChart3,
  Bell,
  CheckCheck,
  Edit3,
  Globe,
  Lock,
  LogOut,
  MapPin,
  Moon,
  Shield,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { PWAInstallButton } from '../../components/pwa/PWAInstallButton';
import { Avatar, MediaImage } from '../../components/ui/MediaThumb';
import { VerifiedBadge } from '../../components/ui/VerifiedBadge';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { saveUserLanguage } from '../../services/ecosystemService';
import { uploadMediaFile } from '../../services/mediaService';
import { SupportAndPrivacyPanels } from './SupportAndPrivacyPanels';
import {
  checkStarterSeeded,
  listFriends,
  listPublicPosts,
  listPublicVideos,
  markAllNotificationsRead,
  markNotificationRead,
  seedStarterShowcase,
  updateUserProfile,
} from '../../services/socialService';
import {
  LANGUAGE_REGISTRY,
  LIMITS,
  STARTER_ASSETS,
  type AppSection,
  type FriendRecord,
  type PostItem,
  type VideoItem,
} from '../../types/models';
import { formatCount, formatRelativeTime, isSafeMediaUrl } from '../../utils/format';

interface ProfileSectionProps {
  onOpenSection: (section: AppSection, focusId?: string) => void;
  initialTab?: 'overview' | 'notifications' | 'friends' | 'privacy';
}

export function ProfileSection({ onOpenSection, initialTab }: ProfileSectionProps) {
  const {
    user,
    profile,
    isModerator,
    notifications,
    unreadNotificationsCount,
    logout,
    deleteAccountAndData,
    sendPasswordReset,
    refreshProfile,
    openAuthModal,
  } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const [tab, setTab] = useState<'overview' | 'notifications' | 'friends' | 'privacy'>(initialTab || 'overview');

  useEffect(() => {
    if (initialTab) {
      setTab(initialTab);
    }
  }, [initialTab]);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [myVideos, setMyVideos] = useState<VideoItem[]>([]);
  const [myPosts, setMyPosts] = useState<PostItem[]>([]);
  const [friends, setFriends] = useState<FriendRecord[]>([]);
  const [seeded, setSeeded] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [handle, setHandle] = useState('');
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setHandle(profile.handle);
    setBio(profile.bio || '');
    setLocation(profile.location || '');
    setAvatarUrl(profile.avatarUrl || '');
  }, [profile]);

  useEffect(() => {
    if (!user?.uid) return;
    Promise.all([listPublicVideos(40), listPublicPosts(40), listFriends(user.uid), checkStarterSeeded()])
      .then(([vids, posts, friendList, isSeeded]) => {
        setMyVideos(vids.filter((v) => v.authorId === user.uid));
        setMyPosts(posts.filter((p) => p.authorId === user.uid));
        setFriends(friendList);
        setSeeded(isSeeded);
      })
      .catch(() => {});
  }, [user?.uid]);

  const handleAvatarUpload = async (file?: File | null) => {
    if (!file || !profile) return;
    try {
      const res = await uploadMediaFile(file, 'avatars', profile.uid);
      setAvatarUrl(res.url);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Avatar upload failed.');
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!isSafeMediaUrl(avatarUrl)) {
      setFeedback('Enter a valid HTTPS avatar URL.');
      return;
    }
    setSaving(true);
    setFeedback('');
    try {
      await updateUserProfile(profile.uid, {
        displayName: displayName.trim(),
        handle: handle.trim(),
        bio: bio.trim(),
        location: location.trim(),
        avatarUrl: avatarUrl.trim(),
      });
      await refreshProfile();
      setEditing(false);
      setFeedback('Profile updated.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSeed = async () => {
    if (!profile) return;
    setSeeding(true);
    setFeedback('');
    try {
      const didSeed = await seedStarterShowcase(profile);
      setSeeded(true);
      setFeedback(didSeed ? 'Starter showcase loaded across Video, Shorts, and Social.' : 'Starter showcase is already loaded.');
      const [vids, posts] = await Promise.all([listPublicVideos(40), listPublicPosts(40)]);
      setMyVideos(vids.filter((v) => v.authorId === profile.uid));
      setMyPosts(posts.filter((p) => p.authorId === profile.uid));
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not load showcase.');
    } finally {
      setSeeding(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-5">
        <h1 className="font-display text-2xl font-bold text-[#111110] dark:text-zinc-100">
          {t('profile.signInTitle')}
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          {t('profile.signInSubtitle')}
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            onClick={openAuthModal}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#E5484D] text-white text-sm font-semibold hover:bg-[#D13A3F] cursor-pointer"
          >
            {t('action.signIn')}
          </button>
          <PWAInstallButton />
          <button
            onClick={toggleTheme}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-sm font-semibold cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            {theme === 'dark' ? t('action.lightMode') : t('action.darkMode')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 space-y-6">
      {/* Cover & Identity Card */}
      <section className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
        <div className="h-36 sm:h-48 w-full relative overflow-hidden bg-zinc-200 dark:bg-zinc-800">
          <MediaImage
            src={profile?.coverUrl || STARTER_ASSETS.socialArchitectureLoft}
            alt="Profile cover"
            className="w-full h-full"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/35 to-transparent" />
        </div>

        <div className="px-5 sm:px-6 pb-6">
          <div className="flex flex-wrap items-end justify-between gap-4 -mt-12 relative z-10">
            <Avatar
              src={profile?.avatarUrl || user.photoURL || ''}
              name={profile?.displayName || user.displayName || 'User'}
              size="xl"
              className="ring-4 ring-white dark:ring-[#141417]"
            />

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <PWAInstallButton compact />
              <button
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {theme === 'dark' ? t('action.lightMode') : t('action.darkMode')}
              </button>
              {profile && (
                <button
                  onClick={() => setEditing((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold hover:opacity-90 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  {editing ? t('action.close') : t('profile.editProfile')}
                </button>
              )}
              <button
                onClick={logout}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:text-red-600 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                {t('action.signOut')}
              </button>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            <div className="flex flex-wrap items-baseline gap-2">
              <h1 className="font-display text-2xl font-bold text-[#111110] dark:text-zinc-100 flex items-center gap-1.5">
                {profile?.displayName || user.displayName || 'DIEUDONNE Member'}
                <VerifiedBadge verified={profile?.isVerifiedCreator} size="md" />
              </h1>
              <span className="text-sm text-zinc-500">
                @{profile?.handle || 'unverified'}
              </span>
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                onClick={() => onOpenSection('creator')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#E5484D]/10 text-[#E5484D] text-xs font-semibold cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                {t('creator.title')}
              </button>
              <button
                onClick={() => onOpenSection('settings')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold text-[#111110] dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-[#E5484D]" />
                All 23 Settings
              </button>
              {isModerator && (
                <button
                  onClick={() => onOpenSection('admin')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5" />
                  {t('admin.title')}
                </button>
              )}
            </div>

            {profile?.bio && (
              <p className="text-sm text-zinc-600 dark:text-zinc-300 max-w-2xl leading-relaxed">
                {profile.bio}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400 pt-1">
              {profile?.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {profile.location}
                </span>
              )}
              <span className="font-mono-num">
                <strong className="text-[#111110] dark:text-zinc-100 font-semibold">
                  {formatCount(profile?.subscribersCount || 0)}
                </strong>{' '}
                subscribers
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                <strong className="text-[#111110] dark:text-zinc-100 font-semibold">
                  {formatCount(profile?.followersCount || 0)}
                </strong>{' '}
                followers
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                <strong className="text-[#111110] dark:text-zinc-100 font-semibold">
                  {formatCount(profile?.friendsCount || 0)}
                </strong>{' '}
                friends
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                <strong className="text-[#111110] dark:text-zinc-100 font-semibold">
                  {formatCount(myVideos.length)}
                </strong>{' '}
                videos
              </span>
            </div>
          </div>

          {!seeded && profile && (
            <div className="mt-5 pt-4 border-t border-[#E6E6E1] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Populate Video, Shorts, and Social with a curated starter showcase.
              </p>
              <button
                onClick={handleSeed}
                disabled={seeding}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {seeding ? 'Loading...' : 'Load Starter Showcase'}
              </button>
            </div>
          )}

          {feedback && (
            <p className="mt-3 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {feedback}
            </p>
          )}
        </div>
      </section>

      {/* Edit Profile Form */}
      {editing && profile && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-6 space-y-4"
        >
          <h2 className="font-display text-base font-bold">Edit Profile</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-zinc-500">Display Name</label>
              <input
                type="text"
                required
                maxLength={LIMITS.displayName}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-zinc-500">Handle</label>
              <input
                type="text"
                required
                maxLength={LIMITS.handle}
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-zinc-500">Bio</label>
            <textarea
              rows={2}
              maxLength={LIMITS.bio}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-zinc-500">Location</label>
              <input
                type="text"
                maxLength={LIMITS.location}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="City, Country"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-zinc-500">Avatar Image</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
                />
                <label className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleAvatarUpload(e.target.files?.[0])}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-zinc-500 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#E5484D] text-white text-sm font-semibold hover:bg-[#D13A3F] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}

      {/* Profile Tabs */}
      <div className="flex items-center gap-1.5 border-b border-[#E6E6E1] dark:border-zinc-800 overflow-x-auto no-scrollbar">
        {(
          [
            { id: 'overview', label: t('profile.myContent') },
            {
              id: 'notifications',
              label:
                unreadNotificationsCount > 0
                  ? `${t('action.notifications')} (${unreadNotificationsCount})`
                  : t('action.notifications'),
            },
            { id: 'friends', label: `${t('profile.friends')} (${friends.length})` },
            { id: 'privacy', label: t('profile.settingsTab') },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`px-4 py-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              tab === item.id
                ? 'border-[#E5484D] text-[#111110] dark:text-zinc-100'
                : 'border-transparent text-zinc-500 hover:text-[#111110] dark:hover:text-zinc-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="space-y-3">
            <h2 className="font-display text-sm font-bold text-zinc-500">Videos ({myVideos.length})</h2>
            {myVideos.length === 0 ? (
              <p className="text-sm text-zinc-500">You have not published any videos yet.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {myVideos.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => onOpenSection('video', v.id)}
                    className="text-left group cursor-pointer space-y-2"
                  >
                    <div className="aspect-video rounded-xl overflow-hidden bg-zinc-200 dark:bg-zinc-800">
                      <MediaImage
                        src={v.thumbnailUrl}
                        alt={v.title}
                        className="w-full h-full group-hover:scale-[1.03] transition-transform"
                      />
                    </div>
                    <div className="text-sm font-semibold line-clamp-1 group-hover:text-[#E5484D]">
                      {v.title}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3 pt-2 border-t border-[#E6E6E1] dark:border-zinc-800">
            <h2 className="font-display text-sm font-bold text-zinc-500">Posts ({myPosts.length})</h2>
            {myPosts.length === 0 ? (
              <p className="text-sm text-zinc-500">You have not shared any social posts yet.</p>
            ) : (
              <div className="space-y-3">
                {myPosts.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => onOpenSection('social')}
                    className="w-full text-left p-4 rounded-xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 hover:border-[#E5484D] transition-colors cursor-pointer"
                  >
                    <p className="text-sm text-zinc-800 dark:text-zinc-200 line-clamp-2">{p.text}</p>
                    <div className="text-xs text-zinc-500 mt-1.5 font-mono-num">
                      {formatCount(p.likesCount)} likes · {formatCount(p.commentsCount)} comments ·{' '}
                      {formatRelativeTime(p.createdAt)}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="space-y-3">
          {unreadNotificationsCount > 0 && (
            <div className="flex justify-end">
              <button
                onClick={() => markAllNotificationsRead(user.uid, notifications)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E5484D] cursor-pointer"
              >
                <CheckCheck className="w-4 h-4" />
                {t('profile.markAllRead')}
              </button>
            </div>
          )}

          {notifications.length === 0 ? (
            <div className="py-12 text-center text-sm text-zinc-500 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl">
              <Bell className="w-6 h-6 mx-auto mb-2 opacity-40" />
              {t('profile.noNotifications')}
            </div>
          ) : (
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl divide-y divide-[#E6E6E1] dark:divide-zinc-800">
              {notifications.map((n) => (
                <button
                  key={n.id}
                  onClick={() => {
                    if (!n.read) void markNotificationRead(user.uid, n.id);
                    onOpenSection(n.targetSection, n.targetId || undefined);
                  }}
                  className={`w-full flex items-center gap-3 p-4 text-start hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors cursor-pointer ${
                    n.read ? 'opacity-70' : ''
                  }`}
                >
                  <Avatar src={n.actorAvatar} name={n.actorName} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-[#111110] dark:text-zinc-100">
                      <span className="font-semibold">{n.actorName}</span> {n.text}
                    </p>
                    <p className="text-xs text-zinc-500 mt-0.5">{formatRelativeTime(n.createdAt)}</p>
                  </div>
                  {!n.read && (
                    <span className="w-2 h-2 rounded-full bg-[#E5484D] shrink-0" aria-label="Unread" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'friends' && (
        <div>
          {friends.length === 0 ? (
            <div className="py-12 text-center text-sm text-zinc-500 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl">
              {t('profile.noFriends')}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {friends.map((f) => (
                <div
                  key={f.uid}
                  className="flex items-center gap-3 p-4 rounded-xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800"
                >
                  <Avatar src={f.avatarUrl} name={f.displayName} size="md" />
                  <div className="min-w-0">
                    <div className="font-display text-sm font-bold truncate">{f.displayName}</div>
                    <div className="text-xs text-zinc-500">Connected friend</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'privacy' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-sm font-bold flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#E5484D]" /> {t('profile.languageHeading')} ({LANGUAGE_REGISTRY.length})
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {LANGUAGE_REGISTRY.map((lang) => (
                <button
                  key={lang.code}
                  onClick={() => {
                    setLanguage(lang.code, (selected) => {
                      if (profile?.uid) {
                        void saveUserLanguage(profile.uid, selected)
                          .then(() => setFeedback(t('profile.savedLanguage')))
                          .catch(() => {});
                      }
                    });
                  }}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    language === lang.code
                      ? 'bg-[#111110] dark:bg-white text-white dark:text-[#111110] border-transparent'
                      : 'border-[#E6E6E1] dark:border-zinc-700 hover:border-[#E5484D]/50'
                  }`}
                >
                  {lang.nativeName}
                </button>
              ))}
            </div>
          </div>

          <SupportAndPrivacyPanels />

          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-sm font-bold flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-600" /> {t('privacy.title')}
            </h2>
            <ul className="text-xs text-zinc-600 dark:text-zinc-300 space-y-1.5 list-disc pl-4">
              <li>Your passwords are never stored in Firestore or exposed to any administrator.</li>
              <li>Your private and group chats are strictly excluded from administrator access by database rules.</li>
              <li>Your email and phone number are isolated in an owner-only private document.</li>
            </ul>
            {user.email && (
              <button
                onClick={async () => {
                  try {
                    await sendPasswordReset(user.email!);
                    setFeedback(`Password reset link sent to ${user.email}.`);
                  } catch (err) {
                    setFeedback(err instanceof Error ? err.message : 'Could not send reset email.');
                  }
                }}
                className="px-4 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold cursor-pointer"
              >
                Send Password Reset Email
              </button>
            )}
          </div>

          <div className="bg-red-50/60 dark:bg-red-950/25 border border-red-200 dark:border-red-900 rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-sm font-bold text-red-700 dark:text-red-300 flex items-center gap-2">
              <Trash2 className="w-4 h-4" /> {t('privacy.deleteAccount')}
            </h2>
            <p className="text-xs text-red-700/90 dark:text-red-300/90">
              This permanently deletes your profile, private info, and Firebase authentication account. Type{' '}
              <strong>DELETE</strong> to confirm.
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={deleteConfirm}
                onChange={(e) => setDeleteConfirm(e.target.value)}
                placeholder="Type DELETE"
                className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-red-200 dark:border-red-900 text-xs outline-none"
              />
              <button
                disabled={deleteConfirm !== 'DELETE' || deletingAccount}
                onClick={async () => {
                  setDeletingAccount(true);
                  try {
                    await deleteAccountAndData();
                  } catch (err) {
                    setFeedback(
                      err instanceof Error
                        ? err.message
                        : 'Please sign out and sign back in recently before deleting your account.',
                    );
                  } finally {
                    setDeletingAccount(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                {deletingAccount ? 'Deleting...' : 'Permanently Delete Account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
