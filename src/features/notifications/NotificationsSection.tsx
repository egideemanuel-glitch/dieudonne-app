import { Bell, ArrowLeft, CheckCheck, ShieldCheck, Heart, MessageSquare, Video, UserPlus } from 'lucide-react';
import { Avatar } from '../../components/ui/MediaThumb';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { markAllNotificationsRead, markNotificationRead } from '../../services/socialService';
import type { AppSection } from '../../types/models';
import { formatRelativeTime } from '../../utils/format';

interface NotificationsSectionProps {
  onOpenSection: (section: AppSection, focusId?: string) => void;
  onBack?: () => void;
}

export function NotificationsSection({ onOpenSection, onBack }: NotificationsSectionProps) {
  const { user, profile, notifications, unreadNotificationsCount } = useAuth();
  const { t } = useLanguage();

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold">Notification Center</h1>
        <p className="text-sm text-zinc-500">Sign in to view your real-time notifications.</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 space-y-6 animate-fade-in">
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
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#111110] dark:text-zinc-100 flex items-center gap-2">
              <Bell className="w-6 h-6 text-[#E5484D]" /> Notification Center
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Likes, comments, new subscribers, messages, video uploads, and security updates.
            </p>
          </div>
        </div>

        {unreadNotificationsCount > 0 && (
          <button
            onClick={() => markAllNotificationsRead(user.uid, notifications)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E5484D]/10 text-[#E5484D] text-xs font-semibold hover:bg-[#E5484D]/20 cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" />
            Mark all as read
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="py-16 text-center bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-3">
          <Bell className="w-10 h-10 mx-auto text-zinc-300 dark:text-zinc-700" />
          <h2 className="font-display text-base font-bold">No notifications yet</h2>
          <p className="text-xs text-zinc-500 max-w-sm mx-auto">
            When creators upload videos, friends message you, or members like your posts, notifications appear here.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl divide-y divide-[#E6E6E1] dark:divide-zinc-800">
          {notifications.map((n) => (
            <button
              key={n.id}
              onClick={() => {
                if (!n.read) void markNotificationRead(user.uid, n.id);
                onOpenSection(n.targetSection, n.targetId || undefined);
              }}
              className={`w-full flex items-center gap-4 p-4 text-start hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors cursor-pointer ${
                n.read ? 'opacity-70' : ''
              }`}
            >
              <Avatar src={n.actorAvatar} name={n.actorName} size="md" />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-[#111110] dark:text-zinc-100">
                  <span className="font-bold">{n.actorName}</span> {n.text}
                </p>
                <p className="text-xs text-zinc-500 mt-1 font-mono-num">{formatRelativeTime(n.createdAt)}</p>
              </div>
              {!n.read && (
                <span className="w-2.5 h-2.5 rounded-full bg-[#E5484D] shrink-0" aria-label="Unread notification" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
