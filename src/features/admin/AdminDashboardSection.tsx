import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  BadgeCheck,
  Building2,
  CreditCard,
  DollarSign,
  Flag,
  LayoutDashboard,
  Lock,
  Megaphone,
  Menu,
  ScrollText,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Trash2,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Avatar } from '../../components/ui/MediaThumb';
import { OwnerSecurityModal } from '../../components/ui/OwnerSecurityModal';
import { VerifiedBadge } from '../../components/ui/VerifiedBadge';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  fetchAllAdAppealsAdmin,
  fetchAllAdCampaignsAdmin,
  fetchAllAdComplaintsAdmin,
  fetchAllAdTransactionsAdmin,
  fetchAllAdvertiserAccountsAdmin,
  fetchAllAppealsAdmin,
  fetchAllSupportTicketsAdmin,
} from '../../services/ecosystemService';
import {
  adminProcessPayout,
  adminRecordEarningLedger,
  adminUpdateUserFlags,
  assignUserRole,
  deleteStory,
  getMonetizationConfig,
  getSystemConfig,
  listAdminLogs,
  listEarningLedgers,
  listMonetizationApplications,
  listPayoutRequests,
  listPlatformExpenses,
  listReports,
  listRoleRecords,
  resolveReport,
  reviewMonetizationApplication,
  saveMonetizationConfig,
} from '../../services/platformService';
import {
  deleteContentItem,
  listPublicPosts,
  listPublicProfiles,
  listPublicShorts,
  listPublicVideos,
} from '../../services/socialService';
import {
  DEFAULT_MONETIZATION_CONFIG,
  DEFAULT_SYSTEM_CONFIG,
  PAYOUT_METHOD_LABELS,
  SUPER_ADMIN_EMAIL,
  type AdAppealItem,
  type AdCampaignItem,
  type AdComplaintItem,
  type AdTransactionItem,
  type AdminLogItem,
  type AdvertiserAccount,
  type EarningLedgerItem,
  type MonetizationAppealItem,
  type MonetizationApplication,
  type MonetizationConfig,
  type PayoutRequestItem,
  type PlatformExpenseItem,
  type PostItem,
  type ReportItem,
  type RoleRecord,
  type ShortItem,
  type SupportTicketItem,
  type SystemConfig,
  type UserProfile,
  type UserRole,
  type VideoItem,
} from '../../types/models';
import { formatCount, formatRelativeTime } from '../../utils/format';
import {
  AdminAdComplaintsPanel,
  AdminAdvertisersPanel,
  AdminAppealsPanel,
  AdminCampaignsPanel,
  AdminPaymentsPanel,
  AdminSupportPanel,
} from './AdminEcosystemPanels';
import { AdminExpensesPanel, AdminSecurityPanel, AdminSystemConfigPanel } from './AdminOwnerPanels';

function formatUsd(cents: number): string {
  return `$${cents < 0 ? '-' : ''}${(Math.abs(cents) / 100).toFixed(2)}`;
}

type AdminModule =
  | 'overview'
  | 'users'
  | 'advertisers'
  | 'ads'
  | 'payments'
  | 'monetization'
  | 'revenue'
  | 'reports'
  | 'moderation'
  | 'security'
  | 'config'
  | 'staff'
  | 'logs';

export function AdminDashboardSection() {
  const { user, profile, role, isSuperAdmin, isModerator, isOwnerStepUpFresh } = useAuth();
  const { t } = useLanguage();
  const [activeModule, setActiveModule] = useState<AdminModule>(isSuperAdmin ? 'overview' : 'reports');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');

  // Step-up modal for privileged actions
  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [pendingActionLabel, setPendingActionLabel] = useState('');
  const [pendingActionFn, setPendingActionFn] = useState<(() => Promise<void>) | null>(null);

  // Filters & searches
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'online' | 'suspended' | 'verified'>('all');
  const [logSearch, setLogSearch] = useState('');
  const [paymentJumpSearch, setPaymentJumpSearch] = useState('');
  const [reportsSubTab, setReportsSubTab] = useState<'reports' | 'ad_complaints' | 'support' | 'appeals'>('reports');

  // Platform data
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [roles, setRoles] = useState<Record<string, RoleRecord>>({});
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [shorts, setShorts] = useState<ShortItem[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [applications, setApplications] = useState<MonetizationApplication[]>([]);
  const [ledgers, setLedgers] = useState<EarningLedgerItem[]>([]);
  const [payouts, setPayouts] = useState<PayoutRequestItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [ads, setAds] = useState<AdCampaignItem[]>([]);
  const [adTransactions, setAdTransactions] = useState<AdTransactionItem[]>([]);
  const [advertisers, setAdvertisers] = useState<AdvertiserAccount[]>([]);
  const [adAppeals, setAdAppeals] = useState<AdAppealItem[]>([]);
  const [adComplaints, setAdComplaints] = useState<AdComplaintItem[]>([]);
  const [appeals, setAppeals] = useState<MonetizationAppealItem[]>([]);
  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [expenses, setExpenses] = useState<PlatformExpenseItem[]>([]);
  const [logs, setLogs] = useState<AdminLogItem[]>([]);
  const [config, setConfig] = useState<MonetizationConfig>(DEFAULT_MONETIZATION_CONFIG);
  const [systemConfig, setSystemConfig] = useState<SystemConfig>(DEFAULT_SYSTEM_CONFIG);

  // Manual ledger form
  const [ledgerCreatorUid, setLedgerCreatorUid] = useState('');
  const [ledgerPeriod, setLedgerPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [ledgerEligibleViews, setLedgerEligibleViews] = useState('0');
  const [ledgerInvalidViews, setLedgerInvalidViews] = useState('0');
  const [ledgerEngagement, setLedgerEngagement] = useState('0');
  const [ledgerStatus, setLedgerStatus] = useState<'pending' | 'approved' | 'paid' | 'held_fraud'>('pending');
  const [ledgerNote, setLedgerNote] = useState('');
  const [ledgerIsTest, setLedgerIsTest] = useState(true);

  const actor = user
    ? {
        uid: user.uid,
        email: user.email || '',
        role,
        displayName: profile?.displayName || user.displayName || 'Owner',
      }
    : null;

  const runGuarded = (label: string, action: () => Promise<void>) => {
    if (isSuperAdmin && systemConfig.requireOwner2FA && !isOwnerStepUpFresh) {
      setPendingActionLabel(label);
      setPendingActionFn(() => action);
      setSecurityModalOpen(true);
      return;
    }
    void action();
  };

  const loadAll = async () => {
    if (!isModerator) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [uList, vList, sList, pList, rList, tList, sysCfg] = await Promise.all([
        listPublicProfiles(100).catch(() => []),
        listPublicVideos(50).catch(() => []),
        listPublicShorts(50).catch(() => []),
        listPublicPosts(50).catch(() => []),
        listReports().catch(() => []),
        fetchAllSupportTicketsAdmin().catch(() => []),
        getSystemConfig(),
      ]);
      setUsers(uList);
      setVideos(vList);
      setShorts(sList);
      setPosts(pList);
      setReports(rList);
      setTickets(tList);
      setSystemConfig(sysCfg);

      if (isSuperAdmin) {
        const [
          roleList,
          appList,
          ledList,
          payList,
          logList,
          adList,
          adTxList,
          advList,
          adAppealList,
          adComplaintList,
          appealList,
          expList,
          cfg,
        ] = await Promise.all([
          listRoleRecords().catch(() => []),
          listMonetizationApplications().catch(() => []),
          listEarningLedgers().catch(() => []),
          listPayoutRequests().catch(() => []),
          listAdminLogs(120).catch(() => []),
          fetchAllAdCampaignsAdmin().catch(() => []),
          fetchAllAdTransactionsAdmin().catch(() => []),
          fetchAllAdvertiserAccountsAdmin().catch(() => []),
          fetchAllAdAppealsAdmin().catch(() => []),
          fetchAllAdComplaintsAdmin().catch(() => []),
          fetchAllAppealsAdmin().catch(() => []),
          listPlatformExpenses().catch(() => []),
          getMonetizationConfig(),
        ]);
        const roleMap: Record<string, RoleRecord> = {};
        for (const r of roleList) roleMap[r.uid] = r;
        setRoles(roleMap);
        setApplications(appList);
        setLedgers(ledList);
        setPayouts(payList);
        setLogs(logList);
        setAds(adList);
        setAdTransactions(adTxList);
        setAdvertisers(advList);
        setAdAppeals(adAppealList);
        setAdComplaints(adComplaintList);
        setAppeals(appealList);
        setExpenses(expList);
        setConfig(cfg);
        if (!ledgerCreatorUid && uList.length > 0) setLedgerCreatorUid(uList[0].uid);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [isSuperAdmin, isModerator]);

  const metrics = useMemo(() => {
    const activeUsers = users.filter((u) => u.isOnline).length;
    const activeCampaigns = ads.filter((a) => a.status === 'active').length;
    const pendingCampaigns = ads.filter((a) => a.status === 'pending_review').length;
    const verifiedPaymentsCount = adTransactions.filter((t) => t.status === 'verified' && !t.isTestData).length;
    const verifiedAdRevenueCents = adTransactions
      .filter((t) => t.status === 'verified' && !t.isTestData)
      .reduce((s, t) => s + t.amountCents, 0);
    const testAdVolumeCents = adTransactions
      .filter((t) => t.isTestData)
      .reduce((s, t) => s + t.amountCents, 0);
    const realRefundsCents = adTransactions
      .filter((t) => t.status === 'refunded' && !t.isTestData)
      .reduce((s, t) => s + t.amountCents, 0);
    const paidCreatorEarningsCents = ledgers
      .filter((l) => l.status === 'paid' && !l.isTestData)
      .reduce((s, l) => s + l.netCents, 0);
    const testCreatorEarningsCents = ledgers
      .filter((l) => l.isTestData && l.status !== 'held_fraud')
      .reduce((s, l) => s + l.netCents, 0);
    const realExpensesCents = expenses
      .filter((e) => !e.isTestData)
      .reduce((s, e) => s + e.amountCents, 0);
    const netPlatformRevenueCents =
      verifiedAdRevenueCents - realRefundsCents - paidCreatorEarningsCents - realExpensesCents;
    const openReports = reports.filter((r) => r.status === 'open' || r.status === 'reviewing').length;
    const openAdComplaints = adComplaints.filter((c) => c.status === 'open' || c.status === 'reviewing').length;
    const pendingApps = applications.filter((a) => a.status === 'pending').length;
    const pendingPayouts = payouts.filter((p) => p.status === 'requested' || p.status === 'approved').length;

    return {
      activeUsers,
      activeCampaigns,
      pendingCampaigns,
      verifiedPaymentsCount,
      verifiedAdRevenueCents,
      testAdVolumeCents,
      realRefundsCents,
      paidCreatorEarningsCents,
      testCreatorEarningsCents,
      realExpensesCents,
      netPlatformRevenueCents,
      openReports,
      openAdComplaints,
      pendingApps,
      pendingPayouts,
    };
  }, [users, ads, adTransactions, ledgers, expenses, reports, adComplaints, applications, payouts]);

  const growthData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const u of users) {
      const dateStr = u.createdAt?.toDate
        ? u.createdAt.toDate().toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10);
      counts.set(dateStr, (counts.get(dateStr) || 0) + 1);
    }
    const sorted = Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    let running = 0;
    return sorted.map(([date, added]) => {
      running += added;
      return { date, users: running };
    });
  }, [users]);

  const revenueChartData = useMemo(
    () => [
      { label: 'Verified Ads', usd: Number((metrics.verifiedAdRevenueCents / 100).toFixed(2)) },
      { label: 'Creator Paid', usd: Number((metrics.paidCreatorEarningsCents / 100).toFixed(2)) },
      { label: 'Expenses', usd: Number((metrics.realExpensesCents / 100).toFixed(2)) },
      { label: 'Refunds', usd: Number((metrics.realRefundsCents / 100).toFixed(2)) },
      { label: 'Net Rev', usd: Number((metrics.netPlatformRevenueCents / 100).toFixed(2)) },
    ],
    [metrics],
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter === 'online' && !u.isOnline) return false;
      if (userFilter === 'suspended' && !u.isSuspended) return false;
      if (userFilter === 'verified' && !u.isVerifiedCreator) return false;
      if (!q) return true;
      return u.displayName.toLowerCase().includes(q) || u.handle.toLowerCase().includes(q);
    });
  }, [users, userSearch, userFilter]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        l.action.toLowerCase().includes(q) ||
        l.actorEmail.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q),
    );
  }, [logs, logSearch]);

  const backupData = useMemo(
    () => ({
      users: users.map((u) => ({ uid: u.uid, displayName: u.displayName, handle: u.handle, isVerifiedCreator: u.isVerifiedCreator, monetizationStatus: u.monetizationStatus, isSuspended: u.isSuspended })),
      roles: Object.values(roles),
      monetizationConfig: config,
      systemConfig,
      monetizationApplications: applications,
      earningLedgers: ledgers,
      payoutRequests: payouts,
      advertiserAccounts: advertisers,
      adCampaigns: ads,
      adTransactions,
      adAppeals,
      adComplaints,
      platformExpenses: expenses,
      reports,
      adminLogs: logs,
    }),
    [users, roles, config, systemConfig, applications, ledgers, payouts, advertisers, ads, adTransactions, adAppeals, adComplaints, expenses, reports, logs],
  );

  if (!isModerator || !actor) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <Lock className="w-10 h-10 mx-auto text-zinc-400" />
        <h1 className="font-display text-2xl font-bold">Restricted Access</h1>
        <p className="text-sm text-zinc-500">
          This area is restricted to the securely provisioned DIEUDONNE owner and authorized moderators only.
        </p>
      </div>
    );
  }

  const allNavItems: Array<{ id: AdminModule; label: string; icon: typeof Shield; badge?: number; ownerOnly?: boolean }> = [
    { id: 'overview', label: 'Analytics Overview', icon: LayoutDashboard, ownerOnly: true },
    { id: 'users', label: 'Users', icon: Users, badge: users.length, ownerOnly: true },
    { id: 'advertisers', label: 'Advertisers', icon: Building2, badge: advertisers.length, ownerOnly: true },
    { id: 'ads', label: 'Advertisements', icon: Megaphone, badge: metrics.pendingCampaigns || undefined, ownerOnly: true },
    { id: 'payments', label: 'Payments', icon: CreditCard, badge: adTransactions.filter((tx) => tx.status === 'awaiting_payment').length || undefined, ownerOnly: true },
    { id: 'monetization', label: 'Creator Monetization', icon: Wallet, badge: metrics.pendingApps + metrics.pendingPayouts || undefined, ownerOnly: true },
    { id: 'revenue', label: 'Expenses & Revenue', icon: DollarSign, ownerOnly: true },
    { id: 'reports', label: 'Reports & Complaints', icon: Flag, badge: metrics.openReports + metrics.openAdComplaints || undefined },
    { id: 'moderation', label: 'Content Moderation', icon: Activity },
    { id: 'security', label: 'Security & 2FA', icon: ShieldCheck, ownerOnly: true },
    { id: 'config', label: 'System Config & Backups', icon: Settings, ownerOnly: true },
    { id: 'staff', label: 'Staff Permissions', icon: UserCog, ownerOnly: true },
    { id: 'logs', label: 'Audit Logs', icon: ScrollText, ownerOnly: true },
  ];
  const navItems = allNavItems.filter((item) => isSuperAdmin || !item.ownerOnly);

  const activeNavMeta = navItems.find((n) => n.id === activeModule) || navItems[0];

  const handleSaveConfig = (e: FormEvent) => {
    e.preventDefault();
    runGuarded('Save Monetization Rules', async () => {
      try {
        await saveMonetizationConfig(
          {
            minAgeYears: Number(config.minAgeYears),
            minSubscribers: Number(config.minSubscribers),
            minVideos: Number(config.minVideos),
            minPhotos: Number(config.minPhotos),
            minViews: Number(config.minViews),
            minShares: Number(config.minShares),
            minLikes: Number(config.minLikes),
            minComments: Number(config.minComments),
            minAccountDays: Number(config.minAccountDays),
            requireVerifiedAccount: Boolean(config.requireVerifiedAccount),
            requireIdentityVerification: Boolean(config.requireIdentityVerification),
            rpmPerThousandViewsUsd: Number(config.rpmPerThousandViewsUsd),
            engagementBonusPerActionUsd: Number(config.engagementBonusPerActionUsd),
            platformFeePercent: Number(config.platformFeePercent),
            minPayoutUsd: Number(config.minPayoutUsd),
          },
          actor,
        );
        setFeedback('Monetization rules saved and logged.');
        await loadAll();
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : 'Failed to save config.');
      }
    });
  };

  const handleRecordLedger = (e: FormEvent) => {
    e.preventDefault();
    const targetUser = users.find((u) => u.uid === ledgerCreatorUid);
    if (!targetUser) return;
    runGuarded('Record Creator Earning Ledger', async () => {
      const elig = Math.max(0, Math.floor(Number(ledgerEligibleViews) || 0));
      const inv = Math.max(0, Math.floor(Number(ledgerInvalidViews) || 0));
      const eng = Math.max(0, Math.floor(Number(ledgerEngagement) || 0));
      const grossCents =
        Math.round((elig / 1000) * config.rpmPerThousandViewsUsd * 100) +
        Math.round(eng * config.engagementBonusPerActionUsd * 100);
      const platformFeeCents = Math.round((grossCents * config.platformFeePercent) / 100);
      const netCents = Math.max(0, grossCents - platformFeeCents);
      try {
        await adminRecordEarningLedger(
          {
            creatorUid: targetUser.uid,
            creatorName: targetUser.displayName,
            period: ledgerPeriod,
            eligibleViews: elig,
            invalidViews: inv,
            engagementActions: eng,
            grossCents,
            platformFeeCents,
            netCents,
            status: ledgerStatus,
            note: ledgerNote.trim() || (ledgerIsTest ? 'Sandbox test ledger entry' : 'Verified period calculation'),
            isTestData: ledgerIsTest,
          },
          actor,
        );
        setLedgerNote('');
        setFeedback(`Ledger entry recorded (${formatUsd(netCents)} net).`);
        await loadAll();
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : 'Failed to record ledger entry.');
      }
    });
  };

  const handleDeleteReportedContent = async (report: ReportItem) => {
    runGuarded(`Remove Reported ${report.targetType}`, async () => {
      try {
        if (report.targetType === 'video') await deleteContentItem('videos', report.targetId);
        else if (report.targetType === 'short') await deleteContentItem('shorts', report.targetId);
        else if (report.targetType === 'post') await deleteContentItem('posts', report.targetId);
        else if (report.targetType === 'story') await deleteStory(report.targetId);
        await resolveReport(report, 'resolved', 'Content removed by moderation', actor);
        setFeedback('Content removed and report marked resolved.');
        await loadAll();
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : 'Moderation delete failed.');
      }
    });
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#141417] border-r border-[#E6E6E1] dark:border-zinc-800">
      <div className="p-4 border-b border-[#E6E6E1] dark:border-zinc-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Shield className="w-5 h-5 text-[#E5484D] shrink-0" />
          <div className="min-w-0">
            <div className="font-display text-sm font-bold truncate">Owner Center</div>
            <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">{role}</div>
          </div>
        </div>
        <button
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <nav className="flex-1 overflow-y-auto p-2.5 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeModule === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setActiveModule(item.id);
                setDrawerOpen(false);
              }}
              className={`w-full min-h-[42px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#E5484D] text-white'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-[#F4F4F0] dark:hover:bg-zinc-900'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0 truncate">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono-num font-bold shrink-0 ${
                    active ? 'bg-white/25 text-white' : 'bg-[#F4F4F0] dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
      <div className="p-3 border-t border-[#E6E6E1] dark:border-zinc-800 text-[10px] text-zinc-500 space-y-1">
        <div className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
          <Lock className="w-3 h-3" /> Private Chats Protected
        </div>
        <div className="truncate">{user?.email}</div>
      </div>
    </div>
  );

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-6">
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* Desktop Persistent Collapsible Sidebar */}
        <aside className="hidden lg:block w-64 shrink-0 rounded-2xl overflow-hidden border border-[#E6E6E1] dark:border-zinc-800 sticky top-20 max-h-[calc(100vh-6rem)]">
          {sidebarContent}
        </aside>

        {/* Mobile Slide-Over Drawer */}
        {drawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-black/55" onClick={() => setDrawerOpen(false)} />
            <div className="relative w-72 max-w-[85vw] h-full shadow-2xl">{sidebarContent}</div>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 w-full space-y-5">
          {/* Header & Mobile Menu Button */}
          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setDrawerOpen(true)}
                className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 cursor-pointer shrink-0"
                aria-label="Open owner menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="font-display text-lg sm:text-xl font-bold truncate flex items-center gap-2">
                  {activeNavMeta.label}
                </h1>
                <p className="text-xs text-zinc-500 truncate">{t('admin.subtitle')}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {systemConfig.sandboxPaymentMode && (
                <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[10px] font-bold uppercase">
                  Sandbox Payments
                </span>
              )}
              <button
                onClick={() => setActiveModule('security')}
                className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                  isOwnerStepUpFresh
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-[#F4F4F0] dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                {isOwnerStepUpFresh ? '2FA Verified' : 'Step-Up Locked'}
              </button>
            </div>
          </div>

          {feedback && (
            <div className="p-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-xs font-medium">
              {feedback}
            </div>
          )}

          {loading ? (
            <p className="py-12 text-center text-sm text-zinc-500">Loading real platform records…</p>
          ) : activeModule === 'overview' ? (
            <div className="space-y-5">
              {/* Complete Owner Analytics KPI Grid */}
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
                <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
                  <div className="text-[11px] text-zinc-500">Total Users</div>
                  <div className="font-mono-num text-xl sm:text-2xl font-bold mt-1">{formatCount(users.length)}</div>
                  <div className="text-[11px] text-emerald-600 font-mono-num">{metrics.activeUsers} active online</div>
                </div>
                <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
                  <div className="text-[11px] text-zinc-500">Advertisers / Ads</div>
                  <div className="font-mono-num text-xl sm:text-2xl font-bold mt-1">
                    {advertisers.length} / {ads.length}
                  </div>
                  <div className="text-[11px] text-zinc-500 font-mono-num">
                    {metrics.activeCampaigns} active · {metrics.pendingCampaigns} pending
                  </div>
                </div>
                <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
                  <div className="text-[11px] text-zinc-500">Verified Ad Revenue</div>
                  <div className="font-mono-num text-xl sm:text-2xl font-bold text-emerald-600 mt-1">
                    {formatUsd(metrics.verifiedAdRevenueCents)}
                  </div>
                  <div className="text-[11px] text-zinc-500 font-mono-num">
                    {metrics.verifiedPaymentsCount} verified payments
                  </div>
                </div>
                <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
                  <div className="text-[11px] text-zinc-500">Net Platform Revenue</div>
                  <div
                    className={`font-mono-num text-xl sm:text-2xl font-bold mt-1 ${
                      metrics.netPlatformRevenueCents >= 0 ? 'text-emerald-600' : 'text-red-600'
                    }`}
                  >
                    {formatUsd(metrics.netPlatformRevenueCents)}
                  </div>
                  <div className="text-[11px] text-zinc-500">Actual verified only</div>
                </div>
                <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
                  <div className="text-[11px] text-zinc-500">Creator Earnings Paid</div>
                  <div className="font-mono-num text-xl font-bold mt-1">{formatUsd(metrics.paidCreatorEarningsCents)}</div>
                  <div className="text-[11px] text-amber-600">Est/Test: {formatUsd(metrics.testCreatorEarningsCents)}</div>
                </div>
                <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
                  <div className="text-[11px] text-zinc-500">Platform Expenses</div>
                  <div className="font-mono-num text-xl font-bold mt-1">{formatUsd(metrics.realExpensesCents)}</div>
                  <div className="text-[11px] text-zinc-500">Refunds: {formatUsd(metrics.realRefundsCents)}</div>
                </div>
                <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
                  <div className="text-[11px] text-zinc-500">TEST DATA Ad Volume</div>
                  <div className="font-mono-num text-xl font-bold text-amber-600 mt-1">{formatUsd(metrics.testAdVolumeCents)}</div>
                  <div className="text-[11px] text-zinc-500">Excluded from revenue</div>
                </div>
                <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
                  <div className="text-[11px] text-zinc-500">Content & Queue</div>
                  <div className="font-mono-num text-xl font-bold mt-1">{videos.length + shorts.length + posts.length}</div>
                  <div className="text-[11px] text-zinc-500 font-mono-num">
                    {metrics.openReports} reports · {metrics.openAdComplaints} ad flags
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-3">
                  <h2 className="font-display text-sm font-bold">Registered User Growth (Actual Records)</h2>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={growthData}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                        <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                        <Tooltip />
                        <Area type="monotone" dataKey="users" stroke="#E5484D" fill="#E5484D" fillOpacity={0.18} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-3">
                  <h2 className="font-display text-sm font-bold">Actual Verified Financial Statement (USD)</h2>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={revenueChartData}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                        <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 10 }} />
                        <Tooltip />
                        <Bar dataKey="usd" fill="#E5484D" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          ) : activeModule === 'users' ? (
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="font-display text-sm font-bold">User Management ({filteredUsers.length})</div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 sm:w-52">
                    <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search name or @handle"
                      className="w-full min-h-[38px] pl-8 pr-3 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
                    />
                  </div>
                  <select
                    value={userFilter}
                    onChange={(e) => setUserFilter(e.target.value as typeof userFilter)}
                    className="min-h-[38px] px-2.5 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
                  >
                    <option value="all">All users</option>
                    <option value="online">Online</option>
                    <option value="verified">Verified creators</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
              </div>
              <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                {filteredUsers.map((u) => (
                  <div key={u.uid} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={u.avatarUrl} name={u.displayName} size="sm" />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm flex items-center gap-1 truncate">
                          {u.displayName}
                          <VerifiedBadge verified={u.isVerifiedCreator} size="xs" />
                        </div>
                        <div className="text-zinc-500 truncate">
                          @{u.handle} · {u.isSuspended ? 'Suspended' : u.isOnline ? 'Online' : 'Offline'} · Monetization: {u.monetizationStatus || 'none'}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        onClick={() =>
                          void adminUpdateUserFlags(
                            u.uid,
                            {
                              identityVerificationStatus: u.identityVerificationStatus === 'verified' ? 'rejected' : 'verified',
                              isAge18Verified: u.identityVerificationStatus !== 'verified',
                            },
                            actor,
                          ).then(loadAll)
                        }
                        className={`min-h-[38px] px-3 rounded-lg border font-semibold cursor-pointer ${
                          u.identityVerificationStatus === 'verified'
                            ? 'border-emerald-300 text-emerald-700 dark:text-emerald-400'
                            : 'border-[#E6E6E1] dark:border-zinc-700'
                        }`}
                      >
                        {u.identityVerificationStatus === 'verified' ? '18+ Verified' : 'Verify 18+/ID'}
                      </button>
                      <button
                        onClick={() =>
                          void adminUpdateUserFlags(u.uid, { isVerifiedCreator: !u.isVerifiedCreator }, actor).then(loadAll)
                        }
                        className="min-h-[38px] inline-flex items-center gap-1 px-3 rounded-lg border border-[#E6E6E1] dark:border-zinc-700 font-semibold cursor-pointer"
                      >
                        <BadgeCheck className="w-3.5 h-3.5 text-[#E5484D]" />
                        {u.isVerifiedCreator ? 'Unverify' : 'Verify'}
                      </button>
                      <button
                        onClick={() =>
                          runGuarded(`${u.isSuspended ? 'Restore' : 'Suspend'} ${u.displayName}`, async () => {
                            await adminUpdateUserFlags(u.uid, { isSuspended: !u.isSuspended }, actor);
                            await loadAll();
                          })
                        }
                        className="min-h-[38px] px-3 rounded-lg border border-red-200 dark:border-red-900 text-red-600 font-semibold cursor-pointer"
                      >
                        {u.isSuspended ? 'Restore' : 'Suspend'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : activeModule === 'advertisers' ? (
            <AdminAdvertisersPanel
              advertisers={advertisers}
              campaigns={ads}
              actor={{ uid: actor.uid, email: actor.email, role: isSuperAdmin ? 'super_admin' : 'moderator' }}
              onRefresh={loadAll}
              runGuarded={runGuarded}
            />
          ) : activeModule === 'ads' ? (
            <AdminCampaignsPanel
              ads={ads}
              transactions={adTransactions}
              actor={{ uid: actor.uid, email: actor.email, role: isSuperAdmin ? 'super_admin' : 'moderator' }}
              onRefresh={loadAll}
              runGuarded={runGuarded}
              onGoToPayments={(term) => {
                setPaymentJumpSearch(term);
                setActiveModule('payments');
              }}
            />
          ) : activeModule === 'payments' ? (
            <AdminPaymentsPanel
              transactions={adTransactions}
              campaigns={ads}
              actor={{ uid: actor.uid, email: actor.email, role: isSuperAdmin ? 'super_admin' : 'moderator' }}
              onRefresh={loadAll}
              runGuarded={runGuarded}
              initialSearch={paymentJumpSearch}
            />
          ) : activeModule === 'monetization' ? (
            <div className="space-y-5">
              <form
                onSubmit={handleSaveConfig}
                className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4"
              >
                <h2 className="font-display text-sm font-bold">Configurable 11-Point Monetization Rules</h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  {(
                    [
                      ['minAgeYears', 'Min Age (Years)'],
                      ['minViews', 'Min Eligible Views'],
                      ['minSubscribers', 'Min Followers / Subs'],
                      ['minShares', 'Min Eligible Shares'],
                      ['minLikes', 'Min Eligible Likes'],
                      ['minComments', 'Min Eligible Comments'],
                      ['minVideos', 'Min Original Videos'],
                      ['minPhotos', 'Min Original Photos'],
                      ['minAccountDays', 'Min Account Days'],
                      ['rpmPerThousandViewsUsd', 'RPM ($/1k)'],
                      ['engagementBonusPerActionUsd', 'Bonus ($/action)'],
                      ['platformFeePercent', 'Platform Fee (%)'],
                      ['minPayoutUsd', 'Min Payout ($)'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="space-y-1 block">
                      <span className="text-zinc-500 font-semibold">{label}</span>
                      <input
                        type="number"
                        step="any"
                        value={config[key]}
                        onChange={(e) => setConfig((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
                        className="w-full min-h-[40px] px-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 font-mono-num outline-none"
                      />
                    </label>
                  ))}
                </div>
                <div className="flex flex-wrap gap-4 text-xs">
                  <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.requireVerifiedAccount}
                      onChange={(e) => setConfig((prev) => ({ ...prev, requireVerifiedAccount: e.target.checked }))}
                    />
                    Require verified account
                  </label>
                  <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.requireIdentityVerification}
                      onChange={(e) => setConfig((prev) => ({ ...prev, requireIdentityVerification: e.target.checked }))}
                    />
                    Require authorized 18+ identity verification
                  </label>
                </div>
                <button type="submit" className="min-h-[42px] px-5 rounded-xl bg-[#E5484D] text-white text-xs font-semibold cursor-pointer">
                  Save Rules
                </button>
              </form>

              <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
                <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 font-display text-sm font-bold">
                  Creator Applications ({applications.length})
                </div>
                {applications.length === 0 ? (
                  <p className="p-6 text-sm text-zinc-500">No applications yet.</p>
                ) : (
                  <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                    {applications.map((a) => (
                      <div key={a.uid} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="font-semibold text-sm">{a.displayName} @{a.handle}</div>
                          <div className="text-zinc-500 font-mono-num">
                            {a.snapshotViews} views · {a.snapshotSubscribers} subs · {a.snapshotLikes ?? 0} likes · {PAYOUT_METHOD_LABELS[a.payoutMethod]}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="uppercase font-bold px-2 py-1 rounded bg-[#F4F4F0] dark:bg-zinc-800">{a.status}</span>
                          <button
                            onClick={() => void reviewMonetizationApplication(a, 'approved', 'Approved by Owner', actor).then(loadAll)}
                            className="min-h-[38px] px-3 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => void reviewMonetizationApplication(a, 'rejected', 'Does not yet meet criteria', actor).then(loadAll)}
                            className="min-h-[38px] px-3 rounded-lg border border-[#E6E6E1] dark:border-zinc-700 font-semibold cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
                <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 font-display text-sm font-bold">
                  Withdrawal Requests ({payouts.length})
                </div>
                {payouts.length === 0 ? (
                  <p className="p-6 text-sm text-zinc-500">No withdrawal requests submitted yet.</p>
                ) : (
                  <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                    {payouts.map((p) => (
                      <div key={p.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="font-mono-num font-bold text-sm">{formatUsd(p.amountCents)} — {p.creatorName}</div>
                          <div className="text-zinc-500">{PAYOUT_METHOD_LABELS[p.payoutMethod]} · {p.accountMask}</div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="uppercase font-bold px-2 py-1 rounded bg-[#F4F4F0] dark:bg-zinc-800">{p.status}</span>
                          {p.status === 'requested' && (
                            <button
                              onClick={() =>
                                runGuarded(`Approve Payout ${formatUsd(p.amountCents)}`, async () => {
                                  await adminProcessPayout(p, 'approved', 'Approved by Owner', actor);
                                  await loadAll();
                                })
                              }
                              className="min-h-[38px] px-3 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
                            >
                              Approve
                            </button>
                          )}
                          {(p.status === 'requested' || p.status === 'approved') && (
                            <button
                              onClick={() =>
                                runGuarded(`Mark Payout Paid ${formatUsd(p.amountCents)}`, async () => {
                                  await adminProcessPayout(p, 'paid', 'Paid out', actor);
                                  await loadAll();
                                })
                              }
                              className="min-h-[38px] px-3 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                            >
                              Mark Paid
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form
                onSubmit={handleRecordLedger}
                className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-3"
              >
                <h2 className="font-display text-sm font-bold">Record Creator Earning Ledger Entry</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <select value={ledgerCreatorUid} onChange={(e) => setLedgerCreatorUid(e.target.value)} className="min-h-[40px] px-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none">
                    {users.map((u) => (
                      <option key={u.uid} value={u.uid}>{u.displayName} (@{u.handle})</option>
                    ))}
                  </select>
                  <input value={ledgerPeriod} onChange={(e) => setLedgerPeriod(e.target.value)} placeholder="YYYY-MM" className="min-h-[40px] px-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 font-mono-num outline-none" />
                  <select value={ledgerStatus} onChange={(e) => setLedgerStatus(e.target.value as typeof ledgerStatus)} className="min-h-[40px] px-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none">
                    <option value="pending">pending</option>
                    <option value="approved">approved</option>
                    <option value="paid">paid</option>
                    <option value="held_fraud">held_fraud</option>
                  </select>
                  <input type="number" min={0} value={ledgerEligibleViews} onChange={(e) => setLedgerEligibleViews(e.target.value)} placeholder="Eligible views" className="min-h-[40px] px-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 font-mono-num outline-none" />
                  <input type="number" min={0} value={ledgerInvalidViews} onChange={(e) => setLedgerInvalidViews(e.target.value)} placeholder="Invalid views" className="min-h-[40px] px-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 font-mono-num outline-none" />
                  <input type="number" min={0} value={ledgerEngagement} onChange={(e) => setLedgerEngagement(e.target.value)} placeholder="Engagement actions" className="min-h-[40px] px-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 font-mono-num outline-none" />
                </div>
                <input value={ledgerNote} onChange={(e) => setLedgerNote(e.target.value)} placeholder="Audit note" className="w-full min-h-[40px] px-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none" />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                    <input type="checkbox" checked={ledgerIsTest} onChange={(e) => setLedgerIsTest(e.target.checked)} />
                    Label as TEST DATA
                  </label>
                  <button type="submit" className="min-h-[42px] px-5 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold cursor-pointer">
                    Record Entry
                  </button>
                </div>
              </form>
            </div>
          ) : activeModule === 'revenue' ? (
            <AdminExpensesPanel
              expenses={expenses}
              verifiedAdRevenueCents={metrics.verifiedAdRevenueCents}
              realRefundsCents={metrics.realRefundsCents}
              paidCreatorEarningsCents={metrics.paidCreatorEarningsCents}
              testAdVolumeCents={metrics.testAdVolumeCents}
              actor={{ uid: actor.uid, email: actor.email, role: actor.role }}
              onRefresh={loadAll}
              runGuarded={runGuarded}
            />
          ) : activeModule === 'reports' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {([
                  ['reports', `Content Reports (${reports.length})`],
                  ['ad_complaints', `Ad Complaints (${adComplaints.length})`],
                  ['appeals', `Appeals (${appeals.length + adAppeals.length})`],
                  ['support', `Support Tickets (${tickets.length})`],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setReportsSubTab(key)}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold cursor-pointer ${
                      reportsSubTab === key
                        ? 'bg-[#E5484D] text-white'
                        : 'bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {reportsSubTab === 'reports' ? (
                <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
                  {reports.length === 0 ? (
                    <p className="p-6 text-sm text-zinc-500">No reports filed yet.</p>
                  ) : (
                    <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                      {reports.map((r) => (
                        <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs">
                          <div className="space-y-1 min-w-0">
                            <div className="text-sm font-semibold">[{r.targetType.toUpperCase()}] {r.reason.replace('_', ' ')}</div>
                            <p className="text-zinc-600 dark:text-zinc-300">{r.details || 'No details.'}</p>
                            <div className="text-zinc-500">By {r.reporterName} · {formatRelativeTime(r.createdAt)}</div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <span className="uppercase font-bold px-2 py-1 rounded bg-[#F4F4F0] dark:bg-zinc-800">{r.status}</span>
                            {r.status !== 'resolved' && r.status !== 'dismissed' && (
                              <>
                                {['video', 'short', 'post', 'story'].includes(r.targetType) && (
                                  <button onClick={() => void handleDeleteReportedContent(r)} className="min-h-[38px] inline-flex items-center gap-1 px-3 rounded-lg bg-red-600 text-white font-semibold cursor-pointer">
                                    <Trash2 className="w-3.5 h-3.5" /> Remove
                                  </button>
                                )}
                                <button onClick={() => void resolveReport(r, 'resolved', 'Resolved', actor).then(loadAll)} className="min-h-[38px] px-3 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer">Resolve</button>
                                <button onClick={() => void resolveReport(r, 'dismissed', 'Dismissed', actor).then(loadAll)} className="min-h-[38px] px-3 rounded-lg border border-[#E6E6E1] dark:border-zinc-700 font-semibold cursor-pointer">Dismiss</button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : reportsSubTab === 'ad_complaints' ? (
                <AdminAdComplaintsPanel
                  adComplaints={adComplaints}
                  actor={{ uid: actor.uid, email: actor.email, role: isSuperAdmin ? 'super_admin' : 'moderator' }}
                  onRefresh={loadAll}
                />
              ) : reportsSubTab === 'appeals' ? (
                <AdminAppealsPanel
                  appeals={appeals}
                  adAppeals={adAppeals}
                  actor={{ uid: actor.uid, email: actor.email, role: isSuperAdmin ? 'super_admin' : 'moderator' }}
                  onRefresh={loadAll}
                />
              ) : (
                <AdminSupportPanel
                  tickets={tickets}
                  actor={{ uid: actor.uid, email: actor.email, role: isSuperAdmin ? 'super_admin' : 'moderator' }}
                  onRefresh={loadAll}
                />
              )}
            </div>
          ) : activeModule === 'moderation' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
                  <div className="text-[11px] text-zinc-500">Videos</div>
                  <div className="font-mono-num text-xl font-bold">{videos.length}</div>
                </div>
                <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
                  <div className="text-[11px] text-zinc-500">Shorts</div>
                  <div className="font-mono-num text-xl font-bold">{shorts.length}</div>
                </div>
                <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4">
                  <div className="text-[11px] text-zinc-500">Posts</div>
                  <div className="font-mono-num text-xl font-bold">{posts.length}</div>
                </div>
              </div>
              <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
                <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 font-display text-sm font-bold">Recent Videos & Posts</div>
                <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                  {videos.slice(0, 12).map((v) => (
                    <div key={v.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-bold truncate">{v.title}</div>
                        <div className="text-zinc-500">VIDEO · {v.authorName} · {formatCount(v.viewsCount)} views</div>
                      </div>
                      <button
                        onClick={() =>
                          runGuarded(`Remove Video "${v.title.slice(0, 20)}"`, async () => {
                            await deleteContentItem('videos', v.id);
                            await loadAll();
                          })
                        }
                        className="min-h-[38px] px-3 rounded-lg bg-red-600 text-white font-semibold shrink-0 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  {posts.slice(0, 10).map((p) => (
                    <div key={p.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-bold truncate">{p.text.slice(0, 90) || 'Image Post'}</div>
                        <div className="text-zinc-500">POST · {p.authorName}</div>
                      </div>
                      <button
                        onClick={() =>
                          runGuarded('Remove Social Post', async () => {
                            await deleteContentItem('posts', p.id);
                            await loadAll();
                          })
                        }
                        className="min-h-[38px] px-3 rounded-lg bg-red-600 text-white font-semibold shrink-0 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : activeModule === 'security' ? (
            <AdminSecurityPanel
              onRequestStepUp={() => {
                setPendingActionLabel('Owner Session Verification');
                setPendingActionFn(null);
                setSecurityModalOpen(true);
              }}
            />
          ) : activeModule === 'config' ? (
            <AdminSystemConfigPanel
              systemConfig={systemConfig}
              backupData={backupData}
              actor={{ uid: actor.uid, email: actor.email, role: actor.role }}
              onRefresh={loadAll}
              runGuarded={runGuarded}
            />
          ) : activeModule === 'staff' ? (
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800">
                <div className="font-display text-sm font-bold">Staff & Role Permissions</div>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Founder account ({SUPER_ADMIN_EMAIL}) is protected at the database rule level.
                </p>
              </div>
              <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                {users.map((u) => {
                  const assignedRole = roles[u.uid]?.role || 'user';
                  const isSelfFounder = u.uid === user?.uid && user.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
                  return (
                    <div key={u.uid} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar src={u.avatarUrl} name={u.displayName} size="sm" />
                        <div className="min-w-0">
                          <div className="font-semibold text-sm truncate">{u.displayName}</div>
                          <div className="text-zinc-500">@{u.handle} {isSelfFounder ? '· Founder (Locked)' : ''}</div>
                        </div>
                      </div>
                      <select
                        disabled={isSelfFounder}
                        value={isSelfFounder ? 'super_admin' : assignedRole}
                        onChange={(e) => {
                          const nextRole = e.target.value as UserRole;
                          runGuarded(`Set ${u.displayName} role to ${nextRole}`, async () => {
                            await assignUserRole(u.uid, nextRole, actor);
                            setFeedback(`Role updated for ${u.displayName}.`);
                            await loadAll();
                          });
                        }}
                        className="min-h-[40px] px-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 font-semibold outline-none disabled:opacity-60"
                      >
                        <option value="user">user</option>
                        <option value="creator">creator</option>
                        <option value="moderator">moderator</option>
                        <option value="super_admin">super_admin</option>
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E6E1] dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="font-display text-sm font-bold">Immutable Audit Logs ({filteredLogs.length})</div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="Search actions, actors..."
                    className="w-full min-h-[38px] pl-8 pr-3 rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 text-xs outline-none"
                  />
                </div>
              </div>
              {filteredLogs.length === 0 ? (
                <p className="p-6 text-sm text-zinc-500">No audit log entries found.</p>
              ) : (
                <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                  {filteredLogs.map((l) => (
                    <div key={l.id} className="px-4 sm:px-5 py-3 text-xs flex flex-col sm:flex-row sm:justify-between gap-1.5">
                      <div className="min-w-0">
                        <span className="font-mono-num font-bold text-[#E5484D] mr-2">{l.action}</span>
                        <span className="font-semibold break-all">{l.actorEmail}</span>{' '}
                        <span className="text-zinc-500">({l.actorRole})</span>
                        <div className="text-zinc-600 dark:text-zinc-300 mt-0.5 break-words">{l.summary}</div>
                      </div>
                      <span className="text-zinc-400 shrink-0">{formatRelativeTime(l.createdAt)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <OwnerSecurityModal
        open={securityModalOpen}
        actionLabel={pendingActionLabel}
        onClose={() => {
          setSecurityModalOpen(false);
          setPendingActionFn(null);
        }}
        onVerified={() => {
          const fn = pendingActionFn;
          setPendingActionFn(null);
          if (fn) void fn();
        }}
      />
    </div>
  );
}
