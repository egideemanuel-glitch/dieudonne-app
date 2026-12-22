import { useEffect, useState, type FormEvent } from 'react';
import { Send, Trash2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  addComment,
  deleteContentItem,
  listComments,
  type ContentCollection,
} from '../../services/socialService';
import { LIMITS, type CommentItem } from '../../types/models';
import { formatRelativeTime } from '../../utils/format';
import { Avatar } from './MediaThumb';

interface CommentsPanelProps {
  collection: ContentCollection;
  itemId: string;
  ownerUid: string;
  inline?: boolean;
  onClose?: () => void;
  onCountChange?: (delta: number) => void;
}

export function CommentsPanel({
  collection,
  itemId,
  ownerUid,
  inline = false,
  onClose,
  onCountChange,
}: CommentsPanelProps) {
  const { user, profile, requireAuth } = useAuth();
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!user) {
      setComments([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    listComments(collection, itemId)
      .then((list) => {
        if (active) setComments(list);
      })
      .catch(() => {
        if (active) setError('Could not load comments right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [collection, itemId, user]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!requireAuth() || !profile) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    setSubmitting(true);
    setError('');
    try {
      const created = await addComment(collection, itemId, ownerUid, profile, trimmed);
      setComments((prev) => [created, ...prev]);
      setText('');
      onCountChange?.(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post comment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    try {
      await deleteContentItem(`${collection}/${itemId}/comments` as ContentCollection, commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch {
      setError('Could not remove comment.');
    }
  };

  return (
    <div
      className={
        inline
          ? 'space-y-4'
          : 'flex flex-col h-full bg-white dark:bg-[#141417] text-[#111110] dark:text-zinc-100'
      }
    >
      {!inline && (
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 shrink-0">
          <h3 className="font-display text-sm font-bold">
            Comments <span className="font-mono-num text-zinc-500 font-normal ml-1">{comments.length}</span>
          </h3>
          {onClose && (
            <button
              onClick={onClose}
              aria-label="Close comments"
              className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className={`flex items-center gap-2 ${inline ? '' : 'px-4 pt-3 shrink-0'}`}>
        <Avatar src={profile?.avatarUrl} name={profile?.displayName || 'Guest'} size="sm" />
        <input
          type="text"
          value={text}
          maxLength={LIMITS.commentText}
          onChange={(e) => setText(e.target.value)}
          placeholder={user ? 'Write a comment...' : 'Sign in to join the conversation'}
          className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-transparent focus:border-[#E5484D] text-sm text-[#111110] dark:text-zinc-100 placeholder:text-zinc-500 outline-none"
        />
        <button
          type="submit"
          disabled={submitting || !text.trim()}
          aria-label="Post comment"
          className="w-10 h-10 rounded-xl bg-[#E5484D] text-white flex items-center justify-center hover:bg-[#D13A3F] disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>

      {error && <p className={`text-xs text-red-600 dark:text-red-400 ${inline ? '' : 'px-4 pt-2'}`}>{error}</p>}

      <div className={inline ? 'space-y-3 pt-1' : 'flex-1 overflow-y-auto px-4 py-3 space-y-3'}>
        {!user ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400 py-4">
            Sign in with your DIEUDONNE account to read and post comments.
          </p>
        ) : loading ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400 py-4">Loading comments...</p>
        ) : comments.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400 py-4">No comments yet. Start the discussion.</p>
        ) : (
          comments.map((c) => (
            <div key={c.id} className="flex items-start gap-2.5 group">
              <Avatar src={c.authorAvatar} name={c.authorName} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-[#111110] dark:text-zinc-100 truncate">
                    {c.authorName}
                  </span>
                  <span className="text-zinc-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-zinc-500 dark:text-zinc-400 shrink-0">
                    {formatRelativeTime(c.createdAt)}
                  </span>
                </div>
                <p className="text-sm text-zinc-700 dark:text-zinc-300 mt-0.5 break-words leading-relaxed">
                  {c.text}
                </p>
              </div>
              {profile?.uid === c.authorId && (
                <button
                  onClick={() => handleDelete(c.id)}
                  aria-label="Delete comment"
                  className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-zinc-400 hover:text-red-500 transition-opacity cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
