import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ExternalLink, Flag, Megaphone, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { recordAdClick, recordAdImpression, submitAdComplaint } from '../../services/ecosystemService';
import { AD_REJECTION_LABELS, type AdCampaignItem, type AdRejectionCategory } from '../../types/models';
import { isSafeMediaUrl } from '../../utils/format';
import { MediaImage } from './MediaThumb';

interface SponsoredAdCardProps {
  ad: AdCampaignItem;
  variant?: 'post' | 'video';
}

export function SponsoredAdCard({ ad, variant = 'post' }: SponsoredAdCardProps) {
  const { profile, requireAuth } = useAuth();
  const { t } = useLanguage();
  const impressedRef = useRef<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportCat, setReportCat] = useState<AdRejectionCategory>('scam');
  const [reportText, setReportText] = useState('');
  const [reportDone, setReportDone] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);

  const isVideoMedia =
    ad.mediaType === 'video' || (Boolean(ad.mediaUrl) && /\.(mp4|webm|mov)(\?|$)/i.test(ad.mediaUrl || ''));

  useEffect(() => {
    if (impressedRef.current !== ad.id) {
      impressedRef.current = ad.id;
      void recordAdImpression(ad.id);
    }
  }, [ad.id]);

  const safeTargetUrl = ad.targetUrl && /^https?:\/\//i.test(ad.targetUrl) ? ad.targetUrl : null;

  const handleClick = () => {
    void recordAdClick(ad.id);
  };

  const handleReportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!requireAuth() || !profile) return;
    if (reportText.trim().length < 3) return;
    setReportBusy(true);
    try {
      await submitAdComplaint({
        campaignId: ad.id,
        campaignTitle: ad.title,
        reporter: profile,
        category: reportCat,
        details: reportText,
      });
      setReportDone(true);
      setReportText('');
      setTimeout(() => {
        setReportOpen(false);
        setReportDone(false);
      }, 1400);
    } finally {
      setReportBusy(false);
    }
  };

  const reportModal = reportOpen && (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <form
        onSubmit={handleReportSubmit}
        className="w-full max-w-sm bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-3"
      >
        <div className="flex items-center justify-between">
          <h4 className="font-display text-sm font-bold">Report Advertisement</h4>
          <button
            type="button"
            onClick={() => setReportOpen(false)}
            className="p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {reportDone ? (
          <p className="text-xs text-emerald-700 dark:text-emerald-400 py-3">
            Thank you. Your report has been sent to the safety team for review.
          </p>
        ) : (
          <>
            <select
              value={reportCat}
              onChange={(e) => setReportCat(e.target.value as AdRejectionCategory)}
              className="w-full px-3 py-2 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
            >
              {Object.entries(AD_REJECTION_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <textarea
              value={reportText}
              onChange={(e) => setReportText(e.target.value)}
              rows={3}
              required
              minLength={3}
              placeholder="Briefly describe the issue with this advertisement..."
              className="w-full px-3 py-2 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none resize-none"
            />
            <button
              type="submit"
              disabled={reportBusy}
              className="w-full py-2 rounded-xl bg-[#E5484D] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {reportBusy ? 'Sending…' : 'Submit Ad Report'}
            </button>
          </>
        )}
      </form>
    </div>
  );

  if (variant === 'video') {
    return (
      <article className="bg-white dark:bg-[#141417] border border-amber-300/60 dark:border-amber-700/40 rounded-2xl overflow-hidden flex flex-col">
        {ad.mediaUrl && isSafeMediaUrl(ad.mediaUrl) && (
          <div className="aspect-video w-full bg-zinc-200 dark:bg-zinc-800 relative">
            {isVideoMedia ? (
              <video
                src={ad.mediaUrl}
                playsInline
                muted
                controls
                preload="metadata"
                className="w-full h-full object-contain bg-black"
              />
            ) : (
              <MediaImage src={ad.mediaUrl} alt={ad.title} className="w-full h-full" />
            )}
            <span className="absolute top-2.5 start-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/75 text-amber-300 text-[10px] font-bold uppercase tracking-wider">
              <Megaphone className="w-3 h-3" />
              {t('ads.sponsored')}
            </span>
          </div>
        )}
        <div className="p-3.5 space-y-2 flex-1 flex flex-col">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
            <Megaphone className="w-3 h-3" />
            <span>{t('ads.sponsored')}</span>
            <span aria-hidden="true">·</span>
            <span className="text-zinc-500 truncate">{ad.advertiserName}</span>
            {ad.isTestData && (
              <span className="ms-auto text-[10px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                TEST DATA
              </span>
            )}
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="ms-auto text-zinc-400 hover:text-red-500 cursor-pointer"
              aria-label="Report ad"
              title="Report ad"
            >
              <Flag className="w-3.5 h-3.5" />
            </button>
          </div>
          <h3 className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100 line-clamp-1">
            {ad.title}
          </h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2 flex-1">{ad.copy}</p>
          {safeTargetUrl ? (
            <a
              href={safeTargetUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleClick}
              className="mt-1 w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold hover:opacity-90 cursor-pointer"
            >
              {ad.ctaText || 'Learn More'}
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          ) : (
            <button
              type="button"
              onClick={handleClick}
              className="mt-1 w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold hover:opacity-90 cursor-pointer"
            >
              {ad.ctaText || 'Learn More'}
            </button>
          )}
        </div>
        {reportModal}
      </article>
    );
  }

  return (
    <article className="bg-white dark:bg-[#141417] border border-amber-300/60 dark:border-amber-700/40 rounded-2xl p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-9 h-9 rounded-full bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Megaphone className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100 truncate">
              {ad.advertiserName}
            </div>
            <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
              {t('ads.sponsored')}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {ad.isTestData && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
              TEST DATA
            </span>
          )}
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-red-500 cursor-pointer"
            aria-label="Report ad"
          >
            <Flag className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="space-y-1">
        <h3 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
          {ad.title}
        </h3>
        <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">{ad.copy}</p>
      </div>

      {ad.mediaUrl && isSafeMediaUrl(ad.mediaUrl) && (
        <div className="rounded-xl overflow-hidden bg-zinc-200 dark:bg-zinc-800 max-h-80">
          {isVideoMedia ? (
            <video
              src={ad.mediaUrl}
              playsInline
              muted
              controls
              preload="metadata"
              className="w-full max-h-80 object-contain bg-black"
            />
          ) : (
            <MediaImage src={ad.mediaUrl} alt={ad.title} className="w-full h-full max-h-80" />
          )}
        </div>
      )}

      <div className="flex items-center justify-between pt-1">
        <span className="text-[11px] text-zinc-400">Promoted campaign on DIEUDONNE</span>
        {safeTargetUrl ? (
          <a
            href={safeTargetUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleClick}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] cursor-pointer"
          >
            {ad.ctaText || 'Learn More'}
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        ) : (
          <button
            type="button"
            onClick={handleClick}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] cursor-pointer"
          >
            {ad.ctaText || 'Learn More'}
          </button>
        )}
      </div>
      {reportModal}
    </article>
  );
}
