import { useEffect, useMemo, useState } from 'react';
import { Clapperboard, Compass, FileText, PlaySquare, Search, User, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import {
  listPublicPosts,
  listPublicProfiles,
  listPublicShorts,
  listPublicVideos,
} from '../../services/socialService';
import type { AppSection, PostItem, ShortItem, UserProfile, VideoItem } from '../../types/models';
import { formatCount } from '../../utils/format';
import { Avatar, MediaImage } from './MediaThumb';
import { VerifiedBadge } from './VerifiedBadge';

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
  onOpenSection: (section: AppSection, focusId?: string) => void;
  onOpenCreator: (uid: string) => void;
}

export function SearchModal({
  open,
  onClose,
  onOpenSection,
  onOpenCreator,
}: SearchModalProps) {
  const { t } = useLanguage();
  const [queryText, setQueryText] = useState('');
  const [loading, setLoading] = useState(false);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [shorts, setShorts] = useState<ShortItem[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [profiles, setProfiles] = useState<UserProfile[]>([]);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    Promise.all([
      listPublicVideos(40).catch(() => []),
      listPublicShorts(30).catch(() => []),
      listPublicPosts(40).catch(() => []),
      listPublicProfiles(40).catch(() => []),
    ])
      .then(([v, s, p, u]) => {
        setVideos(v);
        setShorts(s);
        setPosts(p);
        setProfiles(u);
      })
      .finally(() => setLoading(false));
  }, [open]);

  const q = queryText.trim().toLowerCase();

  const matchedVideos = useMemo(
    () =>
      q
        ? videos.filter(
            (v) =>
              v.title.toLowerCase().includes(q) ||
              v.authorName.toLowerCase().includes(q) ||
              v.category.toLowerCase().includes(q),
          )
        : videos.slice(0, 4),
    [q, videos],
  );

  const matchedShorts = useMemo(
    () =>
      q
        ? shorts.filter(
            (s) =>
              s.caption.toLowerCase().includes(q) || s.authorName.toLowerCase().includes(q),
          )
        : shorts.slice(0, 3),
    [q, shorts],
  );

  const matchedPosts = useMemo(
    () =>
      q
        ? posts.filter(
            (p) => p.text.toLowerCase().includes(q) || p.authorName.toLowerCase().includes(q),
          )
        : [],
    [q, posts],
  );

  const matchedProfiles = useMemo(
    () =>
      q
        ? profiles.filter(
            (u) =>
              u.displayName.toLowerCase().includes(q) ||
              u.handle.toLowerCase().includes(q) ||
              (u.bio || '').toLowerCase().includes(q),
          )
        : profiles.slice(0, 5),
    [q, profiles],
  );

  const appSections = useMemo(
    () => [
      { id: 'video' as AppSection, label: 'Home & Video Platform', desc: 'Browse 4K long-form videos, live sports strip & subscriptions' },
      { id: 'shorts' as AppSection, label: 'Shorts (Vertical Video)', desc: 'Vertical short-video feeds with auto-play' },
      { id: 'live_match' as AppSection, label: 'Live Match — Sports Hub', desc: 'Live scores, fixtures, statistics & authorized broadcasts' },
      { id: 'social' as AppSection, label: 'Social & Communities', desc: 'Posts, reactions, stories and group discussions' },
      { id: 'chat' as AppSection, label: 'Chat & Messaging', desc: 'Direct, group chats and media sharing' },
      { id: 'explore' as AppSection, label: 'Explore & Discover', desc: 'Trending videos, live events, creators and marketplace' },
      { id: 'marketplace' as AppSection, label: 'Marketplace', desc: 'Shop products, cart & order tracking' },
      { id: 'business' as AppSection, label: 'DIEUDONNE Business', desc: 'Corporate organization, tasks and finances' },
      { id: 'learning' as AppSection, label: 'Learning & Courses', desc: 'Skill certificates, quizzes, job board & services' },
      { id: 'live' as AppSection, label: 'Live Broadcasts', desc: 'Creator live streaming rooms & interactive chat' },
      { id: 'work' as AppSection, label: 'Employee Workspace', desc: 'Assigned tasks, shifts and leave requests' },
      { id: 'delivery' as AppSection, label: 'Delivery & Logistics', desc: 'Fleet dispatch and secure PIN delivery' },
      { id: 'roles' as AppSection, label: 'Role Dashboards (9 Roles)', desc: 'Owner, Boss, Manager, Employee, Courier & more' },
      { id: 'studio' as AppSection, label: 'DIEUDONNE Studio (Video & Audio Editor)', desc: 'Multi-track timeline, AI captions, audio DSP & MP4/MP3 export' },
      { id: 'settings' as AppSection, label: 'Settings Center (23 Categories)', desc: 'Account, security, sports, video, privacy, and support' },
    ],
    [],
  );

  const matchedSections = useMemo(
    () =>
      q
        ? appSections.filter(
            (s) =>
              s.label.toLowerCase().includes(q) ||
              s.desc.toLowerCase().includes(q) ||
              s.id.toLowerCase().includes(q),
          )
        : [],
    [q, appSections],
  );

  if (!open) return null;

  const noResults =
    q &&
    matchedSections.length === 0 &&
    matchedVideos.length === 0 &&
    matchedShorts.length === 0 &&
    matchedPosts.length === 0 &&
    matchedProfiles.length === 0;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 backdrop-blur-xs p-4 pt-14">
      <div className="w-full max-w-2xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl shadow-xl overflow-hidden animate-fade-in">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[#E6E6E1] dark:border-zinc-800">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            autoFocus
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder={`${t('action.search')} videos, shorts, live sports, settings...`}
            className="flex-1 bg-transparent text-sm outline-none text-[#111110] dark:text-zinc-100 placeholder:text-zinc-400"
          />
          <button
            onClick={onClose}
            aria-label="Close search"
            className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto p-4 space-y-5">
          {loading ? (
            <p className="text-xs text-zinc-500 py-8 text-center">Searching DIEUDONNE...</p>
          ) : noResults ? (
            <p className="text-sm text-zinc-500 py-10 text-center">No results found for "{queryText}".</p>
          ) : (
            <>
              {matchedSections.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#E5484D] flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5" /> Super App Portals
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {matchedSections.map((sec) => (
                      <button
                        key={sec.id}
                        onClick={() => {
                          onOpenSection(sec.id);
                          onClose();
                        }}
                        className="flex flex-col text-start p-2.5 rounded-xl border border-[#E6E6E1] dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 hover:border-[#E5484D]/40 transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-bold text-[#111110] dark:text-zinc-100">
                          {sec.label}
                        </span>
                        <span className="text-[11px] text-zinc-500 truncate">
                          {sec.desc}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {matchedProfiles.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5" /> Creators
                  </h3>
                  <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                    {matchedProfiles.map((u) => (
                      <button
                        key={u.uid}
                        onClick={() => {
                          onOpenCreator(u.uid);
                          onClose();
                        }}
                        className="w-full flex items-center gap-3 py-2.5 px-2 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-900 text-left cursor-pointer"
                      >
                        <Avatar src={u.avatarUrl} name={u.displayName} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold flex items-center gap-1 truncate">
                            {u.displayName}
                            <VerifiedBadge verified={u.isVerifiedCreator} size="xs" />
                          </div>
                          <div className="text-xs text-zinc-500 font-mono-num">
                            @{u.handle} · {formatCount(u.followersCount)} followers
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {matchedVideos.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                    <PlaySquare className="w-3.5 h-3.5" /> Videos
                  </h3>
                  <div className="space-y-2">
                    {matchedVideos.map((v) => (
                      <button
                        key={v.id}
                        onClick={() => {
                          onOpenSection('video', v.id);
                          onClose();
                        }}
                        className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-900 text-left cursor-pointer"
                      >
                        <div className="w-24 aspect-video rounded-lg overflow-hidden bg-zinc-200 dark:bg-zinc-800 shrink-0">
                          <MediaImage src={v.thumbnailUrl} alt={v.title} className="w-full h-full" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold line-clamp-1">{v.title}</div>
                          <div className="text-xs text-zinc-500 flex items-center gap-1">
                            {v.authorName}
                            <VerifiedBadge verified={v.authorVerified} size="xs" />·{' '}
                            <span className="font-mono-num">{formatCount(v.viewsCount)} views</span>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {matchedShorts.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                    <Clapperboard className="w-3.5 h-3.5" /> Shorts
                  </h3>
                  <div className="space-y-2">
                    {matchedShorts.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => {
                          onOpenSection('shorts', s.id);
                          onClose();
                        }}
                        className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-900 text-left cursor-pointer"
                      >
                        <div className="w-10 h-14 rounded-lg overflow-hidden bg-zinc-200 dark:bg-zinc-800 shrink-0">
                          <MediaImage src={s.coverUrl} alt={s.caption} className="w-full h-full" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold line-clamp-1">{s.caption}</div>
                          <div className="text-xs text-zinc-500">@{s.authorHandle}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {matchedPosts.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" /> Posts
                  </h3>
                  <div className="space-y-2">
                    {matchedPosts.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => {
                          onOpenSection('social');
                          onClose();
                        }}
                        className="w-full p-2.5 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-900 text-left cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-zinc-500">{p.authorName}</div>
                        <div className="text-sm line-clamp-2">{p.text}</div>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
