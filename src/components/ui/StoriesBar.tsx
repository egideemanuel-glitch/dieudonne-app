import { useEffect, useState, type FormEvent } from 'react';
import { Eye, Plus, Trash2, Upload, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { uploadMediaFile } from '../../services/mediaService';
import {
  createStory,
  deleteStory,
  incrementStoryView,
  listActiveStories,
} from '../../services/platformService';
import { LIMITS, type StoryItem } from '../../types/models';
import { formatRelativeTime, isSafeMediaUrl } from '../../utils/format';
import { Avatar } from './MediaThumb';
import { VerifiedBadge } from './VerifiedBadge';

const BG_COLORS = ['#E5484D', '#111110', '#0F766E', '#1D4ED8', '#7C2D12', '#4C1D95'];

export function StoriesBar() {
  const { profile, requireAuth } = useAuth();
  const { t } = useLanguage();
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [activeStory, setActiveStory] = useState<StoryItem | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);

  const [mediaType, setMediaType] = useState<'text' | 'image' | 'video'>('text');
  const [mediaUrl, setMediaUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [bgColor, setBgColor] = useState(BG_COLORS[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    listActiveStories(30)
      .then(setStories)
      .catch(() => {});
  }, []);

  const openStory = (story: StoryItem) => {
    setActiveStory(story);
    if (profile && profile.uid !== story.authorId) {
      void incrementStoryView(story.id);
    }
  };

  const handleUpload = async (file?: File | null) => {
    if (!file || !profile) return;
    try {
      const res = await uploadMediaFile(file, 'posts', profile.uid);
      setMediaUrl(res.url);
      setMediaType(file.type.startsWith('video/') ? 'video' : 'image');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    }
  };

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    if (!requireAuth() || !profile) return;
    if (!caption.trim() && !mediaUrl.trim()) {
      setError('Add a caption or media link.');
      return;
    }
    if (mediaUrl && !isSafeMediaUrl(mediaUrl)) {
      setError('Use a valid HTTPS media URL.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const created = await createStory(profile, {
        mediaType,
        mediaUrl: mediaUrl.trim(),
        caption: caption.trim(),
        bgColor,
      });
      setStories((prev) => [created, ...prev]);
      setCaption('');
      setMediaUrl('');
      setComposerOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post story.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    await deleteStory(id);
    setStories((prev) => prev.filter((s) => s.id !== id));
    setActiveStory(null);
  };

  return (
    <section className="space-y-2">
      <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
        <button
          onClick={() => {
            if (!requireAuth()) return;
            setComposerOpen(true);
          }}
          className="flex flex-col items-center gap-1.5 shrink-0 w-[68px] cursor-pointer"
        >
          <div className="w-14 h-14 rounded-2xl bg-[#F4F4F0] dark:bg-zinc-900 border border-dashed border-zinc-400 dark:border-zinc-600 flex items-center justify-center text-[#E5484D]">
            <Plus className="w-5 h-5" />
          </div>
          <span className="text-[11px] font-medium truncate w-full text-center">
            {t('stories.add')}
          </span>
        </button>

        {stories.map((story) => (
          <button
            key={story.id}
            onClick={() => openStory(story)}
            className="flex flex-col items-center gap-1.5 shrink-0 w-[68px] cursor-pointer group"
          >
            <div className="p-[2px] rounded-2xl bg-gradient-to-tr from-[#E5484D] to-amber-500">
              <div className="w-[52px] h-[52px] rounded-[14px] overflow-hidden bg-zinc-900 ring-2 ring-white dark:ring-[#0B0B0D] flex items-center justify-center">
                {story.mediaType === 'image' && story.mediaUrl ? (
                  <img src={story.mediaUrl} alt={story.caption} className="w-full h-full object-cover" />
                ) : (
                  <span
                    className="w-full h-full flex items-center justify-center text-white text-[10px] font-bold px-1 text-center leading-tight line-clamp-2"
                    style={{ backgroundColor: story.bgColor || '#E5484D' }}
                  >
                    {story.authorName.slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
            </div>
            <span className="text-[11px] font-medium truncate w-full text-center text-zinc-700 dark:text-zinc-300">
              {story.authorName.split(' ')[0]}
            </span>
          </button>
        ))}
      </div>

      {/* Create Story Modal */}
      {composerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4">
          <form
            onSubmit={handlePublish}
            className="w-full max-w-md bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-4 animate-fade-in"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold">{t('stories.add')} (24h)</h3>
              <button type="button" onClick={() => setComposerOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-zinc-500" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900">
              {(['text', 'image', 'video'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setMediaType(type)}
                  className={`py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                    mediaType === type ? 'bg-white dark:bg-zinc-800 shadow-xs' : 'text-zinc-500'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>

            {mediaType === 'text' ? (
              <div className="flex gap-2">
                {BG_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setBgColor(c)}
                    className={`w-7 h-7 rounded-full cursor-pointer ${
                      bgColor === c ? 'ring-2 ring-offset-2 ring-[#E5484D]' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={mediaUrl}
                  onChange={(e) => setMediaUrl(e.target.value)}
                  placeholder={`https://... (${mediaType})`}
                  className="flex-1 px-3 py-2 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
                />
                <label className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <input
                    type="file"
                    accept={mediaType === 'video' ? 'video/*' : 'image/*'}
                    className="hidden"
                    onChange={(e) => void handleUpload(e.target.files?.[0])}
                  />
                </label>
              </div>
            )}

            <textarea
              rows={3}
              maxLength={LIMITS.storyCaption}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write your 24-hour story..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none resize-none"
            />
            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-[#E5484D] text-white text-sm font-semibold hover:bg-[#D13A3F] disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Publishing...' : 'Share Story'}
            </button>
          </form>
        </div>
      )}

      {/* Fullscreen Story Viewer */}
      {activeStory && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
          <div
            className="relative w-full max-w-sm aspect-[9/16] max-h-[88vh] rounded-3xl overflow-hidden flex flex-col justify-between p-5 text-white"
            style={{ backgroundColor: activeStory.bgColor || '#111110' }}
          >
            {activeStory.mediaType === 'image' && activeStory.mediaUrl && (
              <img
                src={activeStory.mediaUrl}
                alt={activeStory.caption}
                className="absolute inset-0 w-full h-full object-cover"
              />
            )}
            {activeStory.mediaType === 'video' && activeStory.mediaUrl && (
              <video
                src={activeStory.mediaUrl}
                controls
                autoPlay
                playsInline
                className="absolute inset-0 w-full h-full object-cover bg-black"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/70 pointer-events-none" />

            <div className="relative z-10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Avatar src={activeStory.authorAvatar} name={activeStory.authorName} size="sm" />
                <div>
                  <div className="text-sm font-bold flex items-center gap-1">
                    {activeStory.authorName}
                    <VerifiedBadge verified={activeStory.authorVerified} size="xs" />
                  </div>
                  <div className="text-[11px] text-white/75">
                    {formatRelativeTime(activeStory.createdAt)}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {profile?.uid === activeStory.authorId && (
                  <button
                    onClick={() => void handleDelete(activeStory.id)}
                    aria-label="Delete story"
                    className="w-8 h-8 rounded-full bg-black/40 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  onClick={() => setActiveStory(null)}
                  aria-label="Close story"
                  className="w-8 h-8 rounded-full bg-black/40 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="relative z-10 space-y-2">
              {activeStory.caption && (
                <p
                  className={`${
                    activeStory.mediaType === 'text' ? 'text-xl font-display font-bold text-center mb-20' : 'text-sm'
                  } leading-relaxed`}
                >
                  {activeStory.caption}
                </p>
              )}
              <div className="flex items-center gap-1.5 text-xs text-white/80 font-mono-num">
                <Eye className="w-3.5 h-3.5" />
                {activeStory.viewsCount} views
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
