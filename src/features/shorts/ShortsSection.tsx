import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Heart,
  Loader2,
  Maximize2,
  MessageCircle,
  Minimize2,
  Music2,
  Pause,
  Play,
  Plus,
  Share2,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CommentsPanel } from '../../components/ui/CommentsPanel';
import { Avatar, MediaImage } from '../../components/ui/MediaThumb';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { uploadMediaFile } from '../../services/mediaService';
import {
  checkLiked,
  createShort,
  deleteContentItem,
  incrementShareCount,
  listPublicShorts,
  listUserFollowing,
  seedStarterShowcase,
  toggleContentLike,
  toggleFollow,
} from '../../services/socialService';
import { LIMITS, STARTER_ASSETS, type SharePayload, type ShortItem } from '../../types/models';
import { formatCount, isPlayableVideoUrl, isSafeMediaUrl } from '../../utils/format';

interface ShortsSectionProps {
  onShare: (payload: SharePayload) => void;
  onOpenCreator?: (uid: string) => void;
  focusId?: string | null;
  onClearFocus?: () => void;
}

export function ShortsSection({
  onShare,
  onOpenCreator,
  focusId,
  onClearFocus,
}: ShortsSectionProps) {
  const { user, profile, requireAuth } = useAuth();
  const { t } = useLanguage();
  const [shorts, setShorts] = useState<ShortItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [likedSet, setLikedSet] = useState<Set<string>>(new Set());
  const [followingSet, setFollowingSet] = useState<Set<string>>(new Set());
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(false);
  const [bufferingId, setBufferingId] = useState<string | null>(null);
  const [fitContain, setFitContain] = useState(false);
  const [heartBurstId, setHeartBurstId] = useState<string | null>(null);
  const [commentShort, setCommentShort] = useState<ShortItem | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState('');
  const feedRef = useRef<HTMLDivElement>(null);

  const loadShorts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await listPublicShorts(30);
      setShorts(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load shorts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadShorts();
  }, [loadShorts]);

  useEffect(() => {
    if (!user?.uid) {
      setFollowingSet(new Set());
      return;
    }
    listUserFollowing(user.uid)
      .then(setFollowingSet)
      .catch(() => {});
  }, [user?.uid]);

  useEffect(() => {
    if (focusId && shorts.length > 0) {
      const idx = shorts.findIndex((s) => s.id === focusId);
      if (idx >= 0) {
        setActiveIndex(idx);
        feedRef.current?.children[idx]?.scrollIntoView({ behavior: 'smooth' });
      }
      onClearFocus?.();
    }
  }, [focusId, shorts, onClearFocus]);

  const currentShort = shorts[activeIndex];

  useEffect(() => {
    if (!currentShort || !user?.uid) return;
    checkLiked('shorts', currentShort.id, user.uid)
      .then((liked) => {
        setLikedSet((prev) => {
          const next = new Set(prev);
          if (liked) next.add(currentShort.id);
          else next.delete(currentShort.id);
          return next;
        });
      })
      .catch(() => {});
  }, [currentShort, user?.uid]);

  const scrollToIndex = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(shorts.length - 1, idx));
      setActiveIndex(clamped);
      setPaused(false);
      const container = feedRef.current;
      if (container && container.children[clamped]) {
        (container.children[clamped] as HTMLElement).scrollIntoView({ behavior: 'smooth' });
      }
    },
    [shorts.length],
  );

  // Keyboard navigation on desktop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (createOpen || commentShort) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, scrollToIndex, createOpen, commentShort]);

  const handleFeedScroll = () => {
    const container = feedRef.current;
    if (!container) return;
    const h = container.clientHeight;
    if (h <= 0) return;
    const nextIdx = Math.round(container.scrollTop / h);
    if (nextIdx !== activeIndex && nextIdx >= 0 && nextIdx < shorts.length) {
      setActiveIndex(nextIdx);
      setPaused(false);
    }
  };

  const handleLike = async (item: ShortItem) => {
    if (!requireAuth() || !profile) return;
    const wasLiked = likedSet.has(item.id);
    setLikedSet((prev) => {
      const next = new Set(prev);
      if (wasLiked) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
    setShorts((prev) =>
      prev.map((s) =>
        s.id === item.id ? { ...s, likesCount: Math.max(0, s.likesCount + (wasLiked ? -1 : 1)) } : s,
      ),
    );
    try {
      await toggleContentLike('shorts', item.id, item.authorId, profile, wasLiked);
    } catch {
      setLikedSet((prev) => {
        const next = new Set(prev);
        if (wasLiked) next.add(item.id);
        else next.delete(item.id);
        return next;
      });
      setShorts((prev) =>
        prev.map((s) => (s.id === item.id ? { ...s, likesCount: item.likesCount } : s)),
      );
    }
  };

  const handleFollow = async (item: ShortItem) => {
    if (!requireAuth() || !profile) return;
    const wasFollowing = followingSet.has(item.authorId);
    setFollowingSet((prev) => {
      const next = new Set(prev);
      if (wasFollowing) next.delete(item.authorId);
      else next.add(item.authorId);
      return next;
    });
    try {
      await toggleFollow(
        { uid: item.authorId, displayName: item.authorName, avatarUrl: item.authorAvatar },
        profile,
        wasFollowing,
      );
    } catch {
      setFollowingSet((prev) => {
        const next = new Set(prev);
        if (wasFollowing) next.add(item.authorId);
        else next.delete(item.authorId);
        return next;
      });
    }
  };

  const handleShare = (item: ShortItem) => {
    onShare({
      section: 'shorts',
      id: item.id,
      title: item.caption,
      imageUrl: item.coverUrl,
    });
    if (user?.emailVerified) {
      void incrementShareCount('shorts', item.id);
      setShorts((prev) =>
        prev.map((s) => (s.id === item.id ? { ...s, sharesCount: s.sharesCount + 1 } : s)),
      );
    }
  };

  const handleDelete = async (item: ShortItem) => {
    if (!profile || profile.uid !== item.authorId) return;
    try {
      await deleteContentItem('shorts', item.id);
      setShorts((prev) => prev.filter((s) => s.id !== item.id));
      setActiveIndex((prev) => Math.max(0, prev - 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete short.');
    }
  };

  const handleSeed = async () => {
    if (!requireAuth() || !profile) return;
    setSeeding(true);
    try {
      await seedStarterShowcase(profile);
      await loadShorts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load starter shorts.');
    } finally {
      setSeeding(false);
    }
  };

  if (loading) {
    return (
      <div className="h-[calc(100vh-116px)] lg:h-[calc(100vh-64px)] flex items-center justify-center">
        <div className="w-full max-w-[400px] aspect-[9/16] max-h-[82vh] rounded-3xl bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
      </div>
    );
  }

  if (shorts.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#111110] dark:text-zinc-100">
          {t('shorts.title')}
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          {t('shorts.empty')}
        </p>
        {error && <p className="text-xs text-red-500">{error}</p>}
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            onClick={() => {
              if (requireAuth()) setCreateOpen(true);
            }}
            className="px-5 py-2.5 rounded-xl bg-[#E5484D] text-white text-sm font-semibold hover:bg-[#D13A3F] cursor-pointer"
          >
            {t('shorts.createShort')}
          </button>
          <button
            onClick={handleSeed}
            disabled={seeding}
            className="px-5 py-2.5 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-sm font-semibold cursor-pointer"
          >
            {seeding ? t('player.buffering') : t('player.loadShowcase')}
          </button>
        </div>
        {createOpen && (
          <CreateShortModal
            onClose={() => setCreateOpen(false)}
            onCreated={(created) => {
              setShorts((prev) => [created, ...prev]);
              setCreateOpen(false);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="relative flex items-center justify-center h-[calc(100dvh-118px-env(safe-area-inset-bottom))] lg:h-[calc(100dvh-64px)] bg-[#111110] lg:bg-transparent overflow-hidden">
      {/* Floating New Short button */}
      <button
        onClick={() => {
          if (requireAuth()) setCreateOpen(true);
        }}
        className="absolute top-3 end-4 z-20 inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-semibold shadow-lg hover:bg-[#D13A3F] cursor-pointer"
      >
        <Plus className="w-4 h-4" />
        {t('shorts.newShort')}
      </button>

      {/* Vertical snap feed */}
      <div
        ref={feedRef}
        onScroll={handleFeedScroll}
        className="h-full w-full lg:w-[400px] lg:h-[calc(100%-32px)] lg:rounded-3xl overflow-y-scroll snap-y snap-mandatory no-scrollbar bg-black shadow-2xl"
      >
        {shorts.map((item, idx) => {
          const isCurrent = idx === activeIndex;
          const isLiked = likedSet.has(item.id);
          const isFollowing = followingSet.has(item.authorId);
          const isOwn = profile?.uid === item.authorId;
          const hasRealVideo = isPlayableVideoUrl(item.videoUrl);

          return (
            <section
              key={item.id}
              className="relative w-full h-full snap-start snap-always flex items-center justify-center bg-black overflow-hidden"
            >
              {hasRealVideo ? (
                <video
                  src={item.videoUrl}
                  poster={item.coverUrl}
                  loop
                  playsInline
                  muted={muted}
                  preload={isCurrent ? 'auto' : 'metadata'}
                  autoPlay={isCurrent && !paused}
                  onWaiting={() => setBufferingId(item.id)}
                  onCanPlay={() => setBufferingId((curr) => (curr === item.id ? null : curr))}
                  onPlaying={() => setBufferingId((curr) => (curr === item.id ? null : curr))}
                  onClick={() => setPaused((p) => !p)}
                  onDoubleClick={() => {
                    setHeartBurstId(item.id);
                    window.setTimeout(() => setHeartBurstId(null), 700);
                    if (!likedSet.has(item.id)) void handleLike(item);
                  }}
                  className={`w-full h-full cursor-pointer transition-all duration-200 ${
                    fitContain ? 'object-contain bg-black' : 'object-cover'
                  }`}
                />
              ) : (
                <div
                  onClick={() => setPaused((p) => !p)}
                  onDoubleClick={() => {
                    setHeartBurstId(item.id);
                    window.setTimeout(() => setHeartBurstId(null), 700);
                    if (!likedSet.has(item.id)) void handleLike(item);
                  }}
                  className="w-full h-full cursor-pointer"
                >
                  <MediaImage
                    src={item.coverUrl}
                    alt={item.caption}
                    fallbackTitle={item.caption}
                    className={`w-full h-full ${isCurrent && !paused ? 'animate-kenburns' : ''}`}
                  />
                </div>
              )}

              {isCurrent && bufferingId === item.id && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
                  <Loader2 className="w-8 h-8 animate-spin text-[#E5484D]" />
                </div>
              )}

              {heartBurstId === item.id && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-20">
                  <Heart className="w-24 h-24 text-[#E5484D] fill-[#E5484D] animate-heart-pop" />
                </div>
              )}

              {/* Scrim for high-contrast overlay legibility */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/25" />

              {/* Paused glyph */}
              {isCurrent && paused && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="w-16 h-16 rounded-full bg-black/55 backdrop-blur-xs text-white flex items-center justify-center">
                    <Play className="w-7 h-7 ms-0.5" />
                  </div>
                </div>
              )}

              {/* Floating vertical action rail */}
              <div className="absolute end-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] flex flex-col items-center gap-3.5 text-white z-10">
                <button
                  onClick={() => handleLike(item)}
                  aria-label={t('action.like')}
                  className="flex flex-col items-center gap-1 min-w-[44px] cursor-pointer"
                >
                  <span
                    className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
                      isLiked ? 'bg-[#E5484D] text-white' : 'bg-black/45 backdrop-blur-xs hover:bg-black/65'
                    }`}
                  >
                    <Heart className={`w-5 h-5 ${isLiked ? 'fill-current' : ''}`} />
                  </span>
                  <span className="text-[11px] font-mono-num font-semibold">
                    {formatCount(item.likesCount)}
                  </span>
                </button>

                <button
                  onClick={() => setCommentShort(item)}
                  aria-label={t('player.comments')}
                  className="flex flex-col items-center gap-1 min-w-[44px] cursor-pointer"
                >
                  <span className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-xs hover:bg-black/65 flex items-center justify-center">
                    <MessageCircle className="w-5 h-5" />
                  </span>
                  <span className="text-[11px] font-mono-num font-semibold">
                    {formatCount(item.commentsCount)}
                  </span>
                </button>

                <button
                  onClick={() => handleShare(item)}
                  aria-label={t('action.share')}
                  className="flex flex-col items-center gap-1 min-w-[44px] cursor-pointer"
                >
                  <span className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-xs hover:bg-black/65 flex items-center justify-center">
                    <Share2 className="w-5 h-5" />
                  </span>
                  <span className="text-[11px] font-mono-num font-semibold">
                    {formatCount(item.sharesCount)}
                  </span>
                </button>

                <button
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? t('player.unmute') : t('player.mute')}
                  className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-xs hover:bg-black/65 flex items-center justify-center cursor-pointer"
                >
                  {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                </button>

                {hasRealVideo && (
                  <button
                    onClick={() => setFitContain((v) => !v)}
                    aria-label={fitContain ? t('shorts.fillScreen') : t('shorts.fitScreen')}
                    className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-xs hover:bg-black/65 flex items-center justify-center cursor-pointer"
                  >
                    {fitContain ? <Maximize2 className="w-4 h-4" /> : <Minimize2 className="w-4 h-4" />}
                  </button>
                )}

                {isOwn && (
                  <button
                    onClick={() => handleDelete(item)}
                    aria-label={t('action.delete')}
                    className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-xs hover:bg-red-600 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Bottom caption & creator info */}
              <div className="absolute start-4 end-16 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-10 text-white space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenCreator?.(item.authorId)}
                    className="flex items-center gap-2 min-w-0 hover:opacity-85 cursor-pointer"
                  >
                    <Avatar src={item.authorAvatar} name={item.authorName} size="sm" />
                    <span className="font-display text-sm font-bold truncate">
                      @{item.authorHandle}
                    </span>
                  </button>
                  {!isOwn && (
                    <button
                      onClick={() => handleFollow(item)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isFollowing
                          ? 'bg-white/20 text-white backdrop-blur-xs'
                          : 'bg-[#E5484D] text-white hover:bg-[#D13A3F]'
                      }`}
                    >
                      {isFollowing ? t('action.following') : t('action.follow')}
                    </button>
                  )}
                </div>

                <p className="text-sm leading-snug text-white/95 line-clamp-3">{item.caption}</p>

                <div className="flex items-center gap-2 text-xs text-white/80">
                  <Music2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.soundTitle || t('shorts.originalAudio')}</span>
                  <span aria-hidden="true">·</span>
                  <button
                    onClick={() => setPaused((p) => !p)}
                    aria-label={paused ? t('player.play') : t('player.pause')}
                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer shrink-0"
                  >
                    {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {/* Desktop prev / next navigation arrows */}
      <div className="hidden lg:flex flex-col gap-3 ms-5">
        <button
          onClick={() => scrollToIndex(activeIndex - 1)}
          disabled={activeIndex === 0}
          aria-label={t('shorts.previous')}
          className="w-11 h-11 rounded-full bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 flex items-center justify-center text-[#111110] dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 cursor-pointer"
        >
          <ChevronUp className="w-5 h-5" />
        </button>
        <div className="text-center text-xs font-mono-num text-zinc-500">
          {activeIndex + 1}/{shorts.length}
        </div>
        <button
          onClick={() => scrollToIndex(activeIndex + 1)}
          disabled={activeIndex >= shorts.length - 1}
          aria-label={t('shorts.next')}
          className="w-11 h-11 rounded-full bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 flex items-center justify-center text-[#111110] dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 cursor-pointer"
        >
          <ChevronDown className="w-5 h-5" />
        </button>
      </div>

      {/* Comments slide-up sheet / side panel */}
      {commentShort && (
        <div className="fixed inset-0 z-50 flex items-end lg:items-center justify-center lg:justify-end bg-black/45">
          <div className="w-full lg:w-[380px] h-[65vh] lg:h-full rounded-t-3xl lg:rounded-none overflow-hidden shadow-2xl">
            <CommentsPanel
              collection="shorts"
              itemId={commentShort.id}
              ownerUid={commentShort.authorId}
              onClose={() => setCommentShort(null)}
              onCountChange={(delta) =>
                setShorts((prev) =>
                  prev.map((s) =>
                    s.id === commentShort.id
                      ? { ...s, commentsCount: Math.max(0, s.commentsCount + delta) }
                      : s,
                  ),
                )
              }
            />
          </div>
        </div>
      )}

      {createOpen && (
        <CreateShortModal
          onClose={() => setCreateOpen(false)}
          onCreated={(created) => {
            setShorts((prev) => [created, ...prev]);
            setActiveIndex(0);
            setCreateOpen(false);
          }}
        />
      )}
    </div>
  );
}

function CreateShortModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (short: ShortItem) => void;
}) {
  const { profile } = useAuth();
  const [caption, setCaption] = useState('');
  const [soundTitle, setSoundTitle] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [coverUrl, setCoverUrl] = useState<string>(STARTER_ASSETS.shortNightTokyo);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleUpload = async (file: File | null | undefined, isCover: boolean) => {
    if (!file || !profile) return;
    setError('');
    setUploadPct(0);
    try {
      const res = await uploadMediaFile(file, isCover ? 'thumbnails' : 'shorts', profile.uid, setUploadPct);
      if (isCover) setCoverUrl(res.url);
      else setVideoUrl(res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadPct(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!isSafeMediaUrl(videoUrl) || !isSafeMediaUrl(coverUrl)) {
      setError('Enter valid HTTPS URLs.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const created = await createShort(profile, {
        caption: caption.trim(),
        soundTitle: soundTitle.trim(),
        videoUrl: videoUrl.trim(),
        coverUrl: coverUrl.trim(),
      });
      onCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish short.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E6E1] dark:border-zinc-800">
          <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
            Post a Short
          </h2>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="w-9 h-9 rounded-full flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <textarea
            rows={3}
            required
            maxLength={LIMITS.shortCaption}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Write a caption for your vertical clip..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-transparent focus:border-[#E5484D] text-sm outline-none resize-none"
          />

          <input
            type="text"
            maxLength={LIMITS.soundTitle}
            value={soundTitle}
            onChange={(e) => setSoundTitle(e.target.value)}
            placeholder="Sound or track title (optional)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none"
          />

          <div className="flex gap-2">
            <input
              type="text"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="Vertical video URL (optional)"
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
            />
            <label className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold cursor-pointer shrink-0">
              <Upload className="w-3.5 h-3.5" />
              Video
              <input
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => void handleUpload(e.target.files?.[0], false)}
              />
            </label>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={coverUrl}
              onChange={(e) => setCoverUrl(e.target.value)}
              placeholder="Cover image URL"
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
            />
            <label className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold cursor-pointer shrink-0">
              <Upload className="w-3.5 h-3.5" />
              Cover
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleUpload(e.target.files?.[0], true)}
              />
            </label>
          </div>

          {uploadPct !== null && (
            <p className="text-xs text-zinc-500 font-mono-num">Uploading {uploadPct}%</p>
          )}
          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-zinc-600 dark:text-zinc-400 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploadPct !== null || !caption.trim()}
              className="px-5 py-2.5 rounded-xl bg-[#E5484D] text-white text-sm font-semibold hover:bg-[#D13A3F] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Posting...' : 'Post Short'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
