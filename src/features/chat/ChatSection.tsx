import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Film,
  Image as ImageIcon,
  MessageSquarePlus,
  Mic,
  Send,
  Square,
  Users,
  X,
} from 'lucide-react';
import { Avatar, MediaImage } from '../../components/ui/MediaThumb';
import { useAuth } from '../../context/AuthContext';
import { uploadMediaFile } from '../../services/mediaService';
import {
  createConversation,
  getPublicProfile,
  listPublicProfiles,
  markConversationRead,
  sendChatMessage,
  subscribeConversationMembers,
  subscribeMessages,
} from '../../services/socialService';
import {
  LIMITS,
  type AppSection,
  type ChatMessageItem,
  type ConversationItem,
  type ConversationMember,
  type UserProfile,
} from '../../types/models';
import { formatRelativeTime, formatTimeShort, isSafeMediaUrl } from '../../utils/format';

interface ChatSectionProps {
  focusConversationId?: string | null;
  onClearFocus?: () => void;
  onOpenSection: (section: AppSection, focusId?: string) => void;
}

export function ChatSection({ focusConversationId, onClearFocus, onOpenSection }: ChatSectionProps) {
  const { user, profile, conversations, requireAuth } = useAuth();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [members, setMembers] = useState<ConversationMember[]>([]);
  const [peerProfile, setPeerProfile] = useState<UserProfile | null>(null);
  const [text, setText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [attachMode, setAttachMode] = useState<'none' | 'image' | 'video' | 'audio'>('none');
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (focusConversationId) {
      setActiveId(focusConversationId);
      onClearFocus?.();
    }
  }, [focusConversationId, onClearFocus]);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeId) || null,
    [conversations, activeId],
  );

  // Real-time messages & members subscription
  useEffect(() => {
    if (!activeConv || !user?.uid) {
      setMessages([]);
      setMembers([]);
      setPeerProfile(null);
      return;
    }
    void markConversationRead(activeConv.id, user.uid);
    const unsubMsg = subscribeMessages(activeConv.id, (list) => {
      setMessages(list);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    });
    const unsubMem = subscribeConversationMembers(activeConv.id, setMembers);

    if (activeConv.type === 'direct') {
      const peerId = activeConv.memberIds.find((id) => id !== user.uid);
      if (peerId) {
        getPublicProfile(peerId)
          .then(setPeerProfile)
          .catch(() => setPeerProfile(null));
      } else {
        setPeerProfile(null);
      }
    } else {
      setPeerProfile(null);
    }

    return () => {
      unsubMsg();
      unsubMem();
    };
  }, [activeConv?.id, user?.uid]);

  const handleMediaUpload = async (file: File | null | undefined, kind: 'image' | 'video') => {
    if (!file || !profile) return;
    setError('');
    setUploadPct(0);
    try {
      const res = await uploadMediaFile(file, 'chat', profile.uid, setUploadPct);
      if (kind === 'video') {
        setVideoUrl(res.url);
        setImageUrl('');
        setAttachMode('video');
      } else {
        setImageUrl(res.url);
        setVideoUrl('');
        setAttachMode('image');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadPct(null);
    }
  };

  const stopRecordingTimer = () => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopRecordingTimer();
      mediaRecorderRef.current?.stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const startVoiceRecording = async () => {
    if (!requireAuth() || !profile) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Voice recording is not supported in this browser. Paste an HTTPS audio URL instead.');
      setAttachMode('audio');
      return;
    }
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recordChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stopRecordingTimer();
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        setRecordSec(0);
        const blob = new Blob(recordChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 256) return;
        const ext = blob.type.includes('mp4') ? 'm4a' : 'webm';
        const file = new File([blob], `voice_${Date.now()}.${ext}`, { type: blob.type });
        setUploadPct(0);
        try {
          const res = await uploadMediaFile(file, 'chat', profile.uid, setUploadPct);
          setAudioUrl(res.url);
          setImageUrl('');
          setVideoUrl('');
          setAttachMode('audio');
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not upload voice note.');
          setAttachMode('audio');
        } finally {
          setUploadPct(null);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSec(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSec((s) => {
          if (s >= 119) {
            recorder.stop();
            return 120;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setError('Microphone permission denied. Allow mic access or paste an HTTPS audio URL.');
      setAttachMode('audio');
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!requireAuth() || !profile || !activeConv) return;
    const trimmedText = text.trim();
    const trimmedImg = imageUrl.trim();
    const trimmedVid = videoUrl.trim();
    const trimmedAud = audioUrl.trim();
    if (!trimmedText && !trimmedImg && !trimmedVid && !trimmedAud) return;
    if (!isSafeMediaUrl(trimmedImg) || !isSafeMediaUrl(trimmedVid) || !isSafeMediaUrl(trimmedAud)) {
      setError('Enter a valid HTTPS media URL.');
      return;
    }
    setSending(true);
    setError('');
    try {
      await sendChatMessage(activeConv, profile, {
        type: trimmedAud ? 'audio' : trimmedVid ? 'video' : trimmedImg ? 'image' : 'text',
        text: trimmedText,
        imageUrl: trimmedImg,
        videoUrl: trimmedVid,
        audioUrl: trimmedAud,
      });
      setText('');
      setImageUrl('');
      setVideoUrl('');
      setAudioUrl('');
      setAttachMode('none');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setSending(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#111110] dark:text-zinc-100">
          DIEUDONNE Chat
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Private messages, group chats, photo & video sharing, online status, and live notifications.
        </p>
        <button
          onClick={() => requireAuth()}
          className="px-5 py-2.5 rounded-xl bg-[#E5484D] text-white text-sm font-semibold hover:bg-[#D13A3F] cursor-pointer"
        >
          Sign in to open Chat
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-0 lg:px-6 lg:py-5 h-[calc(100vh-116px)] lg:h-[calc(100vh-64px)]">
      <div className="h-full flex bg-white dark:bg-[#141417] lg:border lg:border-[#E6E6E1] lg:dark:border-zinc-800 lg:rounded-2xl overflow-hidden">
        {/* Conversation List Pane */}
        <aside
          className={`${
            activeConv ? 'hidden lg:flex' : 'flex'
          } w-full lg:w-80 xl:w-96 flex-col border-r border-[#E6E6E1] dark:border-zinc-800 shrink-0`}
        >
          <div className="flex items-center justify-between px-4 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800">
            <h1 className="font-display text-lg font-bold text-[#111110] dark:text-zinc-100">
              Chat
            </h1>
            <button
              onClick={() => {
                if (requireAuth()) setNewChatOpen(true);
              }}
              aria-label="New conversation"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] cursor-pointer"
            >
              <MessageSquarePlus className="w-4 h-4" />
              New
            </button>
          </div>

          <div className="flex-1 overflow-y-auto">
            {conversations.length === 0 ? (
              <div className="p-6 text-center space-y-3">
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  No conversations yet. Start a private chat or create a group.
                </p>
                <button
                  onClick={() => setNewChatOpen(true)}
                  className="px-4 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                >
                  Start a Conversation
                </button>
              </div>
            ) : (
              conversations.map((conv) => {
                const isSelected = conv.id === activeId;
                return (
                  <button
                    key={conv.id}
                    onClick={() => setActiveId(conv.id)}
                    className={`w-full flex items-center gap-3 px-4 py-3.5 border-b border-[#F0F0EC] dark:border-zinc-800/70 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#F7F7F5] dark:bg-zinc-900'
                        : 'hover:bg-[#FAFAF8] dark:hover:bg-zinc-900/50'
                    }`}
                  >
                    <Avatar src={conv.avatarUrl} name={conv.title || 'Chat'} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100 truncate">
                          {conv.title}
                        </span>
                        <span className="text-[11px] font-mono-num text-zinc-400 shrink-0">
                          {formatTimeShort(conv.lastMessageAt)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {conv.type === 'group' && <Users className="w-3 h-3 shrink-0" />}
                        <span className="truncate">{conv.lastMessageText}</span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Active Conversation Pane */}
        <main className={`${activeConv ? 'flex' : 'hidden lg:flex'} flex-1 flex-col min-w-0`}>
          {!activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-2">
              <h2 className="font-display text-lg font-bold text-[#111110] dark:text-zinc-100">
                Select a conversation
              </h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-xs">
                Choose a thread on the left or start a new private or group chat.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 px-4 py-3 border-b border-[#E6E6E1] dark:border-zinc-800 shrink-0">
                <button
                  onClick={() => setActiveId(null)}
                  aria-label="Back to chats"
                  className="lg:hidden w-9 h-9 rounded-full flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="relative shrink-0">
                  <Avatar src={activeConv.avatarUrl} name={activeConv.title} size="sm" />
                  {peerProfile?.isOnline && !peerProfile?.hideOnlineStatus && (
                    <span
                      title="Online now"
                      className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#141417]"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100 truncate">
                    {activeConv.title}
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                    {activeConv.type === 'group'
                      ? `${members.length || activeConv.memberIds.length} members`
                      : peerProfile?.hideOnlineStatus
                        ? 'Direct message'
                        : peerProfile?.isOnline
                          ? 'Online'
                          : peerProfile?.lastSeenAt
                            ? `Last seen ${formatRelativeTime(peerProfile.lastSeenAt)}`
                            : 'Direct message'}
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-[#F7F7F5] dark:bg-[#0E0E11]">
                {messages.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center py-8">
                    No messages yet. Say hello.
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderId === user.uid;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} animate-fade-in`}
                      >
                        {!isMine && activeConv.type === 'group' && (
                          <span className="text-[11px] font-semibold text-zinc-500 mb-1 px-1">
                            {msg.senderName}
                          </span>
                        )}
                        <div
                          className={`max-w-[80%] sm:max-w-[68%] rounded-2xl overflow-hidden ${
                            isMine
                              ? 'bg-[#111110] dark:bg-[#E5484D] text-white'
                              : 'bg-white dark:bg-[#19191E] text-[#111110] dark:text-zinc-100 border border-[#E6E6E1] dark:border-zinc-800'
                          }`}
                        >
                          {msg.type === 'share' && msg.shareSection && (
                            <button
                              onClick={() =>
                                onOpenSection(
                                  msg.shareSection as AppSection,
                                  msg.shareRefId || undefined,
                                )
                              }
                              className="block w-full text-left border-b border-white/15 hover:opacity-90 cursor-pointer"
                            >
                              {msg.imageUrl && (
                                <MediaImage
                                  src={msg.imageUrl}
                                  alt={msg.shareTitle || 'Shared item'}
                                  className="w-full max-h-44"
                                />
                              )}
                              <div className="px-3.5 py-2">
                                <div className="text-[10px] uppercase tracking-wide opacity-75">
                                  {msg.shareSection}
                                </div>
                                <div className="text-xs font-semibold line-clamp-1">
                                  {msg.shareTitle}
                                </div>
                              </div>
                            </button>
                          )}

                          {msg.type === 'image' && msg.imageUrl && (
                            <MediaImage
                              src={msg.imageUrl}
                              alt={msg.text || 'Shared image'}
                              className="w-full max-h-64"
                            />
                          )}

                          {msg.type === 'video' && msg.videoUrl && (
                            <video
                              src={msg.videoUrl}
                              controls
                              playsInline
                              className="w-full max-h-72 bg-black"
                            />
                          )}

                          {msg.type === 'audio' && msg.audioUrl && (
                            <div className="px-3 pt-2.5 pb-1.5 min-w-[210px]">
                              <div className="text-[10px] uppercase tracking-wider opacity-75 mb-1 flex items-center gap-1">
                                <Mic className="w-3 h-3" />
                                Voice note
                              </div>
                              <audio src={msg.audioUrl} controls preload="metadata" className="w-full h-9" />
                            </div>
                          )}

                          {msg.text && (
                            <p className="px-3.5 py-2.5 text-sm leading-relaxed break-words">
                              {msg.text}
                            </p>
                          )}
                        </div>
                        <span className="text-[10px] font-mono-num text-zinc-400 mt-1 px-1">
                          {formatTimeShort(msg.createdAt)}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={endRef} />
              </div>

              <form
                onSubmit={handleSend}
                className="p-3 border-t border-[#E6E6E1] dark:border-zinc-800 bg-white dark:bg-[#141417] space-y-2 shrink-0"
              >
                {attachMode !== 'none' && (
                  <div className="flex items-center gap-2">
                    {attachMode === 'audio' && audioUrl && audioUrl.startsWith('http') ? (
                      <div className="flex-1 flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900">
                        <audio src={audioUrl} controls className="w-full h-8" />
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={
                          attachMode === 'video'
                            ? videoUrl
                            : attachMode === 'audio'
                              ? audioUrl
                              : imageUrl
                        }
                        onChange={(e) =>
                          attachMode === 'video'
                            ? setVideoUrl(e.target.value)
                            : attachMode === 'audio'
                              ? setAudioUrl(e.target.value)
                              : setImageUrl(e.target.value)
                        }
                        placeholder={
                          attachMode === 'video'
                            ? 'Direct MP4 video HTTPS URL'
                            : attachMode === 'audio'
                              ? 'Direct audio HTTPS URL (voice note)'
                              : 'Image HTTPS URL'
                        }
                        className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setImageUrl('');
                        setVideoUrl('');
                        setAudioUrl('');
                        setAttachMode('none');
                      }}
                      className="p-1.5 text-zinc-400 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {recording && (
                  <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#E5484D]/10 text-[#E5484D] text-xs font-semibold">
                    <span className="inline-flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[#E5484D] animate-pulse" />
                      Recording voice note · {recordSec}s
                    </span>
                    <button type="button" onClick={stopVoiceRecording} className="underline cursor-pointer">
                      Stop & attach
                    </button>
                  </div>
                )}

                {uploadPct !== null && (
                  <p className="text-xs text-zinc-500 font-mono-num">Uploading {uploadPct}%</p>
                )}
                {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

                <div className="flex items-center gap-1.5 sm:gap-2">
                  <label
                    aria-label="Attach image"
                    className="w-10 h-10 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 flex items-center justify-center cursor-pointer hover:text-[#E5484D] shrink-0"
                  >
                    <ImageIcon className="w-4 h-4" />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleMediaUpload(e.target.files?.[0], 'image')}
                    />
                  </label>
                  <label
                    aria-label="Attach video"
                    className="w-10 h-10 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 flex items-center justify-center cursor-pointer hover:text-[#E5484D] shrink-0"
                  >
                    <Film className="w-4 h-4" />
                    <input
                      type="file"
                      accept="video/*"
                      className="hidden"
                      onChange={(e) => void handleMediaUpload(e.target.files?.[0], 'video')}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => (recording ? stopVoiceRecording() : void startVoiceRecording())}
                    aria-label={recording ? 'Stop recording' : 'Record voice message'}
                    title={recording ? 'Stop recording' : 'Record voice message'}
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                      recording
                        ? 'bg-[#E5484D] text-white'
                        : 'bg-[#F4F4F0] dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:text-[#E5484D]'
                    }`}
                  >
                    {recording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>
                  <input
                    type="text"
                    maxLength={LIMITS.chatMessage}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Type a message..."
                    className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm text-[#111110] dark:text-zinc-100 placeholder:text-zinc-500 outline-none"
                  />
                  <button
                    type="submit"
                    disabled={
                      sending ||
                      recording ||
                      uploadPct !== null ||
                      (!text.trim() && !imageUrl.trim() && !videoUrl.trim() && !audioUrl.trim())
                    }
                    aria-label="Send message"
                    className="w-10 h-10 rounded-xl bg-[#E5484D] text-white flex items-center justify-center hover:bg-[#D13A3F] disabled:opacity-40 shrink-0 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              </form>
            </>
          )}
        </main>
      </div>

      {newChatOpen && (
        <NewChatModal
          onClose={() => setNewChatOpen(false)}
          onCreated={(conv) => {
            setActiveId(conv.id);
            setNewChatOpen(false);
          }}
        />
      )}
    </div>
  );
}

function NewChatModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (conv: ConversationItem) => void;
}) {
  const { profile } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [mode, setMode] = useState<'direct' | 'group'>('direct');
  const [groupTitle, setGroupTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    listPublicProfiles(30)
      .then((list) => setUsers(list.filter((u) => u.uid !== profile?.uid)))
      .catch(() => {});
  }, [profile?.uid]);

  const toggleUser = (uid: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (mode === 'direct') {
        next.clear();
        next.add(uid);
      } else {
        if (next.has(uid)) next.delete(uid);
        else if (next.size < LIMITS.maxGroupMembers - 1) next.add(uid);
      }
      return next;
    });
  };

  const handleCreate = async () => {
    if (!profile) return;
    const chosen = users.filter((u) => selected.has(u.uid));
    if (mode === 'group' && !groupTitle.trim()) {
      setError('Enter a group name.');
      return;
    }
    if (mode === 'direct' && chosen.length === 0) {
      setError('Select someone to message.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const conv = await createConversation(profile, {
        type: mode,
        title: mode === 'group' ? groupTitle.trim() : chosen[0]?.displayName || 'Chat',
        members: chosen,
      });
      onCreated(conv);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create conversation.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-xl animate-fade-in">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E6E6E1] dark:border-zinc-800">
          <h2 className="font-display text-base font-bold">New Conversation</h2>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex p-1 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900">
            <button
              onClick={() => {
                setMode('direct');
                setSelected(new Set());
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
                mode === 'direct' ? 'bg-white dark:bg-zinc-800 shadow-xs' : 'text-zinc-500'
              }`}
            >
              Direct Chat
            </button>
            <button
              onClick={() => setMode('group')}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
                mode === 'group' ? 'bg-white dark:bg-zinc-800 shadow-xs' : 'text-zinc-500'
              }`}
            >
              Group Chat
            </button>
          </div>

          {mode === 'group' && (
            <input
              type="text"
              maxLength={LIMITS.chatTitle}
              value={groupTitle}
              onChange={(e) => setGroupTitle(e.target.value)}
              placeholder="Group name (e.g., Film Crew)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none"
            />
          )}

          <div className="max-h-60 overflow-y-auto space-y-1">
            {users.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4 text-center">
                {mode === 'group'
                  ? 'You can create a group now and invite members when they join.'
                  : 'No other members have signed in yet. Try creating a Group Chat or share the app link!'}
              </p>
            ) : (
              users.map((u) => {
                const isSelected = selected.has(u.uid);
                return (
                  <button
                    key={u.uid}
                    onClick={() => toggleUser(u.uid)}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#E5484D]/10 border border-[#E5484D]'
                        : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-transparent'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <Avatar src={u.avatarUrl} name={u.displayName} size="sm" />
                      {u.isOnline && (
                        <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#141417]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold truncate">{u.displayName}</div>
                      <div className="text-xs text-zinc-500 truncate">
                        @{u.handle} {u.isOnline ? '· Online' : ''}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

          <button
            onClick={handleCreate}
            disabled={busy}
            className="w-full py-2.5 rounded-xl bg-[#E5484D] text-white text-sm font-semibold hover:bg-[#D13A3F] disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Creating...' : mode === 'group' ? 'Create Group' : 'Start Chat'}
          </button>
        </div>
      </div>
    </div>
  );
}
