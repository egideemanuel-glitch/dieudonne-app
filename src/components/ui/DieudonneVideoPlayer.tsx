import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Captions,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  Settings2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { formatDuration, isPlayableVideoUrl } from '../../utils/format';
import { MediaImage } from './MediaThumb';

type QualityOption = 'auto' | '1080p' | '720p' | '480p' | '360p';

interface NetworkInfo {
  effectiveType?: string;
  downlink?: number;
  saveData?: boolean;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

function getNetworkInfo(): NetworkInfo | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { connection?: NetworkInfo };
  return nav.connection || null;
}

function recommendQuality(info: NetworkInfo | null): { tier: Exclude<QualityOption, 'auto'>; slow: boolean } {
  if (!info) return { tier: '720p', slow: false };
  if (info.saveData || info.effectiveType === 'slow-2g' || info.effectiveType === '2g') {
    return { tier: '360p', slow: true };
  }
  if (info.effectiveType === '3g' || (typeof info.downlink === 'number' && info.downlink < 2.2)) {
    return { tier: '480p', slow: true };
  }
  if (typeof info.downlink === 'number' && info.downlink >= 6) {
    return { tier: '1080p', slow: false };
  }
  return { tier: '720p', slow: false };
}

interface DieudonneVideoPlayerProps {
  src?: string;
  poster: string;
  title: string;
  description?: string;
  durationSec: number;
  captionsUrl?: string;
}

export function DieudonneVideoPlayer({
  src,
  poster,
  title,
  description,
  durationSec,
  captionsUrl,
}: DieudonneVideoPlayerProps) {
  const { t, isRtl } = useLanguage();
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hideTimerRef = useRef<number | null>(null);

  const hasRealVideo = isPlayableVideoUrl(src);
  const [playing, setPlaying] = useState(true);
  const [buffering, setBuffering] = useState(hasRealVideo);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(durationSec || 0);
  const [bufferedPct, setBufferedPct] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [quality, setQuality] = useState<QualityOption>('auto');
  const [qualityMenuOpen, setQualityMenuOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [activeCueText, setActiveCueText] = useState('');
  const [networkState, setNetworkState] = useState(() => recommendQuality(getNetworkInfo()));

  const effectiveQuality = quality === 'auto' ? networkState.tier : quality;
  const preloadMode: 'metadata' | 'auto' = networkState.slow || quality === '360p' ? 'metadata' : 'auto';

  // Watch network quality changes for adaptive recommendation
  useEffect(() => {
    const conn = getNetworkInfo();
    if (!conn?.addEventListener) return;
    const onChange = () => setNetworkState(recommendQuality(conn));
    conn.addEventListener('change', onChange);
    return () => conn.removeEventListener?.('change', onChange);
  }, []);

  // Reset state whenever media source changes
  useEffect(() => {
    setCurrentTime(0);
    setDuration(durationSec || 0);
    setBufferedPct(0);
    setPlaying(true);
    setBuffering(hasRealVideo);
    setActiveCueText('');
    setQualityMenuOpen(false);
  }, [src, poster, durationSec, hasRealVideo]);

  // Showcase clock when no direct video file URL is attached
  useEffect(() => {
    if (hasRealVideo || !playing) return;
    const target = durationSec > 0 ? durationSec : 60;
    const timer = window.setInterval(() => {
      setCurrentTime((prev) => (prev + 1 >= target ? 0 : prev + 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hasRealVideo, playing, durationSec]);

  // Track fullscreen changes
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Preview caption text fallback when CC is toggled on
  const previewCaption = useMemo(() => {
    if (activeCueText) return activeCueText;
    const text = (description || title || '').trim();
    if (!text) return title;
    const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
    if (sentences.length <= 1) return text.slice(0, 120);
    const total = duration > 0 ? duration : 60;
    const idx = Math.floor((currentTime / total) * sentences.length) % sentences.length;
    return sentences[idx].slice(0, 140);
  }, [activeCueText, description, title, duration, currentTime]);

  const scheduleHideControls = () => {
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    setControlsVisible(true);
    if (playing && !qualityMenuOpen) {
      hideTimerRef.current = window.setTimeout(() => setControlsVisible(false), 2600);
    }
  };

  useEffect(() => {
    if (!playing || qualityMenuOpen) {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      setControlsVisible(true);
    } else {
      scheduleHideControls();
    }
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, qualityMenuOpen]);

  const togglePlay = () => {
    if (hasRealVideo && videoRef.current) {
      if (videoRef.current.paused) {
        void videoRef.current.play().catch(() => {});
        setPlaying(true);
      } else {
        videoRef.current.pause();
        setPlaying(false);
      }
    } else {
      setPlaying((p) => !p);
    }
    scheduleHideControls();
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (videoRef.current) videoRef.current.muted = next;
  };

  const handleVolumeChange = (nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setVolume(clamped);
    const nextMuted = clamped === 0;
    setMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.volume = clamped;
      videoRef.current.muted = nextMuted;
    }
  };

  const handleSeek = (ratio: number) => {
    const clamped = Math.max(0, Math.min(1, ratio));
    const total = duration > 0 ? duration : 60;
    const nextTime = clamped * total;
    setCurrentTime(nextTime);
    if (hasRealVideo && videoRef.current) {
      videoRef.current.currentTime = nextTime;
    }
  };

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      const vid = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
      vid?.webkitEnterFullscreen?.();
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onMouseMove={scheduleHideControls}
      onTouchStart={scheduleHideControls}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key.toLowerCase() === 'k') {
          e.preventDefault();
          togglePlay();
        } else if (e.key.toLowerCase() === 'm') {
          toggleMute();
        } else if (e.key.toLowerCase() === 'f') {
          void toggleFullscreen();
        } else if (e.key.toLowerCase() === 'c') {
          setCaptionsOn((v) => !v);
        }
      }}
      className={`relative w-full bg-black overflow-hidden outline-none select-none group ${
        isFullscreen ? 'h-screen w-screen rounded-none' : 'aspect-video rounded-2xl'
      }`}
    >
      {hasRealVideo ? (
        <video
          ref={videoRef}
          src={src}
          poster={poster}
          playsInline
          autoPlay
          muted={muted}
          preload={preloadMode}
          onClick={togglePlay}
          onLoadStart={() => setBuffering(true)}
          onWaiting={() => setBuffering(true)}
          onCanPlay={() => setBuffering(false)}
          onPlaying={() => {
            setBuffering(false);
            setPlaying(true);
          }}
          onPause={() => setPlaying(false)}
          onLoadedMetadata={(e) => {
            const vid = e.currentTarget;
            if (Number.isFinite(vid.duration) && vid.duration > 0) setDuration(vid.duration);
            vid.volume = volume;
            const track = vid.textTracks?.[0];
            if (track) {
              track.mode = captionsOn ? 'showing' : 'hidden';
              track.oncuechange = () => {
                const active = track.activeCues?.[0] as (TextTrackCue & { text?: string }) | undefined;
                setActiveCueText(active?.text || '');
              };
            }
          }}
          onTimeUpdate={(e) => {
            const vid = e.currentTarget;
            setCurrentTime(vid.currentTime);
            if (vid.buffered.length > 0 && vid.duration > 0) {
              setBufferedPct(Math.min(100, (vid.buffered.end(vid.buffered.length - 1) / vid.duration) * 100));
            }
          }}
          className="w-full h-full object-contain bg-black cursor-pointer"
        >
          {captionsUrl && <track kind="captions" src={captionsUrl} label="Captions" default={captionsOn} />}
        </video>
      ) : (
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? t('player.pause') : t('player.play')}
          className="w-full h-full block cursor-pointer"
        >
          <MediaImage
            src={poster}
            alt={title}
            fallbackTitle={title}
            className={`w-full h-full object-cover ${playing ? 'animate-kenburns' : ''}`}
          />
        </button>
      )}

      {/* Subtle top scrim */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/60 to-transparent transition-opacity duration-200 ${
          controlsVisible ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Buffering indicator */}
      {buffering && (
        <div
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/35 text-white gap-2"
          role="status"
          aria-live="polite"
        >
          <Loader2 className="w-8 h-8 animate-spin text-[#E5484D]" />
          <span className="text-xs font-semibold">{t('player.buffering')}</span>
        </div>
      )}

      {/* Center play/pause indicator when paused */}
      {!playing && !buffering && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label={t('player.play')}
          className="absolute inset-0 flex items-center justify-center cursor-pointer"
        >
          <span className="w-16 h-16 rounded-full bg-black/65 backdrop-blur-xs text-white flex items-center justify-center transition-transform hover:scale-105">
            <Play className="w-7 h-7 ms-0.5" />
          </span>
        </button>
      )}

      {/* Captions overlay */}
      {captionsOn && previewCaption && (
        <div className="pointer-events-none absolute inset-x-4 bottom-20 flex justify-center z-10">
          <p className="max-w-[90%] sm:max-w-[72%] px-3.5 py-1.5 rounded-lg bg-black/78 text-white text-xs sm:text-sm leading-snug text-center shadow-md">
            {previewCaption}
          </p>
        </div>
      )}

      {/* Bottom adaptive control bar */}
      <div
        dir="ltr"
        className={`absolute inset-x-0 bottom-0 px-3 sm:px-4 pt-8 pb-3 bg-gradient-to-t from-black/90 via-black/55 to-transparent transition-opacity duration-200 z-20 ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Scrub bar with buffer layer */}
        <div
          role="slider"
          aria-label={title}
          aria-valuemin={0}
          aria-valuemax={Math.round(duration || 60)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            handleSeek((e.clientX - rect.left) / rect.width);
          }}
          className="relative h-5 flex items-center cursor-pointer group/bar"
        >
          <div className="h-1.5 w-full rounded-full bg-white/25 overflow-hidden group-hover/bar:h-2 transition-all">
            <div
              className="absolute left-0 top-1/2 -translate-y-1/2 h-1.5 rounded-full bg-white/40 transition-all"
              style={{ width: `${bufferedPct}%` }}
            />
            <div
              className="relative h-full bg-[#E5484D] rounded-full transition-all duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-white">
          <div className="flex items-center gap-1 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? t('player.pause') : t('player.play')}
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center hover:bg-white/15 transition-colors cursor-pointer"
            >
              {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
            </button>

            <div className="flex items-center gap-1 group/vol">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? t('player.unmute') : t('player.mute')}
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center hover:bg-white/15 transition-colors cursor-pointer"
              >
                {muted || volume === 0 ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                aria-label={t('player.volume')}
                className="hidden sm:block w-16 accent-[#E5484D] cursor-pointer"
              />
            </div>

            <span className="text-xs font-mono-num text-white/90 whitespace-nowrap ps-1">
              {formatDuration(Math.floor(currentTime))} / {formatDuration(Math.floor(duration || 60))}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0 relative">
            <button
              type="button"
              onClick={() => setCaptionsOn((v) => !v)}
              aria-label={captionsOn ? t('player.captionsOff') : t('player.captionsOn')}
              aria-pressed={captionsOn}
              className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                captionsOn ? 'bg-[#E5484D] text-white' : 'hover:bg-white/15 text-white/90'
              }`}
            >
              <Captions className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setQualityMenuOpen((v) => !v)}
              aria-label={t('player.quality')}
              className="min-h-[40px] px-2.5 rounded-xl flex items-center gap-1 hover:bg-white/15 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Settings2 className="w-4 h-4" />
              <span className="font-mono-num hidden sm:inline">{effectiveQuality}</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={isFullscreen ? t('player.exitFullscreen') : t('player.fullscreen')}
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center hover:bg-white/15 transition-colors cursor-pointer"
            >
              {isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
            </button>

            {qualityMenuOpen && (
              <div
                dir={isRtl ? 'rtl' : 'ltr'}
                className="absolute bottom-12 right-0 w-48 rounded-xl bg-[#18181D]/95 backdrop-blur-md border border-white/15 shadow-xl p-1.5 z-30"
              >
                <div className="px-2.5 py-1.5 text-[11px] font-semibold text-white/60 border-b border-white/10">
                  {t('player.quality')}
                </div>
                {(
                  [
                    { id: 'auto', label: `${t('player.autoQuality')} · ${networkState.tier}` },
                    { id: '1080p', label: '1080p HD' },
                    { id: '720p', label: '720p HD' },
                    { id: '480p', label: '480p' },
                    { id: '360p', label: t('player.dataSaver') },
                  ] as { id: QualityOption; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setQuality(opt.id);
                      setQualityMenuOpen(false);
                    }}
                    className={`w-full text-start px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      quality === opt.id
                        ? 'bg-[#E5484D] text-white'
                        : 'text-white/90 hover:bg-white/10'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Preview label when no uploaded MP4/WebM file is present */}
      {!hasRealVideo && controlsVisible && (
        <div className="pointer-events-none absolute top-3 start-3 px-2.5 py-1 rounded-lg bg-black/55 backdrop-blur-xs text-[11px] font-medium text-white/90">
          {t('player.preview')}
        </div>
      )}
    </div>
  );
}
