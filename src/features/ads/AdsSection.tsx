import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  CreditCard,
  FileText,
  Megaphone,
  Pause,
  Play,
  Plus,
  Printer,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  X,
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
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  computeEstimatedAdSpendCents,
  createAdCampaign,
  createAdInvoiceTransaction,
  deleteAdCampaign,
  fetchMyAdAppeals,
  fetchMyAdCampaigns,
  fetchMyAdTransactions,
  fetchMyAdvertiserAccount,
  fetchPaymentProviderStatus,
  requestAdCheckoutIntent,
  runAdSafetyScan,
  saveAdvertiserAccount,
  submitAdAppeal,
  toggleOwnAdCampaign,
  type PaymentProviderStatus,
} from '../../services/ecosystemService';
import { uploadMediaFile } from '../../services/mediaService';
import {
  AD_PROVIDER_LABELS,
  AD_REJECTION_LABELS,
  LIMITS,
  type AdAppealItem,
  type AdCampaignItem,
  type AdPaymentProvider,
  type AdPlacement,
  type AdSafetyScanResult,
  type AdTransactionItem,
  type AdvertiserAccount,
} from '../../types/models';
import { formatCount, formatRelativeTime, isSafeMediaUrl } from '../../utils/format';

function formatUsd(cents: number): string {
  return `$${(Math.max(0, cents) / 100).toFixed(2)}`;
}

const STATUS_STYLE: Record<AdCampaignItem['status'], string> = {
  pending_review: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  active: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  paused: 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
  rejected: 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300',
  completed: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
  removed: 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300',
};

const PAY_BADGE: Record<string, string> = {
  verified: 'text-emerald-700 dark:text-emerald-400',
  awaiting_payment: 'text-amber-700 dark:text-amber-400',
  refunded: 'text-sky-700 dark:text-sky-400',
  failed: 'text-red-600 dark:text-red-400',
  unpaid: 'text-zinc-500',
};

const PLACEMENT_LABELS: Record<AdPlacement, string> = {
  social_post: 'Social Feed Post',
  video_feed: 'Video Feed Card',
  shorts_sponsor: 'Shorts Sponsor',
};

export function AdsSection() {
  const { user, profile, requireAuth } = useAuth();
  const { t } = useLanguage();
  const [tab, setTab] = useState<'campaigns' | 'create' | 'account' | 'billing' | 'appeals'>('campaigns');
  const [campaigns, setCampaigns] = useState<AdCampaignItem[]>([]);
  const [transactions, setTransactions] = useState<AdTransactionItem[]>([]);
  const [appeals, setAppeals] = useState<AdAppealItem[]>([]);
  const [advertiser, setAdvertiser] = useState<AdvertiserAccount | null>(null);
  const [providerStatus, setProviderStatus] = useState<PaymentProviderStatus | null>(null);
  const [campaignSearch, setCampaignSearch] = useState('');
  const [campaignStatusFilter, setCampaignStatusFilter] = useState<'all' | AdCampaignItem['status']>('all');
  const [billingSearch, setBillingSearch] = useState('');
  const [billingFilter, setBillingFilter] = useState<'all' | 'paid' | 'pending' | 'failed' | 'refunded'>('all');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Advertiser registration form
  const [bizName, setBizName] = useState('');
  const [bizEmail, setBizEmail] = useState('');
  const [bizWeb, setBizWeb] = useState('');
  const [bizCountry, setBizCountry] = useState('Rwanda');
  const [bizTaxMask, setBizTaxMask] = useState('');
  const [bizBusy, setBizBusy] = useState(false);

  // Campaign creation state
  const [title, setTitle] = useState('');
  const [copy, setCopy] = useState('');
  const [placement, setPlacement] = useState<AdPlacement>('social_post');
  const [mediaType, setMediaType] = useState<'image' | 'video' | 'none'>('none');
  const [mediaUrl, setMediaUrl] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [ctaText, setCtaText] = useState('Learn More');
  const [durationDays, setDurationDays] = useState('7');
  const [budgetUsd, setBudgetUsd] = useState('25');
  const [cpmUsd, setCpmUsd] = useState('2.00');
  const [cpcUsd, setCpcUsd] = useState('0.20');
  const [provider, setProvider] = useState<AdPaymentProvider>('mtn_momo');
  const [isTestData, setIsTestData] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [safetyResult, setSafetyResult] = useState<AdSafetyScanResult | null>(null);
  const [scanBusy, setScanBusy] = useState(false);
  const [busy, setBusy] = useState(false);

  // Invoice print modal
  const [activeInvoice, setActiveInvoice] = useState<AdTransactionItem | null>(null);

  // Appeal form state
  const [appealCampaignId, setAppealCampaignId] = useState('');
  const [appealMessage, setAppealMessage] = useState('');
  const [appealBusy, setAppealBusy] = useState(false);

  const load = useCallback(async () => {
    void fetchPaymentProviderStatus().then(setProviderStatus).catch(() => {});
    if (!user?.uid) {
      setCampaigns([]);
      setTransactions([]);
      setAppeals([]);
      setAdvertiser(null);
      return;
    }
    setLoading(true);
    try {
      const [cList, txList, aList, adv] = await Promise.all([
        fetchMyAdCampaigns(user.uid).catch(() => []),
        fetchMyAdTransactions(user.uid).catch(() => []),
        fetchMyAdAppeals(user.uid).catch(() => []),
        fetchMyAdvertiserAccount(user.uid),
      ]);
      setCampaigns(cList);
      setTransactions(txList);
      setAppeals(aList);
      setAdvertiser(adv);
      if (adv) {
        setBizName(adv.businessName);
        setBizEmail(adv.contactEmail);
        setBizWeb(adv.website || '');
        setBizCountry(adv.country);
        setBizTaxMask(adv.taxIdMask || '');
      } else if (profile) {
        setBizName(profile.displayName);
        setBizEmail(user.email || '');
      }
      const rejected = cList.find((c) => c.status === 'rejected' || c.status === 'paused');
      if (rejected && !appealCampaignId) setAppealCampaignId(rejected.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load Ads Manager data.');
    } finally {
      setLoading(false);
    }
  }, [user?.uid, user?.email, profile, appealCampaignId]);

  useEffect(() => {
    void load();
  }, [load]);

  const totals = useMemo(() => {
    let impressions = 0;
    let clicks = 0;
    let budgetCents = 0;
    let estSpendCents = 0;
    let verifiedPaidCents = 0;
    for (const c of campaigns) {
      impressions += c.impressionsCount;
      clicks += c.clicksCount;
      budgetCents += c.budgetCents;
      estSpendCents += computeEstimatedAdSpendCents(c);
    }
    for (const tx of transactions) {
      if (tx.status === 'verified' && !tx.isTestData) verifiedPaidCents += tx.amountCents;
    }
    const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(2) : '0.00';
    return { impressions, clicks, budgetCents, estSpendCents, verifiedPaidCents, ctr };
  }, [campaigns, transactions]);

  const chartData = useMemo(
    () =>
      campaigns.slice(0, 8).map((c) => ({
        name: c.title.slice(0, 14),
        impressions: c.impressionsCount,
        clicks: c.clicksCount,
      })),
    [campaigns],
  );

  const rejectedCampaigns = useMemo(
    () => campaigns.filter((c) => c.status === 'rejected' || c.status === 'paused'),
    [campaigns],
  );

  const filteredCampaigns = useMemo(() => {
    const q = campaignSearch.trim().toLowerCase();
    return campaigns.filter((c) => {
      if (campaignStatusFilter !== 'all' && c.status !== campaignStatusFilter) return false;
      if (!q) return true;
      return c.title.toLowerCase().includes(q) || (c.invoiceNumber || '').toLowerCase().includes(q);
    });
  }, [campaigns, campaignSearch, campaignStatusFilter]);

  const filteredTransactions = useMemo(() => {
    const q = billingSearch.trim().toLowerCase();
    return transactions.filter((tx) => {
      const bucket =
        tx.status === 'verified'
          ? 'paid'
          : tx.status === 'awaiting_payment'
            ? 'pending'
            : tx.status === 'failed'
              ? 'failed'
              : 'refunded';
      if (billingFilter !== 'all' && bucket !== billingFilter) return false;
      if (!q) return true;
      return (
        tx.campaignTitle.toLowerCase().includes(q) ||
        tx.invoiceNumber.toLowerCase().includes(q) ||
        (tx.providerReference || '').toLowerCase().includes(q)
      );
    });
  }, [transactions, billingSearch, billingFilter]);

  const handleUpload = async (file: File | null | undefined) => {
    if (!file || !profile) return;
    setError('');
    setUploadPct(0);
    const isVid = file.type.startsWith('video/');
    try {
      const res = await uploadMediaFile(file, isVid ? 'videos' : 'posts', profile.uid, setUploadPct);
      setMediaUrl(res.url);
      setMediaType(isVid ? 'video' : 'image');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload creative.');
    } finally {
      setUploadPct(null);
    }
  };

  const handleRunSafetyScan = async (): Promise<AdSafetyScanResult | null> => {
    if (!requireAuth()) return null;
    setScanBusy(true);
    setError('');
    try {
      const res = await runAdSafetyScan({ title, copy, targetUrl });
      setSafetyResult(res);
      return res;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Safety check failed.');
      return null;
    } finally {
      setScanBusy(false);
    }
  };

  const handleSaveAdvertiser = async (e: FormEvent) => {
    e.preventDefault();
    if (!requireAuth() || !user) return;
    if (bizName.trim().length < 2 || !bizEmail.includes('@')) {
      setError('Enter a valid business name and contact email.');
      return;
    }
    setBizBusy(true);
    setError('');
    setNotice('');
    try {
      await saveAdvertiserAccount(
        user.uid,
        {
          businessName: bizName,
          contactEmail: bizEmail,
          website: bizWeb,
          country: bizCountry,
          taxIdMask: bizTaxMask,
        },
        advertiser,
      );
      setNotice('Advertiser account saved. Verification status is managed by the platform owner.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save advertiser account.');
    } finally {
      setBizBusy(false);
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!requireAuth() || !profile) return;
    if (title.trim().length < 2 || copy.trim().length < 4) {
      setError('Enter a campaign title and description.');
      return;
    }
    if (mediaUrl.trim() && !isSafeMediaUrl(mediaUrl.trim())) {
      setError('Media URL must be a valid HTTPS URL.');
      return;
    }
    const budgetNum = Number(budgetUsd);
    const daysNum = Math.floor(Number(durationDays));
    if (!Number.isFinite(budgetNum) || budgetNum < 1) {
      setError('Budget must be at least $1.00 USD.');
      return;
    }
    if (!Number.isFinite(daysNum) || daysNum < 1 || daysNum > 365) {
      setError('Duration must be between 1 and 365 days.');
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const scan = await runAdSafetyScan({ title, copy, targetUrl });
      setSafetyResult(scan);
      if (!scan.urlValid) {
        setError('Fix the flagged destination URL before submitting.');
        setBusy(false);
        return;
      }

      const intent = await requestAdCheckoutIntent({
        budgetUsd: budgetNum,
        durationDays: daysNum,
        provider,
        currency: 'USD',
      });

      const resolvedMediaType: 'image' | 'video' | 'none' = mediaUrl.trim()
        ? mediaType === 'video' || /\.(mp4|webm|mov)(\?|$)/i.test(mediaUrl)
          ? 'video'
          : 'image'
        : 'none';

      const campaignId = await createAdCampaign({
        advertiser: profile,
        title,
        copy,
        placement,
        mediaType: resolvedMediaType,
        mediaUrl: mediaUrl.trim(),
        targetUrl: targetUrl.trim(),
        ctaText: ctaText.trim() || 'Learn More',
        durationDays: daysNum,
        startDate: intent.startDate,
        endDate: intent.endDate,
        budgetUsd: budgetNum,
        cpmUsd: Number(cpmUsd) || 0,
        cpcUsd: Number(cpcUsd) || 0,
        paymentProvider: provider,
        invoiceNumber: intent.invoiceNumber,
        safetyRiskFlags: scan.flags,
        isTestData,
      });

      await createAdInvoiceTransaction({
        campaignId,
        campaignTitle: title.trim(),
        advertiser: profile,
        invoiceNumber: intent.invoiceNumber,
        provider,
        amountCents: intent.amountCents,
        currency: intent.currency,
        isTestData,
      });

      setTitle('');
      setCopy('');
      setMediaUrl('');
      setMediaType('none');
      setTargetUrl('');
      setSafetyResult(null);
      setNotice(
        `Campaign submitted for safety review with invoice ${intent.invoiceNumber}. ${intent.notice}`,
      );
      setTab('campaigns');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create campaign.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitAppeal = async (e: FormEvent) => {
    e.preventDefault();
    if (!requireAuth() || !profile) return;
    const target = campaigns.find((c) => c.id === appealCampaignId);
    if (!target) {
      setError('Select a campaign to appeal.');
      return;
    }
    if (appealMessage.trim().length < 10) {
      setError('Provide at least 10 characters explaining why this decision should be reviewed.');
      return;
    }
    setAppealBusy(true);
    setError('');
    setNotice('');
    try {
      await submitAdAppeal({
        campaignId: target.id,
        campaignTitle: target.title,
        advertiser: profile,
        rejectionReason: target.rejectionReason,
        message: appealMessage,
      });
      setAppealMessage('');
      setNotice('Appeal submitted for owner review.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit appeal.');
    } finally {
      setAppealBusy(false);
    }
  };

  const tabs: Array<{ id: typeof tab; label: string }> = [
    { id: 'campaigns', label: `Campaigns (${campaigns.length})` },
    { id: 'create', label: 'Create Campaign' },
    { id: 'account', label: 'Advertiser Account' },
    { id: 'billing', label: `Billing & Invoices (${transactions.length})` },
    { id: 'appeals', label: `Appeals & Policy (${appeals.length})` },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5 text-[#111110] dark:text-white">
            <Megaphone className="w-7 h-7 text-[#E5484D]" />
            {t('ads.title')}
          </h1>
          <p className="text-sm text-zinc-500 max-w-2xl">{t('ads.subtitle')}</p>
        </div>
        <button
          onClick={() => {
            if (requireAuth()) setTab('create');
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#E5484D] text-white text-sm font-semibold hover:bg-[#D13A3F] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Campaign
        </button>
      </div>

      {/* Payment Verification Safeguard Banner */}
      <div className="p-3.5 rounded-2xl bg-[#F4F4F0] dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <div className="font-semibold text-[#111110] dark:text-white">
            Server-Verified Payment & Safety Policy
          </div>
          <p>
            Paid campaigns activate only after <strong>both</strong> verified payment confirmation from a supported gateway and owner safety approval. Screenshots and manual payment confirmations are never accepted.
            {providerStatus && !providerStatus.webhookConfigured && (
              <span className="text-amber-700 dark:text-amber-400">
                {' '}Gateway webhook secrets are not yet configured in server environment variables.
              </span>
            )}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[#E6E6E1] dark:border-zinc-800 overflow-x-auto no-scrollbar">
        {tabs.map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`px-4 py-3 text-sm font-semibold border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
              tab === item.id
                ? 'border-[#E5484D] text-[#111110] dark:text-white'
                : 'border-transparent text-zinc-500 hover:text-[#111110] dark:hover:text-zinc-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {tab === 'campaigns' ? (
        <div className="space-y-6">
          {/* KPI Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
              <div className="text-xs text-zinc-500">Impressions</div>
              <div className="font-mono-num text-2xl font-bold mt-1">{formatCount(totals.impressions)}</div>
            </div>
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
              <div className="text-xs text-zinc-500">Clicks & CTR</div>
              <div className="font-mono-num text-2xl font-bold mt-1">
                {formatCount(totals.clicks)} <span className="text-sm font-medium text-zinc-500">({totals.ctr}%)</span>
              </div>
            </div>
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
              <div className="text-xs text-zinc-500">Total Budgets</div>
              <div className="font-mono-num text-2xl font-bold mt-1">{formatUsd(totals.budgetCents)}</div>
              <div className="text-[11px] text-zinc-500 font-mono-num">
                Est. spend: {formatUsd(totals.estSpendCents)}
              </div>
            </div>
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
              <div className="text-xs text-zinc-500">Verified Real Spend</div>
              <div className="font-mono-num text-2xl font-bold text-emerald-600 mt-1">
                {formatUsd(totals.verifiedPaidCents)}
              </div>
              <div className="text-[11px] text-zinc-500">Excludes TEST DATA</div>
            </div>
          </div>

          {/* Performance Chart */}
          {chartData.length > 0 && (
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold">
                <BarChart3 className="w-4 h-4 text-[#E5484D]" />
                Campaign Performance
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#71717a" strokeOpacity={0.2} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="impressions" fill="#E5484D" radius={[6, 6, 0, 0]} name="Impressions" />
                    <Bar dataKey="clicks" fill="#0ea5e9" radius={[6, 6, 0, 0]} name="Clicks" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Campaigns List */}
          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="font-display text-sm font-bold">
                Your Advertising Campaigns ({filteredCampaigns.length})
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:w-48">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={campaignSearch}
                    onChange={(e) => setCampaignSearch(e.target.value)}
                    placeholder="Search title or invoice"
                    className="w-full min-h-[38px] pl-8 pr-3 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
                  />
                </div>
                <select
                  value={campaignStatusFilter}
                  onChange={(e) => setCampaignStatusFilter(e.target.value as 'all' | AdCampaignItem['status'])}
                  className="min-h-[38px] px-2.5 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
                >
                  <option value="all">All statuses</option>
                  <option value="active">Active</option>
                  <option value="pending_review">Pending review</option>
                  <option value="paused">Paused</option>
                  <option value="rejected">Rejected</option>
                  <option value="removed">Removed</option>
                </select>
              </div>
            </div>
            {!user ? (
              <div className="p-8 text-center text-sm text-zinc-500 space-y-3">
                <p>Sign in to register an advertiser account, create campaigns, and view billing invoices.</p>
                <button
                  onClick={() => requireAuth()}
                  className="px-4 py-2 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            ) : loading ? (
              <div className="p-8 text-center text-sm text-zinc-500">Loading campaigns…</div>
            ) : filteredCampaigns.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-500">
                No campaigns match your filter. Open Create Campaign to launch your first ad.
              </div>
            ) : (
              <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                {filteredCampaigns.map((c) => {
                  const estSpend = computeEstimatedAdSpendCents(c);
                  const ctr = c.impressionsCount > 0 ? ((c.clicksCount / c.impressionsCount) * 100).toFixed(2) : '0.00';
                  return (
                    <div key={c.id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center gap-4">
                      {c.mediaUrl && isSafeMediaUrl(c.mediaUrl) && (
                        c.mediaType === 'video' ? (
                          <video
                            src={c.mediaUrl}
                            className="w-full lg:w-32 h-24 rounded-xl object-cover shrink-0 bg-black"
                            muted
                            preload="metadata"
                          />
                        ) : (
                          <img
                            src={c.mediaUrl}
                            alt={c.title}
                            className="w-full lg:w-32 h-24 rounded-xl object-cover shrink-0 bg-zinc-200 dark:bg-zinc-800"
                          />
                        )
                      )}
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-sm font-bold text-[#111110] dark:text-white truncate">
                            {c.title}
                          </span>
                          <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${STATUS_STYLE[c.status]}`}>
                            {c.status.replace('_', ' ')}
                          </span>
                          <span className={`text-[11px] font-semibold uppercase ${PAY_BADGE[c.paymentStatus || 'unpaid']}`}>
                            Pay: {(c.paymentStatus || 'unpaid').replace('_', ' ')}
                          </span>
                          {c.isTestData && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                              TEST DATA
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2">{c.copy}</p>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-zinc-500 font-mono-num">
                          <span>{PLACEMENT_LABELS[c.placement]}</span>
                          {c.durationDays && <span>{c.durationDays}d ({c.startDate} → {c.endDate})</span>}
                          <span>Budget: {formatUsd(c.budgetCents)}</span>
                          <span>Est. spend: {formatUsd(estSpend)}</span>
                          <span>{formatCount(c.impressionsCount)} views · {formatCount(c.clicksCount)} clicks ({ctr}%)</span>
                          {c.invoiceNumber && <span>Inv: {c.invoiceNumber}</span>}
                        </div>
                        {c.rejectionReason && (
                          <div className="text-[11px] text-red-600 dark:text-red-400 font-medium">
                            Rejection reason: {AD_REJECTION_LABELS[c.rejectionReason]}
                          </div>
                        )}
                        {c.reviewNote && (
                          <div className="text-[11px] text-zinc-600 dark:text-zinc-400">
                            Owner note: {c.reviewNote}
                          </div>
                        )}
                        {c.status === 'removed' && (
                          <div className="text-[11px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/35 px-2.5 py-1.5 rounded-lg">
                            Removed by owner — delivery stopped. Payment and invoice history remain saved in Billing.
                            {c.removalReason ? ` Reason: ${c.removalReason}` : ''}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {c.status === 'active' && (
                          <button
                            onClick={() => void toggleOwnAdCampaign(c.id, 'paused').then(load)}
                            className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                          >
                            <Pause className="w-3.5 h-3.5" /> Pause
                          </button>
                        )}
                        {c.status === 'paused' && (
                          <button
                            onClick={() => void toggleOwnAdCampaign(c.id, 'pending_review').then(load)}
                            className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5" /> Re-submit
                          </button>
                        )}
                        {c.status === 'rejected' && (
                          <button
                            onClick={() => {
                              setAppealCampaignId(c.id);
                              setTab('appeals');
                            }}
                            className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Scale className="w-3.5 h-3.5" /> Appeal
                          </button>
                        )}
                        {c.paymentStatus !== 'verified' && c.status !== 'removed' && (
                          <button
                            onClick={() => void deleteAdCampaign(c.id).then(load)}
                            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-zinc-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                            aria-label="Delete draft campaign"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : tab === 'create' ? (
        <form
          onSubmit={handleCreate}
          className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold">Create Advertising Campaign</h2>
              <p className="text-xs text-zinc-500">
                Upload image or video creatives, choose placement and duration, pass safety screening, and generate a server invoice.
              </p>
            </div>
            <button
              type="button"
              disabled={scanBusy}
              onClick={() => void handleRunSafetyScan()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold cursor-pointer shrink-0"
            >
              <ShieldAlert className="w-4 h-4 text-[#E5484D]" />
              {scanBusy ? 'Scanning…' : 'Run Safety Check'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <label className="space-y-1 block">
              <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Campaign Title</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={LIMITS.adTitle}
                required
                placeholder="e.g. Kigali Creator Summit 2026"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Placement</span>
              <select
                value={placement}
                onChange={(e) => setPlacement(e.target.value as AdPlacement)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
              >
                <option value="social_post">Social Feed Sponsored Post</option>
                <option value="video_feed">Video Feed Sponsored Card</option>
                <option value="shorts_sponsor">Shorts Vertical Sponsor</option>
              </select>
            </label>
          </div>

          <label className="space-y-1 block text-sm">
            <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Ad Description / Copy</span>
            <textarea
              value={copy}
              onChange={(e) => setCopy(e.target.value)}
              maxLength={LIMITS.adCopy}
              required
              rows={3}
              placeholder="Write a clear, honest description with no misleading claims..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none resize-none"
            />
          </label>

          {/* Creative Upload (Image or Video) */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 block">
              Ad Creative (Image or Video Upload)
            </span>
            <div className="flex flex-wrap gap-2">
              <input
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                placeholder="Paste HTTPS image/video URL or upload file"
                className="flex-1 min-w-[200px] px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none"
              />
              <label className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {uploadPct !== null ? `${uploadPct}%` : 'Upload Image / Video'}
                <input
                  type="file"
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={(e) => void handleUpload(e.target.files?.[0])}
                />
              </label>
            </div>
            {mediaUrl && isSafeMediaUrl(mediaUrl) && (
              <div className="rounded-xl overflow-hidden bg-zinc-200 dark:bg-zinc-800 max-h-56 w-full max-w-md relative">
                {mediaType === 'video' || /\.(mp4|webm|mov)(\?|$)/i.test(mediaUrl) ? (
                  <video src={mediaUrl} controls muted className="w-full max-h-56 object-contain bg-black" />
                ) : (
                  <img src={mediaUrl} alt="Ad preview" className="w-full max-h-56 object-cover" />
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMediaUrl('');
                    setMediaType('none');
                  }}
                  className="absolute top-2 right-2 p-1 rounded-full bg-black/70 text-white cursor-pointer"
                  aria-label="Remove media"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <label className="space-y-1 block">
              <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Destination Link (HTTPS)</span>
              <input
                type="url"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="https://your-business.com/landing"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Call To Action Button</span>
              <input
                value={ctaText}
                onChange={(e) => setCtaText(e.target.value)}
                maxLength={LIMITS.adCta}
                placeholder="Learn More"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <label className="space-y-1 block">
              <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Budget (USD)</span>
              <input
                type="number"
                min={1}
                step="0.01"
                value={budgetUsd}
                onChange={(e) => setBudgetUsd(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 font-mono-num outline-none"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Duration (Days)</span>
              <input
                type="number"
                min={1}
                max={365}
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 font-mono-num outline-none"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">CPM ($/1k)</span>
              <input
                type="number"
                min={0}
                step="0.1"
                value={cpmUsd}
                onChange={(e) => setCpmUsd(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 font-mono-num outline-none"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">CPC ($/click)</span>
              <input
                type="number"
                min={0}
                step="0.05"
                value={cpcUsd}
                onChange={(e) => setCpcUsd(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 font-mono-num outline-none"
              />
            </label>
          </div>

          <div className="space-y-2.5 max-w-2xl">
            <div className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Authorized Payment Method (MTN Mobile Money, Airtel Money, Visa, Mastercard &amp; more)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['mtn_momo', 'airtel_money', 'visa', 'mastercard'] as const).map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setProvider(method)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    provider === method
                      ? 'border-[#E5484D] bg-[#E5484D]/10 text-[#E5484D]'
                      : 'border-[#E6E6E1] dark:border-zinc-800 bg-[#F4F4F0] dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {method === 'mtn_momo'
                    ? 'MTN MoMo'
                    : method === 'airtel_money'
                      ? 'Airtel Money'
                      : method === 'visa'
                        ? 'Visa'
                        : 'Mastercard'}
                </button>
              ))}
            </div>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as AdPaymentProvider)}
              className="w-full max-w-md min-h-[42px] px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none"
            >
              {Object.entries(AD_PROVIDER_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-zinc-500">
              Payments process through authorized gateways only. DIEUDONNE never asks for, stores, or logs card numbers or CVV security codes.
            </p>
          </div>

          {safetyResult && (
            <div
              className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                safetyResult.riskLevel === 'high'
                  ? 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
                  : safetyResult.riskLevel === 'medium'
                    ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
                    : 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
              }`}
            >
              <div className="font-bold flex items-center gap-1.5">
                {safetyResult.riskLevel === 'low' ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <AlertTriangle className="w-4 h-4" />
                )}
                Safety Screening Result: {safetyResult.riskLevel.toUpperCase()} RISK
              </div>
              {safetyResult.flags.length === 0 ? (
                <p>No automated policy flags detected. Ready for owner safety review.</p>
              ) : (
                <ul className="list-disc list-inside">
                  {safetyResult.flags.map((flag, i) => (
                    <li key={i}>{flag}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer">
            <input
              type="checkbox"
              checked={isTestData}
              onChange={(e) => setIsTestData(e.target.checked)}
            />
            Label this campaign and invoice as TEST DATA (excluded from real verified revenue reports)
          </label>

          <button
            type="submit"
            disabled={busy}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#E5484D] text-white text-sm font-semibold hover:bg-[#D13A3F] disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Running safety check & creating invoice…' : 'Submit for Safety Review & Generate Invoice'}
          </button>
        </form>
      ) : tab === 'account' ? (
        <form
          onSubmit={handleSaveAdvertiser}
          className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4 max-w-2xl"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold flex items-center gap-2">
              <Building2 className="w-5 h-5 text-[#E5484D]" /> Advertiser Account Registration
            </h2>
            {advertiser && (
              <span className="px-2.5 py-1 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 text-xs font-bold uppercase">
                {advertiser.status}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <label className="space-y-1 block">
              <span className="text-xs font-semibold text-zinc-500">Business / Brand Name</span>
              <input
                value={bizName}
                onChange={(e) => setBizName(e.target.value)}
                required
                maxLength={LIMITS.businessName}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-xs font-semibold text-zinc-500">Business Contact Email</span>
              <input
                type="email"
                value={bizEmail}
                onChange={(e) => setBizEmail(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-xs font-semibold text-zinc-500">Official Website (HTTPS)</span>
              <input
                type="url"
                value={bizWeb}
                onChange={(e) => setBizWeb(e.target.value)}
                placeholder="https://example.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-xs font-semibold text-zinc-500">Country / Region</span>
              <input
                value={bizCountry}
                onChange={(e) => setBizCountry(e.target.value)}
                required
                maxLength={80}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
              />
            </label>
            <label className="space-y-1 block sm:col-span-2">
              <span className="text-xs font-semibold text-zinc-500">Masked Tax / Registration Ref (Optional)</span>
              <input
                value={bizTaxMask}
                onChange={(e) => setBizTaxMask(e.target.value)}
                maxLength={LIMITS.taxIdMask}
                placeholder="e.g. TIN-XXXX-9012"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 font-mono-num outline-none"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={bizBusy}
            className="px-5 py-2.5 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-sm font-semibold disabled:opacity-50 cursor-pointer"
          >
            {bizBusy ? 'Saving…' : advertiser ? 'Update Advertiser Profile' : 'Register Advertiser Account'}
          </button>
        </form>
      ) : tab === 'billing' ? (
        <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="font-display text-sm font-bold flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#E5484D]" /> Invoices &amp; Payment History ({filteredTransactions.length})
              </div>
              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={billingSearch}
                  onChange={(e) => setBillingSearch(e.target.value)}
                  placeholder="Search invoice, ref, ad..."
                  className="w-full min-h-[38px] pl-8 pr-3 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'paid', 'pending', 'failed', 'refunded'] as const).map((key) => (
                <button
                  key={key}
                  onClick={() => setBillingFilter(key)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                    billingFilter === key
                      ? 'bg-[#E5484D] text-white'
                      : 'bg-[#F4F4F0] dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {key}
                </button>
              ))}
            </div>
          </div>
          {filteredTransactions.length === 0 ? (
            <p className="p-6 text-sm text-zinc-500">
              No invoices match your filter. Invoices are created automatically when you submit a campaign.
            </p>
          ) : (
            <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
              {filteredTransactions.map((tx) => (
                <div key={tx.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                  <div className="space-y-0.5">
                    <div className="font-semibold flex items-center gap-2">
                      <span className="font-mono-num">{tx.invoiceNumber}</span>
                      <span className="text-zinc-500 font-normal">{tx.campaignTitle}</span>
                      {tx.isTestData && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          TEST DATA
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-zinc-500 font-mono-num">
                      {AD_PROVIDER_LABELS[tx.provider]} · {tx.webhookVerified ? 'Server webhook verified' : 'Pending verification'} · {formatRelativeTime(tx.createdAt)}
                    </div>
                    {tx.refundReason && (
                      <div className="text-xs text-sky-700 dark:text-sky-400">Refund note: {tx.refundReason}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right font-mono-num">
                      <div className="font-bold">{formatUsd(tx.amountCents)}</div>
                      <div className={`text-[11px] font-semibold uppercase ${PAY_BADGE[tx.status]}`}>
                        {tx.status.replace('_', ' ')}
                      </div>
                    </div>
                    <button
                      onClick={() => setActiveInvoice(tx)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" /> Receipt
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <form
            onSubmit={handleSubmitAppeal}
            className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-4"
          >
            <h2 className="font-display text-base font-bold flex items-center gap-2">
              <Scale className="w-4 h-4 text-[#E5484D]" /> Appeal a Rejected or Paused Campaign
            </h2>
            {rejectedCampaigns.length === 0 ? (
              <p className="text-xs text-zinc-500">You currently have no rejected or paused campaigns eligible for appeal.</p>
            ) : (
              <>
                <select
                  value={appealCampaignId}
                  onChange={(e) => setAppealCampaignId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none"
                >
                  {rejectedCampaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.status})
                    </option>
                  ))}
                </select>
                <textarea
                  value={appealMessage}
                  onChange={(e) => setAppealMessage(e.target.value)}
                  rows={3}
                  required
                  maxLength={LIMITS.appealMessage}
                  placeholder="Explain the corrections made or why your campaign complies with DIEUDONNE advertising policy..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none resize-none"
                />
                <button
                  type="submit"
                  disabled={appealBusy}
                  className="px-5 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {appealBusy ? 'Submitting…' : 'Submit Campaign Appeal'}
                </button>
              </>
            )}
          </form>

          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 font-display text-sm font-bold">
              Your Ad Appeals ({appeals.length})
            </div>
            {appeals.length === 0 ? (
              <p className="p-6 text-sm text-zinc-500">No ad appeals submitted yet.</p>
            ) : (
              <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                {appeals.map((a) => (
                  <div key={a.id} className="p-4 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm">{a.campaignTitle}</span>
                      <span className="uppercase font-bold px-2 py-0.5 rounded bg-[#F4F4F0] dark:bg-zinc-800">
                        {a.status}
                      </span>
                    </div>
                    <p className="text-zinc-600 dark:text-zinc-300">{a.message}</p>
                    {a.adminNote && <p className="text-emerald-700 dark:text-emerald-400">Owner response: {a.adminNote}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Printable Invoice / Receipt Modal */}
      {activeInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold">DIEUDONNE Invoice</h3>
                <p className="text-xs font-mono-num text-zinc-500">{activeInvoice.invoiceNumber}</p>
              </div>
              <button
                onClick={() => setActiveInvoice(null)}
                className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                aria-label="Close receipt"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="border-t border-b border-[#E6E6E1] dark:border-zinc-800 py-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-500">Campaign</span>
                <span className="font-semibold">{activeInvoice.campaignTitle}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Advertiser</span>
                <span className="font-semibold">{activeInvoice.advertiserName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Provider</span>
                <span>{AD_PROVIDER_LABELS[activeInvoice.provider]}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Payment Status</span>
                <span className="uppercase font-bold">{activeInvoice.status.replace('_', ' ')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Server Verified</span>
                <span>{activeInvoice.webhookVerified ? 'Yes (Webhook)' : 'Pending Verification'}</span>
              </div>
              {activeInvoice.isTestData && (
                <div className="flex justify-between text-amber-700 dark:text-amber-400 font-bold">
                  <span>Environment</span>
                  <span>TEST DATA</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold pt-2 border-t border-[#E6E6E1] dark:border-zinc-800 font-mono-num">
                <span>Total ({activeInvoice.currency})</span>
                <span>{formatUsd(activeInvoice.amountCents)}</span>
              </div>
            </div>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print Receipt
              </button>
              <button
                onClick={() => setActiveInvoice(null)}
                className="px-4 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
