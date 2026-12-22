import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clapperboard,
  Compass,
  Flame,
  GraduationCap,
  Radio,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { Avatar, MediaImage } from '../../components/ui/MediaThumb';
import { VerifiedBadge } from '../../components/ui/VerifiedBadge';
import { useLanguage } from '../../context/LanguageContext';
import { subscribeLiveStreams } from '../../services/platformService';
import {
  listPublicPosts,
  listPublicShorts,
  listPublicVideos,
} from '../../services/socialService';
import { fetchLiveMatches } from '../../services/sportsService';
import type {
  AppSection,
  LiveMatchItem,
  LiveStreamItem,
  PostItem,
  ShortItem,
  VideoItem,
} from '../../types/models';
import { formatCount } from '../../utils/format';

interface ExploreSectionProps {
  onOpenSection: (section: AppSection, focusId?: string) => void;
  onOpenCreator: (uid: string) => void;
  onBack?: () => void;
}

type ExploreTab =
  | 'all'
  | 'videos'
  | 'shorts'
  | 'sports'
  | 'live_events'
  | 'creators'
  | 'learning'
  | 'marketplace'
  | 'communities';

const AVAILABLE_INTERESTS = [
  'Live Football & Sports',
  'Cinema & 4K Video',
  'Tech & Software Code',
  'Culinary & Cooking',
  'Travel & Discovery',
  'African & Global Music',
  'Business & Finance',
  'Professional Courses',
  'Marketplace Deals',
];

export interface HomeSectionPrefs {
  showLiveSportsOnHome: boolean;
  showShortsOnHome: boolean;
  showAiRecsOnHome: boolean;
}

const DEFAULT_HOME_PREFS: HomeSectionPrefs = {
  showLiveSportsOnHome: true,
  showShortsOnHome: true,
  showAiRecsOnHome: true,
};

export function ExploreSection({ onOpenSection, onOpenCreator, onBack }: ExploreSectionProps) {
  const { t } = useLanguage();

  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [shorts, setShorts] = useState<ShortItem[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [liveStreams, setLiveStreams] = useState<LiveStreamItem[]>([]);
  const [liveMatches, setLiveMatches] = useState<LiveMatchItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<ExploreTab>('all');
  const [loading, setLoading] = useState(true);

  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [selectedInterests, setSelectedInterests] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('dieudonne_user_interests');
      return saved ? JSON.parse(saved) : AVAILABLE_INTERESTS.slice(0, 5);
    } catch {
      return AVAILABLE_INTERESTS.slice(0, 5);
    }
  });
  const [homePrefs, setHomePrefs] = useState<HomeSectionPrefs>(() => {
    try {
      const saved = localStorage.getItem('dieudonne_home_preferences_v1');
      return saved ? { ...DEFAULT_HOME_PREFS, ...JSON.parse(saved) } : DEFAULT_HOME_PREFS;
    } catch {
      return DEFAULT_HOME_PREFS;
    }
  });

  useEffect(() => {
    Promise.all([
      listPublicVideos(30).catch(() => []),
      listPublicShorts(30).catch(() => []),
      listPublicPosts(30).catch(() => []),
      fetchLiveMatches().catch(() => []),
    ])
      .then(([vList, sList, pList, mList]) => {
        setVideos(vList);
        setShorts(sList);
        setPosts(pList);
        setLiveMatches(mList);
      })
      .finally(() => setLoading(false));

    const unsub = subscribeLiveStreams(setLiveStreams);
    return () => unsub();
  }, []);

  const toggleInterest = (interest: string) => {
    const next = selectedInterests.includes(interest)
      ? selectedInterests.filter((i) => i !== interest)
      : [...selectedInterests, interest];
    setSelectedInterests(next);
    try {
      localStorage.setItem('dieudonne_user_interests', JSON.stringify(next));
    } catch {}
  };

  const toggleHomePref = (key: keyof HomeSectionPrefs) => {
    const next = { ...homePrefs, [key]: !homePrefs[key] };
    setHomePrefs(next);
    try {
      localStorage.setItem('dieudonne_home_preferences_v1', JSON.stringify(next));
    } catch {}
  };

  const trendingVideos = useMemo(() => {
    return [...videos].sort((a, b) => b.viewsCount - a.viewsCount).slice(0, 6);
  }, [videos]);

  const trendingShorts = useMemo(() => {
    return [...shorts].sort((a, b) => b.likesCount - a.likesCount).slice(0, 4);
  }, [shorts]);

  const activeLiveMatches = useMemo(() => {
    return liveMatches.filter((m) => m.status === 'live' || m.status === 'half_time');
  }, [liveMatches]);

  const topCreators = useMemo(() => {
    return Array.from(
      new Map(
        videos.map((v) => [
          v.authorId,
          {
            uid: v.authorId,
            name: v.authorName,
            handle: v.authorHandle,
            avatar: v.authorAvatar,
            verified: v.authorVerified,
          },
        ]),
      ).values(),
    ).slice(0, 8);
  }, [videos]);

  const q = searchQuery.toLowerCase().trim();
  const filteredVideos = q
    ? videos.filter((v) => v.title.toLowerCase().includes(q) || v.authorName.toLowerCase().includes(q))
    : trendingVideos;
  const filteredShorts = q
    ? shorts.filter((s) => s.caption.toLowerCase().includes(q))
    : trendingShorts;
  const filteredMatches = q
    ? liveMatches.filter(
        (m) =>
          m.homeTeam.name.toLowerCase().includes(q) ||
          m.awayTeam.name.toLowerCase().includes(q) ||
          m.competition.toLowerCase().includes(q),
      )
    : liveMatches.slice(0, 3);
  const filteredPosts = q
    ? posts.filter((p) => p.text.toLowerCase().includes(q) || p.authorName.toLowerCase().includes(q))
    : posts.slice(0, 6);
  const filteredLiveStreams = q
    ? liveStreams.filter((ls) => ls.title.toLowerCase().includes(q) || ls.hostName.toLowerCase().includes(q))
    : liveStreams;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-6 animate-fade-in">
      {/* Top Header Row */}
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
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#111110] dark:text-zinc-100 flex items-center gap-2">
              <Compass className="w-6 h-6 text-[#E5484D]" /> Explore & Discover
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Trending videos, Shorts, live sports, broadcasts, communities, learning, and marketplace.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-zinc-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`${t('action.search')} explore...`}
              className="w-full min-h-[40px] ps-9 pe-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-xs text-[#111110] dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-[#E5484D]"
            />
          </div>

          <button
            type="button"
            onClick={() => setCustomizeOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#E5484D]" />
            <span>Personalize</span>
          </button>
        </div>
      </div>

      {/* Category Filter Tabs covering all 8 Explore pillars */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
        {[
          { id: 'all' as const, label: 'All Highlights' },
          { id: 'videos' as const, label: 'Trending Videos' },
          { id: 'shorts' as const, label: 'Trending Shorts' },
          { id: 'sports' as const, label: 'Sports & Live Matches' },
          { id: 'live_events' as const, label: 'Live Events' },
          { id: 'creators' as const, label: 'Popular Creators' },
          { id: 'communities' as const, label: 'Communities' },
          { id: 'learning' as const, label: 'Learning' },
          { id: 'marketplace' as const, label: 'Marketplace' },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#111110] dark:bg-white text-white dark:text-[#111110] shadow-xs'
                  : 'bg-white dark:bg-[#141417] text-zinc-600 dark:text-zinc-400 hover:text-[#111110] dark:hover:text-zinc-100 border border-[#E6E6E1] dark:border-zinc-800'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Personalized Interests Chips */}
      {selectedInterests.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 text-[11px] font-semibold text-zinc-500">
          <span className="shrink-0 text-zinc-400 font-bold uppercase text-[10px]">Your Topics:</span>
          {selectedInterests.map((int) => (
            <span
              key={int}
              className="px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 shrink-0"
            >
              {int}
            </span>
          ))}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-xs text-zinc-500">Loading Explore catalog...</div>
      ) : (
        <div className="space-y-6">
          {/* 1. SPORTS AND LIVE MATCHES */}
          {(activeTab === 'all' || activeTab === 'sports') && (
            <section className="space-y-3 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-[#E5484D]" /> Sports & Live Matches
                  {activeLiveMatches.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#E5484D] text-white text-[10px] font-mono font-bold">
                      {activeLiveMatches.length} ACTIVE
                    </span>
                  )}
                </h2>
                <button
                  onClick={() => onOpenSection('live_match')}
                  className="text-xs font-bold text-[#E5484D] hover:underline cursor-pointer shrink-0"
                >
                  Open Live Match →
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredMatches.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onOpenSection('live_match')}
                    className="p-3.5 rounded-xl border border-[#E6E6E1] dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 hover:border-[#E5484D]/40 transition-colors cursor-pointer space-y-2.5 text-start"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-zinc-600 dark:text-zinc-300 truncate">
                        {m.competition}
                      </span>
                      <span
                        className={`font-mono-num font-bold text-[10px] px-2 py-0.5 rounded-full ${
                          m.status === 'live' || m.status === 'half_time'
                            ? 'bg-[#E5484D] text-white'
                            : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {m.statusLabel}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <img src={m.homeTeam.logoUrl} alt={m.homeTeam.name} className="w-6 h-6 rounded-md object-cover" />
                        <span className="text-xs font-bold truncate">{m.homeTeam.shortName}</span>
                      </div>
                      <div className="font-mono font-black text-sm text-[#111110] dark:text-white px-2">
                        {m.status === 'upcoming' ? 'VS' : `${m.score.home} - ${m.score.away}`}
                      </div>
                      <div className="flex items-center gap-2 min-w-0 justify-end">
                        <span className="text-xs font-bold truncate">{m.awayTeam.shortName}</span>
                        <img src={m.awayTeam.logoUrl} alt={m.awayTeam.name} className="w-6 h-6 rounded-md object-cover" />
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* 2. LIVE EVENTS & BROADCASTS */}
          {(activeTab === 'all' || activeTab === 'live_events') && (
            <section className="space-y-3 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold flex items-center gap-2">
                  <Radio className="w-5 h-5 text-[#E5484D]" /> Live Events & Broadcasts
                </h2>
                <button
                  onClick={() => onOpenSection('live')}
                  className="text-xs font-bold text-[#E5484D] hover:underline cursor-pointer shrink-0"
                >
                  Open Live Broadcasts →
                </button>
              </div>
              {filteredLiveStreams.length === 0 ? (
                <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/50 text-xs text-zinc-500 flex flex-wrap items-center justify-between gap-3">
                  <span>No creator live broadcasts active right now. Start a live broadcast or watch scheduled sports events.</span>
                  <button
                    onClick={() => onOpenSection('live')}
                    className="px-3 py-1.5 rounded-xl bg-[#E5484D] text-white font-semibold cursor-pointer"
                  >
                    Go Live / View Rooms
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredLiveStreams.map((stream) => (
                    <button
                      key={stream.id}
                      onClick={() => onOpenSection('live')}
                      className="p-3.5 rounded-xl border border-[#E6E6E1] dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 hover:border-[#E5484D]/40 text-start space-y-2 cursor-pointer"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="px-2 py-0.5 rounded-full bg-[#E5484D] text-white font-bold">
                          LIVE · {formatCount(stream.viewersCount)} watching
                        </span>
                        <span className="text-zinc-400">{stream.category}</span>
                      </div>
                      <div className="text-sm font-bold line-clamp-1">{stream.title}</div>
                      <div className="text-xs text-zinc-500">Hosted by {stream.hostName}</div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 3. TRENDING VIDEOS */}
          {(activeTab === 'all' || activeTab === 'videos') && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold flex items-center gap-2">
                  <Flame className="w-5 h-5 text-[#E5484D]" /> Trending Videos
                </h2>
                <button
                  onClick={() => onOpenSection('video')}
                  className="text-xs font-bold text-[#E5484D] hover:underline cursor-pointer"
                >
                  Browse All Videos →
                </button>
              </div>

              {filteredVideos.length === 0 ? (
                <div className="p-6 rounded-2xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 text-xs text-zinc-500 text-center">
                  No trending videos match your filter.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredVideos.map((video) => (
                    <article
                      key={video.id}
                      className="group flex flex-col bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden p-3 space-y-3 shadow-xs hover:border-[#E5484D]/40 transition-all"
                    >
                      <button
                        onClick={() => onOpenSection('video', video.id)}
                        className="relative aspect-video w-full rounded-xl overflow-hidden bg-zinc-200 dark:bg-zinc-800 text-left cursor-pointer"
                      >
                        <MediaImage
                          src={video.thumbnailUrl}
                          alt={video.title}
                          className="w-full h-full group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute bottom-2 end-2 px-1.5 py-0.5 rounded-md bg-black/80 text-white text-[10px] font-mono-num font-bold">
                          {Math.floor(video.durationSec / 60)}:{String(video.durationSec % 60).padStart(2, '0')}
                        </div>
                      </button>
                      <div className="flex gap-3">
                        <button onClick={() => onOpenCreator(video.authorId)} className="shrink-0 cursor-pointer">
                          <Avatar src={video.authorAvatar} name={video.authorName} size="sm" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <button
                            onClick={() => onOpenSection('video', video.id)}
                            className="text-left font-display text-sm font-bold line-clamp-2 hover:text-[#E5484D] cursor-pointer"
                          >
                            {video.title}
                          </button>
                          <div className="text-xs text-zinc-500 mt-1 flex items-center gap-1">
                            <span>{video.authorName}</span>
                            <span>·</span>
                            <span className="font-mono-num">{formatCount(video.viewsCount)} views</span>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 4. TRENDING SHORTS */}
          {(activeTab === 'all' || activeTab === 'shorts') && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold flex items-center gap-2">
                  <Clapperboard className="w-5 h-5 text-[#E5484D]" /> Trending Shorts
                </h2>
                <button
                  onClick={() => onOpenSection('shorts')}
                  className="text-xs font-bold text-[#E5484D] hover:underline cursor-pointer"
                >
                  Watch Shorts →
                </button>
              </div>

              {filteredShorts.length === 0 ? (
                <div className="p-6 rounded-2xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 text-xs text-zinc-500 text-center">
                  No Shorts match your filter.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {filteredShorts.map((short) => (
                    <button
                      key={short.id}
                      onClick={() => onOpenSection('shorts', short.id)}
                      className="group relative aspect-[9/16] rounded-2xl overflow-hidden bg-zinc-900 text-start cursor-pointer border border-[#E6E6E1] dark:border-zinc-800 shadow-xs"
                    >
                      <MediaImage
                        src={short.coverUrl}
                        alt={short.caption}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex flex-col justify-end p-3 text-white">
                        <p className="text-xs font-bold line-clamp-2 leading-snug">{short.caption}</p>
                        <div className="text-[10px] text-zinc-300 mt-1 flex items-center gap-1">
                          <span>{short.authorName}</span>
                          <span>·</span>
                          <span className="font-mono">{formatCount(short.likesCount)} likes</span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 5. COMMUNITIES & DISCUSSIONS */}
          {(activeTab === 'all' || activeTab === 'communities') && (
            <section className="space-y-3 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#E5484D]" /> Communities & Discussions
                </h2>
                <button
                  onClick={() => onOpenSection('social')}
                  className="text-xs font-bold text-[#E5484D] hover:underline cursor-pointer shrink-0"
                >
                  Open Social & Groups →
                </button>
              </div>
              {filteredPosts.length === 0 ? (
                <p className="text-xs text-zinc-500">No community posts match your search.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredPosts.slice(0, 6).map((post) => (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => onOpenSection('social')}
                      className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/50 border border-[#E6E6E1] dark:border-zinc-800 hover:border-[#E5484D]/40 text-start space-y-2 cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <Avatar src={post.authorAvatar} name={post.authorName} size="xs" />
                        <span className="text-xs font-bold truncate">{post.authorName}</span>
                        <VerifiedBadge verified={post.authorVerified} size="xs" />
                      </div>
                      <p className="text-xs text-zinc-600 dark:text-zinc-300 line-clamp-2">{post.text}</p>
                      <div className="text-[10px] text-zinc-400 font-mono-num">
                        {formatCount(post.likesCount)} likes · {formatCount(post.commentsCount)} replies
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 6. LEARNING & MARKETPLACE */}
          {(activeTab === 'all' || activeTab === 'learning' || activeTab === 'marketplace') && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(activeTab === 'all' || activeTab === 'learning') && (
                <div className="p-5 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 font-display text-base font-bold">
                      <GraduationCap className="w-5 h-5 text-[#E5484D]" />
                      Learning Academy & Quizzes
                    </div>
                    <button
                      onClick={() => onOpenSection('learning')}
                      className="text-xs font-bold text-[#E5484D] hover:underline cursor-pointer"
                    >
                      Explore Courses →
                    </button>
                  </div>
                  <p className="text-xs text-zinc-500">
                    Cinematic color grading, full-stack software engineering, verified job board, and certificates.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => onOpenSection('learning')}
                      className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold cursor-pointer"
                    >
                      Start Quiz
                    </button>
                    <button
                      onClick={() => onOpenSection('learning')}
                      className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold cursor-pointer"
                    >
                      Browse Job Board
                    </button>
                  </div>
                </div>
              )}

              {(activeTab === 'all' || activeTab === 'marketplace') && (
                <div className="p-5 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 font-display text-base font-bold">
                      <ShoppingBag className="w-5 h-5 text-[#E5484D]" />
                      Marketplace & Verified Sellers
                    </div>
                    <button
                      onClick={() => onOpenSection('marketplace')}
                      className="text-xs font-bold text-[#E5484D] hover:underline cursor-pointer"
                    >
                      Shop Catalog →
                    </button>
                  </div>
                  <p className="text-xs text-zinc-500">
                    Cameras, electronics, fashion, and creator hardware with order tracking and seller verification.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => onOpenSection('marketplace')}
                      className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold cursor-pointer"
                    >
                      Electronics & Studio
                    </button>
                    <button
                      onClick={() => onOpenSection('marketplace')}
                      className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold cursor-pointer"
                    >
                      Open Seller Center
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 7. POPULAR CREATORS */}
          {(activeTab === 'all' || activeTab === 'creators') && (
            <section className="space-y-4">
              <h2 className="font-display text-base font-bold flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#E5484D]" /> Popular Creators & Channels
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {topCreators.map((creator) => (
                  <div
                    key={creator.uid}
                    className="flex items-center justify-between p-3.5 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={creator.avatar} name={creator.name} size="md" />
                      <div className="min-w-0">
                        <div className="font-display text-xs sm:text-sm font-bold truncate flex items-center gap-1">
                          {creator.name}
                          <VerifiedBadge verified={creator.verified} size="xs" />
                        </div>
                        <div className="text-[11px] text-zinc-500 truncate">@{creator.handle}</div>
                      </div>
                    </div>
                    <button
                      onClick={() => onOpenCreator(creator.uid)}
                      className="px-3 py-1.5 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold hover:opacity-90 cursor-pointer shrink-0"
                    >
                      View
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Personalize Home & Explore Modal */}
      {customizeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-4 animate-fade-in shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#E5484D]" />
                Personalize Your Home & Explore
              </h3>
              <button
                onClick={() => setCustomizeOpen(false)}
                aria-label="Close customize modal"
                className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Visible Sections on Home Page
              </div>
              <div className="space-y-1.5 text-xs">
                {[
                  { key: 'showLiveSportsOnHome' as const, label: 'Show Live Sports Scoreboard Strip on Home' },
                  { key: 'showShortsOnHome' as const, label: 'Show Shorts Highlights on Home' },
                  { key: 'showAiRecsOnHome' as const, label: 'Enable Personalized AI Recommendations' },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 cursor-pointer"
                  >
                    <span className="font-semibold">{opt.label}</span>
                    <input
                      type="checkbox"
                      checked={homePrefs[opt.key]}
                      onChange={() => toggleHomePref(opt.key)}
                      className="accent-[#E5484D] cursor-pointer"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Select Preferred Interests
              </div>
              <div className="grid grid-cols-1 gap-1.5 max-h-52 overflow-y-auto no-scrollbar">
                {AVAILABLE_INTERESTS.map((interest) => {
                  const selected = selectedInterests.includes(interest);
                  return (
                    <button
                      key={interest}
                      type="button"
                      onClick={() => toggleInterest(interest)}
                      className={`p-2.5 rounded-xl border text-xs font-bold text-start flex items-center justify-between cursor-pointer transition-colors ${
                        selected
                          ? 'border-[#E5484D] bg-[#E5484D]/10 text-[#E5484D]'
                          : 'border-[#E6E6E1] dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      <span>{interest}</span>
                      {selected && <Check className="w-4 h-4" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCustomizeOpen(false)}
              className="w-full py-2.5 rounded-xl bg-[#E5484D] text-white text-xs font-bold cursor-pointer"
            >
              Done & Save Preferences
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
