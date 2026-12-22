import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  DollarSign,
  Eye,
  Heart,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  Scissors,
  Share2,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  Video,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { VerifiedBadge } from '../../components/ui/VerifiedBadge';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { CreatorAppealsPanel } from './CreatorAppealsPanel';
import {
  countUniqueAuthorViews,
  createPayoutRequest,
  evaluateMonetizationOnServer,
  getCreatorWallet,
  getMonetizationApplication,
  getMonetizationConfig,
  listEarningLedgers,
  listPayoutRequests,
  submitIdentityVerificationRequest,
  submitMonetizationApplication,
} from '../../services/platformService';
import {
  deleteContentItem,
  listPublicPosts,
  listPublicShorts,
  listPublicVideos,
} from '../../services/socialService';
import {
  DEFAULT_MONETIZATION_CONFIG,
  LIMITS,
  PAYOUT_METHOD_LABELS,
  type AppSection,
  type CreatorWallet,
  type EarningLedgerItem,
  type IdVerificationMethod,
  type MonetizationApplication,
  type MonetizationConfig,
  type MonetizationEvaluationResult,
  type PayoutMethod,
  type PayoutRequestItem,
  type PostItem,
  type ShortItem,
  type VideoItem,
} from '../../types/models';
import { formatCount, formatRelativeTime } from '../../utils/format';

function formatUsd(cents: number): string {
  return `$${(Math.max(0, cents) / 100).toFixed(2)}`;
}

function ProgressRow({
  label,
  current,
  required,
  passed,
  note,
}: {
  label: string;
  current?: number;
  required?: number;
  passed: boolean;
  note?: string;
}) {
  const hasNumeric = typeof current === 'number' && typeof required === 'number';
  const pct = hasNumeric ? (required! > 0 ? Math.min(100, Math.round((current! / required!) * 100)) : 100) : passed ? 100 : 0;

  return (
    <div className="p-3 rounded-xl bg-[#F4F4F0]/80 dark:bg-zinc-900/70 border border-[#E6E6E1] dark:border-zinc-800 space-y-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-semibold text-[#111110] dark:text-zinc-100 min-w-0">
          {passed ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <XCircle className="w-4 h-4 text-zinc-400 shrink-0" />
          )}
          <span className="truncate">{label}</span>
        </div>
        {hasNumeric ? (
          <span className={`font-mono-num font-bold shrink-0 ${passed ? 'text-emerald-600' : 'text-zinc-600 dark:text-zinc-400'}`}>
            {formatCount(current!)} / {formatCount(required!)} ({pct}%)
          </span>
        ) : (
          <span className={`font-semibold shrink-0 ${passed ? 'text-emerald-600' : 'text-amber-600 dark:text-amber-400'}`}>
            {passed ? 'Satisfied' : 'Pending'}
          </span>
        )}
      </div>
      <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${passed ? 'bg-emerald-600' : 'bg-[#E5484D]'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {note && <p className="text-[11px] text-zinc-500">{note}</p>}
    </div>
  );
}

export function CreatorStudioSection({
  onOpenSection,
}: {
  onOpenSection: (section: AppSection, focusId?: string) => void;
}) {
  const { user, profile, openAuthModal, refreshProfile } = useAuth();
  const { t } = useLanguage();
  const [tab, setTab] = useState<'overview' | 'content' | 'monetization' | 'payouts'>('overview');
  const [loading, setLoading] = useState(true);

  const [myVideos, setMyVideos] = useState<VideoItem[]>([]);
  const [myShorts, setMyShorts] = useState<ShortItem[]>([]);
  const [myPosts, setMyPosts] = useState<PostItem[]>([]);
  const [uniqueDailyViews, setUniqueDailyViews] = useState(0);
  const [config, setConfig] = useState<MonetizationConfig>(DEFAULT_MONETIZATION_CONFIG);
  const [application, setApplication] = useState<MonetizationApplication | null>(null);
  const [wallet, setWallet] = useState<CreatorWallet | null>(null);
  const [ledgers, setLedgers] = useState<EarningLedgerItem[]>([]);
  const [payouts, setPayouts] = useState<PayoutRequestItem[]>([]);
  const [evaluation, setEvaluation] = useState<MonetizationEvaluationResult | null>(null);
  const [evalError, setEvalError] = useState('');

  // Compliance & Identity Verification state
  const [declaredAdult, setDeclaredAdult] = useState(false);
  const [policyAccepted, setPolicyAccepted] = useState(false);
  const [idMethod, setIdMethod] = useState<IdVerificationMethod>('gov_id_provider');
  const [idRefMask, setIdRefMask] = useState('');
  const [kycBusy, setKycBusy] = useState(false);

  // Application form state
  const [appMethod, setAppMethod] = useState<PayoutMethod>('mtn_momo');
  const [appDestination, setAppDestination] = useState('');
  const [appBusy, setAppBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Payout form state
  const [withdrawUsd, setWithdrawUsd] = useState('');
  const [withdrawMethod, setWithdrawMethod] = useState<PayoutMethod>('mtn_momo');
  const [withdrawMask, setWithdrawMask] = useState('');
  const [withdrawBusy, setWithdrawBusy] = useState(false);

  const runServerCheck = async (
    ownedVideos: VideoItem[],
    ownedShorts: ShortItem[],
    ownedPosts: PostItem[],
    uniqViews: number,
    cfg: MonetizationConfig,
    adultFlag: boolean,
    policyFlag: boolean,
  ) => {
    if (!user || !profile) return;
    const totalViews = ownedVideos.reduce((sum, v) => sum + (v.viewsCount || 0), 0);
    const totalLikes =
      ownedVideos.reduce((sum, v) => sum + (v.likesCount || 0), 0) +
      ownedShorts.reduce((sum, s) => sum + (s.likesCount || 0), 0) +
      ownedPosts.reduce((sum, p) => sum + (p.likesCount || 0), 0);
    const totalComments =
      ownedVideos.reduce((sum, v) => sum + (v.commentsCount || 0), 0) +
      ownedShorts.reduce((sum, s) => sum + (s.commentsCount || 0), 0) +
      ownedPosts.reduce((sum, p) => sum + (p.commentsCount || 0), 0);
    const totalShares =
      ownedShorts.reduce((sum, s) => sum + (s.sharesCount || 0), 0) +
      ownedPosts.reduce((sum, p) => sum + (p.sharesCount || 0), 0);
    const photosCount = ownedPosts.filter((p) => Boolean(p.imageUrl)).length;
    const createdMs = profile.createdAt?.toMillis?.() || Date.now();
    const accountAgeDays = Math.max(0, Math.floor((Date.now() - createdMs) / 86_400_000));
    const accountVerified = Boolean(user.emailVerified || user.phoneNumber || profile.isVerifiedCreator);
    const identityVerified = Boolean(profile.identityVerificationStatus === 'verified' && profile.isAge18Verified);

    try {
      const result = await evaluateMonetizationOnServer({
        subscribers: profile.subscribersCount || 0,
        followers: profile.followersCount || 0,
        videosCount: ownedVideos.length + ownedShorts.length,
        photosCount,
        totalViews,
        uniqueDailyViews: Math.max(uniqViews, Math.min(totalViews, uniqViews)),
        likes: totalLikes,
        comments: totalComments,
        shares: totalShares,
        engagementActions: totalLikes + totalComments + totalShares,
        accountAgeDays,
        accountVerified,
        age18Confirmed: adultFlag || Boolean(profile.isAge18Verified),
        identityVerified,
        policyCompliant: policyFlag,
        rules: cfg,
      });
      setEvaluation(result);
      setEvalError('');
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : 'Evaluation unavailable.');
    }
  };

  const reloadData = async () => {
    if (!user?.uid || !profile) return;
    setLoading(true);
    try {
      const [allVideos, allShorts, allPosts, uniqViews, cfg, app, wal, led, pay] = await Promise.all([
        listPublicVideos(100).catch(() => []),
        listPublicShorts(100).catch(() => []),
        listPublicPosts(100).catch(() => []),
        countUniqueAuthorViews(user.uid),
        getMonetizationConfig(),
        getMonetizationApplication(user.uid),
        getCreatorWallet(user.uid),
        listEarningLedgers(user.uid).catch(() => []),
        listPayoutRequests(user.uid).catch(() => []),
      ]);
      const ownedVideos = allVideos.filter((v) => v.authorId === user.uid);
      const ownedShorts = allShorts.filter((s) => s.authorId === user.uid);
      const ownedPosts = allPosts.filter((p) => p.authorId === user.uid);
      setMyVideos(ownedVideos);
      setMyShorts(ownedShorts);
      setMyPosts(ownedPosts);
      setUniqueDailyViews(uniqViews);
      setConfig(cfg);
      setApplication(app);
      setWallet(wal);
      setLedgers(led);
      setPayouts(pay);

      const nextAdult = app?.declaredAdultConfirmed ?? Boolean(profile.isAge18Verified);
      const nextPolicy = app?.policyComplianceAccepted ?? false;
      if (app) {
        setAppMethod(app.payoutMethod);
        setAppDestination(app.payoutDestination);
        setWithdrawMethod(app.payoutMethod);
        setWithdrawMask(app.payoutDestination);
        setDeclaredAdult(nextAdult);
        setPolicyAccepted(nextPolicy);
        if (app.idVerificationMethod) setIdMethod(app.idVerificationMethod);
        if (app.idReferenceMask) setIdRefMask(app.idReferenceMask);
      }

      await runServerCheck(ownedVideos, ownedShorts, ownedPosts, uniqViews, cfg, nextAdult, nextPolicy);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void reloadData();
  }, [user?.uid, profile?.uid]);

  const metrics = useMemo(() => {
    const views = myVideos.reduce((sum, v) => sum + (v.viewsCount || 0), 0);
    const likes =
      myVideos.reduce((sum, v) => sum + (v.likesCount || 0), 0) +
      myShorts.reduce((sum, s) => sum + (s.likesCount || 0), 0) +
      myPosts.reduce((sum, p) => sum + (p.likesCount || 0), 0);
    const comments =
      myVideos.reduce((sum, v) => sum + (v.commentsCount || 0), 0) +
      myShorts.reduce((sum, s) => sum + (s.commentsCount || 0), 0) +
      myPosts.reduce((sum, p) => sum + (p.commentsCount || 0), 0);
    const shares =
      myShorts.reduce((sum, s) => sum + (s.sharesCount || 0), 0) +
      myPosts.reduce((sum, p) => sum + (p.sharesCount || 0), 0);
    const photos = myPosts.filter((p) => Boolean(p.imageUrl)).length;
    const totalEngagement = likes + comments + shares;
    const rate = views > 0 ? ((totalEngagement / views) * 100).toFixed(1) : '0.0';
    return {
      views,
      likes,
      comments,
      shares,
      photos,
      videosTotal: myVideos.length + myShorts.length,
      totalEngagement,
      rate,
    };
  }, [myVideos, myShorts, myPosts]);

  const chartData = useMemo(
    () =>
      myVideos.slice(0, 8).map((v) => ({
        name: v.title.length > 14 ? `${v.title.slice(0, 14)}…` : v.title,
        views: v.viewsCount || 0,
        engagement: (v.likesCount || 0) + (v.commentsCount || 0),
      })),
    [myVideos],
  );

  const monthlyEarnedCents = useMemo(() => {
    const currentMonth = new Date().toISOString().slice(0, 7);
    return ledgers
      .filter((l) => l.status !== 'held_fraud' && (l.period || '').startsWith(currentMonth))
      .reduce((sum, l) => sum + l.netCents, 0);
  }, [ledgers]);

  const passedCount = useMemo(() => {
    if (!evaluation) return 0;
    const c = evaluation.checks;
    return [
      c.age18,
      c.views,
      c.audience,
      c.shares,
      c.likes,
      c.comments,
      c.originalVideos,
      c.originalPhotos,
      c.verifiedAccount,
      c.policyCompliant,
      c.fraudClear,
    ].filter(Boolean).length;
  }, [evaluation]);

  if (!user || !profile) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <BarChart3 className="w-10 h-10 mx-auto text-[#E5484D]" />
        <h1 className="font-display text-2xl font-bold">{t('creator.title')}</h1>
        <p className="text-sm text-zinc-500">
          Sign in to track real views, engagement, creator monetization eligibility, and payouts.
        </p>
        <button
          onClick={openAuthModal}
          className="px-6 py-2.5 rounded-xl bg-[#E5484D] text-white text-sm font-semibold cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleRecheck = async (nextAdult = declaredAdult, nextPolicy = policyAccepted) => {
    await runServerCheck(myVideos, myShorts, myPosts, uniqueDailyViews, config, nextAdult, nextPolicy);
  };

  const handleRequestIdentityVerification = async () => {
    setKycBusy(true);
    setFeedback('');
    try {
      await submitIdentityVerificationRequest(profile.uid);
      await refreshProfile();
      await reloadData();
      setFeedback('Identity & age (18+) verification request submitted for owner review. Do not share raw ID images in chat or posts.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not submit verification request.');
    } finally {
      setKycBusy(false);
    }
  };

  const handleApply = async (e: FormEvent) => {
    e.preventDefault();
    if (!evaluation?.meetsEligibility) {
      setFeedback('All 11 eligibility requirements must be satisfied before submitting an application.');
      return;
    }
    if (!appDestination.trim()) {
      setFeedback('Enter your payout destination.');
      return;
    }
    setAppBusy(true);
    setFeedback('');
    try {
      await submitMonetizationApplication(profile, {
        snapshotViews: metrics.views,
        snapshotVideos: metrics.videosTotal,
        snapshotPhotos: metrics.photos,
        snapshotLikes: metrics.likes,
        snapshotComments: metrics.comments,
        snapshotShares: metrics.shares,
        declaredAdultConfirmed: declaredAdult,
        policyComplianceAccepted: policyAccepted,
        idVerificationMethod: idMethod,
        idReferenceMask: idRefMask.trim() || 'provider-pending',
        payoutMethod: appMethod,
        payoutDestination: appDestination.trim(),
      });
      await refreshProfile();
      await reloadData();
      setFeedback('Monetization application submitted for owner approval.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Application failed.');
    } finally {
      setAppBusy(false);
    }
  };

  const handleWithdraw = async (e: FormEvent) => {
    e.preventDefault();
    const amountCents = Math.round(Number(withdrawUsd) * 100);
    const minCents = Math.round(config.minPayoutUsd * 100);
    const approved = wallet?.approvedBalanceCents || 0;
    if (!Number.isFinite(amountCents) || amountCents < minCents) {
      setFeedback(`Minimum withdrawal is ${formatUsd(minCents)}.`);
      return;
    }
    if (amountCents > approved) {
      setFeedback(`Amount exceeds your approved balance (${formatUsd(approved)}).`);
      return;
    }
    if (!withdrawMask.trim()) {
      setFeedback('Enter your payout destination.');
      return;
    }
    setWithdrawBusy(true);
    setFeedback('');
    try {
      await createPayoutRequest(profile, {
        amountCents,
        payoutMethod: withdrawMethod,
        accountMask: withdrawMask.trim(),
      });
      setWithdrawUsd('');
      await reloadData();
      setFeedback('Withdrawal request submitted for owner approval.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Withdrawal request failed.');
    } finally {
      setWithdrawBusy(false);
    }
  };

  const statusColor =
    profile.monetizationStatus === 'approved'
      ? 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-900 dark:text-emerald-300'
      : profile.monetizationStatus === 'pending'
        ? 'text-amber-700 bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:border-amber-900 dark:text-amber-300'
        : profile.monetizationStatus === 'rejected' || profile.monetizationStatus === 'suspended'
          ? 'text-red-700 bg-red-50 border-red-200 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300'
          : 'text-zinc-700 bg-[#F4F4F0] border-[#E6E6E1] dark:bg-zinc-900 dark:border-zinc-800 dark:text-zinc-300';

  const idStatus = profile.identityVerificationStatus || 'none';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold flex items-center gap-2">
            {t('creator.title')}
            <VerifiedBadge verified={profile.isVerifiedCreator} />
          </h1>
          <p className="text-sm text-zinc-500">{t('creator.subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenSection('studio')}
            className="px-3.5 py-1.5 rounded-xl bg-[#E5484D] hover:bg-[#d63e43] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>Open Video & Audio Studio</span>
          </button>
          <span className={`px-3 py-1.5 rounded-xl border text-xs font-semibold uppercase tracking-wide ${statusColor}`}>
            Monetization: {profile.monetizationStatus || 'not enrolled'}
          </span>
          {evaluation && (
            <span className="px-3 py-1.5 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-mono-num font-bold">
              {passedCount}/11 checks passed
            </span>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[#E6E6E1] dark:border-zinc-800 overflow-x-auto no-scrollbar">
        {(['overview', 'monetization', 'content', 'payouts'] as const).map((item) => (
          <button
            key={item}
            onClick={() => setTab(item)}
            className={`px-4 py-3 text-sm font-semibold border-b-2 capitalize whitespace-nowrap transition-colors cursor-pointer ${
              tab === item
                ? 'border-[#E5484D] text-[#111110] dark:text-white'
                : 'border-transparent text-zinc-500 hover:text-[#111110] dark:hover:text-zinc-200'
            }`}
          >
            {item === 'monetization' ? 'Eligibility & Apply' : item === 'payouts' ? 'Earnings & Payouts' : item}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-xs font-medium">
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-zinc-500">Loading real creator analytics…</div>
      ) : tab === 'overview' ? (
        <div className="space-y-6">
          {/* Complete KPI Grid: Views, Followers, Subscribers, Likes, Shares, Comments, Content, Monthly */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                <Eye className="w-3.5 h-3.5" /> Video Views
              </div>
              <div className="font-mono-num text-2xl font-bold">{formatCount(metrics.views)}</div>
              <div className="text-[11px] text-zinc-500 font-mono-num">
                {formatCount(uniqueDailyViews)} unique daily
              </div>
            </div>
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                <Users className="w-3.5 h-3.5" /> Subscribers
              </div>
              <div className="font-mono-num text-2xl font-bold">{formatCount(profile.subscribersCount || 0)}</div>
              <div className="text-[11px] text-zinc-500">Channel audience</div>
            </div>
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                <UserCheck className="w-3.5 h-3.5" /> Followers
              </div>
              <div className="font-mono-num text-2xl font-bold">{formatCount(profile.followersCount || 0)}</div>
              <div className="text-[11px] text-zinc-500">Social network</div>
            </div>
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                <Heart className="w-3.5 h-3.5" /> Likes
              </div>
              <div className="font-mono-num text-2xl font-bold">{formatCount(metrics.likes)}</div>
              <div className="text-[11px] text-zinc-500 font-mono-num">{metrics.rate}% eng. rate</div>
            </div>
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                <Share2 className="w-3.5 h-3.5" /> Shares
              </div>
              <div className="font-mono-num text-2xl font-bold">{formatCount(metrics.shares)}</div>
              <div className="text-[11px] text-zinc-500">Shorts & posts</div>
            </div>
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                <MessageSquare className="w-3.5 h-3.5" /> Comments
              </div>
              <div className="font-mono-num text-2xl font-bold">{formatCount(metrics.comments)}</div>
              <div className="text-[11px] text-zinc-500">Across all content</div>
            </div>
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                <Video className="w-3.5 h-3.5" /> Original Media
              </div>
              <div className="font-mono-num text-2xl font-bold">
                {metrics.videosTotal} <span className="text-sm font-normal text-zinc-500">vid</span> · {metrics.photos}{' '}
                <span className="text-sm font-normal text-zinc-500">img</span>
              </div>
              <div className="text-[11px] text-zinc-500 flex items-center gap-1">
                <ImageIcon className="w-3 h-3" /> Quality posts tracked
              </div>
            </div>
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                <DollarSign className="w-3.5 h-3.5" /> Approved Balance
              </div>
              <div className="font-mono-num text-2xl font-bold">
                {formatUsd(wallet?.approvedBalanceCents || 0)}
              </div>
              <div className="text-[11px] text-zinc-500 font-mono-num">
                Monthly ledger: {formatUsd(monthlyEarnedCents)}
              </div>
            </div>
          </div>

          {/* Real Performance Chart */}
          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold">Video Performance (Real Database Metrics)</h2>
              <button
                onClick={() => setTab('monetization')}
                className="text-xs font-semibold text-[#E5484D] hover:underline cursor-pointer"
              >
                View 11-point eligibility checklist →
              </button>
            </div>
            {chartData.length === 0 ? (
              <div className="py-10 text-center text-sm text-zinc-500 space-y-3">
                <p>No videos uploaded yet. Publish original videos to start tracking views and eligibility.</p>
                <button
                  onClick={() => onOpenSection('video')}
                  className="px-4 py-2 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold cursor-pointer"
                >
                  Open Video Platform
                </button>
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="views" name="Views" fill="#E5484D" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="engagement" name="Engagement" fill="#18181B" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      ) : tab === 'content' ? (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 font-display text-sm font-bold">
              Your Videos ({myVideos.length})
            </div>
            {myVideos.length === 0 ? (
              <p className="p-6 text-sm text-zinc-500">You have not uploaded any videos yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-zinc-500 border-b border-[#E6E6E1] dark:border-zinc-800">
                    <tr>
                      <th className="py-3 px-5">Title</th>
                      <th className="py-3 px-3">Views</th>
                      <th className="py-3 px-3">Likes</th>
                      <th className="py-3 px-3">Comments</th>
                      <th className="py-3 px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                    {myVideos.map((v) => (
                      <tr key={v.id}>
                        <td className="py-3 px-5 font-medium max-w-xs truncate">{v.title}</td>
                        <td className="py-3 px-3 font-mono-num">{formatCount(v.viewsCount || 0)}</td>
                        <td className="py-3 px-3 font-mono-num">{formatCount(v.likesCount || 0)}</td>
                        <td className="py-3 px-3 font-mono-num">{formatCount(v.commentsCount || 0)}</td>
                        <td className="py-3 px-5 text-right">
                          <button
                            onClick={() =>
                              void deleteContentItem('videos', v.id).then(reloadData)
                            }
                            className="inline-flex items-center gap-1 text-xs text-red-600 hover:underline cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 font-display text-sm font-bold">
                Your Shorts ({myShorts.length})
              </div>
              {myShorts.length === 0 ? (
                <p className="p-6 text-sm text-zinc-500">No Shorts uploaded yet.</p>
              ) : (
                <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                  {myShorts.map((s) => (
                    <div key={s.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{s.caption}</div>
                        <div className="text-xs text-zinc-500 font-mono-num">
                          {formatCount(s.likesCount || 0)} likes · {formatCount(s.commentsCount || 0)} comments · {formatCount(s.sharesCount || 0)} shares
                        </div>
                      </div>
                      <button
                        onClick={() => void deleteContentItem('shorts', s.id).then(reloadData)}
                        className="text-xs text-red-600 hover:underline shrink-0 cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 font-display text-sm font-bold">
                Original Photo Posts ({metrics.photos})
              </div>
              {metrics.photos === 0 ? (
                <p className="p-6 text-sm text-zinc-500">Publish original photos on Social to meet the photography requirement.</p>
              ) : (
                <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                  {myPosts.filter((p) => Boolean(p.imageUrl)).slice(0, 6).map((p) => (
                    <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{p.text || 'Photo post'}</div>
                        <div className="text-xs text-zinc-500 font-mono-num">
                          {formatCount(p.likesCount || 0)} likes · {formatCount(p.commentsCount || 0)} comments · {formatCount(p.sharesCount || 0)} shares
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : tab === 'monetization' ? (
        <div className="space-y-6">
          {/* Transparent 11-Point Automatic Eligibility Checker */}
          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#E5484D]" />
                <div>
                  <h2 className="font-display text-base font-bold">Automatic Eligibility Checker</h2>
                  <p className="text-xs text-zinc-500">
                    All 11 requirements must pass before applying. Thresholds are transparently configured by the platform owner.
                  </p>
                </div>
              </div>
              {evaluation && (
                <span className="font-mono-num text-xs text-zinc-500">
                  Checksum: {evaluation.checksum}
                </span>
              )}
            </div>

            {evalError && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-xs">
                {evalError}
              </div>
            )}

            {evaluation && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <ProgressRow
                    label={`Minimum Age (${config.minAgeYears}+ Verified)`}
                    passed={evaluation.checks.age18}
                    note={
                      idStatus === 'verified' && profile.isAge18Verified
                        ? 'Age 18+ and identity verified by owner.'
                        : idStatus === 'pending'
                          ? 'Verification request is awaiting owner review.'
                          : 'Complete the authorized identity/age verification section below.'
                    }
                  />
                  <ProgressRow
                    label="Eligible Video Views"
                    current={evaluation.progress.views.current}
                    required={evaluation.progress.views.required}
                    passed={evaluation.checks.views}
                    note={`Counted from unique daily view records (${formatCount(evaluation.invalidViewsFlagged)} repeat/invalid filtered).`}
                  />
                  <ProgressRow
                    label="Followers or Subscribers"
                    current={evaluation.progress.audience.current}
                    required={evaluation.progress.audience.required}
                    passed={evaluation.checks.audience}
                    note={`Subscribers: ${formatCount(profile.subscribersCount || 0)} · Followers: ${formatCount(profile.followersCount || 0)}`}
                  />
                  <ProgressRow
                    label="Eligible Shares"
                    current={evaluation.progress.shares.current}
                    required={evaluation.progress.shares.required}
                    passed={evaluation.checks.shares}
                  />
                  <ProgressRow
                    label="Eligible Likes"
                    current={evaluation.progress.likes.current}
                    required={evaluation.progress.likes.required}
                    passed={evaluation.checks.likes}
                  />
                  <ProgressRow
                    label="Eligible Comments"
                    current={evaluation.progress.comments.current}
                    required={evaluation.progress.comments.required}
                    passed={evaluation.checks.comments}
                  />
                  <ProgressRow
                    label="Original High-Quality Videos"
                    current={evaluation.progress.videos.current}
                    required={evaluation.progress.videos.required}
                    passed={evaluation.checks.originalVideos}
                  />
                  <ProgressRow
                    label="Original High-Quality Photographs"
                    current={evaluation.progress.photos.current}
                    required={evaluation.progress.photos.required}
                    passed={evaluation.checks.originalPhotos}
                  />
                  <ProgressRow
                    label="Verified Account"
                    passed={evaluation.checks.verifiedAccount}
                    note={
                      evaluation.checks.verifiedAccount
                        ? 'Verified via email, phone OTP, or creator badge.'
                        : 'Verify your email or phone number in Profile settings.'
                    }
                  />
                  <ProgressRow
                    label="Platform Policy Compliance"
                    passed={evaluation.checks.policyCompliant}
                    note="Confirm adherence to original content, copyright, and community safety policies below."
                  />
                  <ProgressRow
                    label="No Fraudulent Engagement"
                    passed={evaluation.checks.fraudClear}
                    note={`Risk level: ${evaluation.riskLevel.toUpperCase()} (score ${evaluation.riskScore}/100).`}
                  />
                  <ProgressRow
                    label="Account Age (Days)"
                    current={evaluation.progress.accountAgeDays.current}
                    required={evaluation.progress.accountAgeDays.required}
                    passed={evaluation.checks.accountAge}
                  />
                </div>

                {evaluation.riskFlags.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900 space-y-1">
                    <div className="text-xs font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4" /> Invalid Traffic & Integrity Warnings
                    </div>
                    <ul className="list-disc list-inside text-xs text-amber-800 dark:text-amber-200">
                      {evaluation.riskFlags.map((flag, i) => (
                        <li key={i}>{flag}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="p-4 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 space-y-1 text-xs">
                  <div className="font-bold text-[#111110] dark:text-white">
                    Transparent Estimated Revenue Formula (Not Guaranteed)
                  </div>
                  <p className="text-zinc-600 dark:text-zinc-400">
                    RPM: <span className="font-mono-num">${config.rpmPerThousandViewsUsd.toFixed(2)}</span> / 1,000 eligible views · Engagement bonus:{' '}
                    <span className="font-mono-num">${config.engagementBonusPerActionUsd.toFixed(3)}</span> / action · Platform fee:{' '}
                    <span className="font-mono-num">{config.platformFeePercent}%</span> · Minimum payout:{' '}
                    <span className="font-mono-num">${config.minPayoutUsd.toFixed(2)}</span>.
                  </p>
                  <p className="text-zinc-700 dark:text-zinc-300 font-mono-num">
                    Estimate from eligible views: Gross {formatUsd(evaluation.grossCents)} − Fee {formatUsd(evaluation.platformFeeCents)} = Net{' '}
                    <strong>{formatUsd(evaluation.netCents)}</strong> (credited only after owner approval and ad revenue verification).
                  </p>
                </div>
              </>
            )}
          </div>

          {/* Authorized Identity & Age (18+) Verification */}
          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-[#E5484D]" />
                <div>
                  <h2 className="font-display text-base font-bold">Identity & Age (18+) Verification</h2>
                  <p className="text-xs text-zinc-500">
                    Required through an authorized verification workflow. Never upload raw ID card photos to public posts or chats.
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 text-xs font-bold uppercase">
                Status: {idStatus}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 block">
                <span className="text-zinc-500 font-semibold">Authorized Verification Method</span>
                <select
                  value={idMethod}
                  onChange={(e) => setIdMethod(e.target.value as IdVerificationMethod)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                >
                  <option value="gov_id_provider">National ID Provider (Masked Reference)</option>
                  <option value="passport_provider">Passport Provider (Masked Reference)</option>
                  <option value="manual_review">Owner-Assisted Authorized Review</option>
                </select>
              </label>
              <label className="space-y-1 block">
                <span className="text-zinc-500 font-semibold">Masked Reference Code (Optional)</span>
                <input
                  type="text"
                  maxLength={80}
                  value={idRefMask}
                  onChange={(e) => setIdRefMask(e.target.value)}
                  placeholder="e.g. KYC-XXXX-1234 (never full ID number)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 font-mono-num outline-none"
                />
              </label>
            </div>

            <div className="space-y-2 text-xs">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={declaredAdult}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setDeclaredAdult(next);
                    void handleRecheck(next, policyAccepted);
                  }}
                  className="mt-0.5"
                />
                <span>
                  I confirm I am at least <strong>{config.minAgeYears} years old</strong> and agree to complete authorized age/identity verification.
                </span>
              </label>
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={policyAccepted}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setPolicyAccepted(next);
                    void handleRecheck(declaredAdult, next);
                  }}
                  className="mt-0.5"
                />
                <span>
                  I confirm all my videos and photos are <strong>original, high-quality</strong>, comply with DIEUDONNE policies, and contain no fraudulent or artificially boosted engagement.
                </span>
              </label>
            </div>

            {idStatus === 'none' || idStatus === 'rejected' ? (
              <button
                type="button"
                disabled={kycBusy || !declaredAdult}
                onClick={handleRequestIdentityVerification}
                className="px-4 py-2.5 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {kycBusy ? 'Submitting request…' : 'Request Authorized Identity & Age Verification'}
              </button>
            ) : idStatus === 'pending' ? (
              <p className="text-xs text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                <Clock className="w-4 h-4" /> Your verification request is awaiting owner review.
              </p>
            ) : (
              <p className="text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Identity & 18+ age verification approved.
              </p>
            )}
          </div>

          {/* Application Form — Strictly Locked Until ALL Requirements Pass */}
          <form
            onSubmit={handleApply}
            className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold">Creator Monetization Application</h2>
              {application && (
                <span className="text-xs font-semibold uppercase px-2.5 py-1 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900">
                  Application: {application.status}
                </span>
              )}
            </div>

            {application?.reviewNote && (
              <div className="p-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-xs text-zinc-700 dark:text-zinc-300">
                Owner review note: {application.reviewNote}
              </div>
            )}

            {!evaluation?.meetsEligibility && (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Application is locked until all 11 eligibility requirements are satisfied ({passedCount}/11 passed). Continue publishing original content, growing authentic engagement, verifying your account/age, and accepting the policy declaration above.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={appMethod}
                onChange={(e) => setAppMethod(e.target.value as PayoutMethod)}
                className="px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none"
              >
                {Object.entries(PAYOUT_METHOD_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                maxLength={LIMITS.payoutDestination}
                value={appDestination}
                onChange={(e) => setAppDestination(e.target.value)}
                placeholder="Payout account (e.g. +250 7XX XXX XXX or email)"
                className="px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={appBusy || !evaluation?.meetsEligibility || profile.monetizationStatus === 'approved' || profile.monetizationStatus === 'suspended'}
              className="px-5 py-2.5 rounded-xl bg-[#E5484D] text-white text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              {profile.monetizationStatus === 'approved'
                ? 'Already Approved'
                : profile.monetizationStatus === 'suspended'
                  ? 'Account Suspended — Submit Appeal Below'
                  : appBusy
                    ? 'Submitting…'
                    : application?.status === 'rejected'
                      ? 'Re-apply for Monetization'
                      : 'Submit Application for Owner Review'}
            </button>
          </form>

          <CreatorAppealsPanel config={config} />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Wallet Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
              <div className="text-xs text-zinc-500">Eligible Estimate</div>
              <div className="font-mono-num text-xl font-bold mt-1">{formatUsd(evaluation?.netCents || 0)}</div>
            </div>
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
              <div className="text-xs text-zinc-500">Pending Earnings</div>
              <div className="font-mono-num text-xl font-bold mt-1">{formatUsd(wallet?.pendingBalanceCents || 0)}</div>
            </div>
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
              <div className="text-xs text-zinc-500">Approved (Withdrawable)</div>
              <div className="font-mono-num text-xl font-bold text-emerald-600 mt-1">
                {formatUsd(wallet?.approvedBalanceCents || 0)}
              </div>
            </div>
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
              <div className="text-xs text-zinc-500">Paid Out Total</div>
              <div className="font-mono-num text-xl font-bold mt-1">{formatUsd(wallet?.paidBalanceCents || 0)}</div>
            </div>
          </div>

          {/* Withdrawal Request Form */}
          <form
            onSubmit={handleWithdraw}
            className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-4"
          >
            <h2 className="font-display text-base font-bold flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#E5484D]" /> Request Withdrawal
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="number"
                step="0.01"
                min={config.minPayoutUsd}
                value={withdrawUsd}
                onChange={(e) => setWithdrawUsd(e.target.value)}
                placeholder={`Amount USD (min $${config.minPayoutUsd})`}
                className="px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none font-mono-num"
              />
              <select
                value={withdrawMethod}
                onChange={(e) => setWithdrawMethod(e.target.value as PayoutMethod)}
                className="px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none"
              >
                {Object.entries(PAYOUT_METHOD_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={withdrawMask}
                onChange={(e) => setWithdrawMask(e.target.value)}
                placeholder="Destination account"
                className="px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={withdrawBusy || (wallet?.approvedBalanceCents || 0) < Math.round(config.minPayoutUsd * 100)}
              className="px-5 py-2.5 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-sm font-semibold disabled:opacity-50 cursor-pointer"
            >
              {withdrawBusy ? 'Submitting…' : 'Submit Withdrawal Request'}
            </button>
          </form>

          {/* Earnings Ledger */}
          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 font-display text-sm font-bold">
              Itemized Earning Ledger ({ledgers.length})
            </div>
            {ledgers.length === 0 ? (
              <p className="p-6 text-sm text-zinc-500">No verified earning ledger entries recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                {ledgers.map((l) => (
                  <div key={l.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div>
                      <div className="font-semibold flex items-center gap-2">
                        <span>{l.period}</span>
                        {l.isTestData && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            TEST DATA
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-zinc-500">
                        {formatCount(l.eligibleViews)} eligible views · {l.note}
                      </div>
                    </div>
                    <div className="text-right font-mono-num">
                      <div className="font-bold">{formatUsd(l.netCents)}</div>
                      <div className="text-[11px] uppercase text-zinc-500">{l.status.replace('_', ' ')}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Payout History */}
          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 font-display text-sm font-bold">
              Payment & Withdrawal History ({payouts.length})
            </div>
            {payouts.length === 0 ? (
              <p className="p-6 text-sm text-zinc-500">No withdrawal requests submitted yet.</p>
            ) : (
              <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                {payouts.map((p) => (
                  <div key={p.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div>
                      <div className="font-semibold font-mono-num">{formatUsd(p.amountCents)}</div>
                      <div className="text-xs text-zinc-500">
                        {PAYOUT_METHOD_LABELS[p.payoutMethod]} · {p.accountMask} · {formatRelativeTime(p.createdAt)}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase text-zinc-600 dark:text-zinc-300">
                      <Clock className="w-3.5 h-3.5" /> {p.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
