import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clapperboard,
  Download,
  Film,
  Loader2,
  Megaphone,
  Music,
  PlaySquare,
  Radio,
  Send,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { uploadMediaFile } from '../../services/mediaService';
import { createStory } from '../../services/platformService';
import { createPost, createShort, createVideo } from '../../services/socialService';
import {
  detectMediaCapabilities,
  estimateExportSizeBytes,
  exportVideoTimeline,
  getExportDimensions,
  getStudioMediaBlob,
  renderFrameToCanvas,
  renderMixedAudioWav,
  transcodeViaServerFFmpeg,
} from '../../services/studioMediaEngine';
import type {
  AppSection,
  StudioAspectRatio,
  StudioAudioFormat,
  StudioExportRecord,
  StudioProject,
  StudioResolution,
  StudioVideoFormat,
  VideoCategory,
} from '../../types/models';

interface ExportPublishModalProps {
  open: boolean;
  project: StudioProject;
  onClose: () => void;
  onExportComplete: (record: StudioExportRecord) => void;
  onOpenSection: (section: AppSection) => void;
}

type PublishDestination =
  | 'video'
  | 'shorts'
  | 'social'
  | 'story'
  | 'live_promo'
  | 'marketplace_ad'
  | 'business_page';

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ExportPublishModal({
  open,
  project,
  onClose,
  onExportComplete,
  onOpenSection,
}: ExportPublishModalProps) {
  const { user, profile, openAuthModal } = useAuth();
  const caps = useMemo(() => detectMediaCapabilities(), []);

  const [tab, setTab] = useState<'export' | 'publish'>('export');
  const [videoFormat, setVideoFormat] = useState<StudioVideoFormat>('mp4');
  const [audioFormat, setAudioFormat] = useState<StudioAudioFormat>('mp3');
  const [resolution, setResolution] = useState<StudioResolution>(project.resolution || '720p');
  const [aspectRatio, setAspectRatio] = useState<StudioAspectRatio>(project.aspectRatio || '16:9');
  const [audioBitrate, setAudioBitrate] = useState<'128k' | '192k' | '256k' | '320k'>('192k');

  const [exporting, setExporting] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressStage, setProgressStage] = useState('');
  const [exportError, setExportError] = useState('');
  const [exportedFile, setExportedFile] = useState<{
    blob: Blob;
    url: string;
    fileName: string;
    durationSec: number;
    mediaType: 'video' | 'audio';
    qualityLabel: string;
  } | null>(null);

  // Publish state
  const [publishTarget, setPublishTarget] = useState<PublishDestination>(
    project.aspectRatio === '9:16' && project.type === 'video' ? 'shorts' : 'video',
  );
  const [pubTitle, setPubTitle] = useState(project.title);
  const [pubDescription, setPubDescription] = useState('');
  const [pubCategory, setPubCategory] = useState<VideoCategory>('Tech');
  const [pubPrivacy, setPubPrivacy] = useState<'public' | 'friends'>('public');
  const [pubMediaUrl, setPubMediaUrl] = useState('');
  const [pubThumbUrl, setPubThumbUrl] = useState(project.thumbnailDataUrl || '');
  const [uploadPct, setUploadPct] = useState(0);
  const [publishing, setPublishing] = useState(false);
  const [publishStatus, setPublishStatus] = useState('');
  const [publishError, setPublishError] = useState('');

  const abortRef = useRef<AbortController | null>(null);
  const thumbFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (exportedFile?.url) URL.revokeObjectURL(exportedFile.url);
    };
  }, [exportedFile?.url]);

  if (!open) return null;

  const dims = getExportDimensions(aspectRatio, resolution, project.customWidth, project.customHeight);
  const estBytes = estimateExportSizeBytes(
    project.durationSec || 10,
    dims.width,
    dims.height,
    project.type,
    parseInt(audioBitrate, 10) || 192,
  );

  const handleRunExport = async () => {
    setExportError('');
    setExporting(true);
    setProgressPct(2);
    setProgressStage('Initializing encoder...');
    const ac = new AbortController();
    abortRef.current = ac;

    try {
      if (project.type === 'audio') {
        const { wavBlob, durationSec } = await renderMixedAudioWav(project, (pct) => {
          setProgressPct(audioFormat === 'wav' ? pct : Math.round(pct * 0.72));
          setProgressStage('Mixing multi-track DSP & mastering...');
        });
        if (ac.signal.aborted) throw new Error('Export cancelled.');
        let finalBlob = wavBlob;
        if (audioFormat !== 'wav') {
          setProgressStage(`Encoding ${audioFormat.toUpperCase()} (${audioBitrate}) via server FFmpeg...`);
          setProgressPct(80);
          finalBlob = await transcodeViaServerFFmpeg(
            wavBlob,
            {
              targetFormat: audioFormat,
              bitrate: audioBitrate,
              noiseReduce: project.masterAudio.noiseReduce,
            },
            ac.signal,
          );
        }
        const safeName = (project.title || 'dieudonne-audio').replace(/[^a-zA-Z0-9_-]/g, '_');
        const fileName = `${safeName}.${audioFormat}`;
        const url = URL.createObjectURL(finalBlob);
        if (exportedFile?.url) URL.revokeObjectURL(exportedFile.url);
        setExportedFile({
          blob: finalBlob,
          url,
          fileName,
          durationSec,
          mediaType: 'audio',
          qualityLabel: audioFormat === 'wav' ? '44.1kHz PCM Lossless' : `${audioFormat.toUpperCase()} ${audioBitrate}`,
        });
        onExportComplete({
          id: `exp_${Date.now()}`,
          fileName,
          mediaType: 'audio',
          format: audioFormat.toUpperCase(),
          qualityLabel: audioFormat === 'wav' ? 'Lossless WAV' : audioBitrate,
          sizeBytes: finalBlob.size,
          durationSec,
          createdAt: new Date().toISOString(),
        });
        setProgressPct(100);
        setProgressStage('Audio master exported cleanly!');
      } else {
        if (!caps.mediaRecorderSupported || !caps.webmSupported) {
          throw new Error('This browser does not support canvas video recording. Try Chrome, Edge, or Desktop Firefox.');
        }
        const res = await exportVideoTimeline(project, {
          format: videoFormat,
          resolution,
          aspectRatio,
          customWidth: project.customWidth,
          customHeight: project.customHeight,
          onProgress: (pct, stage) => {
            setProgressPct(pct);
            setProgressStage(stage);
          },
          signal: ac.signal,
        });
        const url = URL.createObjectURL(res.blob);
        if (exportedFile?.url) URL.revokeObjectURL(exportedFile.url);
        setExportedFile({
          blob: res.blob,
          url,
          fileName: res.fileName,
          durationSec: res.durationSec,
          mediaType: 'video',
          qualityLabel: `${resolution} (${res.width}x${res.height}) · ${aspectRatio}`,
        });
        onExportComplete({
          id: `exp_${Date.now()}`,
          fileName: res.fileName,
          mediaType: 'video',
          format: videoFormat.toUpperCase(),
          qualityLabel: `${resolution} ${aspectRatio}`,
          aspectRatio,
          sizeBytes: res.blob.size,
          durationSec: res.durationSec,
          createdAt: new Date().toISOString(),
        });
        setProgressPct(100);
        setProgressStage('Video exported cleanly!');
      }
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(false);
      abortRef.current = null;
    }
  };

  const handleCancelExport = () => {
    abortRef.current?.abort();
    setExporting(false);
    setProgressStage('Cancelled');
  };

  const handleDownload = () => {
    if (!exportedFile) return;
    const a = document.createElement('a');
    a.href = exportedFile.url;
    a.download = exportedFile.fileName;
    a.click();
  };

  const handleCaptureThumbnailFromProject = async () => {
    const tempUrls: string[] = [];
    try {
      const canvas = document.createElement('canvas');
      canvas.width = dims.width > 960 ? 960 : dims.width;
      canvas.height = Math.round((canvas.width * dims.height) / dims.width);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const cache = new Map<string, HTMLVideoElement | HTMLImageElement>();
      for (const clip of project.clips) {
        if (!clip.assetId || cache.has(clip.assetId) || (clip.kind !== 'video' && clip.kind !== 'overlay')) continue;
        const blob = await getStudioMediaBlob(clip.assetId);
        if (!blob) continue;
        const url = URL.createObjectURL(blob);
        tempUrls.push(url);
        if (blob.type.startsWith('image/')) {
          const img = await new Promise<HTMLImageElement>((resolve) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => resolve(el);
            el.src = url;
          });
          cache.set(clip.assetId, img);
        } else {
          const vid = await new Promise<HTMLVideoElement>((resolve) => {
            const el = document.createElement('video');
            el.muted = true;
            el.onloadeddata = () => resolve(el);
            el.onerror = () => resolve(el);
            el.src = url;
          });
          cache.set(clip.assetId, vid);
        }
      }
      renderFrameToCanvas(ctx, canvas.width, canvas.height, Math.min(1, project.durationSec * 0.25), project, cache);
      setPubThumbUrl(canvas.toDataURL('image/jpeg', 0.85));
    } catch {
      // ignore fallback
    } finally {
      for (const url of tempUrls) URL.revokeObjectURL(url);
    }
  };

  const handleUploadExportedToCloud = async (): Promise<string> => {
    if (!user?.uid) throw new Error('Sign in required to publish to DIEUDONNE.');
    if (pubMediaUrl.trim()) return pubMediaUrl.trim();
    if (!exportedFile) throw new Error('Export your media first or paste an HTTPS media URL.');
    const file = new File([exportedFile.blob], exportedFile.fileName, {
      type: exportedFile.blob.type || (exportedFile.mediaType === 'video' ? 'video/mp4' : 'audio/mpeg'),
    });
    const folder = publishTarget === 'shorts' ? 'shorts' : publishTarget === 'social' || publishTarget === 'story' ? 'posts' : 'videos';
    const res = await uploadMediaFile(file, folder, user.uid, (pct) => setUploadPct(pct));
    setPubMediaUrl(res.url);
    return res.url;
  };

  const handlePublish = async () => {
    setPublishError('');
    setPublishStatus('');
    if (!user || !profile) {
      openAuthModal();
      return;
    }
    if (!pubTitle.trim()) {
      setPublishError('Please enter a title or caption before publishing.');
      return;
    }

    setPublishing(true);
    try {
      let mediaUrl = pubMediaUrl.trim();
      if (!mediaUrl && exportedFile) {
        mediaUrl = await handleUploadExportedToCloud();
      }
      const safeThumb = pubThumbUrl.startsWith('http') ? pubThumbUrl : '';

      if (publishTarget === 'video') {
        if (!mediaUrl) throw new Error('Export your video and upload it (or provide a public media URL) first.');
        await createVideo(profile, {
          title: pubTitle.trim(),
          description: pubDescription.trim() || `Produced in DIEUDONNE Studio (${exportedFile?.qualityLabel || resolution})`,
          category: pubCategory,
          videoUrl: mediaUrl,
          thumbnailUrl: safeThumb,
          durationSec: Math.round(exportedFile?.durationSec || project.durationSec || 30),
        });
        setPublishStatus('Published to DIEUDONNE Video platform!');
      } else if (publishTarget === 'shorts') {
        if (!mediaUrl) throw new Error('Export your video first to publish to DIEUDONNE Shorts.');
        await createShort(profile, {
          caption: pubTitle.trim(),
          soundTitle: `DIEUDONNE Studio · ${profile.displayName}`,
          videoUrl: mediaUrl,
          coverUrl: safeThumb,
        });
        setPublishStatus('Published to DIEUDONNE Shorts feed!');
      } else if (publishTarget === 'social') {
        await createPost(profile, {
          text: `${pubTitle.trim()}\n${pubDescription.trim()}`.trim(),
          imageUrl: safeThumb,
          visibility: pubPrivacy,
        });
        setPublishStatus('Published to DIEUDONNE Social feed!');
      } else if (publishTarget === 'story') {
        await createStory(profile, {
          mediaType: mediaUrl ? 'video' : 'text',
          mediaUrl,
          caption: pubTitle.trim(),
          bgColor: '#E5484D',
        });
        setPublishStatus('Published 24-hour Story to DIEUDONNE Social!');
      } else if (publishTarget === 'live_promo') {
        await createPost(profile, {
          text: `[LIVE EVENT PROMO] ${pubTitle.trim()}\n${pubDescription.trim()}`.trim(),
          imageUrl: safeThumb,
          visibility: 'public',
        });
        setPublishStatus('Live Event Promo posted! Opening Live Broadcast hub...');
        setTimeout(() => {
          onClose();
          onOpenSection('live');
        }, 700);
      } else if (publishTarget === 'marketplace_ad') {
        onClose();
        onOpenSection('ads');
        return;
      } else if (publishTarget === 'business_page') {
        onClose();
        onOpenSection('business');
        return;
      }
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : 'Could not publish media.');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#141418] border border-zinc-800 text-zinc-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              {project.type === 'audio' ? (
                <Music className="w-4 h-4 text-[#E5484D]" />
              ) : (
                <Film className="w-4 h-4 text-[#E5484D]" />
              )}
              <span>Export & Publish · {project.title}</span>
            </h2>
            <p className="text-xs text-zinc-400">
              Aspect-ratio locked output · Real FFmpeg & WebAudio rendering
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-9 h-9 rounded-full bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-5 pt-3 flex items-center gap-2 border-b border-zinc-800">
          <button
            type="button"
            onClick={() => setTab('export')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 cursor-pointer ${
              tab === 'export' ? 'border-[#E5484D] text-white' : 'border-transparent text-zinc-400'
            }`}
          >
            1. Export File
          </button>
          <button
            type="button"
            onClick={() => setTab('publish')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 cursor-pointer ${
              tab === 'publish' ? 'border-[#E5484D] text-white' : 'border-transparent text-zinc-400'
            }`}
          >
            2. Publish to DIEUDONNE
          </button>
        </div>

        <div className="p-5 space-y-4">
          {tab === 'export' ? (
            <>
              {project.type === 'video' ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Format</label>
                    <select
                      value={videoFormat}
                      onChange={(e) => setVideoFormat(e.target.value as StudioVideoFormat)}
                      className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-semibold text-white outline-none"
                    >
                      <option value="mp4">MP4 (H.264 Universal)</option>
                      <option value="webm">WebM (VP9 Fast Local)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Resolution</label>
                    <select
                      value={resolution}
                      onChange={(e) => setResolution(e.target.value as StudioResolution)}
                      className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-semibold text-white outline-none"
                    >
                      <option value="360p">360p Data Saver</option>
                      <option value="480p">480p Standard</option>
                      <option value="720p">720p HD</option>
                      <option value="1080p">1080p Full HD</option>
                      <option value="4k" disabled={!caps.fourKSupported}>
                        4K Ultra HD {!caps.fourKSupported ? '(Device Gated)' : ''}
                      </option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Aspect Ratio</label>
                    <select
                      value={aspectRatio}
                      onChange={(e) => setAspectRatio(e.target.value as StudioAspectRatio)}
                      className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-semibold text-white outline-none"
                    >
                      <option value="16:9">16:9 Widescreen</option>
                      <option value="9:16">9:16 Vertical Shorts</option>
                      <option value="1:1">1:1 Square Feed</option>
                      <option value="4:5">4:5 Portrait Post</option>
                      <option value="custom">Custom ({project.customWidth}x{project.customHeight})</option>
                    </select>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Audio Format</label>
                    <select
                      value={audioFormat}
                      onChange={(e) => setAudioFormat(e.target.value as StudioAudioFormat)}
                      className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-semibold text-white outline-none"
                    >
                      <option value="mp3">MP3 (Compatible Everywhere)</option>
                      <option value="wav">WAV (Uncompressed 16-bit PCM)</option>
                      <option value="aac">AAC (Broadcast ADTS)</option>
                      <option value="m4a">M4A (Apple / Mobile AAC)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Audio Quality</label>
                    <select
                      value={audioBitrate}
                      onChange={(e) => setAudioBitrate(e.target.value as '128k' | '192k' | '256k' | '320k')}
                      disabled={audioFormat === 'wav'}
                      className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-semibold text-white outline-none disabled:opacity-50"
                    >
                      <option value="128k">128 kbps Standard</option>
                      <option value="192k">192 kbps Studio</option>
                      <option value="256k">256 kbps High</option>
                      <option value="320k">320 kbps Mastering</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Metrics Summary */}
              <div className="grid grid-cols-3 gap-2.5 p-3 rounded-xl bg-zinc-900/80 border border-zinc-800 text-xs">
                <div>
                  <div className="text-[10px] text-zinc-400">Output Dimensions</div>
                  <div className="font-mono-num font-bold text-white">
                    {project.type === 'video' ? `${dims.width}×${dims.height} · ${project.fps}fps` : '44.1 kHz Stereo'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-zinc-400">Timeline Length</div>
                  <div className="font-mono-num font-bold text-white">{project.durationSec.toFixed(1)}s</div>
                </div>
                <div>
                  <div className="text-[10px] text-zinc-400">Est. Export Size</div>
                  <div className="font-mono-num font-bold text-white">{formatBytes(estBytes)}</div>
                </div>
              </div>

              {/* Progress / Error / Result */}
              {exporting && (
                <div className="p-3.5 rounded-xl bg-zinc-900 border border-zinc-700 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#E5484D]" />
                      {progressStage}
                    </span>
                    <span className="font-mono-num font-bold text-[#E5484D]">{progressPct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                    <div className="h-full bg-[#E5484D] transition-all duration-200" style={{ width: `${progressPct}%` }} />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleCancelExport}
                      className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 cursor-pointer"
                    >
                      Cancel Export
                    </button>
                  </div>
                </div>
              )}

              {exportError && (
                <div className="p-3 rounded-xl bg-red-950/60 border border-red-900 text-xs text-red-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                  <span>{exportError}</span>
                </div>
              )}

              {exportedFile && !exporting && (
                <div className="p-4 rounded-xl bg-emerald-950/35 border border-emerald-800/60 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Ready: {exportedFile.fileName} ({formatBytes(exportedFile.blob.size)})</span>
                    </div>
                  </div>
                  {exportedFile.mediaType === 'video' ? (
                    <video src={exportedFile.url} controls className="w-full max-h-56 rounded-xl bg-black" />
                  ) : (
                    <audio src={exportedFile.url} controls className="w-full" />
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleDownload}
                      className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download {exportedFile.fileName}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('publish')}
                      className="min-h-[38px] px-4 rounded-xl bg-[#E5484D] hover:bg-[#d63e43] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      <span>Publish Directly to DIEUDONNE</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void handleRunExport()}
                  className="min-h-[40px] px-5 rounded-xl bg-[#E5484D] hover:bg-[#d63e43] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{exporting ? 'Exporting...' : `Start ${project.type === 'video' ? videoFormat.toUpperCase() : audioFormat.toUpperCase()} Export`}</span>
                </button>
              </div>
            </>
          ) : (
            /* Direct Publish to DIEUDONNE */
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-400 mb-2">Choose Destination</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'video', label: 'Video Platform', icon: PlaySquare },
                    { id: 'shorts', label: 'Shorts Feed', icon: Clapperboard },
                    { id: 'social', label: 'Social Post', icon: Send },
                    { id: 'story', label: '24h Story', icon: Sparkles },
                    { id: 'live_promo', label: 'Live Promo', icon: Radio },
                    { id: 'marketplace_ad', label: 'Marketplace Ad', icon: Megaphone },
                    { id: 'business_page', label: 'Business Page', icon: Building2 },
                  ].map((d) => {
                    const Icon = d.icon;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setPublishTarget(d.id as PublishDestination)}
                        className={`p-2.5 rounded-xl border text-start text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                          publishTarget === d.id
                            ? 'border-[#E5484D] bg-[#E5484D]/15 text-white'
                            : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 text-[#E5484D] shrink-0" />
                        <span className="truncate">{d.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Title / Caption</label>
                  <input
                    type="text"
                    value={pubTitle}
                    onChange={(e) => setPubTitle(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-white outline-none focus:border-[#E5484D]"
                    placeholder="Enter video or post title"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Category</label>
                    <select
                      value={pubCategory}
                      onChange={(e) => setPubCategory(e.target.value as VideoCategory)}
                      className="w-full h-10 px-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-white outline-none"
                    >
                      {['Documentary', 'Tech', 'Design', 'Culinary', 'Travel', 'Music', 'Lifestyle'].map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Privacy</label>
                    <select
                      value={pubPrivacy}
                      onChange={(e) => setPubPrivacy(e.target.value as 'public' | 'friends')}
                      className="w-full h-10 px-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-white outline-none"
                    >
                      <option value="public">Public</option>
                      <option value="friends">Friends Only</option>
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={pubDescription}
                  onChange={(e) => setPubDescription(e.target.value)}
                  placeholder="Describe your creation, credits, or call to action..."
                  className="w-full p-3 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-white outline-none focus:border-[#E5484D]"
                />
              </div>

              {/* Thumbnail Preview + Actions */}
              <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-zinc-900 border border-zinc-800">
                {pubThumbUrl ? (
                  <img src={pubThumbUrl} alt="Thumbnail preview" className="w-24 h-14 rounded-lg object-cover border border-zinc-700" />
                ) : (
                  <div className="w-24 h-14 rounded-lg bg-zinc-800 flex items-center justify-center text-[10px] text-zinc-500">
                    No Thumb
                  </div>
                )}
                <div className="flex-1 min-w-[180px] space-y-1.5">
                  <div className="text-xs font-semibold text-white">Cover Thumbnail</div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCaptureThumbnailFromProject()}
                      className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-semibold cursor-pointer"
                    >
                      Capture Frame
                    </button>
                    <button
                      type="button"
                      onClick={() => thumbFileInputRef.current?.click()}
                      className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-semibold cursor-pointer"
                    >
                      Upload Image
                    </button>
                    <input
                      ref={thumbFileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        if (user?.uid) {
                          try {
                            const up = await uploadMediaFile(f, 'thumbnails', user.uid);
                            setPubThumbUrl(up.url);
                            return;
                          } catch {
                            // fallback data URL preview
                          }
                        }
                        const r = new FileReader();
                        r.onload = () => setPubThumbUrl(String(r.result || ''));
                        r.readAsDataURL(f);
                      }}
                    />
                  </div>
                </div>
              </div>

              {(publishTarget === 'video' || publishTarget === 'shorts') && (
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                    Hosted Media URL {exportedFile ? '(or auto-upload exported file on Publish)' : '(export file first or paste HTTPS link)'}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={pubMediaUrl}
                      onChange={(e) => setPubMediaUrl(e.target.value)}
                      placeholder="https://... (leave blank to upload exported media)"
                      className="flex-1 h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-white outline-none"
                    />
                    {exportedFile && (
                      <button
                        type="button"
                        disabled={publishing}
                        onClick={() => {
                          setPublishing(true);
                          setPublishError('');
                          void handleUploadExportedToCloud()
                            .catch((err) => setPublishError(err instanceof Error ? err.message : 'Upload failed'))
                            .finally(() => setPublishing(false));
                        }}
                        className="px-3 h-9 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadPct > 0 && uploadPct < 100 ? `${uploadPct}%` : 'Upload'}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {publishError && (
                <div className="p-3 rounded-xl bg-red-950/60 border border-red-900 text-xs text-red-200">
                  {publishError}
                </div>
              )}
              {publishStatus && (
                <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-800 text-xs text-emerald-200 font-semibold">
                  {publishStatus}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTab('export')}
                  className="min-h-[40px] px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold cursor-pointer"
                >
                  Back to Export
                </button>
                <button
                  type="button"
                  disabled={publishing}
                  onClick={() => void handlePublish()}
                  className="min-h-[40px] px-5 rounded-xl bg-[#E5484D] hover:bg-[#d63e43] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>{publishing ? 'Publishing...' : 'Publish Now'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
