import { useCallback, useEffect, useRef, useState } from 'react';
import type Hls from 'hls.js';
import {
  Activity,
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Globe,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  ServerCrash,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trophy,
  Volume2,
  VolumeX,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import {
  diagnoseMatchStream,
  STREAM_ERROR_LABELS,
} from '../../services/sportsService';
import type {
  LiveMatchItem,
  StreamDiagnosticsReport,
  StreamErrorCode,
  StreamQualityOption,
} from '../../types/models';

interface LiveStreamModalProps {
  match: LiveMatchItem;
  spoilerProtection?: boolean;
  onClose: () => void;
}

interface StreamFailureState {
  code: StreamErrorCode;
  title: string;
  message: string;
}

function getErrorIcon(code: StreamErrorCode) {
  switch (code) {
    case 'regional_restriction':
      return Globe;
    case 'broadcast_not_started':
      return CalendarClock;
    case 'network_error':
      return WifiOff;
    case 'provider_unavailable':
      return ServerCrash;
    case 'invalid_stream':
      return ShieldAlert;
    default:
      return AlertCircle;
  }
}

export function LiveStreamModal({ match, spoilerProtection = false, onClose }: LiveStreamModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const playerContainerRef = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [checking, setChecking] = useState(true);
  const [buffering, setBuffering] = useState(false);
  const [diagnostics, setDiagnostics] = useState<StreamDiagnosticsReport | null>(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [failure, setFailure] = useState<StreamFailureState | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [autoplayMutedNotice, setAutoplayMutedNotice] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [qualities, setQualities] = useState<StreamQualityOption[]>([]);
  const [selectedQualityId, setSelectedQualityId] = useState<string>('-1');
  const [activeAbrLabel, setActiveAbrLabel] = useState<string>('Auto');
  const [showMatchBackupWhilePlaying, setShowMatchBackupWhilePlaying] = useState(false);

  const destroyHls = useCallback(() => {
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
  }, []);

  const runDiagnosticsAndConnect = useCallback(async () => {
    destroyHls();
    setChecking(true);
    setBuffering(false);
    setFailure(null);
    setIsPlaying(false);
    setAutoplayMutedNotice(false);
    setQualities([]);
    setSelectedQualityId('-1');
    setActiveAbrLabel('Auto');

    const report = await diagnoseMatchStream(match);
    setDiagnostics(report);
    setChecking(false);

    if (!report.playable || !report.resolvedStreamUrl) {
      const code = report.errorCode || 'temporarily_unavailable';
      const fallback = STREAM_ERROR_LABELS[code];
      setFailure({
        code,
        title: report.errorTitle || fallback.title,
        message: report.errorMessage || fallback.fallbackMessage,
      });
    }
  }, [destroyHls, match]);

  useEffect(() => {
    void runDiagnosticsAndConnect();
    return () => {
      destroyHls();
    };
  }, [runDiagnosticsAndConnect, retryNonce]);

  // Attach HLS or native HTML5 media source once diagnostics verify stream URL
  useEffect(() => {
    const video = videoRef.current;
    const streamUrl = diagnostics?.playable ? diagnostics.resolvedStreamUrl : undefined;
    if (!video || !streamUrl || failure) {
      return;
    }

    let cancelled = false;
    let recoveredMediaOnce = false;
    let recoveredNetworkOnce = false;

    const attemptPlay = async () => {
      if (cancelled || !video) return;
      video.volume = volume;
      try {
        await video.play();
        if (!cancelled) {
          setIsPlaying(true);
          setBuffering(false);
        }
      } catch (err) {
        if (cancelled) return;
        const domErr = err as { name?: string };
        if (domErr?.name === 'NotAllowedError') {
          // Browser blocked unmuted autoplay: fall back cleanly to muted playback rather than failing!
          video.muted = true;
          setIsMuted(true);
          setAutoplayMutedNotice(true);
          try {
            await video.play();
            if (!cancelled) {
              setIsPlaying(true);
              setBuffering(false);
            }
          } catch {
            if (!cancelled) {
              setIsPlaying(false);
              setBuffering(false);
            }
          }
        } else if (domErr?.name !== 'AbortError') {
          setIsPlaying(false);
          setBuffering(false);
        }
      }
    };

    const isHlsStream =
      diagnostics?.streamFormat === 'hls' || /\.m3u8(\?|$)/i.test(streamUrl);

    setBuffering(true);

    const setupMedia = async () => {
      if (isHlsStream) {
        const hlsModule = await import('hls.js');
        if (cancelled) return;
        const HlsCtor = hlsModule.default;
        if (HlsCtor.isSupported()) {
          const hls = new HlsCtor({
            enableWorker: true,
            lowLatencyMode: true,
            backBufferLength: 30,
            maxBufferLength: 30,
          });
          hlsRef.current = hls;

          hls.on(HlsCtor.Events.MANIFEST_PARSED, (_event, data) => {
            if (cancelled) return;
            const levelOptions: StreamQualityOption[] = [
              { id: '-1', label: 'Auto (Adaptive)' },
              ...data.levels
                .map((lvl, idx) => ({
                  id: String(idx),
                  label: lvl.height ? `${lvl.height}p` : `${Math.round((lvl.bitrate || 0) / 1000)} kbps`,
                  bitrate: lvl.bitrate,
                  width: lvl.width,
                  height: lvl.height,
                }))
                .sort((a, b) => (b.height || 0) - (a.height || 0)),
            ];
            setQualities(levelOptions);
            setSelectedQualityId('-1');
            void attemptPlay();
          });

          hls.on(HlsCtor.Events.LEVEL_SWITCHED, (_event, data) => {
            if (cancelled) return;
            const lvl = hls.levels[data.level];
            if (lvl?.height) {
              setActiveAbrLabel(`${lvl.height}p`);
            }
          });

          hls.on(HlsCtor.Events.ERROR, (_event, data) => {
            if (cancelled || !data.fatal) return;

            if (data.type === HlsCtor.ErrorTypes.NETWORK_ERROR && !recoveredNetworkOnce) {
              recoveredNetworkOnce = true;
              hls.startLoad();
              return;
            }
            if (data.type === HlsCtor.ErrorTypes.MEDIA_ERROR && !recoveredMediaOnce) {
              recoveredMediaOnce = true;
              hls.recoverMediaError();
              return;
            }

            const httpCode = (data.response as { code?: number } | undefined)?.code;
            let code: StreamErrorCode = 'temporarily_unavailable';
            let message = STREAM_ERROR_LABELS.temporarily_unavailable.fallbackMessage;

            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
              code = 'network_error';
              message = 'Internet connection lost during playback.';
            } else if (httpCode && httpCode >= 500) {
              code = 'provider_unavailable';
              message = `Broadcast origin returned HTTP ${httpCode}.`;
            } else if (httpCode === 403 || httpCode === 451) {
              code = 'regional_restriction';
              message = `Broadcast access denied (HTTP ${httpCode}).`;
            } else if (
              httpCode === 404 ||
              httpCode === 410 ||
              data.details === HlsCtor.ErrorDetails.MANIFEST_PARSING_ERROR
            ) {
              code = 'invalid_stream';
              message = 'Stream manifest is expired, invalid, or missing.';
            } else if (data.type === HlsCtor.ErrorTypes.NETWORK_ERROR) {
              code = 'network_error';
              message = 'Network connection problem interrupted the video stream.';
            }

            destroyHls();
            setBuffering(false);
            setIsPlaying(false);
            setFailure({
              code,
              title: STREAM_ERROR_LABELS[code].title,
              message,
            });
          });

          hls.loadSource(streamUrl);
          hls.attachMedia(video);
          return;
        }
      }

      if (
        !isHlsStream ||
        video.canPlayType('application/vnd.apple.mpegurl') ||
        video.canPlayType('application/x-mpegURL')
      ) {
        setQualities([{ id: 'native', label: isHlsStream ? 'Auto (Native HLS)' : 'Source' }]);
        setSelectedQualityId('native');
        video.src = streamUrl;
        video.load();
        void attemptPlay();
      } else {
        setBuffering(false);
        setFailure({
          code: 'unsupported_format',
          title: STREAM_ERROR_LABELS.unsupported_format.title,
          message: 'This browser cannot play HLS streams natively or via MediaSource Extensions.',
        });
      }
    };

    void setupMedia();

    return () => {
      cancelled = true;
      destroyHls();
      if (video) {
        video.pause();
        video.removeAttribute('src');
        video.load();
      }
    };
  }, [diagnostics, failure, destroyHls]);

  // Sync fullscreen state with browser Fullscreen API (ESC key, mobile back, etc.)
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const handleTogglePlayPause = () => {
    const video = videoRef.current;
    if (!video) return;
    if (!video.paused) {
      video.pause();
      setIsPlaying(false);
    } else {
      video
        .play()
        .then(() => setIsPlaying(true))
        .catch((err) => {
          const domErr = err as { name?: string };
          if (domErr?.name === 'NotAllowedError') {
            video.muted = true;
            setIsMuted(true);
            setAutoplayMutedNotice(true);
            void video.play().then(() => setIsPlaying(true)).catch(() => {});
          }
        });
    }
  };

  const handleToggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !isMuted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);
    if (!nextMuted) {
      setAutoplayMutedNotice(false);
      if (video.volume === 0) {
        video.volume = 0.7;
        setVolume(0.7);
      }
    }
  };

  const handleVolumeChange = (nextVol: number) => {
    const clamped = Math.min(1, Math.max(0, nextVol));
    setVolume(clamped);
    const video = videoRef.current;
    if (video) {
      video.volume = clamped;
      const shouldMute = clamped === 0;
      video.muted = shouldMute;
      setIsMuted(shouldMute);
      if (!shouldMute) setAutoplayMutedNotice(false);
    }
  };

  const handleQualityChange = (levelId: string) => {
    setSelectedQualityId(levelId);
    if (hlsRef.current && levelId !== 'native') {
      hlsRef.current.currentLevel = Number(levelId);
    }
  };

  const handleToggleFullscreen = () => {
    const container = playerContainerRef.current;
    const video = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!container) return;
    if (!document.fullscreenElement) {
      if (container.requestFullscreen) {
        container.requestFullscreen().catch(() => {
          video?.webkitEnterFullscreen?.();
        });
      } else if (video?.webkitEnterFullscreen) {
        video.webkitEnterFullscreen();
      }
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleNativeVideoError = () => {
    const video = videoRef.current;
    const mediaErr = video?.error;
    let code: StreamErrorCode = 'temporarily_unavailable';
    let message = STREAM_ERROR_LABELS.temporarily_unavailable.fallbackMessage;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      code = 'network_error';
      message = STREAM_ERROR_LABELS.network_error.fallbackMessage;
    } else if (mediaErr?.code === MediaError.MEDIA_ERR_NETWORK) {
      code = 'network_error';
      message = 'Media download failed due to a network error.';
    } else if (mediaErr?.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) {
      code = 'invalid_stream';
      message = 'The video stream URL could not be loaded or is in an unsupported format.';
    } else if (mediaErr?.code === MediaError.MEDIA_ERR_DECODE) {
      code = 'temporarily_unavailable';
      message = 'Video decoding was interrupted by a corrupted or incomplete segment.';
    }

    setBuffering(false);
    setIsPlaying(false);
    setFailure({
      code,
      title: STREAM_ERROR_LABELS[code].title,
      message,
    });
  };

  const handleRetry = () => {
    setRetryNonce((n) => n + 1);
  };

  const showBackupPanel = Boolean(failure) || showMatchBackupWhilePlaying;
  const ErrorIcon = failure ? getErrorIcon(failure.code) : AlertCircle;
  const updatedTimeLabel = new Date(match.lastUpdated).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`${match.homeTeam.name} vs ${match.awayTeam.name} broadcast player`}
    >
      <div
        ref={playerContainerRef}
        className="w-full max-w-4xl max-h-[94dvh] overflow-y-auto bg-[#0B0B0D] border border-zinc-800 rounded-2xl sm:rounded-3xl shadow-2xl flex flex-col relative animate-fade-in"
      >
        {/* Top Bar */}
        <div className="p-3 sm:p-4 bg-zinc-950 border-b border-zinc-800 flex items-center justify-between gap-2 text-white sticky top-0 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                failure
                  ? 'bg-amber-500'
                  : match.status === 'live' || match.status === 'half_time'
                    ? 'bg-[#E5484D] animate-pulse'
                    : 'bg-zinc-500'
              }`}
            />
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-bold truncate">
                {match.homeTeam.name} vs {match.awayTeam.name}
              </h3>
              <p className="text-[11px] text-zinc-400 truncate">
                {match.competition} • {diagnostics?.providerName || match.authorizedStream?.broadcasterName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowDiagnostics((v) => !v)}
              aria-label="Toggle stream diagnostics"
              className={`h-9 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                showDiagnostics
                  ? 'bg-zinc-800 border-zinc-600 text-white'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              <Activity
                className={`w-3.5 h-3.5 ${
                  checking
                    ? 'text-amber-400 animate-pulse'
                    : failure
                      ? 'text-[#E5484D]'
                      : 'text-emerald-400'
                }`}
              />
              <span className="hidden sm:inline">Diagnostics</span>
            </button>

            {!failure && !checking && (
              <button
                type="button"
                onClick={() => setShowMatchBackupWhilePlaying((v) => !v)}
                className="h-9 px-2.5 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-[11px] font-semibold text-zinc-300 cursor-pointer hidden sm:flex items-center gap-1"
              >
                <Trophy className="w-3.5 h-3.5 text-[#E5484D]" />
                <span>{showMatchBackupWhilePlaying ? 'Hide Stats' : 'Match Info'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close match stream"
              className="w-9 h-9 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Video Viewport */}
        <div className="aspect-video w-full bg-black relative flex items-center justify-center overflow-hidden shrink-0">
          {checking ? (
            <div className="p-6 text-center space-y-3 text-white max-w-md">
              <Loader2 className="w-8 h-8 text-[#E5484D] animate-spin mx-auto" />
              <h4 className="text-sm font-bold">Verifying Broadcast Stream & Rights</h4>
              <p className="text-xs text-zinc-400">
                Checking provider availability, stream link integrity, and regional broadcast clearance…
              </p>
            </div>
          ) : failure ? (
            <div className="p-5 sm:p-8 text-center space-y-3 text-white max-w-lg">
              <div className="w-12 h-12 rounded-2xl bg-[#E5484D]/15 border border-[#E5484D]/30 flex items-center justify-center mx-auto">
                <ErrorIcon className="w-6 h-6 text-[#E5484D]" />
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-bold text-white">{failure.title}</h4>
                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">{failure.message}</p>
              </div>
              {diagnostics?.httpStatus && (
                <p className="text-[11px] font-mono text-zinc-500">
                  HTTP {diagnostics.httpStatus} • Region check: {diagnostics.detectedRegion}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleRetry}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#E5484D] hover:bg-[#D13A3F] text-xs font-bold text-white cursor-pointer inline-flex items-center gap-1.5 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Stream</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowDiagnostics((v) => !v)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 cursor-pointer inline-flex items-center gap-1.5 transition-colors"
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>{showDiagnostics ? 'Hide Diagnostics' : 'View Diagnostics'}</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                className="w-full h-full object-contain bg-black"
                onClick={handleTogglePlayPause}
                onWaiting={() => setBuffering(true)}
                onLoadStart={() => setBuffering(true)}
                onCanPlay={() => setBuffering(false)}
                onPlaying={() => {
                  setBuffering(false);
                  setIsPlaying(true);
                }}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onError={handleNativeVideoError}
              />

              {/* Live Score HUD */}
              <div className="absolute top-3 start-3 px-2.5 py-1 rounded-lg bg-black/70 backdrop-blur-xs border border-white/10 flex items-center gap-1.5 text-[11px] font-mono font-bold text-white pointer-events-none">
                <span className="w-2 h-2 rounded-full bg-[#E5484D]" />
                <span>{match.status === 'half_time' ? 'HT' : 'LIVE'}</span>
                {!spoilerProtection && (
                  <>
                    <span className="text-zinc-500">|</span>
                    <span>
                      {match.homeTeam.shortName} {match.score.home}:{match.score.away} {match.awayTeam.shortName}
                    </span>
                  </>
                )}
              </div>

              {/* Tap-to-Unmute Autoplay Fallback Chip */}
              {autoplayMutedNotice && isMuted && (
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="absolute top-3 end-3 px-3 py-1.5 rounded-xl bg-black/80 hover:bg-black text-white border border-white/20 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer shadow-lg"
                >
                  <VolumeX className="w-3.5 h-3.5 text-amber-400" />
                  <span>Tap to Unmute</span>
                </button>
              )}

              {/* Buffering Spinner */}
              {buffering && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/35 pointer-events-none">
                  <div className="px-3.5 py-2 rounded-xl bg-black/80 border border-white/10 flex items-center gap-2 text-xs text-white font-medium">
                    <Loader2 className="w-4 h-4 animate-spin text-[#E5484D]" />
                    <span>Buffering stream…</span>
                  </div>
                </div>
              )}

              {/* Player Controls */}
              <div className="absolute bottom-0 inset-x-0 p-2.5 sm:p-3 bg-gradient-to-t from-black/90 via-black/50 to-transparent flex items-center justify-between gap-2 text-white">
                <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={handleTogglePlayPause}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-xs flex items-center justify-center cursor-pointer shrink-0"
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4 fill-white" />
                    ) : (
                      <Play className="w-4 h-4 fill-white ms-0.5" />
                    )}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleToggleMute}
                      aria-label={isMuted ? 'Unmute' : 'Mute'}
                      className="w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-xs flex items-center justify-center cursor-pointer shrink-0"
                    >
                      {isMuted || volume === 0 ? (
                        <VolumeX className="w-4 h-4" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={isMuted ? 0 : volume}
                      onChange={(e) => handleVolumeChange(Number(e.target.value))}
                      aria-label="Volume"
                      className="hidden sm:block w-20 accent-[#E5484D] cursor-pointer"
                    />
                  </div>

                  <span className="hidden md:inline text-[11px] font-mono text-zinc-300 truncate max-w-[180px]">
                    {match.venue}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {qualities.length > 0 && (
                    <div className="flex items-center gap-1 bg-white/15 backdrop-blur-xs rounded-xl px-2 h-10">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-200 hidden sm:block" />
                      <select
                        value={selectedQualityId}
                        onChange={(e) => handleQualityChange(e.target.value)}
                        aria-label="Stream quality"
                        className="bg-transparent text-[11px] font-semibold text-white outline-none cursor-pointer"
                      >
                        {qualities.map((q) => (
                          <option key={q.id} value={q.id} className="bg-zinc-900 text-white">
                            {q.id === '-1' && activeAbrLabel !== 'Auto'
                              ? `Auto (${activeAbrLabel})`
                              : q.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleRetry}
                    aria-label="Reconnect stream"
                    title="Reconnect stream"
                    className="w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-xs flex items-center justify-center cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleFullscreen}
                    aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                    className="w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-xs flex items-center justify-center cursor-pointer"
                  >
                    {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Collapsible Live Stream Diagnostics Drawer */}
        {showDiagnostics && diagnostics && (
          <div className="p-4 bg-zinc-900/90 border-t border-zinc-800 space-y-3 text-xs text-zinc-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-white flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-[#E5484D]" />
                <span>Stream & Broadcast Diagnostics</span>
              </div>
              <div className="text-[11px] font-mono text-zinc-400">
                {diagnostics.streamFormat.toUpperCase()}
                {diagnostics.httpStatus ? ` • HTTP ${diagnostics.httpStatus}` : ''}
                {typeof diagnostics.latencyMs === 'number' ? ` • ${diagnostics.latencyMs}ms` : ''}
                {` • Region: ${diagnostics.detectedRegion}`}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {diagnostics.checks.map((chk) => (
                <div
                  key={chk.id}
                  className="p-2.5 rounded-xl bg-zinc-950/90 border border-zinc-800 flex items-start gap-2"
                >
                  {chk.status === 'pass' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  ) : chk.status === 'fail' ? (
                    <XCircle className="w-4 h-4 text-[#E5484D] shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold text-white text-[11px]">{chk.label}</div>
                    <div className="text-[11px] text-zinc-400 leading-snug">{chk.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Automatic Live Match Backup Panel (Always appears automatically when stream is unavailable/failed) */}
        {showBackupPanel && (
          <div className="p-4 sm:p-5 bg-[#121216] border-t border-zinc-800 space-y-4 text-zinc-100">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  {failure ? 'Live Match Backup Active' : 'Live Match Overview'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-400">
                <Clock className="w-3.5 h-3.5" />
                <span>Last update: {updatedTimeLabel}</span>
              </div>
            </div>

            {/* Score & Match Status Summary */}
            <div className="p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 grid grid-cols-3 items-center gap-2 text-center">
              <div className="flex flex-col items-center gap-1.5 min-w-0">
                <img
                  src={match.homeTeam.logoUrl}
                  alt={match.homeTeam.name}
                  className="w-10 h-10 rounded-xl object-cover bg-zinc-800"
                />
                <span className="text-xs font-bold truncate max-w-full">{match.homeTeam.name}</span>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#E5484D] font-bold">
                  {match.status === 'live'
                    ? `LIVE ${match.statusLabel}`
                    : match.status === 'half_time'
                      ? 'HALF TIME'
                      : match.statusLabel}
                </div>
                <div className="font-mono text-2xl sm:text-3xl font-black text-white">
                  {match.status === 'upcoming' ? 'VS' : `${match.score.home} - ${match.score.away}`}
                </div>
              </div>

              <div className="flex flex-col items-center gap-1.5 min-w-0">
                <img
                  src={match.awayTeam.logoUrl}
                  alt={match.awayTeam.name}
                  className="w-10 h-10 rounded-xl object-cover bg-zinc-800"
                />
                <span className="text-xs font-bold truncate max-w-full">{match.awayTeam.name}</span>
              </div>
            </div>

            {/* Venue & Competition Metadata */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400 px-1">
              <span className="flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-zinc-400" />
                <span>
                  {match.competition}
                  {match.round ? ` • ${match.round}` : ''}
                </span>
              </span>
              <span className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-zinc-400" />
                <span>{match.venue}</span>
              </span>
            </div>

            {/* Statistics & Timeline Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Team Statistics */}
              <div className="p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Team Statistics
                </h4>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-mono font-semibold">
                    <span>{match.statistics.possessionHome}%</span>
                    <span className="text-[10px] text-zinc-400 uppercase">Possession</span>
                    <span>{match.statistics.possessionAway}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-zinc-800 overflow-hidden flex">
                    <div
                      className="bg-[#E5484D] h-full"
                      style={{ width: `${match.statistics.possessionHome}%` }}
                    />
                    <div
                      className="bg-blue-500 h-full"
                      style={{ width: `${match.statistics.possessionAway}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                  <div className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 flex justify-between">
                    <span className="text-zinc-400">On Target</span>
                    <strong>
                      {match.statistics.shotsOnTargetHome} - {match.statistics.shotsOnTargetAway}
                    </strong>
                  </div>
                  <div className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 flex justify-between">
                    <span className="text-zinc-400">Total Shots</span>
                    <strong>
                      {match.statistics.totalShotsHome} - {match.statistics.totalShotsAway}
                    </strong>
                  </div>
                  <div className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 flex justify-between">
                    <span className="text-zinc-400">Corners</span>
                    <strong>
                      {match.statistics.cornersHome} - {match.statistics.cornersAway}
                    </strong>
                  </div>
                  <div className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 flex justify-between">
                    <span className="text-zinc-400">Fouls</span>
                    <strong>
                      {match.statistics.foulsHome} - {match.statistics.foulsAway}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Timeline Events */}
              <div className="p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Match Timeline Events
                </h4>
                {match.events.length === 0 ? (
                  <p className="text-xs text-zinc-500 italic py-2">
                    No match events recorded yet. Events update automatically when available.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto divide-y divide-zinc-800/70">
                    {match.events.map((ev) => (
                      <div key={ev.id} className="pt-1.5 flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-1.5 py-0.5 rounded bg-zinc-900 font-mono font-bold text-[10px] text-[#E5484D] shrink-0">
                            {ev.minute}&apos;
                          </span>
                          <span className="font-semibold text-white truncate">{ev.player}</span>
                          {ev.detail && (
                            <span className="text-zinc-400 text-[11px] truncate hidden sm:inline">
                              ({ev.detail})
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] font-bold uppercase text-zinc-400 shrink-0">
                          {ev.type.replace('_', ' ')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Footer Rights Strip */}
        <div className="p-3.5 bg-zinc-950 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
          <span className="flex items-center gap-1.5 min-w-0">
            <Globe className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <span className="truncate">
              Licensed regions: {(diagnostics?.allowedRegions || match.authorizedStream?.regionalAvailability || ['Authorized Territories Only']).join(', ')}
            </span>
          </span>
          <span className="font-mono text-zinc-500 shrink-0">
            {diagnostics?.rightsVerified ? 'Rights Verified' : 'Rights Check Active'}
          </span>
        </div>
      </div>
    </div>
  );
}
