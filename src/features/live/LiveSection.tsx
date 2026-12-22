import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Eye,
  Flag,
  Heart,
  Mic,
  MicOff,
  Radio,
  Send,
  Shield,
  ShoppingBag,
  StopCircle,
  Tv,
  Users,
  Video as VideoIcon,
  VideoOff,
  X,
} from 'lucide-react';
import { Avatar, MediaImage } from '../../components/ui/MediaThumb';
import { ReportModal, type ReportTarget } from '../../components/ui/ReportModal';
import { VerifiedBadge } from '../../components/ui/VerifiedBadge';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  endLiveStream,
  likeLiveStream,
  sendLiveMessage,
  startLiveStream,
  subscribeLiveMessages,
  subscribeLiveStreams,
} from '../../services/platformService';
import {
  LIMITS,
  STARTER_ASSETS,
  VIDEO_CATEGORIES,
  type AppSection,
  type LiveChatMessage,
  type LiveStreamItem,
  type VideoCategory,
} from '../../types/models';
import { formatCount, formatRelativeTime, isSafeMediaUrl } from '../../utils/format';

interface LiveSectionProps {
  onOpenCreator: (uid: string) => void;
  onOpenSection?: (section: AppSection, focusId?: string) => void;
  onBack?: () => void;
}

interface ScheduledStream {
  id: string;
  title: string;
  hostName: string;
  hostAvatar?: string;
  scheduledTime: string;
  category: string;
  reminded: boolean;
}

const SCHEDULED_STREAMS: ScheduledStream[] = [
  {
    id: 'sch_1',
    title: 'DIEUDONNE Enterprise Global Townhall & Product Keynote',
    hostName: 'Egide Emanuel',
    scheduledTime: 'Tomorrow at 18:00 UTC',
    category: 'Tech',
    reminded: false,
  },
  {
    id: 'sch_2',
    title: 'Live Acoustic Session & Creator Studio Q&A',
    hostName: 'Amani Music',
    scheduledTime: 'Friday at 20:00 UTC',
    category: 'Music',
    reminded: false,
  },
];

export function LiveSection({ onOpenCreator, onOpenSection, onBack }: LiveSectionProps) {
  const { user, profile, requireAuth } = useAuth();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<'broadcasts' | 'meetings' | 'schedule'>('broadcasts');
  const [streams, setStreams] = useState<LiveStreamItem[]>([]);
  const [activeStream, setActiveStream] = useState<LiveStreamItem | null>(null);
  const [messages, setMessages] = useState<LiveChatMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [goLiveOpen, setGoLiveOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<VideoCategory>('Lifestyle');
  const [streamUrl, setStreamUrl] = useState('');
  const [useCamera, setUseCamera] = useState(true);
  const [isBusinessMeeting, setIsBusinessMeeting] = useState(false);
  const [pinnedProduct, setPinnedProduct] = useState<{ title: string; price: number; link: string } | null>(null);
  const [showPinnedShop, setShowPinnedShop] = useState(false);
  const [ageRestricted, setAgeRestricted] = useState(false);
  const [scheduledList, setScheduledList] = useState<ScheduledStream[]>(SCHEDULED_STREAMS);

  // Meeting controls
  const [meetingMicOn, setMeetingMicOn] = useState(true);
  const [meetingCamOn, setMeetingCamOn] = useState(true);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const meetingVideoRef = useRef<HTMLVideoElement | null>(null);
  const meetingStreamRef = useRef<MediaStream | null>(null);
  const [meetingPreviewOn, setMeetingPreviewOn] = useState(false);
  const [meetingDeviceError, setMeetingDeviceError] = useState('');

  useEffect(() => {
    const unsub = subscribeLiveStreams((items) => {
      setStreams(items);
      setActiveStream((curr) => (curr ? items.find((i) => i.id === curr.id) || curr : null));
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!activeStream) {
      setMessages([]);
      return;
    }
    const unsub = subscribeLiveMessages(activeStream.id, setMessages);
    return unsub;
  }, [activeStream?.id]);

  // Local camera preview
  useEffect(() => {
    if (!activeStream || activeStream.hostId !== profile?.uid || activeStream.status !== 'live') {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((track) => track.stop());
        cameraStreamRef.current = null;
      }
      return;
    }
    if (!useCamera || activeStream.streamUrl) return;
    navigator.mediaDevices
      ?.getUserMedia({ video: true, audio: true })
      .then((mediaStream) => {
        cameraStreamRef.current = mediaStream;
        if (previewVideoRef.current) {
          previewVideoRef.current.srcObject = mediaStream;
        }
      })
      .catch(() => {});

    return () => {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((track) => track.stop());
        cameraStreamRef.current = null;
      }
    };
  }, [activeStream?.id, activeStream?.status, activeStream?.hostId, profile?.uid, useCamera]);

  // Toggle meeting mic/cam track states on active MediaStream
  useEffect(() => {
    if (!meetingStreamRef.current) return;
    meetingStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = meetingMicOn;
    });
    meetingStreamRef.current.getVideoTracks().forEach((track) => {
      track.enabled = meetingCamOn;
    });
  }, [meetingMicOn, meetingCamOn]);

  useEffect(() => {
    return () => {
      meetingStreamRef.current?.getTracks().forEach((track) => track.stop());
      meetingStreamRef.current = null;
    };
  }, []);

  const handleToggleMeetingPreview = async () => {
    if (meetingPreviewOn) {
      meetingStreamRef.current?.getTracks().forEach((track) => track.stop());
      meetingStreamRef.current = null;
      setMeetingPreviewOn(false);
      return;
    }
    setMeetingDeviceError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      stream.getAudioTracks().forEach((t) => {
        t.enabled = meetingMicOn;
      });
      stream.getVideoTracks().forEach((t) => {
        t.enabled = meetingCamOn;
      });
      meetingStreamRef.current = stream;
      setMeetingPreviewOn(true);
      requestAnimationFrame(() => {
        if (meetingVideoRef.current) meetingVideoRef.current.srcObject = stream;
      });
    } catch {
      setMeetingDeviceError('Camera or microphone access was denied or unavailable on this device.');
    }
  };

  const handleGoLive = async (e: FormEvent) => {
    e.preventDefault();
    if (!requireAuth() || !profile) return;
    if (!title.trim()) return;
    if (streamUrl.trim() && !isSafeMediaUrl(streamUrl)) {
      setError('Enter a valid HTTPS stream URL.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const created = await startLiveStream(profile, {
        title: title.trim(),
        category,
        streamUrl: streamUrl.trim(),
        posterUrl: STARTER_ASSETS.videoStudioDesk,
      });
      setActiveStream(created);
      if (isBusinessMeeting) {
        setActiveTab('meetings');
      }
      setTitle('');
      setStreamUrl('');
      setGoLiveOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start stream.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!requireAuth() || !profile || !activeStream || !chatText.trim()) return;
    const msg = chatText;
    setChatText('');
    await sendLiveMessage(activeStream.id, profile, msg);
  };

  const handleEnd = async () => {
    if (!activeStream) return;
    await endLiveStream(activeStream.id);
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }
  };

  const liveNow = streams.filter((s) => s.status === 'live');
  const recentEnded = streams.filter((s) => s.status === 'ended');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-6 animate-fade-in">
      {/* Top Banner with Back button */}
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
            <div className="flex items-center gap-2">
              <Radio className="w-6 h-6 text-[#E5484D] animate-pulse" />
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#111110] dark:text-zinc-100">
                DIEUDONNE Live Broadcasts & Video Meetings
              </h1>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Interactive multi-host streaming, live shopping demonstrations, business conferences, and audience analytics.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => {
              if (!requireAuth()) return;
              setIsBusinessMeeting(false);
              setGoLiveOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] cursor-pointer"
          >
            <VideoIcon className="w-4 h-4" />
            Go Live Broadcast
          </button>

          <button
            onClick={() => {
              if (!requireAuth()) return;
              setIsBusinessMeeting(true);
              setTitle('Enterprise Team Video Conference');
              setGoLiveOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold hover:opacity-90 cursor-pointer"
          >
            <Users className="w-4 h-4" />
            New Meeting
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            { id: 'broadcasts', label: `🔴 Live Streams (${liveNow.length})` },
            { id: 'meetings', label: '💼 Business Video Meetings' },
            { id: 'schedule', label: `📅 Scheduled Broadcasts (${scheduledList.length})` },
          ] as const
        ).map((tItem) => (
          <button
            key={tItem.id}
            onClick={() => setActiveTab(tItem.id)}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeTab === tItem.id
                ? 'bg-[#111110] dark:bg-white text-white dark:text-[#111110]'
                : 'bg-white dark:bg-[#141417] text-zinc-600 dark:text-zinc-400 hover:text-[#111110] dark:hover:text-zinc-100 border border-[#E6E6E1] dark:border-zinc-800'
            }`}
          >
            {tItem.label}
          </button>
        ))}
      </div>

      {/* Active Broadcast Room */}
      {activeStream && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden shadow-sm">
          <div className="lg:col-span-2 flex flex-col">
            <div className="relative aspect-video bg-black flex items-center justify-center overflow-hidden">
              {activeStream.streamUrl ? (
                <video
                  src={activeStream.streamUrl}
                  controls
                  autoPlay
                  playsInline
                  className="w-full h-full object-contain"
                />
              ) : activeStream.hostId === profile?.uid && activeStream.status === 'live' ? (
                <video
                  ref={previewVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <MediaImage
                  src={activeStream.posterUrl || STARTER_ASSETS.videoStudioDesk}
                  alt={activeStream.title}
                  className="w-full h-full opacity-80"
                />
              )}

              {/* Live Pill & Status */}
              <div className="absolute top-3 left-3 flex items-center gap-2">
                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider text-white ${
                    activeStream.status === 'live' ? 'bg-[#E5484D]' : 'bg-zinc-700'
                  }`}
                >
                  {activeStream.status === 'live' ? 'LIVE NOW' : 'ENDED'}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-black/60 text-white text-[10px] font-mono-num flex items-center gap-1">
                  <Eye className="w-3 h-3" /> {formatCount(activeStream.viewersCount || 0)} viewers
                </span>
              </div>

              {/* Pinned Live Shopping Demonstration Overlay */}
              {showPinnedShop && (
                <div className="absolute bottom-3 left-3 right-3 bg-white/95 dark:bg-[#141417]/95 backdrop-blur-md border border-[#E6E6E1] dark:border-zinc-700 rounded-xl p-3 flex items-center justify-between gap-3 animate-fade-in">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-[#E5484D]/10 text-[#E5484D] flex items-center justify-center shrink-0">
                      <ShoppingBag className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#111110] dark:text-zinc-100 truncate">
                        Creator Studio Pro Ring Light & Wireless Mic Kit
                      </div>
                      <div className="text-xs font-mono-num font-bold text-[#E5484D]">$79.99 (Special Live Price)</div>
                    </div>
                  </div>
                  <button
                    onClick={() => onOpenSection?.('marketplace')}
                    className="px-3.5 py-1.5 rounded-lg bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] cursor-pointer shrink-0"
                  >
                    Buy in Marketplace
                  </button>
                </div>
              )}

              <button
                onClick={() => setActiveStream(null)}
                aria-label="Close live player"
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/50 text-white flex items-center justify-center cursor-pointer hover:bg-black/80"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E6E1] dark:border-zinc-800">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold truncate text-[#111110] dark:text-zinc-100">
                  {activeStream.title}
                </h2>
                <button
                  onClick={() => onOpenCreator(activeStream.hostId)}
                  className="flex items-center gap-2 mt-1 text-xs text-zinc-500 hover:text-[#E5484D] cursor-pointer"
                >
                  <Avatar src={activeStream.hostAvatar} name={activeStream.hostName} size="xs" />
                  <span className="font-semibold text-[#111110] dark:text-zinc-100 flex items-center gap-1">
                    {activeStream.hostName}
                    <VerifiedBadge verified={activeStream.hostVerified} size="xs" />
                  </span>
                  <span>· {formatRelativeTime(activeStream.startedAt)}</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowPinnedShop((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold hover:border-[#E5484D] cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5 text-[#E5484D]" />
                  {showPinnedShop ? 'Hide Shop' : 'Live Showcase'}
                </button>

                <button
                  onClick={() => {
                    if (!requireAuth()) return;
                    void likeLiveStream(activeStream.id);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F4F4F0] dark:bg-zinc-800 text-xs font-semibold cursor-pointer"
                >
                  <Heart className="w-3.5 h-3.5 text-[#E5484D]" />
                  <span className="font-mono-num">{formatCount(activeStream.likesCount)}</span>
                </button>

                <button
                  onClick={() =>
                    setReportTarget({
                      targetType: 'live',
                      targetId: activeStream.id,
                      targetOwnerUid: activeStream.hostId,
                      label: activeStream.title,
                    })
                  }
                  className="p-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-zinc-500 hover:text-red-500 cursor-pointer"
                  aria-label="Report stream"
                >
                  <Flag className="w-4 h-4" />
                </button>

                {activeStream.hostId === user?.uid && activeStream.status === 'live' && (
                  <button
                    onClick={handleEnd}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold cursor-pointer"
                  >
                    <StopCircle className="w-3.5 h-3.5" />
                    {t('live.endStream')}
                  </button>
                )}
              </div>
            </div>

            {/* Viewer Analytics Strip */}
            <div className="p-4 grid grid-cols-4 gap-2 text-center text-xs text-zinc-500 bg-[#FAFAF8] dark:bg-zinc-900/50">
              <div>
                <span className="block font-bold text-sm text-[#111110] dark:text-zinc-100 font-mono-num">
                  {formatCount(activeStream.viewersCount || 0)}
                </span>
                <span>Recorded Viewers</span>
              </div>
              <div>
                <span className="block font-bold text-sm text-[#111110] dark:text-zinc-100 font-mono-num">{activeStream.likesCount}</span>
                <span>Total Likes</span>
              </div>
              <div>
                <span className="block font-bold text-sm text-[#111110] dark:text-zinc-100 font-mono-num">{messages.length}</span>
                <span>Live Messages</span>
              </div>
              <div>
                <span className="block font-bold text-sm text-emerald-600 font-mono-num">
                  {activeStream.streamUrl ? 'Network Stream' : 'Live Camera'}
                </span>
                <span>Broadcast Source</span>
              </div>
            </div>
          </div>

          {/* Live Interactive Chat Panel */}
          <div className="flex flex-col border-t lg:border-t-0 lg:border-l border-[#E6E6E1] dark:border-zinc-800 h-[440px] lg:h-auto">
            <div className="px-4 py-3 border-b border-[#E6E6E1] dark:border-zinc-800 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-zinc-500">
              <span>Live Audience Chat ({messages.length})</span>
              <span className="text-[10px] text-emerald-600 font-bold lowercase">● real-time</span>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {messages.length === 0 ? (
                <p className="text-xs text-zinc-400 text-center py-6">Say hello to the stream.</p>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className="flex items-start gap-2 text-xs">
                    <Avatar src={m.senderAvatar} name={m.senderName} size="xs" />
                    <div className="min-w-0">
                      <span className="font-semibold mr-1.5 text-[#111110] dark:text-zinc-100">{m.senderName}</span>
                      <span className="text-zinc-700 dark:text-zinc-300 break-words">{m.text}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleSendMessage} className="p-3 border-t border-[#E6E6E1] dark:border-zinc-800 flex gap-2">
              <input
                type="text"
                maxLength={LIMITS.liveMessage}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Write a live message..."
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
              />
              <button
                type="submit"
                disabled={!chatText.trim()}
                className="w-9 h-9 rounded-xl bg-[#E5484D] text-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
                aria-label="Send live chat"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 1. Broadcasts Tab */}
      {activeTab === 'broadcasts' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-zinc-500">
              Live Now On Air ({liveNow.length})
            </h2>
          </div>

          {liveNow.length === 0 ? (
            <div className="py-12 px-4 text-center text-sm text-zinc-500 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-3">
              <Tv className="w-8 h-8 mx-auto text-zinc-400" />
              <div>No streams currently broadcasting live.</div>
              <button
                onClick={() => {
                  if (requireAuth()) setGoLiveOpen(true);
                }}
                className="px-4 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-semibold cursor-pointer"
              >
                Start First Broadcast
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {liveNow.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setActiveStream(s)}
                  className="text-left bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden hover:border-[#E5484D] transition-colors cursor-pointer group"
                >
                  <div className="relative aspect-video bg-zinc-900 overflow-hidden">
                    <MediaImage
                      src={s.posterUrl || STARTER_ASSETS.videoStudioDesk}
                      alt={s.title}
                      className="w-full h-full group-hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-[#E5484D] text-white text-[10px] font-bold">
                      LIVE
                    </span>
                  </div>
                  <div className="p-3.5 space-y-1">
                    <div className="font-display text-sm font-bold line-clamp-1">{s.title}</div>
                    <div className="text-xs text-zinc-500 flex items-center gap-1">
                      {s.hostName}
                      <VerifiedBadge verified={s.hostVerified} size="xs" />· {s.category}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {recentEnded.length > 0 && (
            <div className="space-y-3 pt-4">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-zinc-500">
                Recent Broadcast Recordings ({recentEnded.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {recentEnded.slice(0, 6).map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setActiveStream(s)}
                    className="text-left bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 hover:border-zinc-400 cursor-pointer"
                  >
                    <div className="font-bold text-sm text-[#111110] dark:text-zinc-100 line-clamp-1">{s.title}</div>
                    <div className="text-xs text-zinc-500 mt-1">Host: {s.hostName} · Ended</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 2. Business Meetings Tab */}
      {activeTab === 'meetings' && (
        <section className="space-y-4">
          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100 flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#E5484D]" /> Enterprise Live Video Conference Room
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  High-definition multi-host grid, screen share capabilities, and encrypted team collaboration.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMeetingMicOn((v) => !v)}
                  aria-label={meetingMicOn ? 'Mute microphone' : 'Unmute microphone'}
                  className={`p-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                    meetingMicOn ? 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700' : 'bg-red-500/10 text-red-600 border-red-500/20'
                  }`}
                >
                  {meetingMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setMeetingCamOn((v) => !v)}
                  aria-label={meetingCamOn ? 'Turn off camera' : 'Turn on camera'}
                  className={`p-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                    meetingCamOn ? 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700' : 'bg-red-500/10 text-red-600 border-red-500/20'
                  }`}
                >
                  {meetingCamOn ? <VideoIcon className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleMeetingPreview()}
                  className="px-3.5 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold hover:border-[#E5484D] cursor-pointer"
                >
                  {meetingPreviewOn ? 'Stop Camera Test' : 'Test Camera & Mic'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!requireAuth()) return;
                    setIsBusinessMeeting(true);
                    setTitle('Executive Strategy Sync');
                    setGoLiveOpen(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-semibold cursor-pointer"
                >
                  Start Live Room
                </button>
              </div>
            </div>

            {meetingDeviceError && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
                {meetingDeviceError}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="aspect-video rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col justify-between p-3 relative overflow-hidden">
                {meetingPreviewOn ? (
                  <video
                    ref={meetingVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className={`absolute inset-0 w-full h-full object-cover ${meetingCamOn ? '' : 'opacity-0'}`}
                  />
                ) : null}
                <span className="relative z-10 px-2 py-0.5 rounded bg-black/70 text-white text-[10px] font-bold self-start">
                  You ({profile?.displayName || 'Guest'})
                </span>
                {(!meetingPreviewOn || !meetingCamOn) && (
                  <div className="relative z-10 flex flex-col items-center justify-center text-zinc-500 gap-1">
                    <UserIcon className="w-10 h-10" />
                    <span className="text-[11px]">
                      {meetingPreviewOn ? 'Camera muted' : 'Click "Test Camera & Mic" for local preview'}
                    </span>
                  </div>
                )}
                <div className="relative z-10 flex items-center justify-between text-[11px] text-zinc-300 bg-black/50 px-2 py-1 rounded">
                  <span>Mic: {meetingMicOn ? 'Active' : 'Muted'}</span>
                  <span>Cam: {meetingCamOn ? 'On' : 'Off'}</span>
                </div>
              </div>

              <div className="aspect-video rounded-xl bg-zinc-950 border border-dashed border-zinc-800 flex flex-col items-center justify-center p-4 text-center space-y-2">
                <Users className="w-8 h-8 text-zinc-500" />
                <div className="text-xs font-semibold text-zinc-200">Multi-Party WebRTC SFU Not Configured</div>
                <p className="text-[11px] text-zinc-400 max-w-xs leading-relaxed">
                  Local camera & microphone preview and single-host live broadcast chat work directly. Multi-peer video rooms require a dedicated TURN/SFU media server (e.g. LiveKit).
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 3. Schedule Tab */}
      {activeTab === 'schedule' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
              Upcoming Scheduled Live Broadcasts ({scheduledList.length})
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {scheduledList.map((sch) => (
              <div key={sch.id} className="p-5 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#E5484D]/10 text-[#E5484D]">
                    {sch.category}
                  </span>
                  <div className="flex items-center gap-1 text-xs text-zinc-500">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{sch.scheduledTime}</span>
                  </div>
                </div>

                <h3 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
                  {sch.title}
                </h3>

                <div className="flex items-center justify-between pt-2 border-t border-[#E6E6E1] dark:border-zinc-800 text-xs">
                  <span className="text-zinc-500">Host: <strong>{sch.hostName}</strong></span>
                  <button
                    onClick={() => {
                      setScheduledList((prev) =>
                        prev.map((s) => (s.id === sch.id ? { ...s, reminded: !s.reminded } : s)),
                      );
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      sch.reminded ? 'bg-emerald-500/10 text-emerald-600' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {sch.reminded ? '✓ Reminder Set' : 'Set Live Reminder'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Go Live Modal */}
      {goLiveOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold">
              {isBusinessMeeting ? 'Start Business Video Conference' : 'Start Live Broadcast'}
            </h3>
            <form onSubmit={handleGoLive} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Session Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Q4 Growth & Creator Studio Roadmap"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as any)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none font-semibold"
                  >
                    {VIDEO_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Camera / Source</label>
                  <label className="flex items-center gap-2 h-10 px-3 bg-[#F4F4F0] dark:bg-zinc-900 rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useCamera}
                      onChange={(e) => setUseCamera(e.target.checked)}
                      className="accent-[#E5484D]"
                    />
                    <span>Device Camera & Mic</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="font-semibold block mb-1">Direct HTTPS HLS / MP4 Stream URL (Optional)</label>
                <input
                  type="text"
                  value={streamUrl}
                  onChange={(e) => setStreamUrl(e.target.value)}
                  placeholder="https://... (leave empty for live camera)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                />
              </div>

              <div className="p-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 space-y-2">
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Enable Live Shopping Showcase integration</span>
                  <input
                    type="checkbox"
                    checked={showPinnedShop}
                    onChange={(e) => setShowPinnedShop(e.target.checked)}
                    className="accent-[#E5484D]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Age-Appropriate Safety Controls (Family friendly)</span>
                  <input
                    type="checkbox"
                    checked={!ageRestricted}
                    onChange={(e) => setAgeRestricted(!e.target.checked)}
                    className="accent-[#E5484D]"
                  />
                </label>
              </div>

              {error && <p className="text-red-600">{error}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setGoLiveOpen(false)}
                  className="px-4 py-2 text-zinc-500 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-xl bg-[#E5484D] text-white font-semibold hover:bg-[#D13A3F] cursor-pointer"
                >
                  {busy ? 'Starting...' : 'Go Live Now'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ReportModal target={reportTarget} onClose={() => setReportTarget(null)} />
    </div>
  );
}

function UserIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
    </svg>
  );
}
