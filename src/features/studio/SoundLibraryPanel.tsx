import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FolderPlus,
  Heart,
  Info,
  Music,
  Pause,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  getFavoriteSoundIds,
  getRecentSoundIds,
  markRecentSoundId,
  STUDIO_SOUND_LIBRARY,
  toggleFavoriteSoundId,
} from '../../services/studioService';
import {
  extractAudioPeaks,
  getStudioMediaBlob,
  probeImportedMediaFile,
  saveStudioMediaBlob,
  synthesizeLicensedAudioBlob,
} from '../../services/studioMediaEngine';
import type { StudioMediaAsset, StudioSoundItem } from '../../types/models';

interface SoundLibraryPanelProps {
  userAssets: StudioMediaAsset[];
  onAssetsUpdated: () => void;
  onAddSoundToProject: (item: StudioSoundItem, asset: StudioMediaAsset) => void;
  compact?: boolean;
}

type LibraryFilter = 'All' | 'Music' | 'SFX' | 'Intro & Outro' | 'Creator Pack' | 'User Audio' | 'Favorites' | 'Recent';

export function SoundLibraryPanel({
  userAssets,
  onAssetsUpdated,
  onAddSoundToProject,
  compact = false,
}: SoundLibraryPanelProps) {
  const [filter, setFilter] = useState<LibraryFilter>('All');
  const [search, setSearch] = useState('');
  const [favorites, setFavorites] = useState<string[]>(() => getFavoriteSoundIds());
  const [recents, setRecents] = useState<string[]>(() => getRecentSoundIds());
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [licenseInfoItem, setLicenseInfoItem] = useState<StudioSoundItem | null>(null);
  const [error, setError] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const cacheRef = useRef<Map<string, Blob>>(new Map());
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  const userAudioItems: StudioSoundItem[] = useMemo(
    () =>
      userAssets
        .filter((a) => a.kind === 'audio')
        .map((a) => ({
          id: `usr_${a.id}`,
          title: a.name,
          category: 'User Audio',
          durationSec: a.durationSec || 5,
          licenseTitle: 'Personal / Creator Imported Audio',
          commercialAllowed: true,
          attributionRequired: false,
          usageNotice: 'Imported locally by you. Ensure you hold distribution rights before public publishing.',
          assetId: a.id,
        })),
    [userAssets],
  );

  const allItems = useMemo(() => [...STUDIO_SOUND_LIBRARY, ...userAudioItems], [userAudioItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems.filter((item) => {
      if (filter === 'Favorites' && !favorites.includes(item.id)) return false;
      if (filter === 'Recent' && !recents.includes(item.id)) return false;
      if (
        filter !== 'All' &&
        filter !== 'Favorites' &&
        filter !== 'Recent' &&
        item.category !== filter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.licenseTitle.toLowerCase().includes(q)
      );
    });
  }, [allItems, filter, favorites, recents, search]);

  const resolveSoundBlob = async (item: StudioSoundItem): Promise<Blob> => {
    if (item.assetId) {
      const existing = await getStudioMediaBlob(item.assetId);
      if (existing) return existing;
    }
    const cached = cacheRef.current.get(item.id);
    if (cached) return cached;
    if (!item.synthPreset) {
      throw new Error('Audio source file unavailable.');
    }
    const wavBlob = await synthesizeLicensedAudioBlob(item.synthPreset, item.durationSec);
    cacheRef.current.set(item.id, wavBlob);
    return wavBlob;
  };

  const handlePreviewToggle = async (item: StudioSoundItem) => {
    setError('');
    if (playingId === item.id) {
      audioRef.current?.pause();
      setPlayingId(null);
      return;
    }
    setBusyId(item.id);
    try {
      const blob = await resolveSoundBlob(item);
      if (audioRef.current) {
        audioRef.current.pause();
      }
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      const url = URL.createObjectURL(blob);
      objectUrlRef.current = url;
      const el = new Audio(url);
      el.onended = () => setPlayingId(null);
      el.onerror = () => {
        setPlayingId(null);
        setError('Preview playback failed for this audio file.');
      };
      audioRef.current = el;
      await el.play();
      setPlayingId(item.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to audition sound.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAdd = async (item: StudioSoundItem) => {
    setBusyId(item.id);
    setError('');
    try {
      let asset: StudioMediaAsset | undefined = item.assetId
        ? userAssets.find((a) => a.id === item.assetId)
        : undefined;

      if (!asset) {
        const blob = await resolveSoundBlob(item);
        const { peaks, durationSec } = await extractAudioPeaks(blob, 72);
        asset = {
          id: `lib_${item.id}`,
          name: `${item.title}.wav`,
          kind: 'audio',
          mimeType: 'audio/wav',
          sizeBytes: blob.size,
          durationSec,
          createdAt: new Date().toISOString(),
          folder: 'Sound Library',
          protectedOriginal: true,
          sourceOrigin: 'library',
          waveformPeaks: peaks,
        };
        await saveStudioMediaBlob(asset, blob);
        onAssetsUpdated();
      }

      setRecents(markRecentSoundId(item.id));
      onAddSoundToProject(item, asset);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add audio track.');
    } finally {
      setBusyId(null);
    }
  };

  const handleImportAudio = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError('');
    try {
      for (const f of Array.from(files)) {
        await probeImportedMediaFile(f, 'User Audio');
      }
      onAssetsUpdated();
      setFilter('User Audio');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import audio file.');
    }
  };

  const categories: LibraryFilter[] = [
    'All',
    'Music',
    'SFX',
    'Intro & Outro',
    'Creator Pack',
    'User Audio',
    'Favorites',
    'Recent',
  ];

  return (
    <div className="space-y-3 text-zinc-100">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[#E5484D]/15 text-[#E5484D] flex items-center justify-center">
            <Music className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">DIEUDONNE Sound & Music Library</h3>
            <p className="text-[11px] text-zinc-400">Royalty-free studio stems, SFX & creator audio</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="min-h-[34px] px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5 text-[#E5484D]" />
          <span>Import Audio</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          multiple
          className="hidden"
          onChange={(e) => {
            void handleImportAudio(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {/* Search + Category Filter */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-zinc-400 absolute start-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search music, SFX, stingers, BPM..."
          className="w-full h-9 ps-8 pe-3 rounded-xl bg-[#1C1C22] border border-zinc-800 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-[#E5484D]"
        />
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              filter === cat
                ? 'bg-[#E5484D] text-white'
                : 'bg-zinc-800/80 text-zinc-400 hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-2.5 rounded-xl bg-red-950/50 border border-red-900/60 text-[11px] text-red-200">
          {error}
        </div>
      )}

      {/* Sound List */}
      <div className={`space-y-2 ${compact ? 'max-h-72' : 'max-h-[420px]'} overflow-y-auto pe-1`}>
        {filteredItems.length === 0 ? (
          <div className="py-8 text-center rounded-xl border border-dashed border-zinc-800 text-xs text-zinc-500">
            No audio clips match this filter. Import MP3/WAV or switch tabs.
          </div>
        ) : (
          filteredItems.map((item) => {
            const isFav = favorites.includes(item.id);
            const isPlaying = playingId === item.id;
            const isBusy = busyId === item.id;
            return (
              <div
                key={item.id}
                className="p-2.5 rounded-xl bg-[#18181E] border border-zinc-800/90 hover:border-zinc-700 flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handlePreviewToggle(item)}
                    aria-label={isPlaying ? `Pause ${item.title}` : `Preview ${item.title}`}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer ${
                      isPlaying
                        ? 'bg-[#E5484D] text-white'
                        : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                    }`}
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ms-0.5" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white truncate">{item.title}</div>
                    <div className="flex items-center gap-2 text-[10px] text-zinc-400 font-mono-num mt-0.5">
                      <span>{item.category}</span>
                      <span>·</span>
                      <span>{item.durationSec.toFixed(1)}s</span>
                      {item.bpm && (
                        <>
                          <span>·</span>
                          <span>{item.bpm} BPM</span>
                        </>
                      )}
                      {item.commercialAllowed && (
                        <span className="inline-flex items-center gap-0.5 text-emerald-400">
                          <ShieldCheck className="w-3 h-3" /> Cleared
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setLicenseInfoItem(item)}
                    title="View audio license terms"
                    aria-label="License info"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setFavorites(toggleFavoriteSoundId(item.id))}
                    aria-label={isFav ? 'Remove from favorites' : 'Favorite sound'}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                      isFav ? 'text-[#E5484D]' : 'text-zinc-500 hover:text-white'
                    }`}
                  >
                    <Heart className="w-3.5 h-3.5" fill={isFav ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleAdd(item)}
                    className="h-7 px-2.5 rounded-lg bg-[#E5484D] hover:bg-[#d63e43] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* License Inspection Modal */}
      {licenseInfoItem && (
        <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-700 space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-white flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              {licenseInfoItem.licenseTitle}
            </span>
            <button
              type="button"
              onClick={() => setLicenseInfoItem(null)}
              className="text-zinc-400 hover:text-white text-[11px] font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
          <p className="text-[11px] text-zinc-300">{licenseInfoItem.usageNotice}</p>
          <div className="text-[10px] text-zinc-400">
            Commercial Monetization: {licenseInfoItem.commercialAllowed ? 'Permitted' : 'Personal Only'} ·
            Attribution: {licenseInfoItem.attributionRequired ? 'Required' : 'Not Required'}
          </div>
        </div>
      )}
    </div>
  );
}
