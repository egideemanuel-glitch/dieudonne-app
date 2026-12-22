import { useEffect, useState } from 'react';
import {
  Ban,
  Bell,
  BellRing,
  MapPin,
  MessageSquare,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  blockUserAccount,
  fetchBlockedUsers,
  unblockUserAccount,
} from '../../services/ecosystemService';
import {
  createConversation,
  getPublicProfile,
  listFriends,
  listPublicPosts,
  listPublicVideos,
  listUserFollowing,
  listUserSubscriptions,
  sendFriendRequest,
  toggleFollow,
  toggleSubscribe,
} from '../../services/socialService';
import {
  STARTER_ASSETS,
  type AppSection,
  type PostItem,
  type UserProfile,
  type VideoItem,
} from '../../types/models';
import { formatCount, formatRelativeTime } from '../../utils/format';
import { Avatar, MediaImage } from './MediaThumb';

interface CreatorProfileModalProps {
  creatorUid: string | null;
  onClose: () => void;
  onOpenSection: (section: AppSection, focusId?: string) => void;
  onOpenChat: (conversationId: string) => void;
}

export function CreatorProfileModal({
  creatorUid,
  onClose,
  onOpenSection,
  onOpenChat,
}: CreatorProfileModalProps) {
  const { user, profile, requireAuth } = useAuth();
  const [creator, setCreator] = useState<UserProfile | null>(null);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSub, setIsSub] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [isFriend, setIsFriend] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [requestSent, setRequestSent] = useState(false);
  const [tab, setTab] = useState<'videos' | 'posts'>('videos');

  useEffect(() => {
    if (!creatorUid) return;
    let active = true;
    setLoading(true);
    setRequestSent(false);
    Promise.all([
      getPublicProfile(creatorUid),
      listPublicVideos(40),
      listPublicPosts(40),
      user?.uid ? listUserSubscriptions(user.uid).catch(() => new Set<string>()) : Promise.resolve(new Set<string>()),
      user?.uid ? listUserFollowing(user.uid).catch(() => new Set<string>()) : Promise.resolve(new Set<string>()),
      user?.uid ? listFriends(user.uid).catch(() => []) : Promise.resolve([]),
      user?.uid ? fetchBlockedUsers(user.uid).catch(() => []) : Promise.resolve([]),
    ])
      .then(([prof, allVideos, allPosts, subs, following, friends, blocked]) => {
        if (!active) return;
        setCreator(prof);
        setVideos(allVideos.filter((v) => v.authorId === creatorUid));
        setPosts(allPosts.filter((p) => p.authorId === creatorUid));
        setIsSub(subs.has(creatorUid));
        setIsFollowing(following.has(creatorUid));
        setIsFriend(friends.some((f) => f.uid === creatorUid));
        setIsBlocked(blocked.some((b) => b.uid === creatorUid));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [creatorUid, user?.uid]);

  if (!creatorUid) return null;

  const isOwn = profile?.uid === creatorUid;

  const handleSubscribe = async () => {
    if (!requireAuth() || !profile || !creator) return;
    const next = await toggleSubscribe(creator, profile, isSub);
    setIsSub(next);
    setCreator((prev) =>
      prev ? { ...prev, subscribersCount: Math.max(0, prev.subscribersCount + (next ? 1 : -1)) } : prev,
    );
  };

  const handleFollow = async () => {
    if (!requireAuth() || !profile || !creator) return;
    const next = await toggleFollow(creator, profile, isFollowing);
    setIsFollowing(next);
    setCreator((prev) =>
      prev ? { ...prev, followersCount: Math.max(0, prev.followersCount + (next ? 1 : -1)) } : prev,
    );
  };

  const handleAddFriend = async () => {
    if (!requireAuth() || !profile || !creator) return;
    await sendFriendRequest(profile, creator);
    setRequestSent(true);
  };

  const handleMessage = async () => {
    if (!requireAuth() || !profile || !creator) return;
    const conv = await createConversation(profile, {
      type: 'direct',
      title: creator.displayName,
      members: [creator],
    });
    onClose();
    onOpenChat(conv.id);
  };

  const handleToggleBlock = async () => {
    if (!requireAuth() || !profile || !creator) return;
    if (isBlocked) {
      await unblockUserAccount(profile.uid, creator.uid);
      setIsBlocked(false);
    } else {
      await blockUserAccount(profile.uid, {
        uid: creator.uid,
        displayName: creator.displayName,
        handle: creator.handle,
        avatarUrl: creator.avatarUrl,
      });
      setIsBlocked(true);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-2xl max-h-[90vh] bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-t-3xl sm:rounded-2xl overflow-hidden flex flex-col shadow-2xl animate-fade-in">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 shrink-0">
          <h2 className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100">
            Creator Profile
          </h2>
          <button
            onClick={onClose}
            aria-label="Close creator profile"
            className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1">
          {loading || !creator ? (
            <div className="p-8 text-center text-sm text-zinc-500">
              {loading ? 'Loading profile...' : 'Creator profile unavailable.'}
            </div>
          ) : (
            <>
              <div className="h-32 sm:h-40 w-full relative bg-zinc-200 dark:bg-zinc-800">
                <MediaImage
                  src={creator.coverUrl || STARTER_ASSETS.socialArchitectureLoft}
                  alt={creator.displayName}
                  className="w-full h-full"
                />
              </div>

              <div className="px-5 sm:px-6 pb-6">
                <div className="flex flex-wrap items-end justify-between gap-3 -mt-10 relative z-10">
                  <Avatar
                    src={creator.avatarUrl}
                    name={creator.displayName}
                    size="xl"
                    className="ring-4 ring-white dark:ring-[#141417]"
                  />

                  {!isOwn && (
                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <button
                        onClick={handleSubscribe}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                          isSub
                            ? 'bg-zinc-200 dark:bg-zinc-800 text-[#111110] dark:text-zinc-100'
                            : 'bg-[#111110] dark:bg-white text-white dark:text-[#111110]'
                        }`}
                      >
                        {isSub ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                        {isSub ? 'Subscribed' : 'Subscribe'}
                      </button>
                      <button
                        onClick={handleFollow}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                          isFollowing
                            ? 'bg-zinc-200 dark:bg-zinc-800 text-[#111110] dark:text-zinc-100'
                            : 'bg-[#E5484D] text-white'
                        }`}
                      >
                        {isFollowing ? 'Following' : 'Follow'}
                      </button>
                      {isFriend ? (
                        <span className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
                          <UserCheck className="w-3.5 h-3.5" />
                          Friends
                        </span>
                      ) : (
                        <button
                          onClick={handleAddFriend}
                          disabled={requestSent}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold disabled:opacity-60 cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          {requestSent ? 'Sent' : 'Add Friend'}
                        </button>
                      )}
                      <button
                        onClick={handleMessage}
                        aria-label="Message creator"
                        className="w-9 h-9 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 flex items-center justify-center hover:text-[#E5484D] cursor-pointer"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </button>
                      <button
                        onClick={handleToggleBlock}
                        title={isBlocked ? 'Unblock user' : 'Block user'}
                        className={`inline-flex items-center gap-1 px-2.5 h-9 rounded-xl border text-xs font-semibold cursor-pointer ${
                          isBlocked
                            ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400'
                            : 'border-[#E6E6E1] dark:border-zinc-700 text-zinc-500 hover:text-red-600 hover:border-red-300'
                        }`}
                      >
                        <Ban className="w-3.5 h-3.5" />
                        {isBlocked ? 'Blocked' : 'Block'}
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-4 space-y-2">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h3 className="font-display text-xl font-bold text-[#111110] dark:text-zinc-100">
                      {creator.displayName}
                    </h3>
                    <span className="text-sm text-zinc-500">@{creator.handle}</span>
                    {creator.isOnline && (
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        · Online now
                      </span>
                    )}
                    {!creator.isOnline && creator.lastSeenAt && (
                      <span className="text-xs text-zinc-400">
                        · Active {formatRelativeTime(creator.lastSeenAt)}
                      </span>
                    )}
                  </div>

                  {creator.bio && (
                    <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                      {creator.bio}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 font-mono-num">
                    {creator.location && (
                      <span className="inline-flex items-center gap-1 font-sans">
                        <MapPin className="w-3.5 h-3.5" />
                        {creator.location}
                      </span>
                    )}
                    <span>
                      <strong className="text-[#111110] dark:text-zinc-100">
                        {formatCount(creator.subscribersCount)}
                      </strong>{' '}
                      subscribers
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      <strong className="text-[#111110] dark:text-zinc-100">
                        {formatCount(creator.followersCount)}
                      </strong>{' '}
                      followers
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      <strong className="text-[#111110] dark:text-zinc-100">
                        {formatCount(creator.friendsCount)}
                      </strong>{' '}
                      friends
                    </span>
                  </div>
                </div>

                <div className="flex gap-2 border-b border-[#E6E6E1] dark:border-zinc-800 mt-5">
                  <button
                    onClick={() => setTab('videos')}
                    className={`px-4 py-2.5 text-xs font-semibold border-b-2 cursor-pointer ${
                      tab === 'videos'
                        ? 'border-[#E5484D] text-[#111110] dark:text-white'
                        : 'border-transparent text-zinc-500'
                    }`}
                  >
                    Videos ({videos.length})
                  </button>
                  <button
                    onClick={() => setTab('posts')}
                    className={`px-4 py-2.5 text-xs font-semibold border-b-2 cursor-pointer ${
                      tab === 'posts'
                        ? 'border-[#E5484D] text-[#111110] dark:text-white'
                        : 'border-transparent text-zinc-500'
                    }`}
                  >
                    Posts ({posts.length})
                  </button>
                </div>

                <div className="pt-4">
                  {tab === 'videos' ? (
                    videos.length === 0 ? (
                      <p className="text-xs text-zinc-500 py-4">No videos uploaded yet.</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {videos.map((v) => (
                          <button
                            key={v.id}
                            onClick={() => {
                              onClose();
                              onOpenSection('video', v.id);
                            }}
                            className="text-left group space-y-1.5 cursor-pointer"
                          >
                            <div className="aspect-video rounded-xl overflow-hidden bg-zinc-200 dark:bg-zinc-800">
                              <MediaImage
                                src={v.thumbnailUrl}
                                alt={v.title}
                                className="w-full h-full group-hover:scale-[1.03] transition-transform"
                              />
                            </div>
                            <div className="text-xs font-semibold line-clamp-1 group-hover:text-[#E5484D]">
                              {v.title}
                            </div>
                          </button>
                        ))}
                      </div>
                    )
                  ) : posts.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-4">No posts yet.</p>
                  ) : (
                    <div className="space-y-3">
                      {posts.map((p) => (
                        <div
                          key={p.id}
                          className="p-3.5 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800"
                        >
                          <p className="text-sm text-zinc-800 dark:text-zinc-200 line-clamp-3">
                            {p.text}
                          </p>
                          <div className="text-[11px] text-zinc-500 mt-1.5 font-mono-num">
                            {formatCount(p.likesCount)} reactions · {formatRelativeTime(p.createdAt)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
