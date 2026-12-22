import { useState } from 'react';
import { Check, Copy, MessageCircle, Share2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { createPost, sendChatMessage } from '../../services/socialService';
import type { ConversationItem, SharePayload } from '../../types/models';
import { Avatar } from './MediaThumb';

interface ShareModalProps {
  payload: SharePayload | null;
  onClose: () => void;
  onShared?: () => void;
}

export function ShareModal({ payload, onClose, onShared }: ShareModalProps) {
  const { profile, conversations, requireAuth } = useAuth();
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState('');

  if (!payload) return null;

  const handleCopyLink = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}#${payload.section}/${payload.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setStatusMessage('Copy link unavailable in this browser context.');
    }
  };

  const handleRepostToSocial = async () => {
    if (!requireAuth() || !profile) return;
    setBusyId('repost');
    setStatusMessage('');
    try {
      await createPost(profile, {
        text: note.trim() || `Shared from ${payload.section}`,
        visibility: 'public',
        shared: payload,
      });
      setStatusMessage('Shared to your Social feed.');
      setNote('');
      onShared?.();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Could not share post.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSendToChat = async (conv: ConversationItem) => {
    if (!requireAuth() || !profile) return;
    setBusyId(conv.id);
    setStatusMessage('');
    try {
      await sendChatMessage(conv, profile, {
        type: 'share',
        text: note.trim() || payload.title,
        share: payload,
      });
      setStatusMessage(`Sent to ${conv.title}.`);
      onShared?.();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Could not send to chat.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E6E6E1] dark:border-zinc-800">
          <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
            Share
          </h2>
          <button
            onClick={onClose}
            aria-label="Close share dialog"
            className="w-9 h-9 rounded-full flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="text-sm text-zinc-600 dark:text-zinc-300 line-clamp-2 font-medium">
            {payload.title}
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Add a note (optional)"
            maxLength={240}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-transparent focus:border-[#E5484D] text-sm text-[#111110] dark:text-zinc-100 placeholder:text-zinc-500 outline-none"
          />

          <div className="flex gap-2">
            <button
              onClick={handleRepostToSocial}
              disabled={busyId !== null}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#E5484D] text-white text-sm font-semibold hover:bg-[#D13A3F] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Share2 className="w-4 h-4" />
              {busyId === 'repost' ? 'Sharing...' : 'Share to Social'}
            </button>
            <button
              onClick={handleCopyLink}
              className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-sm font-semibold text-[#111110] dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied' : 'Copy Link'}
            </button>
          </div>

          <div className="pt-2 border-t border-[#E6E6E1] dark:border-zinc-800">
            <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-3">
              Send to a chat
            </div>
            {conversations.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 py-2">
                {profile
                  ? 'No conversations yet. Start a chat from the Chat tab to send items directly.'
                  : 'Sign in to send items to your chats.'}
              </p>
            ) : (
              <div className="space-y-1">
                {conversations.slice(0, 8).map((conv) => (
                  <button
                    key={conv.id}
                    onClick={() => handleSendToChat(conv)}
                    disabled={busyId !== null}
                    className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-left cursor-pointer"
                  >
                    <Avatar src={conv.avatarUrl} name={conv.title || 'Chat'} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-[#111110] dark:text-zinc-100 truncate">
                        {conv.title}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        {conv.type === 'group' ? 'Group chat' : 'Direct message'}
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[#E5484D] flex items-center gap-1 shrink-0">
                      <MessageCircle className="w-3.5 h-3.5" />
                      {busyId === conv.id ? 'Sending' : 'Send'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {statusMessage && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {statusMessage}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
