import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  MessageSquare,
  Share2,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { CommentsPanel } from '../../components/ui/CommentsPanel';
import { Avatar, MediaImage } from '../../components/ui/MediaThumb';
import { SponsoredAdCard } from '../../components/ui/SponsoredAdCard';
import { StoriesBar } from '../../components/ui/StoriesBar';
import { useAuth } from '../../context/AuthContext';
import { fetchActiveAds } from '../../services/ecosystemService';
import { uploadMediaFile } from '../../services/mediaService';
import {
  createConversation,
  createPost,
  deleteContentItem,
  getPostReaction,
  incrementShareCount,
  listFriendRequests,
  listFriends,
  listPublicPosts,
  listPublicProfiles,
  listUserFollowing,
  respondFriendRequest,
  seedStarterShowcase,
  sendFriendRequest,
  setPostReaction,
  toggleFollow,
} from '../../services/socialService';
import {
  LIMITS,
  REACTION_META,
  type AdCampaignItem,
  type AppSection,
  type FriendRecord,
  type FriendRequestItem,
  type PostItem,
  type ReactionType,
  type SharePayload,
  type UserProfile,
} from '../../types/models';
import { formatCount, formatRelativeTime, isSafeMediaUrl } from '../../utils/format';

interface SocialSectionProps {
  onShare: (payload: SharePayload) => void;
  onOpenSection: (section: AppSection, focusId?: string) => void;
  onOpenChat: (conversationId: string) => void;
  onOpenCreator?: (uid: string) => void;
  onBack?: () => void;
}

const REACTION_KEYS: ReactionType[] = ['like', 'love', 'celebrate', 'insightful', 'haha'];

export function SocialSection({
  onShare,
  onOpenSection,
  onOpenChat,
  onOpenCreator,
  onBack,
}: SocialSectionProps) {
  const { user, profile, requireAuth } = useAuth();
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'friends' | 'following'>('all');
  const [reactions, setReactions] = useState<Record<string, ReactionType>>({});
  const [pickerPostId, setPickerPostId] = useState<string | null>(null);
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [people, setPeople] = useState<UserProfile[]>([]);
  const [friends, setFriends] = useState<FriendRecord[]>([]);
  const [followingSet, setFollowingSet] = useState<Set<string>>(new Set());
  const [requests, setRequests] = useState<FriendRequestItem[]>([]);
  const [sponsoredAds, setSponsoredAds] = useState<AdCampaignItem[]>([]);
  const [error, setError] = useState('');
  const [seeding, setSeeding] = useState(false);

  // Composer state
  const [text, setText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [showImageInput, setShowImageInput] = useState(false);
  const [visibility, setVisibility] = useState<'public' | 'friends'>(
    profile?.defaultPostVisibility || 'public',
  );
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    if (profile?.defaultPostVisibility) {
      setVisibility(profile.defaultPostVisibility);
    }
  }, [profile?.defaultPostVisibility]);

  useEffect(() => {
    fetchActiveAds('social_post')
      .then(setSponsoredAds)
      .catch(() => setSponsoredAds([]));
  }, []);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await listPublicPosts(40);
      setPosts(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load feed.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadNetwork = useCallback(async () => {
    if (!user?.uid) {
      setPeople([]);
      setFriends([]);
      setFollowingSet(new Set());
      setRequests([]);
      return;
    }
    try {
      const [allUsers, myFriends, myRequests, myFollowing] = await Promise.all([
        listPublicProfiles(24),
        listFriends(user.uid),
        listFriendRequests(user.uid),
        listUserFollowing(user.uid),
      ]);
      setPeople(allUsers.filter((u) => u.uid !== user.uid));
      setFriends(myFriends);
      setRequests(myRequests);
      setFollowingSet(myFollowing);
    } catch {
      // non-fatal network load
    }
  }, [user?.uid]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  useEffect(() => {
    void loadNetwork();
  }, [loadNetwork]);

  useEffect(() => {
    if (!user?.uid || posts.length === 0) return;
    let active = true;
    Promise.all(
      posts.slice(0, 20).map(async (p) => {
        const rx = await getPostReaction(p.id, user.uid);
        return rx ? ([p.id, rx] as const) : null;
      }),
    ).then((pairs) => {
      if (!active) return;
      const map: Record<string, ReactionType> = {};
      for (const pair of pairs) {
        if (pair) map[pair[0]] = pair[1];
      }
      setReactions(map);
    });
    return () => {
      active = false;
    };
  }, [user?.uid, posts.length]);

  const friendIds = useMemo(() => new Set(friends.map((f) => f.uid)), [friends]);
  const incomingRequests = useMemo(
    () => requests.filter((r) => r.toUid === user?.uid && r.status === 'pending'),
    [requests, user?.uid],
  );
  const outgoingPendingIds = useMemo(
    () =>
      new Set(
        requests.filter((r) => r.fromUid === user?.uid && r.status === 'pending').map((r) => r.toUid),
      ),
    [requests, user?.uid],
  );

  const visiblePosts = useMemo(() => {
    if (filter === 'friends') {
      return posts.filter((p) => p.authorId === user?.uid || friendIds.has(p.authorId));
    }
    if (filter === 'following') {
      return posts.filter((p) => p.authorId === user?.uid || followingSet.has(p.authorId));
    }
    return posts;
  }, [posts, filter, user?.uid, friendIds, followingSet]);

  const handleImageFile = async (file?: File | null) => {
    if (!file || !profile) return;
    setError('');
    setUploadPct(0);
    try {
      const res = await uploadMediaFile(file, 'posts', profile.uid, setUploadPct);
      setImageUrl(res.url);
      setShowImageInput(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploadPct(null);
    }
  };

  const handleCreatePost = async (e: FormEvent) => {
    e.preventDefault();
    if (!requireAuth() || !profile) return;
    if (!text.trim() && !imageUrl.trim()) return;
    if (!isSafeMediaUrl(imageUrl)) {
      setError('Please enter a valid HTTPS image URL.');
      return;
    }
    setPosting(true);
    setError('');
    try {
      const created = await createPost(profile, {
        text: text.trim(),
        imageUrl: imageUrl.trim(),
        visibility,
      });
      if (created.visibility === 'public') {
        setPosts((prev) => [created, ...prev]);
      }
      setText('');
      setImageUrl('');
      setShowImageInput(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish post.');
    } finally {
      setPosting(false);
    }
  };

  const handleReact = async (post: PostItem, chosen: ReactionType) => {
    if (!requireAuth() || !profile) return;
    const prevRx = reactions[post.id] || null;
    const nextRx = prevRx === chosen ? null : chosen;
    setPickerPostId(null);

    setReactions((prev) => {
      const copy = { ...prev };
      if (nextRx) copy[post.id] = nextRx;
      else delete copy[post.id];
      return copy;
    });
    if (!prevRx && nextRx) {
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, likesCount: p.likesCount + 1 } : p)),
      );
    } else if (prevRx && !nextRx) {
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, likesCount: Math.max(0, p.likesCount - 1) } : p)),
      );
    }

    try {
      await setPostReaction(post.id, post.authorId, profile, nextRx, Boolean(prevRx));
    } catch {
      setReactions((prev) => {
        const copy = { ...prev };
        if (prevRx) copy[post.id] = prevRx;
        else delete copy[post.id];
        return copy;
      });
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, likesCount: post.likesCount } : p)),
      );
    }
  };

  const handleShare = (post: PostItem) => {
    onShare({
      section: 'social',
      id: post.id,
      title: post.text.slice(0, 100) || `Post by ${post.authorName}`,
      imageUrl: post.imageUrl,
    });
    if (user?.emailVerified) {
      void incrementShareCount('posts', post.id);
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, sharesCount: p.sharesCount + 1 } : p)),
      );
    }
  };

  const handleFollowToggle = async (target: UserProfile) => {
    if (!requireAuth() || !profile) return;
    const wasFollowing = followingSet.has(target.uid);
    setFollowingSet((prev) => {
      const next = new Set(prev);
      if (wasFollowing) next.delete(target.uid);
      else next.add(target.uid);
      return next;
    });
    try {
      await toggleFollow(target, profile, wasFollowing);
    } catch {
      await loadNetwork();
    }
  };

  const handleAddFriend = async (target: UserProfile) => {
    if (!requireAuth() || !profile) return;
    try {
      await sendFriendRequest(profile, target);
      await loadNetwork();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send request.');
    }
  };

  const handleRespondRequest = async (req: FriendRequestItem, accept: boolean) => {
    if (!requireAuth() || !profile) return;
    try {
      await respondFriendRequest(req, accept, profile);
      await loadNetwork();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update request.');
    }
  };

  const handleMessageUser = async (target: UserProfile) => {
    if (!requireAuth() || !profile) return;
    try {
      const conv = await createConversation(profile, {
        type: 'direct',
        title: target.displayName,
        members: [target],
      });
      onOpenChat(conv.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start chat.');
    }
  };

  const handleDelete = async (post: PostItem) => {
    if (!profile || profile.uid !== post.authorId) return;
    try {
      await deleteContentItem('posts', post.id);
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
    } catch {
      setError('Could not delete post.');
    }
  };

  const handleSeed = async () => {
    if (!requireAuth() || !profile) return;
    setSeeding(true);
    try {
      await seedStarterShowcase(profile);
      await loadFeed();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load starter posts.');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-[#111110] dark:hover:text-white mb-2 cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back
                </button>
              )}
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111110] dark:text-zinc-100 tracking-tight">
                Social
              </h1>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
                News feed, reactions, friends, and shared stories on DIEUDONNE.
              </p>
            </div>
            <div className="flex p-1 rounded-xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800">
              {(
                [
                  { id: 'all', label: 'For You' },
                  { id: 'following', label: 'Following' },
                  { id: 'friends', label: 'Friends' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    filter === tab.id
                      ? 'bg-[#111110] dark:bg-white text-white dark:text-[#111110]'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <StoriesBar />

          <form
            onSubmit={handleCreatePost}
            className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-3"
          >
            <div className="flex gap-3">
              <Avatar src={profile?.avatarUrl} name={profile?.displayName || 'Guest'} size="md" />
              <textarea
                rows={2}
                maxLength={LIMITS.postText}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={
                  user ? "What's happening today?" : 'Sign in to share an update or photo'
                }
                className="flex-1 min-w-0 bg-transparent text-sm sm:text-[15px] text-[#111110] dark:text-zinc-100 placeholder:text-zinc-400 outline-none resize-none pt-1.5"
              />
            </div>

            {showImageInput && (
              <div className="flex items-center gap-2 pl-0 sm:pl-13">
                <input
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="Paste image HTTPS URL or upload a file"
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl('');
                    setShowImageInput(false);
                  }}
                  aria-label="Remove image"
                  className="p-2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {uploadPct !== null && (
              <p className="text-xs text-zinc-500 font-mono-num">Uploading photo {uploadPct}%</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E6E6E1] dark:border-zinc-800">
              <div className="flex items-center gap-1">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer">
                  <ImageIcon className="w-4 h-4 text-[#E5484D]" />
                  Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleImageFile(e.target.files?.[0])}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setShowImageInput((s) => !s)}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Image URL
                </button>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as 'public' | 'friends')}
                  aria-label="Post audience"
                  className="px-2.5 py-2 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-400 bg-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800 outline-none cursor-pointer"
                >
                  <option value="public">Public</option>
                  <option value="friends">Friends</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={posting || uploadPct !== null || (!text.trim() && !imageUrl.trim())}
                className="px-5 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] disabled:opacity-45 transition-colors cursor-pointer"
              >
                {posting ? 'Posting...' : 'Post'}
              </button>
            </div>
          </form>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900">
              {error}
            </div>
          )}

          {loading ? (
            <div className="space-y-4">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="h-48 rounded-2xl bg-zinc-200 dark:bg-zinc-800 animate-pulse"
                />
              ))}
            </div>
          ) : visiblePosts.length === 0 ? (
            <div className="py-12 px-6 text-center bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-3">
              <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
                {filter === 'friends'
                  ? 'No friend posts yet'
                  : filter === 'following'
                    ? 'No posts from people you follow yet'
                    : 'Your feed is quiet'}
              </h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                {filter === 'all'
                  ? 'Publish your first post above or load the starter showcase.'
                  : 'Connect with people on the right to fill this feed.'}
              </p>
              {filter === 'all' && (
                <button
                  onClick={handleSeed}
                  disabled={seeding}
                  className="px-4 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  {seeding ? 'Loading...' : 'Load Starter Showcase'}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {sponsoredAds[0] && (
                <SponsoredAdCard ad={sponsoredAds[0]} variant="post" />
              )}
              {visiblePosts.map((post) => {
                const activeRx = reactions[post.id];
                const isOwn = profile?.uid === post.authorId;
                const commentsOpen = openCommentsId === post.id;
                const pickerOpen = pickerPostId === post.id;

                return (
                  <article
                    key={post.id}
                    className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden animate-fade-in"
                  >
                    <div className="p-4 sm:p-5 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => onOpenCreator?.(post.authorId)}
                          className="flex items-center gap-3 min-w-0 text-left hover:opacity-85 transition-opacity cursor-pointer"
                        >
                          <Avatar src={post.authorAvatar} name={post.authorName} size="md" />
                          <div className="min-w-0">
                            <div className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100 truncate">
                              {post.authorName}
                            </div>
                            <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                              <span className="truncate">@{post.authorHandle}</span>
                              <span aria-hidden="true">·</span>
                              <span className="shrink-0">{formatRelativeTime(post.createdAt)}</span>
                              <span aria-hidden="true">·</span>
                              <span className="capitalize shrink-0">{post.visibility}</span>
                            </div>
                          </div>
                        </button>

                        {isOwn && (
                          <button
                            onClick={() => handleDelete(post)}
                            aria-label="Delete post"
                            className="p-2 rounded-lg text-zinc-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {post.text && (
                        <p className="text-[15px] text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-wrap break-words max-w-[68ch]">
                          {post.text}
                        </p>
                      )}

                      {post.sharedSection && post.sharedTitle && (
                        <button
                          onClick={() =>
                            onOpenSection(
                              post.sharedSection as AppSection,
                              post.sharedRefId || undefined,
                            )
                          }
                          className="w-full text-left p-3 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 hover:border-[#E5484D] transition-colors cursor-pointer"
                        >
                          <div className="text-xs text-zinc-500 capitalize">
                            Shared from {post.sharedSection}
                          </div>
                          <div className="font-display text-sm font-semibold text-[#111110] dark:text-zinc-100 mt-0.5 line-clamp-1">
                            {post.sharedTitle}
                          </div>
                        </button>
                      )}
                    </div>

                    {post.imageUrl && (
                      <MediaImage
                        src={post.imageUrl}
                        alt={post.text || `Photo by ${post.authorName}`}
                        fallbackTitle={post.authorName}
                        className="w-full max-h-[520px]"
                      />
                    )}

                    <div className="relative px-4 sm:px-5 py-2.5 flex items-center gap-1 border-t border-[#E6E6E1] dark:border-zinc-800">
                      {pickerOpen && (
                        <div className="absolute left-4 bottom-14 z-20 flex items-center gap-1 px-2 py-1.5 rounded-2xl bg-white dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-700 shadow-lg animate-fade-in">
                          {REACTION_KEYS.map((key) => (
                            <button
                              key={key}
                              type="button"
                              title={REACTION_META[key].label}
                              onClick={() => handleReact(post, key)}
                              className={`w-9 h-9 rounded-xl text-lg flex items-center justify-center hover:scale-125 transition-transform cursor-pointer ${
                                activeRx === key ? 'bg-[#E5484D]/15' : ''
                              }`}
                            >
                              {REACTION_META[key].emoji}
                            </button>
                          ))}
                        </div>
                      )}

                      <button
                        onClick={() => handleReact(post, activeRx || 'like')}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setPickerPostId(pickerOpen ? null : post.id);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                          activeRx
                            ? 'text-[#E5484D]'
                            : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {activeRx ? (
                          <span className="text-sm leading-none">{REACTION_META[activeRx].emoji}</span>
                        ) : (
                          <Heart className="w-4 h-4" />
                        )}
                        <span className="font-mono-num">{formatCount(post.likesCount)}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPickerPostId(pickerOpen ? null : post.id)}
                        className="px-2 py-2 rounded-xl text-[11px] font-semibold text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        React
                      </button>

                      <button
                        onClick={() => setOpenCommentsId(commentsOpen ? null : post.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span className="font-mono-num">{formatCount(post.commentsCount)}</span>
                      </button>

                      <button
                        onClick={() => handleShare(post)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        <Share2 className="w-4 h-4" />
                        <span className="font-mono-num">{formatCount(post.sharesCount)}</span>
                      </button>
                    </div>

                    {commentsOpen && (
                      <div className="px-4 sm:px-5 pb-4 pt-2 border-t border-[#E6E6E1] dark:border-zinc-800">
                        <CommentsPanel
                          collection="posts"
                          itemId={post.id}
                          ownerUid={post.authorId}
                          inline
                          onCountChange={(delta) =>
                            setPosts((prev) =>
                              prev.map((p) =>
                                p.id === post.id
                                  ? { ...p, commentsCount: Math.max(0, p.commentsCount + delta) }
                                  : p,
                              ),
                            )
                          }
                        />
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <aside className="lg:col-span-4 space-y-5">
          {incomingRequests.length > 0 && (
            <section className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-3">
              <h2 className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100">
                Friend Requests{' '}
                <span className="font-mono-num text-[#E5484D] ml-1">
                  {incomingRequests.length}
                </span>
              </h2>
              <div className="space-y-3">
                {incomingRequests.map((req) => (
                  <div key={req.id} className="flex items-center gap-3">
                    <Avatar src={req.fromAvatar} name={req.fromName} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold truncate">{req.fromName}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => handleRespondRequest(req, true)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#E5484D] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleRespondRequest(req, false)}
                        className="px-2.5 py-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-semibold cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100">
                People on DIEUDONNE
              </h2>
              <span className="text-xs text-zinc-500 font-mono-num">{friends.length} friends</span>
            </div>

            {!user ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Sign in to discover members, follow creators, add friends, and start direct messages.
              </p>
            ) : people.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Invite another user to sign in and they will appear here automatically.
              </p>
            ) : (
              <div className="space-y-3">
                {people.slice(0, 10).map((person) => {
                  const isFriend = friendIds.has(person.uid);
                  const isFollowing = followingSet.has(person.uid);
                  const isPending = outgoingPendingIds.has(person.uid);

                  return (
                    <div key={person.uid} className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenCreator?.(person.uid)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left hover:opacity-85 cursor-pointer"
                      >
                        <div className="relative shrink-0">
                          <Avatar src={person.avatarUrl} name={person.displayName} size="sm" />
                          {person.isOnline && (
                            <span
                              title="Online"
                              className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#141417]"
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-[#111110] dark:text-zinc-100 truncate">
                            {person.displayName}
                          </div>
                          <div className="text-xs text-zinc-500 truncate">@{person.handle}</div>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => handleFollowToggle(person)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                            isFollowing
                              ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                              : 'text-[#E5484D] hover:bg-[#E5484D]/10'
                          }`}
                        >
                          {isFollowing ? 'Following' : 'Follow'}
                        </button>
                        <button
                          onClick={() => handleMessageUser(person)}
                          aria-label={`Message ${person.displayName}`}
                          className="w-8 h-8 rounded-lg bg-[#F4F4F0] dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-[#E5484D] flex items-center justify-center cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                        </button>
                        {isFriend ? (
                          <span
                            title="Friends"
                            className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                          </span>
                        ) : isPending ? (
                          <span className="text-[11px] font-semibold text-zinc-400 px-1">Sent</span>
                        ) : (
                          <button
                            onClick={() => handleAddFriend(person)}
                            aria-label={`Add ${person.displayName}`}
                            className="w-8 h-8 rounded-lg bg-[#111110] dark:bg-white text-white dark:text-[#111110] flex items-center justify-center hover:opacity-90 cursor-pointer"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
