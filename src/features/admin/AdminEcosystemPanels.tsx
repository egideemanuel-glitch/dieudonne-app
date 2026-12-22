import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CreditCard,
  FileText,
  Flag,
  LifeBuoy,
  Megaphone,
  Printer,
  RotateCcw,
  Scale,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  adminUpdateTransactionStatus,
  computeEstimatedAdSpendCents,
  moderateAdCampaignAdmin,
  resolveAdAppealAdmin,
  resolveAdComplaintAdmin,
  resolveAppealAdmin,
  respondSupportTicketAdmin,
  reviewAdvertiserAccountAdmin,
  runAdSafetyScan,
  softRemoveAdCampaignAdmin,
} from '../../services/ecosystemService';
import {
  AD_PROVIDER_LABELS,
  AD_REJECTION_LABELS,
  type AdAppealItem,
  type AdCampaignItem,
  type AdComplaintItem,
  type AdRejectionCategory,
  type AdSafetyScanResult,
  type AdStatus,
  type AdTransactionItem,
  type AdvertiserAccount,
  type MonetizationAppealItem,
  type SupportTicketItem,
} from '../../types/models';
import { formatCount, formatRelativeTime, isSafeMediaUrl } from '../../utils/format';

function formatUsd(cents: number): string {
  return `$${(Math.max(0, cents) / 100).toFixed(2)}`;
}

function formatDate(ts?: { toDate?: () => Date } | null): string {
  if (!ts?.toDate) return '—';
  try {
    return ts.toDate().toISOString().slice(0, 10);
  } catch {
    return '—';
  }
}

export interface AdminActor {
  uid: string;
  email: string;
  role: 'super_admin' | 'moderator';
}

type GuardFn = (label: string, action: () => Promise<void>) => void;

export function AdminAdvertisersPanel({
  advertisers,
  campaigns,
  actor,
  onRefresh,
  runGuarded,
}: {
  advertisers: AdvertiserAccount[];
  campaigns: AdCampaignItem[];
  actor: AdminActor;
  onRefresh: () => Promise<void>;
  runGuarded: GuardFn;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AdvertiserAccount['status']>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return advertisers.filter((adv) => {
      if (statusFilter !== 'all' && adv.status !== statusFilter) return false;
      if (!q) return true;
      return (
        adv.businessName.toLowerCase().includes(q) ||
        adv.contactEmail.toLowerCase().includes(q) ||
        adv.country.toLowerCase().includes(q)
      );
    });
  }, [advertisers, search, statusFilter]);

  const campaignCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of campaigns) m.set(c.advertiserUid, (m.get(c.advertiserUid) || 0) + 1);
    return m;
  }, [campaigns]);

  return (
    <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="font-display text-sm font-bold flex items-center gap-2">
          <Building2 className="w-4 h-4 text-[#E5484D]" /> Registered Advertisers ({filtered.length})
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-52">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search business..."
              className="w-full min-h-[38px] pl-8 pr-3 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | AdvertiserAccount['status'])}
            className="min-h-[38px] px-2.5 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
          >
            <option value="all">All statuses</option>
            <option value="pending">Pending</option>
            <option value="verified">Verified</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="p-6 text-sm text-zinc-500">No advertiser accounts match your filter.</p>
      ) : (
        <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
          {filtered.map((adv) => (
            <div key={adv.uid} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5 min-w-0">
                <div className="font-bold text-sm truncate">{adv.businessName}</div>
                <div className="text-zinc-500 break-all">
                  {adv.contactEmail} · {adv.country} · {campaignCounts.get(adv.uid) || 0} campaigns
                  {adv.taxIdMask ? ` · Ref ${adv.taxIdMask}` : ''}
                </div>
                {adv.website && <div className="text-[11px] text-sky-600 dark:text-sky-400 truncate">{adv.website}</div>}
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className="uppercase font-bold px-2 py-1 rounded bg-[#F4F4F0] dark:bg-zinc-800">
                  {adv.status}
                </span>
                <button
                  disabled={busyId === adv.uid}
                  onClick={() =>
                    runGuarded(`Verify Advertiser (${adv.businessName})`, async () => {
                      setBusyId(adv.uid);
                      try {
                        await reviewAdvertiserAccountAdmin(actor, adv.uid, 'verified');
                        await onRefresh();
                      } finally {
                        setBusyId(null);
                      }
                    })
                  }
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                >
                  Verify
                </button>
                <button
                  disabled={busyId === adv.uid}
                  onClick={() =>
                    runGuarded(`Suspend Advertiser (${adv.businessName})`, async () => {
                      setBusyId(adv.uid);
                      try {
                        await reviewAdvertiserAccountAdmin(actor, adv.uid, 'suspended');
                        await onRefresh();
                      } finally {
                        setBusyId(null);
                      }
                    })
                  }
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold cursor-pointer"
                >
                  Suspend
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminCampaignsPanel({
  ads,
  transactions,
  actor,
  onRefresh,
  runGuarded,
  onGoToPayments,
}: {
  ads: AdCampaignItem[];
  transactions: AdTransactionItem[];
  actor: AdminActor;
  onRefresh: () => Promise<void>;
  runGuarded: GuardFn;
  onGoToPayments: (searchTerm: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AdStatus>('all');
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [reasonMap, setReasonMap] = useState<Record<string, AdRejectionCategory>>({});
  const [scanMap, setScanMap] = useState<Record<string, AdSafetyScanResult>>({});
  const [allowUnpaidOverride, setAllowUnpaidOverride] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');

  // Soft-removal modal state (preserves payment & campaign history!)
  const [removeTarget, setRemoveTarget] = useState<AdCampaignItem | null>(null);
  const [removeReason, setRemoveReason] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ads.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.advertiserName.toLowerCase().includes(q) ||
        (a.invoiceNumber || '').toLowerCase().includes(q)
      );
    });
  }, [ads, search, statusFilter]);

  const txByCampaign = useMemo(() => {
    const map = new Map<string, AdTransactionItem>();
    for (const tx of transactions) map.set(tx.campaignId, tx);
    return map;
  }, [transactions]);

  const act = async (ad: AdCampaignItem, status: AdStatus, settleEst = false) => {
    if (status === 'active' && ad.paymentStatus !== 'verified' && !ad.isTestData && !allowUnpaidOverride[ad.id]) {
      setFeedback('Unpaid campaign blocked from activation. Verify payment first or check "Allow unpaid owner override" for complimentary ads.');
      return;
    }
    runGuarded(`Set Ad "${ad.title.slice(0, 24)}" to ${status}`, async () => {
      setBusyId(ad.id);
      setFeedback('');
      try {
        await moderateAdCampaignAdmin(actor, ad.id, status, noteMap[ad.id] || `Set to ${status}`, {
          spentCents: settleEst ? computeEstimatedAdSpendCents(ad) : undefined,
          rejectionReason: status === 'rejected' ? reasonMap[ad.id] || 'other' : undefined,
        });
        setFeedback(`Campaign "${ad.title}" updated to ${status}.`);
        await onRefresh();
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : 'Action failed.');
      } finally {
        setBusyId(null);
      }
    });
  };

  const handleScan = async (ad: AdCampaignItem) => {
    setBusyId(ad.id);
    setFeedback('');
    try {
      const res = await runAdSafetyScan({ title: ad.title, copy: ad.copy, targetUrl: ad.targetUrl });
      setScanMap((m) => ({ ...m, [ad.id]: res }));
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Safety scan failed.');
    } finally {
      setBusyId(null);
    }
  };

  const confirmSoftRemove = () => {
    if (!removeTarget) return;
    const target = removeTarget;
    const finalReason = removeReason.trim() || 'Removed by platform owner for policy or quality review';
    runGuarded(`Remove Ad "${target.title.slice(0, 24)}"`, async () => {
      setBusyId(target.id);
      setFeedback('');
      try {
        await softRemoveAdCampaignAdmin(actor, target.id, target.title, finalReason);
        setRemoveTarget(null);
        setRemoveReason('');
        setFeedback(`Campaign "${target.title}" removed immediately. Payment & audit history preserved.`);
        await onRefresh();
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : 'Remove failed.');
      } finally {
        setBusyId(null);
      }
    });
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <div className="p-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-xs font-medium">
          {feedback}
        </div>
      )}

      <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="font-display text-sm font-bold flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#E5484D]" /> Ad Campaigns & Approval ({filtered.length})
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-52">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, brand, invoice..."
                className="w-full min-h-[38px] pl-8 pr-3 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | AdStatus)}
              className="min-h-[38px] px-2.5 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
            >
              <option value="all">All statuses</option>
              <option value="pending_review">Pending review</option>
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="rejected">Rejected</option>
              <option value="removed">Removed</option>
              <option value="completed">Completed</option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="p-6 text-sm text-zinc-500">No advertising campaigns match your filter.</p>
        ) : (
          <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
            {filtered.map((ad) => {
              const scan = scanMap[ad.id];
              const tx = txByCampaign.get(ad.id);
              const isVideo = ad.mediaType === 'video' || (Boolean(ad.mediaUrl) && /\.(mp4|webm|mov)(\?|$)/i.test(ad.mediaUrl || ''));
              return (
                <div key={ad.id} className="p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                    {ad.mediaUrl && isSafeMediaUrl(ad.mediaUrl) && (
                      isVideo ? (
                        <video src={ad.mediaUrl} className="w-full sm:w-28 h-24 sm:h-20 rounded-xl object-cover bg-black shrink-0" muted preload="metadata" />
                      ) : (
                        <img src={ad.mediaUrl} alt={ad.title} className="w-full sm:w-28 h-24 sm:h-20 rounded-xl object-cover bg-zinc-200 dark:bg-zinc-800 shrink-0" />
                      )
                    )}
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold">
                        <span className="break-words">{ad.title}</span>
                        {ad.isTestData && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            TEST DATA
                          </span>
                        )}
                        <span
                          className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded ${
                            ad.status === 'removed'
                              ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                              : ad.status === 'active'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-[#F4F4F0] dark:bg-zinc-800'
                          }`}
                        >
                          {ad.status.replace('_', ' ')}
                        </span>
                        <span className={`text-[11px] font-semibold uppercase ${ad.paymentStatus === 'verified' ? 'text-emerald-600' : 'text-amber-600'}`}>
                          Pay: {(ad.paymentStatus || 'unpaid').replace('_', ' ')}
                        </span>
                      </div>
                      <div className="text-xs text-zinc-500 font-mono-num">
                        {ad.advertiserName} · {ad.placement} · Budget {formatUsd(ad.budgetCents)} · {formatCount(ad.impressionsCount)} views / {formatCount(ad.clicksCount)} clicks
                        {ad.invoiceNumber ? ` · ${ad.invoiceNumber}` : ''}
                      </div>
                      <p className="text-xs text-zinc-600 dark:text-zinc-300">{ad.copy}</p>
                      {ad.status === 'removed' && (
                        <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-200">
                          <strong>Removed & deactivated</strong> (history preserved)
                          {ad.removedByEmail ? ` by ${ad.removedByEmail}` : ''}
                          {ad.removedAt ? ` on ${formatDate(ad.removedAt)}` : ''}
                          {ad.removalReason ? ` — Reason: ${ad.removalReason}` : ''}
                        </div>
                      )}
                    </div>
                  </div>

                  {(scan || (ad.safetyRiskFlags && ad.safetyRiskFlags.length > 0)) && (
                    <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs space-y-1">
                      <div className="font-bold flex items-center gap-1.5 text-amber-900 dark:text-amber-300">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Safety Flags {scan ? `(${scan.riskLevel.toUpperCase()} RISK)` : ''}
                      </div>
                      <ul className="list-disc list-inside text-amber-800 dark:text-amber-200">
                        {(scan?.flags || ad.safetyRiskFlags || []).map((f, i) => (
                          <li key={i}>{f}</li>
                        ))}
                      </ul>
                      {scan && scan.flags.length === 0 && <p className="text-emerald-700 dark:text-emerald-300">No risk flags detected.</p>}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
                    <select
                      value={reasonMap[ad.id] || ad.rejectionReason || 'scam'}
                      onChange={(e) => setReasonMap((m) => ({ ...m, [ad.id]: e.target.value as AdRejectionCategory }))}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                    >
                      {Object.entries(AD_REJECTION_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Owner review note..."
                      value={noteMap[ad.id] || ''}
                      onChange={(e) => setNoteMap((m) => ({ ...m, [ad.id]: e.target.value }))}
                      className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        disabled={busyId === ad.id}
                        onClick={() => void handleScan(ad)}
                        className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-zinc-700 font-semibold cursor-pointer"
                      >
                        <ShieldAlert className="w-3.5 h-3.5 text-[#E5484D]" /> Scan
                      </button>
                      {ad.status !== 'active' && (
                        <button
                          disabled={busyId === ad.id}
                          onClick={() => void act(ad, 'active')}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                        >
                          {ad.status === 'paused' ? 'Resume' : 'Approve'}
                        </button>
                      )}
                      {ad.status === 'active' && (
                        <button
                          disabled={busyId === ad.id}
                          onClick={() => void act(ad, 'paused')}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-zinc-700 font-semibold cursor-pointer"
                        >
                          Pause
                        </button>
                      )}
                      {ad.status !== 'rejected' && ad.status !== 'removed' && (
                        <button
                          disabled={busyId === ad.id}
                          onClick={() => void act(ad, 'rejected')}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold cursor-pointer"
                        >
                          Reject
                        </button>
                      )}
                      {tx && (
                        <button
                          onClick={() => onGoToPayments(tx.invoiceNumber)}
                          className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-zinc-700 font-semibold cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" /> Payment Record
                        </button>
                      )}
                      {ad.status !== 'removed' && (
                        <button
                          disabled={busyId === ad.id}
                          onClick={() => {
                            setRemoveTarget(ad);
                            setRemoveReason(noteMap[ad.id] || '');
                          }}
                          className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove
                        </button>
                      )}
                    </div>
                    {ad.paymentStatus !== 'verified' && !ad.isTestData && ad.status !== 'active' && (
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(allowUnpaidOverride[ad.id])}
                          onChange={(e) => setAllowUnpaidOverride((m) => ({ ...m, [ad.id]: e.target.checked }))}
                        />
                        Allow unpaid owner override
                      </label>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Mandatory Soft-Removal Confirmation Modal (preserves history & payment record) */}
      {removeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-red-600">Remove Advertisement</h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Immediately deactivates delivery while keeping payment & campaign history intact.
                </p>
              </div>
              <button onClick={() => setRemoveTarget(null)} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs bg-[#F4F4F0] dark:bg-zinc-900 rounded-xl p-3 space-y-1">
              <div className="font-bold">{removeTarget.title}</div>
              <div className="text-zinc-500">
                {removeTarget.advertiserName} · Pay status: {(removeTarget.paymentStatus || 'unpaid').replace('_', ' ')}
              </div>
            </div>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-zinc-600 dark:text-zinc-400">Reason for removal (recorded in audit log)</span>
              <textarea
                rows={3}
                value={removeReason}
                onChange={(e) => setRemoveReason(e.target.value)}
                placeholder="e.g. Misleading claim reported by users / policy violation"
                className="w-full px-3 py-2 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none resize-none"
              />
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setRemoveTarget(null)}
                className="min-h-[42px] px-4 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === removeTarget.id}
                onClick={confirmSoftRemove}
                className="min-h-[42px] px-4 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Remove & Log
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminPaymentsPanel({
  transactions,
  campaigns,
  actor,
  onRefresh,
  runGuarded,
  initialSearch = '',
}: {
  transactions: AdTransactionItem[];
  campaigns: AdCampaignItem[];
  actor: AdminActor;
  onRefresh: () => Promise<void>;
  runGuarded: GuardFn;
  initialSearch?: string;
}) {
  const [search, setSearch] = useState(initialSearch);
  const [filter, setFilter] = useState<'all' | 'paid' | 'unpaid' | 'pending' | 'failed' | 'refunded'>('all');
  const [refMap, setRefMap] = useState<Record<string, string>>({});
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [receiptTx, setReceiptTx] = useState<AdTransactionItem | null>(null);
  const [feedback, setFeedback] = useState('');

  const campaignMap = useMemo(() => {
    const m = new Map<string, AdCampaignItem>();
    for (const c of campaigns) m.set(c.id, c);
    return m;
  }, [campaigns]);

  // Combine transactions + unpaid campaigns without a transaction row so Unpaid filter is accurate
  const rows = useMemo(() => {
    const txCampaignIds = new Set(transactions.map((t) => t.campaignId));
    const mapped = transactions.map((tx) => {
      const c = campaignMap.get(tx.campaignId);
      const bucket: 'paid' | 'unpaid' | 'pending' | 'failed' | 'refunded' =
        tx.status === 'verified'
          ? 'paid'
          : tx.status === 'awaiting_payment'
            ? 'pending'
            : tx.status === 'failed'
              ? 'failed'
              : 'refunded';
      return {
        key: tx.id,
        tx,
        campaignStatus: c?.status || '—',
        advertiserName: tx.advertiserName,
        campaignTitle: tx.campaignTitle,
        amountCents: tx.amountCents,
        provider: tx.provider,
        ref: tx.providerReference || tx.invoiceNumber,
        dateLabel: formatDate(tx.createdAt),
        bucket,
        isTestData: tx.isTestData,
        verificationLabel: tx.webhookVerified ? 'Webhook Verified' : tx.status === 'verified' ? 'Owner Verified' : 'Awaiting Verification',
        refundLabel: tx.status === 'refunded' ? tx.refundReason || 'Refunded' : '—',
      };
    });

    const unpaidOrphans = campaigns
      .filter((c) => !txCampaignIds.has(c.id))
      .map((c) => ({
        key: `cmp_${c.id}`,
        tx: null as AdTransactionItem | null,
        campaignStatus: c.status,
        advertiserName: c.advertiserName,
        campaignTitle: c.title,
        amountCents: c.budgetCents,
        provider: c.paymentProvider || 'flutterwave',
        ref: c.invoiceNumber || 'NO-INVOICE',
        dateLabel: formatDate(c.createdAt),
        bucket: 'unpaid' as const,
        isTestData: c.isTestData,
        verificationLabel: 'Unpaid',
        refundLabel: '—',
      }));

    const q = search.trim().toLowerCase();
    return [...mapped, ...unpaidOrphans].filter((r) => {
      if (filter !== 'all' && r.bucket !== filter) return false;
      if (!q) return true;
      return (
        r.advertiserName.toLowerCase().includes(q) ||
        r.campaignTitle.toLowerCase().includes(q) ||
        r.ref.toLowerCase().includes(q)
      );
    });
  }, [transactions, campaigns, campaignMap, search, filter]);

  const realVerifiedRevenue = transactions
    .filter((tx) => tx.status === 'verified' && !tx.isTestData)
    .reduce((sum, tx) => sum + tx.amountCents, 0);
  const testVolume = transactions.filter((tx) => tx.isTestData).reduce((sum, tx) => sum + tx.amountCents, 0);
  const refundedTotal = transactions
    .filter((tx) => tx.status === 'refunded' && !tx.isTestData)
    .reduce((sum, tx) => sum + tx.amountCents, 0);

  const handleTx = (tx: AdTransactionItem, status: 'verified' | 'refunded' | 'failed') => {
    runGuarded(`Mark Invoice ${tx.invoiceNumber} ${status}`, async () => {
      setBusyId(tx.id);
      setFeedback('');
      try {
        await adminUpdateTransactionStatus(actor, tx, status, {
          providerReference: refMap[tx.id] || undefined,
          refundReason: status === 'refunded' ? noteMap[tx.id] || 'Refunded by owner' : undefined,
        });
        setFeedback(`Invoice ${tx.invoiceNumber} updated to ${status}.`);
        await onRefresh();
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : 'Update failed.');
      } finally {
        setBusyId(null);
      }
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
          <div className="text-xs text-zinc-500">Verified Real Payments</div>
          <div className="font-mono-num text-xl font-bold text-emerald-600 mt-1">{formatUsd(realVerifiedRevenue)}</div>
          <div className="text-[11px] text-zinc-500">Actual verified revenue</div>
        </div>
        <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
          <div className="text-xs text-zinc-500">TEST DATA Volume</div>
          <div className="font-mono-num text-xl font-bold text-amber-600 mt-1">{formatUsd(testVolume)}</div>
          <div className="text-[11px] text-zinc-500">Excluded from revenue</div>
        </div>
        <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
          <div className="text-xs text-zinc-500">Real Refunds Issued</div>
          <div className="font-mono-num text-xl font-bold mt-1">{formatUsd(refundedTotal)}</div>
          <div className="text-[11px] text-zinc-500">No raw card/CVV data stored</div>
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-xs font-medium">
          {feedback}
        </div>
      )}

      <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="font-display text-sm font-bold flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#E5484D]" /> Advertiser Payments Ledger ({rows.length})
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search advertiser, ad, ref..."
                className="w-full min-h-[38px] pl-8 pr-3 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'paid', 'unpaid', 'pending', 'failed', 'refunded'] as const).map((key) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                  filter === key
                    ? 'bg-[#E5484D] text-white'
                    : 'bg-[#F4F4F0] dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {key}
              </button>
            ))}
          </div>
        </div>

        {rows.length === 0 ? (
          <p className="p-6 text-sm text-zinc-500">No payment records match your filter.</p>
        ) : (
          <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
            {rows.map((r) => (
              <div key={r.key} className="p-4 space-y-2.5 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 font-bold text-sm">
                      <span>{r.advertiserName}</span>
                      <span className="font-normal text-zinc-500">· {r.campaignTitle}</span>
                      {r.isTestData && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          TEST DATA
                        </span>
                      )}
                    </div>
                    <div className="text-zinc-500 font-mono-num flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>{AD_PROVIDER_LABELS[r.provider]}</span>
                      <span>Ref: {r.ref}</span>
                      <span>Date: {r.dateLabel}</span>
                      <span>Ad Status: {r.campaignStatus.replace('_', ' ')}</span>
                    </div>
                    <div className="text-[11px] flex flex-wrap gap-x-3">
                      <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                        Verification: {r.verificationLabel}
                      </span>
                      {r.refundLabel !== '—' && <span className="text-sky-600">Refund: {r.refundLabel}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono-num font-bold text-sm">{formatUsd(r.amountCents)}</span>
                    <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded bg-[#F4F4F0] dark:bg-zinc-800">
                      {r.bucket}
                    </span>
                    {r.tx && (
                      <button
                        onClick={() => setReceiptTx(r.tx)}
                        className="min-h-[34px] inline-flex items-center gap-1 px-2.5 rounded-lg border border-[#E6E6E1] dark:border-zinc-700 font-semibold cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" /> Receipt
                      </button>
                    )}
                  </div>
                </div>

                {r.tx && (
                  <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      placeholder="Gateway reference ID"
                      value={refMap[r.tx.id] ?? r.tx.providerReference ?? ''}
                      onChange={(e) => setRefMap((m) => ({ ...m, [r.tx!.id]: e.target.value }))}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 font-mono-num outline-none"
                    />
                    <input
                      type="text"
                      placeholder="Refund / audit note"
                      value={noteMap[r.tx.id] ?? r.tx.refundReason ?? ''}
                      onChange={(e) => setNoteMap((m) => ({ ...m, [r.tx!.id]: e.target.value }))}
                      className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                    />
                    <div className="flex flex-wrap gap-2">
                      {r.tx.status !== 'verified' && (
                        <button
                          disabled={busyId === r.tx.id}
                          onClick={() => handleTx(r.tx!, 'verified')}
                          className="min-h-[38px] px-3 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                        >
                          Mark Verified
                        </button>
                      )}
                      {r.tx.status !== 'refunded' && (
                        <button
                          disabled={busyId === r.tx.id}
                          onClick={() => handleTx(r.tx!, 'refunded')}
                          className="min-h-[38px] inline-flex items-center gap-1 px-3 rounded-lg bg-sky-600 text-white font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Refund
                        </button>
                      )}
                      {r.tx.status === 'awaiting_payment' && (
                        <button
                          disabled={busyId === r.tx.id}
                          onClick={() => handleTx(r.tx!, 'failed')}
                          className="min-h-[38px] px-3 rounded-lg border border-red-300 text-red-600 font-semibold cursor-pointer"
                        >
                          Mark Failed
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {receiptTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold">Payment Receipt</h3>
                <p className="text-xs font-mono-num text-zinc-500">{receiptTx.invoiceNumber}</p>
              </div>
              <button onClick={() => setReceiptTx(null)} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="border-t border-b border-[#E6E6E1] dark:border-zinc-800 py-3 space-y-2 text-xs">
              <div className="flex justify-between gap-2"><span className="text-zinc-500">Advertiser</span><span className="font-semibold">{receiptTx.advertiserName}</span></div>
              <div className="flex justify-between gap-2"><span className="text-zinc-500">Campaign</span><span className="font-semibold">{receiptTx.campaignTitle}</span></div>
              <div className="flex justify-between gap-2"><span className="text-zinc-500">Method</span><span>{AD_PROVIDER_LABELS[receiptTx.provider]}</span></div>
              <div className="flex justify-between gap-2"><span className="text-zinc-500">Ref</span><span className="font-mono-num">{receiptTx.providerReference || receiptTx.invoiceNumber}</span></div>
              <div className="flex justify-between gap-2"><span className="text-zinc-500">Status</span><span className="uppercase font-bold">{receiptTx.status.replace('_', ' ')}</span></div>
              <div className="flex justify-between text-sm font-bold pt-2 border-t border-[#E6E6E1] dark:border-zinc-800 font-mono-num">
                <span>Total ({receiptTx.currency})</span>
                <span>{formatUsd(receiptTx.amountCents)}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => window.print()} className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold cursor-pointer">
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
              <button onClick={() => setReceiptTx(null)} className="min-h-[40px] px-4 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 text-xs font-semibold cursor-pointer">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminAdComplaintsPanel({
  adComplaints,
  actor,
  onRefresh,
}: {
  adComplaints: AdComplaintItem[];
  actor: AdminActor;
  onRefresh: () => Promise<void>;
}) {
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  return (
    <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 font-display text-sm font-bold flex items-center gap-2">
        <Flag className="w-4 h-4 text-[#E5484D]" /> Ad Complaints ({adComplaints.length})
      </div>
      {adComplaints.length === 0 ? (
        <p className="p-6 text-sm text-zinc-500">No advertising complaints reported.</p>
      ) : (
        <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
          {adComplaints.map((c) => (
            <div key={c.id} className="p-4 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-sm">{c.campaignTitle}</span>{' '}
                  <span className="text-red-600 font-semibold">· {AD_REJECTION_LABELS[c.category]}</span>
                </div>
                <span className="uppercase font-bold px-2 py-0.5 rounded bg-[#F4F4F0] dark:bg-zinc-800">{c.status}</span>
              </div>
              <p className="text-zinc-700 dark:text-zinc-300">{c.details}</p>
              <div className="text-[11px] text-zinc-500">Reported by {c.reporterName} · {formatRelativeTime(c.createdAt)}</div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <input
                  type="text"
                  placeholder="Resolution note..."
                  value={noteMap[c.id] ?? c.adminNote ?? ''}
                  onChange={(e) => setNoteMap((m) => ({ ...m, [c.id]: e.target.value }))}
                  className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                />
                <div className="flex gap-2">
                  <button
                    disabled={busyId === c.id}
                    onClick={() => {
                      setBusyId(c.id);
                      void resolveAdComplaintAdmin(actor, c.id, 'resolved', noteMap[c.id] || '').then(onRefresh).finally(() => setBusyId(null));
                    }}
                    className="min-h-[38px] px-3 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                  >
                    Resolve
                  </button>
                  <button
                    disabled={busyId === c.id}
                    onClick={() => {
                      setBusyId(c.id);
                      void resolveAdComplaintAdmin(actor, c.id, 'dismissed', noteMap[c.id] || '').then(onRefresh).finally(() => setBusyId(null));
                    }}
                    className="min-h-[38px] px-3 rounded-lg border border-[#E6E6E1] dark:border-zinc-700 font-semibold cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminAppealsPanel({
  appeals,
  adAppeals = [],
  actor,
  onRefresh,
}: {
  appeals: MonetizationAppealItem[];
  adAppeals?: AdAppealItem[];
  actor: AdminActor;
  onRefresh: () => Promise<void>;
}) {
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 font-display text-sm font-bold flex items-center gap-2">
          <Scale className="w-4 h-4 text-[#E5484D]" /> Creator Monetization Appeals ({appeals.length})
        </div>
        {appeals.length === 0 ? (
          <p className="p-6 text-sm text-zinc-500">No monetization appeals submitted.</p>
        ) : (
          <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
            {appeals.map((a) => (
              <div key={a.id} className="p-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-sm">{a.displayName}</span>{' '}
                    <span className="text-zinc-500">@{a.handle} · {a.previousStatus.replace('_', ' ')}</span>
                  </div>
                  <span className="uppercase font-bold px-2 py-0.5 rounded bg-[#F4F4F0] dark:bg-zinc-800">{a.status}</span>
                </div>
                <p className="text-zinc-700 dark:text-zinc-300">{a.message}</p>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <input
                    type="text"
                    placeholder="Decision note shown to creator..."
                    value={noteMap[a.id] ?? a.adminNote ?? ''}
                    onChange={(e) => setNoteMap((m) => ({ ...m, [a.id]: e.target.value }))}
                    className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                  />
                  <div className="flex gap-2">
                    <button
                      disabled={busyId === a.id}
                      onClick={() => {
                        setBusyId(a.id);
                        void resolveAppealAdmin(actor, a.id, 'approved', noteMap[a.id] || '').then(onRefresh).finally(() => setBusyId(null));
                      }}
                      className="min-h-[38px] px-3 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      disabled={busyId === a.id}
                      onClick={() => {
                        setBusyId(a.id);
                        void resolveAppealAdmin(actor, a.id, 'rejected', noteMap[a.id] || '').then(onRefresh).finally(() => setBusyId(null));
                      }}
                      className="min-h-[38px] px-3 rounded-lg bg-red-600 text-white font-semibold cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {adAppeals.length > 0 && (
        <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 font-display text-sm font-bold flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#E5484D]" /> Advertiser Appeals ({adAppeals.length})
          </div>
          <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
            {adAppeals.map((a) => (
              <div key={a.id} className="p-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><span className="font-bold text-sm">{a.campaignTitle}</span> <span className="text-zinc-500">· {a.advertiserName}</span></div>
                  <span className="uppercase font-bold px-2 py-0.5 rounded bg-[#F4F4F0] dark:bg-zinc-800">{a.status}</span>
                </div>
                <p className="text-zinc-700 dark:text-zinc-300">{a.message}</p>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <input
                    type="text"
                    placeholder="Decision note..."
                    value={noteMap[a.id] ?? a.adminNote ?? ''}
                    onChange={(e) => setNoteMap((m) => ({ ...m, [a.id]: e.target.value }))}
                    className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                  />
                  <div className="flex gap-2">
                    <button
                      disabled={busyId === a.id}
                      onClick={() => {
                        setBusyId(a.id);
                        void resolveAdAppealAdmin(actor, a.id, 'approved', noteMap[a.id] || '').then(onRefresh).finally(() => setBusyId(null));
                      }}
                      className="min-h-[38px] px-3 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      disabled={busyId === a.id}
                      onClick={() => {
                        setBusyId(a.id);
                        void resolveAdAppealAdmin(actor, a.id, 'rejected', noteMap[a.id] || '').then(onRefresh).finally(() => setBusyId(null));
                      }}
                      className="min-h-[38px] px-3 rounded-lg bg-red-600 text-white font-semibold cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminSupportPanel({
  tickets,
  actor,
  onRefresh,
}: {
  tickets: SupportTicketItem[];
  actor: AdminActor;
  onRefresh: () => Promise<void>;
}) {
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  return (
    <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 font-display text-sm font-bold flex items-center gap-2">
        <LifeBuoy className="w-4 h-4 text-[#E5484D]" /> User Support Tickets ({tickets.length})
      </div>
      {tickets.length === 0 ? (
        <p className="p-6 text-sm text-zinc-500">No support tickets submitted.</p>
      ) : (
        <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
          {tickets.map((tk) => (
            <div key={tk.id} className="p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-sm">{tk.subject}</span>{' '}
                  <span className="text-zinc-500">· {tk.displayName} ({tk.category})</span>
                </div>
                <span className="uppercase font-bold px-2 py-0.5 rounded bg-[#F4F4F0] dark:bg-zinc-800">
                  {tk.status.replace('_', ' ')}
                </span>
              </div>
              <p className="text-zinc-700 dark:text-zinc-300">{tk.message}</p>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <input
                  type="text"
                  placeholder="Write support reply..."
                  value={replyMap[tk.id] ?? tk.adminReply ?? ''}
                  onChange={(e) => setReplyMap((m) => ({ ...m, [tk.id]: e.target.value }))}
                  className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                />
                <div className="flex gap-2">
                  <button
                    disabled={busyId === tk.id}
                    onClick={() => {
                      setBusyId(tk.id);
                      void respondSupportTicketAdmin(actor, tk.id, 'in_progress', replyMap[tk.id] || '').then(onRefresh).finally(() => setBusyId(null));
                    }}
                    className="min-h-[38px] px-3 rounded-lg border border-[#E6E6E1] dark:border-zinc-700 font-semibold cursor-pointer"
                  >
                    In Progress
                  </button>
                  <button
                    disabled={busyId === tk.id}
                    onClick={() => {
                      setBusyId(tk.id);
                      void respondSupportTicketAdmin(actor, tk.id, 'resolved', replyMap[tk.id] || '').then(onRefresh).finally(() => setBusyId(null));
                    }}
                    className="min-h-[38px] px-3 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                  >
                    Resolve
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
