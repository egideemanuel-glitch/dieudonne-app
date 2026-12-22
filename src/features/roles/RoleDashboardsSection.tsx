import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Briefcase,
  Building2,
  CheckCircle,
  Crown,
  Megaphone,
  ShoppingBag,
  Store,
  Truck,
  User,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { listBusinessOrgs, listOrgMembers, listOrgTasks } from '../../services/businessService';
import { listDeliveryAgents, listDeliveryOrders } from '../../services/deliveryService';
import { fetchActiveAds } from '../../services/ecosystemService';
import { listPublicVideos } from '../../services/socialService';
import type { AppSection, ExtendedPlatformRole } from '../../types/models';

interface RoleDashboardsSectionProps {
  onOpenSection: (section: AppSection, focusId?: string) => void;
  onBack?: () => void;
}

interface RoleConfig {
  id: ExtendedPlatformRole;
  title: string;
  badge: string;
  icon: typeof Crown;
  targetSection: AppSection;
  description: string;
  metrics: { label: string; value: string }[];
  actions: { label: string; target: AppSection }[];
}

interface LiveCounts {
  videoCount: number;
  totalViews: number;
  activeAdsCount: number;
  orgCount: number;
  staffCount: number;
  tasksCount: number;
  openTasksCount: number;
  deliveryOrdersCount: number;
  deliveryInTransitCount: number;
  courierCount: number;
  marketplaceOrdersCount: number;
  marketplaceProductsCount: number;
  studioProjectsCount: number;
}

function readLocalCount(key: string): number {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

export function RoleDashboardsSection({ onOpenSection, onBack }: RoleDashboardsSectionProps) {
  const { user, profile, role, isSuperAdmin } = useAuth();
  const [activeRole, setActiveRole] = useState<ExtendedPlatformRole>('platform_owner');
  const [counts, setCounts] = useState<LiveCounts>({
    videoCount: 0,
    totalViews: 0,
    activeAdsCount: 0,
    orgCount: 0,
    staffCount: 0,
    tasksCount: 0,
    openTasksCount: 0,
    deliveryOrdersCount: 0,
    deliveryInTransitCount: 0,
    courierCount: 0,
    marketplaceOrdersCount: readLocalCount('dieudonne_marketplace_orders_v1'),
    marketplaceProductsCount: readLocalCount('dieudonne_marketplace_products_v1') || 6,
    studioProjectsCount: readLocalCount('dieudonne_studio_projects_v1'),
  });

  useEffect(() => {
    let active = true;
    Promise.all([
      listPublicVideos(40).catch(() => []),
      fetchActiveAds().catch(() => []),
      listBusinessOrgs(user?.uid).catch(() => []),
      listDeliveryOrders().catch(() => []),
      listDeliveryAgents().catch(() => []),
    ]).then(async ([videos, ads, orgs, deliveries, agents]) => {
      if (!active) return;
      let staffCount = 0;
      let tasksCount = 0;
      let openTasksCount = 0;
      if (orgs[0]) {
        const [members, tasks] = await Promise.all([
          listOrgMembers(orgs[0].id).catch(() => []),
          listOrgTasks(orgs[0].id).catch(() => []),
        ]);
        staffCount = members.length;
        tasksCount = tasks.length;
        openTasksCount = tasks.filter((t) => t.status !== 'completed').length;
      }
      if (!active) return;
      setCounts({
        videoCount: videos.length,
        totalViews: videos.reduce((acc, v) => acc + (v.viewsCount || 0), 0),
        activeAdsCount: ads.length,
        orgCount: orgs.length,
        staffCount,
        tasksCount,
        openTasksCount,
        deliveryOrdersCount: deliveries.length,
        deliveryInTransitCount: deliveries.filter((d) => d.status === 'in_transit').length,
        courierCount: agents.length,
        marketplaceOrdersCount: readLocalCount('dieudonne_marketplace_orders_v1'),
        marketplaceProductsCount: readLocalCount('dieudonne_marketplace_products_v1') || 6,
        studioProjectsCount: readLocalCount('dieudonne_studio_projects_v1'),
      });
    });
    return () => {
      active = false;
    };
  }, [user?.uid]);

  const ROLES: RoleConfig[] = useMemo(
    () => [
      {
        id: 'platform_owner',
        title: 'Platform Owner (Super Admin)',
        badge: isSuperAdmin ? 'Signed In as Owner' : `Current Role: ${role}`,
        icon: Crown,
        targetSection: 'admin',
        description:
          'Platform-wide ecosystem control center, content moderation, security health, and advertiser oversight.',
        metrics: [
          { label: 'Public Videos Loaded', value: String(counts.videoCount) },
          { label: 'Active Ad Campaigns', value: String(counts.activeAdsCount) },
          { label: 'Account Access Role', value: role },
          { label: 'Security Rules', value: 'Default-Deny Active' },
        ],
        actions: [
          { label: 'Open Owner Admin Control Center', target: 'admin' },
          { label: 'Review Advertiser Campaigns', target: 'ads' },
        ],
      },
      {
        id: 'business_boss',
        title: 'Business Boss (Enterprise Founder)',
        badge: 'Company Executive',
        icon: Building2,
        targetSection: 'business',
        description:
          'Executive management of registered organizations, department creation, tasks, and local ledger entries.',
        metrics: [
          { label: 'Registered Organizations', value: String(counts.orgCount) },
          { label: 'Tracked Team Members', value: String(counts.staffCount) },
          { label: 'Total Department Tasks', value: String(counts.tasksCount) },
          { label: 'Live Payroll Settlement', value: 'Requires Gateway API' },
        ],
        actions: [
          { label: 'Manage Business Portal', target: 'business' },
          { label: 'Host Live Room', target: 'live' },
        ],
      },
      {
        id: 'business_manager',
        title: 'Business Manager',
        badge: 'Department Lead',
        icon: Briefcase,
        targetSection: 'business',
        description:
          'Oversight of team members, sprint task milestones, shift schedules, and employee leave approvals.',
        metrics: [
          { label: 'Open Sprint Tasks', value: String(counts.openTasksCount) },
          { label: 'Total Org Tasks', value: String(counts.tasksCount) },
          { label: 'Staff Roster Entries', value: String(counts.staffCount) },
          { label: 'Live Broadcast Rooms', value: 'Host Mode Ready' },
        ],
        actions: [
          { label: 'View Department Tasks', target: 'business' },
          { label: 'Start Department Chat', target: 'chat' },
        ],
      },
      {
        id: 'employee',
        title: 'Employee Workspace',
        badge: 'Staff Member',
        icon: User,
        targetSection: 'work',
        description:
          'Personal task assignments, shift hours, time-off requests, and internal department announcements.',
        metrics: [
          { label: 'Open Workspace Tasks', value: String(counts.openTasksCount) },
          { label: 'Studio Drafts (Local)', value: String(counts.studioProjectsCount) },
          { label: 'Signed-In Member', value: profile?.displayName || 'Guest' },
          { label: 'Team Chat', value: 'Firestore Real-Time' },
        ],
        actions: [
          { label: 'Open Employee Workspace', target: 'work' },
          { label: 'Team Communication', target: 'chat' },
        ],
      },
      {
        id: 'seller',
        title: 'Marketplace Seller',
        badge: 'Merchant Shop',
        icon: Store,
        targetSection: 'marketplace',
        description:
          'Product catalog management, inventory control, customer orders, and delivery handoff.',
        metrics: [
          { label: 'Listed Catalog Items', value: String(counts.marketplaceProductsCount) },
          { label: 'Recorded Orders (Local)', value: String(counts.marketplaceOrdersCount) },
          { label: 'Payment Verification', value: 'Requires Gateway Keys' },
          { label: 'Delivery Fleet Available', value: `${counts.courierCount} Couriers` },
        ],
        actions: [
          { label: 'Open Seller Hub', target: 'marketplace' },
          { label: 'Dispatch Deliveries', target: 'delivery' },
        ],
      },
      {
        id: 'buyer',
        title: 'Marketplace Buyer',
        badge: 'Customer',
        icon: ShoppingBag,
        targetSection: 'marketplace',
        description:
          'Catalog browsing, cart checkout, order history, delivery PIN verification, and courier tracking.',
        metrics: [
          { label: 'Your Local Orders', value: String(counts.marketplaceOrdersCount) },
          { label: 'Active Deliveries', value: String(counts.deliveryOrdersCount) },
          { label: 'In Transit', value: String(counts.deliveryInTransitCount) },
          { label: 'Catalog Items', value: String(counts.marketplaceProductsCount) },
        ],
        actions: [
          { label: 'Browse Marketplace', target: 'marketplace' },
          { label: 'Track Active Package', target: 'delivery' },
        ],
      },
      {
        id: 'delivery_provider',
        title: 'Delivery Courier Provider',
        badge: 'Logistics Fleet',
        icon: Truck,
        targetSection: 'delivery',
        description:
          'GPS-enabled route directions, package pickup/dropoff confirmations, PIN validation, and fleet roster.',
        metrics: [
          { label: 'Total Dispatch Requests', value: String(counts.deliveryOrdersCount) },
          { label: 'Packages In Transit', value: String(counts.deliveryInTransitCount) },
          { label: 'Registered Couriers', value: String(counts.courierCount) },
          { label: 'Directions Engine', value: 'GPS + Google Maps Link' },
        ],
        actions: [
          { label: 'Open Delivery Dispatcher', target: 'delivery' },
          { label: 'Contact Customer', target: 'chat' },
        ],
      },
      {
        id: 'content_creator',
        title: 'Content Creator',
        badge: 'Creator Studio',
        icon: BarChart3,
        targetSection: 'creator',
        description:
          'Long-form videos, Shorts, DIEUDONNE Studio video/audio editing projects, and creator analytics.',
        metrics: [
          { label: 'Subscriber Count', value: String(profile?.subscribersCount ?? 0) },
          { label: 'Public Videos Feed', value: String(counts.videoCount) },
          { label: 'Observed Video Views', value: String(counts.totalViews) },
          { label: 'Studio Projects (Local)', value: String(counts.studioProjectsCount) },
        ],
        actions: [
          { label: 'Open Creator Studio', target: 'creator' },
          { label: 'Open Media Studio', target: 'studio' },
        ],
      },
      {
        id: 'advertiser',
        title: 'Brand Advertiser',
        badge: 'Ads Manager',
        icon: Megaphone,
        targetSection: 'ads',
        description:
          'Sponsored ad campaigns, AI policy scan checks, placement selection, and payment status inspection.',
        metrics: [
          { label: 'Active Ad Campaigns', value: String(counts.activeAdsCount) },
          { label: 'AI Ad Policy Scan', value: 'Active (Server)' },
          { label: 'Live Billing Settlement', value: 'Requires Gateway Keys' },
          { label: 'Ad Placements', value: 'Video & Social Feed' },
        ],
        actions: [
          { label: 'Open Advertiser Dashboard', target: 'ads' },
          { label: 'Browse Video Feed', target: 'video' },
        ],
      },
    ],
    [counts, isSuperAdmin, profile?.displayName, profile?.subscribersCount, role],
  );

  const current = ROLES.find((r) => r.id === activeRole) || ROLES[0];
  const Icon = current.icon;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="w-10 h-10 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
            </button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <Users className="w-6 h-6 text-[#E5484D]" />
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#111110] dark:text-zinc-100">
                DIEUDONNE Role Dashboards (9 Modules)
              </h1>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Live workspace metrics reflecting actual database records, local projects, and integration status.
            </p>
          </div>
        </div>
      </div>

      {/* Role Selector Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {ROLES.map((r) => {
          const RIcon = r.icon;
          const isActive = r.id === activeRole;
          return (
            <button
              type="button"
              key={r.id}
              onClick={() => setActiveRole(r.id)}
              className={`p-3 rounded-2xl text-start border transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                isActive
                  ? 'bg-[#111110] dark:bg-white text-white dark:text-[#111110] border-transparent shadow-sm'
                  : 'bg-white dark:bg-[#141417] text-zinc-700 dark:text-zinc-300 border-[#E6E6E1] dark:border-zinc-800 hover:border-[#E5484D]'
              }`}
            >
              <div className="flex items-center justify-between">
                <RIcon className={`w-5 h-5 ${isActive ? 'text-[#E5484D]' : 'text-zinc-500'}`} />
                {isActive && <CheckCircle className="w-3.5 h-3.5 text-[#E5484D]" />}
              </div>
              <div>
                <div className="text-xs font-bold line-clamp-1">{r.title.split('(')[0]}</div>
                <div className={`text-[10px] ${isActive ? 'opacity-70' : 'text-zinc-400'}`}>
                  {r.badge}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Role Dashboard View */}
      <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E6E6E1] dark:border-zinc-800">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#E5484D]/10 text-[#E5484D] flex items-center justify-center">
              <Icon className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold text-[#111110] dark:text-zinc-100">
                  {current.title}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-[#E5484D]/10 text-[#E5484D] text-[10px] font-bold">
                  {current.badge}
                </span>
              </div>
              <p className="text-xs text-zinc-500 max-w-2xl mt-0.5">{current.description}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenSection(current.targetSection)}
            className="px-5 py-2.5 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] transition-colors cursor-pointer shrink-0"
          >
            Launch {current.title.split('(')[0]}
          </button>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {current.metrics.map((metric, idx) => (
            <div
              key={idx}
              className="p-4 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 space-y-1"
            >
              <div className="text-[11px] font-semibold text-zinc-500">{metric.label}</div>
              <div className="font-mono-num font-bold text-base sm:text-lg text-[#111110] dark:text-zinc-100 truncate">
                {metric.value}
              </div>
            </div>
          ))}
        </div>

        {/* Action Buttons */}
        <div className="space-y-3 pt-2">
          <div className="text-xs font-bold text-zinc-500 uppercase tracking-wide">
            Direct Action Shortcuts
          </div>
          <div className="flex flex-wrap gap-3">
            {current.actions.map((act, idx) => (
              <button
                type="button"
                key={idx}
                onClick={() => onOpenSection(act.target)}
                className="px-4 py-2.5 rounded-xl border border-[#E6E6E1] dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-semibold hover:border-[#E5484D] transition-colors cursor-pointer"
              >
                {act.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
