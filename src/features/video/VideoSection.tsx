import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Bell,
  BellRing,
  Check,
  Clapperboard,
  Flag,
  Plus,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  ThumbsUp,
  Trash2,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import { CommentsPanel } from '../../components/ui/CommentsPanel';
import { DieudonneVideoPlayer } from '../../components/ui/DieudonneVideoPlayer';
import { Avatar, MediaImage } from '../../components/ui/MediaThumb';
import { ReportModal, type ReportTarget } from '../../components/ui/ReportModal';
import { SponsoredAdCard } from '../../components/ui/SponsoredAdCard';
import { VerifiedBadge } from '../../components/ui/VerifiedBadge';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { fetchActiveAds, fetchAiRecommendations } from '../../services/ecosystemService';
import { uploadMediaFile } from '../../services/mediaService';
import { recordUniqueVideoView } from '../../services/platformService';
import {
  checkLiked,
  createVideo,
  deleteContentItem,
  listPublicShorts,
  listPublicVideos,
  listUserSubscriptions,
  recordVideoView,
  seedStarterShowcase,
  toggleContentLike,
  toggleSubscribe,
} from '../../services/socialService';
import { fetchLiveMatches } from '../../services/sportsService';
import {
  LIMITS,
  STARTER_ASSETS,
  VIDEO_CATEGORIES,
  type AdCampaignItem,
  type AiRecommendationItem,
  type AppSection,
  type LiveMatchItem,
  type SharePayload,
  type ShortItem,
  type VideoCategory,
  type VideoItem,
} from '../../types/models';
import {
  formatCount,
  formatDuration,
  formatRelativeTime,
  isPlayableVideoUrl,
  isSafeMediaUrl,
} from '../../utils/format';

interface VideoSectionProps {
  onShare: (payload: SharePayload) => void;
  onOpenCreator?: (uid: string) => void;
  onOpenSection?: (section: AppSection, focusId?: string) => void;
  focusId?: string | null;
  onClearFocus?: () => void;
}

export function VideoSection({
  onShare,
  onOpenCreator,
  onOpenSection,
  focusId,
  onClearFocus,
}: VideoSectionProps) {
  const { user, profile, requireAuth } = useAuth();
  const { language, t } = useLanguage();
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [sponsoredAds, setSponsoredAds] = useState<AdCampaignItem[]>([]);
  const [aiRecs, setAiRecs] = useState<AiRecommendationItem[]>([]);
  const [recsLoading, setRecsLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<'All' | 'History' | VideoCategory>('All');
  const [watchHistory, setWatchHistory] = useState<{ video: VideoItem; watchedAt: number }[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const activeVideo = useMemo(
    () => videos.find((v) => v.id === selectedId) || null,
    [videos, selectedId],
  );

  const [likedSet, setLikedSet] = useState<Set<string>>(new Set());
  const [subscribedSet, setSubscribedSet] = useState<Set<string>>(new Set());
  const [uploadOpen, setUploadOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState('');
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);

  // Personalized Home Page sections & sports highlights
  const [homeMatches, setHomeMatches] = useState<LiveMatchItem[]>([]);
  const [homeShorts, setHomeShorts] = useState<ShortItem[]>([]);
  const [customizeHomeOpen, setCustomizeHomeOpen] = useState(false);
  const [homePrefs, setHomePrefs] = useState(() => {
    try {
      const raw = localStorage.getItem('dieudonne_home_preferences_v1');
      return raw
        ? { showLiveSportsOnHome: true, showShortsOnHome: true, showAiRecsOnHome: true, ...JSON.parse(raw) }
        : { showLiveSportsOnHome: true, showShortsOnHome: true, showAiRecsOnHome: true };
    } catch {
      return { showLiveSportsOnHome: true, showShortsOnHome: true, showAiRecsOnHome: true };
    }
  });
  const [homeTopics, setHomeTopics] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('dieudonne_user_interests');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('dieudonne-watch-history');
      if (raw) setWatchHistory(JSON.parse(raw));
    } catch {}
  }, []);

  useEffect(() => {
    if (!activeVideo) return;
    try {
      const raw = window.localStorage.getItem('dieudonne-watch-history');
      const list: { video: VideoItem; watchedAt: number }[] = raw ? JSON.parse(raw) : [];
      const filtered = list.filter((item) => item.video.id !== activeVideo.id);
      filtered.unshift({ video: activeVideo, watchedAt: Date.now() });
      const next = filtered.slice(0, 50);
      window.localStorage.setItem('dieudonne-watch-history', JSON.stringify(next));
      setWatchHistory(next);
    } catch {}
  }, [activeVideo]);

  useEffect(() => {
    fetchActiveAds('video_feed')
      .then(setSponsoredAds)
      .catch(() => setSponsoredAds([]));
    fetchLiveMatches()
      .then((m) => setHomeMatches(m.slice(0, 3)))
      .catch(() => {});
    listPublicShorts(6)
      .then(setHomeShorts)
      .catch(() => {});
  }, []);

  const toggleHomeSectionPref = (key: 'showLiveSportsOnHome' | 'showShortsOnHome' | 'showAiRecsOnHome') => {
    const next = { ...homePrefs, [key]: !homePrefs[key] };
    setHomePrefs(next);
    try {
      localStorage.setItem('dieudonne_home_preferences_v1', JSON.stringify(next));
    } catch {}
  };

  const toggleHomeTopic = (topic: string) => {
    const next = homeTopics.includes(topic)
      ? homeTopics.filter((item) => item !== topic)
      : [...homeTopics, topic];
    setHomeTopics(next);
    try {
      localStorage.setItem('dieudonne_user_interests', JSON.stringify(next));
    } catch {}
  };

  const handleLoadRecommendations = async () => {
    if (!requireAuth() || videos.length === 0) return;
    setRecsLoading(true);
    setError('');
    try {
      const catalog = videos.slice(0, 20).map((v) => ({
        id: v.id,
        type: 'video' as const,
        title: v.title,
        category: v.category,
        authorName: v.authorName,
      }));
      const list = await fetchAiRecommendations({
        language,
        interests: category !== 'All' ? category : searchQuery.trim() || undefined,
        catalog,
      });
      setAiRecs(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load AI picks.');
    } finally {
      setRecsLoading(false);
    }
  };

  const loadVideos = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await listPublicVideos(36);
      setVideos(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load videos.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVideos();
  }, [loadVideos]);

  useEffect(() => {
    if (!user?.uid) {
      setSubscribedSet(new Set());
      return;
    }
    listUserSubscriptions(user.uid)
      .then(setSubscribedSet)
      .catch(() => {});
  }, [user?.uid]);

  useEffect(() => {
    if (focusId) {
      setSelectedId(focusId);
      onClearFocus?.();
    }
  }, [focusId, onClearFocus]);



  // Sync like status and record view when opening a video
  useEffect(() => {
    if (!activeVideo) return;
    if (user?.uid && (user.emailVerified || user.phoneNumber)) {
      void recordVideoView(activeVideo.id);
      void recordUniqueVideoView(activeVideo.id, activeVideo.authorId, user.uid);
      setVideos((prev) =>
        prev.map((v) => (v.id === activeVideo.id ? { ...v, viewsCount: v.viewsCount + 1 } : v)),
      );
      checkLiked('videos', activeVideo.id, user.uid)
        .then((liked) => {
          setLikedSet((prev) => {
            const next = new Set(prev);
            if (liked) next.add(activeVideo.id);
            else next.delete(activeVideo.id);
            return next;
          });
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeVideo?.id, user?.uid]);

  const filteredVideos = useMemo(() => {
    if (category === 'History') {
      return watchHistory.map((item) => item.video);
    }
    const q = searchQuery.trim().toLowerCase();
    return videos.filter((v) => {
      if (category !== 'All' && v.category !== category) return false;
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        v.authorName.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q)
      );
    });
  }, [videos, category, searchQuery, watchHistory]);

  const handleToggleLike = async (video: VideoItem) => {
    if (!requireAuth() || !profile) return;
    const wasLiked = likedSet.has(video.id);
    setLikedSet((prev) => {
      const next = new Set(prev);
      if (wasLiked) next.delete(video.id);
      else next.add(video.id);
      return next;
    });
    setVideos((prev) =>
      prev.map((v) =>
        v.id === video.id ? { ...v, likesCount: Math.max(0, v.likesCount + (wasLiked ? -1 : 1)) } : v,
      ),
    );
    try {
      await toggleContentLike('videos', video.id, video.authorId, profile, wasLiked);
    } catch {
      // Revert optimistic toggle on failure
      setLikedSet((prev) => {
        const next = new Set(prev);
        if (wasLiked) next.add(video.id);
        else next.delete(video.id);
        return next;
      });
      setVideos((prev) =>
        prev.map((v) => (v.id === video.id ? { ...v, likesCount: video.likesCount } : v)),
      );
    }
  };

  const handleToggleSubscribe = async (video: VideoItem) => {
    if (!requireAuth() || !profile) return;
    const wasSub = subscribedSet.has(video.authorId);
    setSubscribedSet((prev) => {
      const next = new Set(prev);
      if (wasSub) next.delete(video.authorId);
      else next.add(video.authorId);
      return next;
    });
    try {
      await toggleSubscribe(
        { uid: video.authorId, displayName: video.authorName, avatarUrl: video.authorAvatar },
        profile,
        wasSub,
      );
    } catch {
      setSubscribedSet((prev) => {
        const next = new Set(prev);
        if (wasSub) next.add(video.authorId);
        else next.delete(video.authorId);
        return next;
      });
    }
  };

  const handleDelete = async (video: VideoItem) => {
    if (!profile || profile.uid !== video.authorId) return;
    try {
      await deleteContentItem('videos', video.id);
      setVideos((prev) => prev.filter((v) => v.id !== video.id));
      if (selectedId === video.id) setSelectedId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete video.');
    }
  };

  const handleSeed = async () => {
    if (!requireAuth() || !profile) return;
    setSeeding(true);
    try {
      await seedStarterShowcase(profile);
      await loadVideos();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load starter showcase.');
    } finally {
      setSeeding(false);
    }
  };

  // ---------- Watch View ----------
  if (activeVideo) {
    const isLiked = likedSet.has(activeVideo.id);
    const isSub = subscribedSet.has(activeVideo.authorId);
    const isOwn = profile?.uid === activeVideo.authorId;
    const upNext = videos.filter((v) => v.id !== activeVideo.id).slice(0, 8);

    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-6 animate-fade-in">
        <button
          onClick={() => setSelectedId(null)}
          className="inline-flex items-center gap-2 min-h-[44px] text-sm font-semibold text-zinc-600 dark:text-zinc-400 hover:text-[#111110] dark:hover:text-zinc-100 mb-3 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
          {t('player.backToVideos')}
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Primary player column */}
          <div className="lg:col-span-8 space-y-4">
            <DieudonneVideoPlayer
              src={activeVideo.videoUrl}
              poster={activeVideo.thumbnailUrl}
              title={activeVideo.title}
              description={activeVideo.description}
              durationSec={activeVideo.durationSec}
            />

            <div className="space-y-3">
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#111110] dark:text-zinc-100 leading-tight text-balance">
                {activeVideo.title}
              </h1>

              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E6E6E1] dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => onOpenCreator?.(activeVideo.authorId)}
                  className="flex items-center gap-3 min-w-0 text-left hover:opacity-85 transition-opacity cursor-pointer"
                >
                  <Avatar src={activeVideo.authorAvatar} name={activeVideo.authorName} size="md" />
                  <div className="min-w-0">
                    <div className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100 truncate flex items-center gap-1">
                      {activeVideo.authorName}
                      <VerifiedBadge verified={activeVideo.authorVerified} size="xs" />
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400">
                      @{activeVideo.authorHandle}
                    </div>
                  </div>
                </button>
                <div className="flex items-center gap-2">
                  {!isOwn && (
                    <button
                      onClick={() => handleToggleSubscribe(activeVideo)}
                      className={`ml-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isSub
                          ? 'bg-zinc-200 dark:bg-zinc-800 text-[#111110] dark:text-zinc-100'
                          : 'bg-[#111110] dark:bg-white text-white dark:text-[#111110] hover:opacity-90'
                      }`}
                    >
                      {isSub ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                      {isSub ? t('action.subscribed') : t('action.subscribe')}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleToggleLike(activeVideo)}
                    className={`inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      isLiked
                        ? 'bg-[#E5484D] text-white'
                        : 'bg-[#F0F0EC] dark:bg-zinc-800 text-[#111110] dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span className="font-mono-num">{formatCount(activeVideo.likesCount)}</span>
                  </button>
                  <button
                    onClick={() =>
                      onShare({
                        section: 'video',
                        id: activeVideo.id,
                        title: activeVideo.title,
                        imageUrl: activeVideo.thumbnailUrl,
                      })
                    }
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#F0F0EC] dark:bg-zinc-800 text-[#111110] dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    {t('action.share')}
                  </button>
                  <button
                    onClick={() =>
                      setReportTarget({
                        targetType: 'video',
                        targetId: activeVideo.id,
                        targetOwnerUid: activeVideo.authorId,
                        label: activeVideo.title,
                      })
                    }
                    aria-label="Report video"
                    className="w-9 h-9 rounded-xl bg-[#F0F0EC] dark:bg-zinc-800 text-zinc-500 hover:text-red-600 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Flag className="w-4 h-4" />
                  </button>
                  {isOwn && (
                    <button
                      onClick={() => handleDelete(activeVideo)}
                      aria-label="Delete video"
                      className="w-9 h-9 rounded-xl bg-[#F0F0EC] dark:bg-zinc-800 text-zinc-500 hover:text-red-600 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
              <ReportModal target={reportTarget} onClose={() => setReportTarget(null)} />

              <div className="space-y-1.5 text-sm text-zinc-700 dark:text-zinc-300">
                <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 font-mono-num">
                  <span>{formatCount(activeVideo.viewsCount)} {t('player.views')}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatRelativeTime(activeVideo.createdAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-sans">{activeVideo.category}</span>
                </div>
                {activeVideo.description && (
                  <p className="leading-relaxed max-w-[70ch]">{activeVideo.description}</p>
                )}
              </div>

              <div className="pt-6 border-t border-[#E6E6E1] dark:border-zinc-800 space-y-4">
                <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
                  {t('player.comments')}{' '}
                  <span className="font-mono-num text-sm font-normal text-zinc-500 ms-1">
                    {formatCount(activeVideo.commentsCount)}
                  </span>
                </h2>
                <CommentsPanel
                  collection="videos"
                  itemId={activeVideo.id}
                  ownerUid={activeVideo.authorId}
                  inline
                  onCountChange={(delta) =>
                    setVideos((prev) =>
                      prev.map((v) =>
                        v.id === activeVideo.id
                          ? { ...v, commentsCount: Math.max(0, v.commentsCount + delta) }
                          : v,
                      ),
                    )
                  }
                />
              </div>
            </div>
          </div>

          {/* Up Next queue */}
          <aside className="lg:col-span-4 space-y-3">
            <h2 className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100">
              {t('player.upNext')}
            </h2>
            {upNext.length === 0 ? (
              <p className="text-xs text-zinc-500">{t('player.moreVideosHint')}</p>
            ) : (
              <div className="space-y-3">
                {upNext.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    className="w-full flex gap-3 text-left group cursor-pointer"
                  >
                    <div className="relative w-40 aspect-video rounded-xl overflow-hidden shrink-0 bg-zinc-200 dark:bg-zinc-800">
                      <MediaImage
                        src={item.thumbnailUrl}
                        alt={item.title}
                        fallbackTitle={item.title}
                        className="w-full h-full group-hover:scale-[1.03] transition-transform duration-200"
                      />
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/75 text-white text-[10px] font-mono-num">
                        {formatDuration(item.durationSec)}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 py-0.5">
                      <h3 className="text-sm font-semibold text-[#111110] dark:text-zinc-100 line-clamp-2 leading-snug group-hover:text-[#E5484D] transition-colors">
                        {item.title}
                      </h3>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 truncate">
                        {item.authorName}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono-num">
                        {formatCount(item.viewsCount)} views · {formatRelativeTime(item.createdAt)}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </aside>
        </div>
      </div>
    );
  }

  // ---------- Video Catalog Grid ----------
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111110] dark:text-zinc-100 tracking-tight">
            {t('nav.video')}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
            {t('player.subtitle')}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-zinc-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('player.searchVideos')}
              className="w-full min-h-[42px] ps-9 pe-3 py-2 rounded-xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 text-sm text-[#111110] dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-[#E5484D]"
            />
          </div>
          <button
            type="button"
            onClick={() => setCustomizeHomeOpen(true)}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:border-[#E5484D]/50 transition-colors shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#E5484D]" />
            <span className="hidden sm:inline">Customize Home</span>
          </button>
          <button
            onClick={() => {
              if (requireAuth()) setUploadOpen(true);
            }}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl bg-[#E5484D] text-white text-sm font-semibold hover:bg-[#D13A3F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {t('action.upload')}
          </button>
        </div>
      </div>

      {/* Personalized Home: Live Sports Strip */}
      {homePrefs.showLiveSportsOnHome && homeMatches.length > 0 && category === 'All' && !searchQuery && (
        <section className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#E5484D]" />
              <span>Live Match & Sports Center</span>
            </h2>
            {onOpenSection && (
              <button
                type="button"
                onClick={() => onOpenSection('live_match')}
                className="text-xs font-bold text-[#E5484D] hover:underline cursor-pointer"
              >
                All Matches →
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {homeMatches.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onOpenSection?.('live_match', m.id)}
                className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800 hover:border-[#E5484D]/40 transition-colors text-start space-y-1.5 cursor-pointer"
              >
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold text-zinc-500 truncate">{m.competition}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full font-mono-num font-bold ${
                      m.status === 'live' || m.status === 'half_time'
                        ? 'bg-[#E5484D] text-white'
                        : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {m.statusLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="truncate">{m.homeTeam.shortName}</span>
                  <span className="font-mono font-black text-sm px-2">
                    {m.status === 'upcoming' ? 'VS' : `${m.score.home} - ${m.score.away}`}
                  </span>
                  <span className="truncate">{m.awayTeam.shortName}</span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Interactive filter tabs + AI Picks trigger */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 flex-1 min-w-0">
          {(['All', 'History', ...VIDEO_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                category === cat
                  ? 'bg-[#111110] dark:bg-white text-white dark:text-[#111110]'
                  : 'bg-white dark:bg-[#141417] text-zinc-600 dark:text-zinc-400 hover:text-[#111110] dark:hover:text-zinc-100 border border-[#E6E6E1] dark:border-zinc-800'
              }`}
            >
              {cat === 'History' ? 'Watch History' : cat}
            </button>
          ))}
        </div>
        {category === 'History' && watchHistory.length > 0 && (
          <button
            onClick={() => {
              window.localStorage.removeItem('dieudonne-watch-history');
              setWatchHistory([]);
            }}
            className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 text-xs font-semibold hover:bg-red-50 cursor-pointer shrink-0"
          >
            Clear History
          </button>
        )}
        {homePrefs.showAiRecsOnHome && videos.length > 0 && (
          <button
            onClick={() => void handleLoadRecommendations()}
            disabled={recsLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5484D]/40 bg-[#E5484D]/5 text-[#E5484D] text-xs font-semibold hover:bg-[#E5484D]/10 disabled:opacity-50 shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {recsLoading ? t('player.picking') : t('player.aiPicks')}
          </button>
        )}
      </div>

      {aiRecs.length > 0 && (
        <section className="bg-white dark:bg-[#141417] border border-[#E5484D]/30 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#E5484D]">
              <Sparkles className="w-3.5 h-3.5" />
              {t('player.recommendedTitle')}
            </div>
            <button onClick={() => setAiRecs([])} className="text-[11px] text-zinc-400 hover:text-zinc-600 cursor-pointer">
              {t('action.dismiss')}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {aiRecs.map((rec) => (
              <button
                key={rec.id}
                onClick={() => setSelectedId(rec.id)}
                className="text-left p-3 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 hover:border-[#E5484D] border border-transparent transition-colors cursor-pointer"
              >
                <div className="font-display text-xs font-bold text-[#111110] dark:text-zinc-100 line-clamp-1">
                  {rec.title}
                </div>
                <div className="text-[11px] text-zinc-500 mt-1 line-clamp-2">{rec.reason}</div>
              </button>
            ))}
          </div>
        </section>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="space-y-3 animate-pulse">
              <div className="aspect-video rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
              <div className="h-4 bg-zinc-200 dark:bg-zinc-800 rounded w-3/4" />
              <div className="h-3 bg-zinc-200 dark:bg-zinc-800 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : filteredVideos.length === 0 ? (
        <div className="py-16 px-6 text-center bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-4">
          <h2 className="font-display text-lg font-bold text-[#111110] dark:text-zinc-100">
            {t('player.noVideos')}
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
            {t('player.noVideosHint')}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              onClick={() => {
                if (requireAuth()) setUploadOpen(true);
              }}
              className="px-5 py-2.5 rounded-xl bg-[#E5484D] text-white text-sm font-semibold hover:bg-[#D13A3F] cursor-pointer"
            >
              {t('action.upload')}
            </button>
            <button
              onClick={handleSeed}
              disabled={seeding}
              className="px-5 py-2.5 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-sm font-semibold text-[#111110] dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
            >
              {seeding ? t('player.buffering') : t('player.loadShowcase')}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
          {sponsoredAds[0] && (
            <SponsoredAdCard ad={sponsoredAds[0]} variant="video" />
          )}
          {filteredVideos.map((video) => (
            <article key={video.id} className="group flex flex-col">
              <button
                onClick={() => setSelectedId(video.id)}
                className="relative aspect-video w-full rounded-2xl overflow-hidden bg-zinc-200 dark:bg-zinc-800 text-left cursor-pointer"
              >
                <MediaImage
                  src={video.thumbnailUrl}
                  alt={video.title}
                  fallbackTitle={video.title}
                  className="w-full h-full group-hover:scale-[1.03] transition-transform duration-300"
                />
                <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/75 text-white text-[11px] font-mono-num">
                  {formatDuration(video.durationSec)}
                </span>
              </button>

              <div className="flex gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => onOpenCreator?.(video.authorId)}
                  className="shrink-0 mt-0.5 cursor-pointer"
                  aria-label={`View ${video.authorName}'s profile`}
                >
                  <Avatar src={video.authorAvatar} name={video.authorName} size="sm" />
                </button>
                <div className="min-w-0 flex-1">
                  <button
                    onClick={() => setSelectedId(video.id)}
                    className="text-left font-display text-[15px] font-bold text-[#111110] dark:text-zinc-100 leading-snug line-clamp-2 group-hover:text-[#E5484D] transition-colors cursor-pointer"
                  >
                    {video.title}
                  </button>
                  <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 mt-1 flex-wrap">
                    <span className="truncate">{video.authorName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">{formatCount(video.viewsCount)} {t('player.views')}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeTime(video.createdAt)}</span>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Shorts Spotlight Strip (if enabled in Home customization) */}
      {homePrefs.showShortsOnHome && homeShorts.length > 0 && category === 'All' && !searchQuery && (
        <section className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold flex items-center gap-2">
              <Clapperboard className="w-4 h-4 text-[#E5484D]" /> Shorts Spotlight
            </h2>
            {onOpenSection && (
              <button
                type="button"
                onClick={() => onOpenSection('shorts')}
                className="text-xs font-bold text-[#E5484D] hover:underline cursor-pointer"
              >
                Open Shorts →
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {homeShorts.map((short) => (
              <button
                key={short.id}
                type="button"
                onClick={() => onOpenSection?.('shorts', short.id)}
                className="group relative aspect-[9/16] rounded-2xl overflow-hidden bg-zinc-900 text-start cursor-pointer border border-[#E6E6E1] dark:border-zinc-800"
              >
                <MediaImage
                  src={short.coverUrl}
                  alt={short.caption}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex flex-col justify-end p-2.5 text-white">
                  <p className="text-[11px] font-bold line-clamp-2">{short.caption}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Customize Home Feed Modal */}
      {customizeHomeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-4 shadow-xl animate-fade-in">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#E5484D]" />
                Customize Your Home Page
              </h3>
              <button
                type="button"
                onClick={() => setCustomizeHomeOpen(false)}
                aria-label="Close"
                className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Visible Home Sections
              </div>
              {[
                { key: 'showLiveSportsOnHome' as const, label: 'Live Match & Sports Strip' },
                { key: 'showShortsOnHome' as const, label: 'Shorts Spotlight Row' },
                { key: 'showAiRecsOnHome' as const, label: 'Personalized AI Recommendations' },
              ].map((opt) => (
                <label
                  key={opt.key}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 cursor-pointer"
                >
                  <span className="font-semibold">{opt.label}</span>
                  <input
                    type="checkbox"
                    checked={homePrefs[opt.key]}
                    onChange={() => toggleHomeSectionPref(opt.key)}
                    className="accent-[#E5484D] cursor-pointer"
                  />
                </label>
              ))}
            </div>
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Favorite Topics
              </div>
              <div className="flex flex-wrap gap-1.5">
                {VIDEO_CATEGORIES.map((cat) => {
                  const active = homeTopics.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleHomeTopic(cat)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
                        active
                          ? 'bg-[#E5484D]/10 border-[#E5484D] text-[#E5484D]'
                          : 'border-[#E6E6E1] dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {active && <Check className="w-3 h-3" />}
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCustomizeHomeOpen(false)}
              className="w-full py-2.5 rounded-xl bg-[#E5484D] text-white text-xs font-bold cursor-pointer"
            >
              Save Home Preferences
            </button>
          </div>
        </div>
      )}

      {uploadOpen && (
        <UploadVideoModal
          onClose={() => setUploadOpen(false)}
          onCreated={(v) => {
            setVideos((prev) => [v, ...prev]);
            setUploadOpen(false);
          }}
        />
      )}
    </div>
  );
}

function UploadVideoModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (video: VideoItem) => void;
}) {
  const { profile } = useAuth();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<VideoCategory>('Documentary');
  const [videoUrl, setVideoUrl] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState<string>(STARTER_ASSETS.videoStudioDesk);
  const [durationSec, setDurationSec] = useState(240);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleVideoFile = async (file?: File | null) => {
    if (!file || !profile) return;
    setError('');
    setUploadPct(0);
    try {
      const res = await uploadMediaFile(file, 'videos', profile.uid, setUploadPct);
      setVideoUrl(res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadPct(null);
    }
  };

  const handleThumbFile = async (file?: File | null) => {
    if (!file || !profile) return;
    setError('');
    setUploadPct(0);
    try {
      const res = await uploadMediaFile(file, 'thumbnails', profile.uid, setUploadPct);
      setThumbnailUrl(res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Thumbnail upload failed.');
    } finally {
      setUploadPct(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!isSafeMediaUrl(videoUrl) || !isSafeMediaUrl(thumbnailUrl)) {
      setError('Please enter valid HTTPS media URLs.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const created = await createVideo(profile, {
        title: title.trim(),
        description: description.trim(),
        category,
        videoUrl: videoUrl.trim(),
        thumbnailUrl: thumbnailUrl.trim(),
        durationSec,
      });
      onCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish video.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-lg bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E6E1] dark:border-zinc-800">
          <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
            Upload Video
          </h2>
          <button
            onClick={onClose}
            aria-label="Close upload modal"
            className="w-9 h-9 rounded-full flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Title</label>
            <input
              type="text"
              required
              maxLength={LIMITS.videoTitle}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Give your video a clear title"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-transparent focus:border-[#E5484D] text-sm outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as VideoCategory)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none"
              >
                {VIDEO_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Duration (seconds)
              </label>
              <input
                type="number"
                min={5}
                max={36000}
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value) || 60)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm font-mono-num outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Description
            </label>
            <textarea
              rows={3}
              maxLength={LIMITS.videoDescription}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tell viewers what this video is about..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-transparent focus:border-[#E5484D] text-sm outline-none resize-none"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 block">
              Video File or Direct MP4 URL
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={LIMITS.url}
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://... (optional for cover preview)"
                className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
              />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800 shrink-0">
                <Upload className="w-3.5 h-3.5" />
                File
                <input
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => void handleVideoFile(e.target.files?.[0])}
                />
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 block">
              Thumbnail Image
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={LIMITS.url}
                value={thumbnailUrl}
                onChange={(e) => setThumbnailUrl(e.target.value)}
                placeholder="https://..."
                className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
              />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800 shrink-0">
                <Upload className="w-3.5 h-3.5" />
                Cover
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleThumbFile(e.target.files?.[0])}
                />
              </label>
            </div>
          </div>

          {uploadPct !== null && (
            <div className="space-y-1">
              <div className="h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                <div className="h-full bg-[#E5484D]" style={{ width: `${uploadPct}%` }} />
              </div>
              <p className="text-xs text-zinc-500 font-mono-num">Uploading {uploadPct}%</p>
            </div>
          )}

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploadPct !== null || !title.trim()}
              className="px-5 py-2.5 rounded-xl bg-[#E5484D] text-white text-sm font-semibold hover:bg-[#D13A3F] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Publishing...' : 'Publish Video'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
