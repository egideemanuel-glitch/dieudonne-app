import type { Timestamp } from 'firebase/firestore';

export type AppSection =
  | 'video'
  | 'shorts'
  | 'social'
  | 'live'
  | 'live_match'
  | 'chat'
  | 'ads'
  | 'creator'
  | 'admin'
  | 'profile'
  | 'settings'
  | 'explore'
  | 'notifications'
  | 'marketplace'
  | 'business'
  | 'work'
  | 'delivery'
  | 'roles'
  | 'learning'
  | 'studio';

export type UserRole = 'user' | 'creator' | 'moderator' | 'super_admin';

export type AppLanguage = 'en' | 'rw' | 'fr' | 'sw' | 'ar' | 'es' | 'pt' | 'zh';

export interface LanguageMeta {
  code: AppLanguage;
  name: string;
  nativeName: string;
  dir: 'ltr' | 'rtl';
  region: string;
}

// Expandable registry — append new locale packs here + LanguageContext dictionaries
export const LANGUAGE_REGISTRY: LanguageMeta[] = [
  { code: 'en', name: 'English', nativeName: 'English', dir: 'ltr', region: 'Global' },
  { code: 'rw', name: 'Kinyarwanda', nativeName: 'Ikinyarwanda', dir: 'ltr', region: 'Rwanda' },
  { code: 'fr', name: 'French', nativeName: 'Français', dir: 'ltr', region: 'Global / Francophone' },
  { code: 'sw', name: 'Swahili', nativeName: 'Kiswahili', dir: 'ltr', region: 'East Africa' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', dir: 'rtl', region: 'MENA (RTL)' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', dir: 'ltr', region: 'Americas / Europe' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', dir: 'ltr', region: 'Lusophone' },
  { code: 'zh', name: 'Chinese', nativeName: '中文', dir: 'ltr', region: 'East Asia' },
];

export const SUPER_ADMIN_EMAIL = 'egideemanuel@gmail.com';

export type VideoCategory =
  | 'Documentary'
  | 'Tech'
  | 'Design'
  | 'Culinary'
  | 'Travel'
  | 'Music'
  | 'Lifestyle';

export const VIDEO_CATEGORIES: VideoCategory[] = [
  'Documentary',
  'Tech',
  'Design',
  'Culinary',
  'Travel',
  'Music',
  'Lifestyle',
];

// Validation boundaries synced verbatim with firebase-blueprint.json & firestore.rules
export const LIMITS = {
  displayName: 60,
  handle: 32,
  bio: 240,
  location: 80,
  url: 1000,
  videoTitle: 120,
  videoDescription: 2000,
  shortCaption: 400,
  soundTitle: 100,
  postText: 3000,
  commentText: 800,
  chatTitle: 80,
  chatMessage: 2000,
  lastMessagePreview: 300,
  notificationText: 200,
  storyCaption: 280,
  liveTitle: 120,
  liveMessage: 500,
  reportDetails: 1000,
  reviewNote: 500,
  logSummary: 300,
  payoutDestination: 160,
  adTitle: 100,
  adCopy: 400,
  adCta: 40,
  appealMessage: 1500,
  supportSubject: 120,
  supportBody: 2000,
  supportReply: 1500,
  businessName: 100,
  taxIdMask: 40,
  invoiceNumber: 40,
  providerRef: 120,
  maxGroupMembers: 20,
} as const;

export const HANDLE_PATTERN = /^[a-z0-9_.]+$/;

export const STARTER_ASSETS = {
  videoStudioDesk: '/src/assets/images/video_studio_desk_1797945338672.jpg',
  videoAlpineHike: '/src/assets/images/video_alpine_hike_1797945337869.jpg',
  videoRamenKitchen: '/src/assets/images/video_ramen_kitchen_1797945338521.jpg',
  shortNightTokyo: '/src/assets/images/short_night_tokyo_1797945341114.jpg',
  shortCoffeePour: '/src/assets/images/short_coffee_pour_1797945339255.jpg',
  socialArchitectureLoft: '/src/assets/images/social_architecture_loft_1797945339844.jpg',
} as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  handle: string;
  bio?: string;
  avatarUrl?: string;
  coverUrl?: string;
  location?: string;
  visibility: 'public';
  subscribersCount: number;
  followersCount: number;
  friendsCount: number;
  videosCount: number;
  isOnline?: boolean;
  hideOnlineStatus?: boolean;
  defaultPostVisibility?: 'public' | 'friends';
  preferredLanguage?: AppLanguage;
  isVerifiedCreator?: boolean;
  identityVerificationStatus?: 'none' | 'pending' | 'verified' | 'rejected';
  isAge18Verified?: boolean;
  isSuspended?: boolean;
  monetizationStatus?: 'none' | 'pending' | 'approved' | 'rejected' | 'suspended';
  lastSeenAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface RoleRecord {
  uid: string;
  role: UserRole;
  assignedBy: string;
  updatedAt?: Timestamp | null;
}

export type ReactionType = 'like' | 'love' | 'celebrate' | 'insightful' | 'haha';

export const REACTION_META: Record<ReactionType, { label: string; emoji: string }> = {
  like: { label: 'Like', emoji: '👍' },
  love: { label: 'Love', emoji: '❤️' },
  celebrate: { label: 'Celebrate', emoji: '🎉' },
  insightful: { label: 'Insightful', emoji: '💡' },
  haha: { label: 'Haha', emoji: '😄' },
};

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phoneNumber?: string;
  unreadNotificationsCount: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface VideoItem {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar?: string;
  authorVerified?: boolean;
  title: string;
  description?: string;
  category: VideoCategory;
  videoUrl?: string;
  thumbnailUrl: string;
  durationSec: number;
  viewsCount: number;
  likesCount: number;
  commentsCount: number;
  lastCommentId?: string;
  visibility: 'public' | 'unlisted';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ShortItem {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar?: string;
  authorVerified?: boolean;
  caption: string;
  soundTitle?: string;
  videoUrl?: string;
  coverUrl: string;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  lastCommentId?: string;
  visibility: 'public';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface PostItem {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar?: string;
  authorVerified?: boolean;
  text: string;
  imageUrl?: string;
  sharedTitle?: string;
  sharedSection?: 'video' | 'shorts' | 'social' | '';
  sharedRefId?: string;
  visibility: 'public' | 'friends';
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  lastCommentId?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StoryItem {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar?: string;
  authorVerified?: boolean;
  mediaType: 'image' | 'video' | 'text';
  mediaUrl?: string;
  caption: string;
  bgColor?: string;
  viewsCount: number;
  visibility: 'public';
  expiresAt?: Timestamp | null;
  createdAt?: Timestamp | null;
}

export interface LiveStreamItem {
  id: string;
  hostId: string;
  hostName: string;
  hostHandle: string;
  hostAvatar?: string;
  hostVerified?: boolean;
  title: string;
  category: VideoCategory;
  streamUrl?: string;
  posterUrl?: string;
  status: 'live' | 'ended';
  viewersCount: number;
  likesCount: number;
  startedAt?: Timestamp | null;
  endedAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface LiveChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  text: string;
  createdAt?: Timestamp | null;
}

export interface CommentItem {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  text: string;
  createdAt?: Timestamp | null;
}

export interface FriendRequestItem {
  id: string;
  fromUid: string;
  fromName: string;
  fromAvatar?: string;
  toUid: string;
  toName: string;
  toAvatar?: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface FriendRecord {
  uid: string;
  displayName: string;
  avatarUrl?: string;
  createdAt?: Timestamp | null;
}

export interface ConversationItem {
  id: string;
  type: 'direct' | 'group';
  title: string;
  avatarUrl?: string;
  createdBy: string;
  memberIds: string[];
  lastMessageText: string;
  lastMessageSenderId?: string;
  lastMessageAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ConversationMember {
  uid: string;
  displayName: string;
  avatarUrl?: string;
  role: 'owner' | 'member';
  unreadCount: number;
  joinedAt?: Timestamp | null;
  lastReadAt?: Timestamp | null;
}

export interface ChatMessageItem {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  type: 'text' | 'image' | 'video' | 'audio' | 'share';
  text: string;
  imageUrl?: string;
  videoUrl?: string;
  audioUrl?: string;
  shareTitle?: string;
  shareSection?: 'video' | 'shorts' | 'social' | '';
  shareRefId?: string;
  createdAt?: Timestamp | null;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  actorId: string;
  actorName: string;
  actorAvatar?: string;
  type:
    | 'like'
    | 'comment'
    | 'subscribe'
    | 'follow'
    | 'friend_request'
    | 'friend_accept'
    | 'message'
    | 'share'
    | 'monetization'
    | 'payout'
    | 'verification'
    | 'appeal'
    | 'support'
    | 'ad';
  text: string;
  targetSection: AppSection;
  targetId?: string;
  read: boolean;
  createdAt?: Timestamp | null;
}

export interface MonetizationConfig {
  minAgeYears: number;
  minSubscribers: number;
  minVideos: number;
  minPhotos: number;
  minViews: number;
  minShares: number;
  minLikes: number;
  minComments: number;
  minAccountDays: number;
  requireVerifiedAccount: boolean;
  requireIdentityVerification: boolean;
  rpmPerThousandViewsUsd: number;
  engagementBonusPerActionUsd: number;
  platformFeePercent: number;
  minPayoutUsd: number;
  updatedBy?: string;
  updatedAt?: Timestamp | null;
}

export const DEFAULT_MONETIZATION_CONFIG: MonetizationConfig = {
  minAgeYears: 18,
  minSubscribers: 1000,
  minVideos: 3,
  minPhotos: 3,
  minViews: 1000,
  minShares: 100,
  minLikes: 1000,
  minComments: 1000,
  minAccountDays: 7,
  requireVerifiedAccount: true,
  requireIdentityVerification: true,
  rpmPerThousandViewsUsd: 1.5,
  engagementBonusPerActionUsd: 0.005,
  platformFeePercent: 20,
  minPayoutUsd: 10,
};

export type PayoutMethod = 'mtn_momo' | 'airtel_money' | 'bank_transfer' | 'paypal';

export const PAYOUT_METHOD_LABELS: Record<PayoutMethod, string> = {
  mtn_momo: 'MTN Mobile Money',
  airtel_money: 'Airtel Money',
  bank_transfer: 'Bank Transfer',
  paypal: 'PayPal',
};

export type IdVerificationMethod = 'gov_id_provider' | 'passport_provider' | 'manual_review';

export interface MonetizationApplication {
  uid: string;
  displayName: string;
  handle: string;
  snapshotSubscribers: number;
  snapshotFollowers?: number;
  snapshotViews: number;
  snapshotVideos: number;
  snapshotPhotos?: number;
  snapshotLikes?: number;
  snapshotComments?: number;
  snapshotShares?: number;
  declaredAdultConfirmed?: boolean;
  policyComplianceAccepted?: boolean;
  idVerificationMethod?: IdVerificationMethod;
  idReferenceMask?: string;
  payoutMethod: PayoutMethod;
  payoutDestination: string;
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  reviewerUid?: string;
  reviewNote?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CreatorWallet {
  uid: string;
  pendingBalanceCents: number;
  approvedBalanceCents: number;
  paidBalanceCents: number;
  totalEarnedCents: number;
  eligibleViews: number;
  invalidViewsFlagged: number;
  riskScore: number;
  isMonetized: boolean;
  updatedAt?: Timestamp | null;
}

export interface EarningLedgerItem {
  id: string;
  creatorUid: string;
  creatorName: string;
  period: string;
  eligibleViews: number;
  invalidViews: number;
  engagementActions: number;
  grossCents: number;
  platformFeeCents: number;
  netCents: number;
  status: 'pending' | 'approved' | 'paid' | 'held_fraud';
  note: string;
  isTestData: boolean;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface PayoutRequestItem {
  id: string;
  creatorUid: string;
  creatorName: string;
  amountCents: number;
  payoutMethod: PayoutMethod;
  accountMask: string;
  status: 'requested' | 'approved' | 'paid' | 'rejected';
  adminNote?: string;
  processedBy?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ReportItem {
  id: string;
  reporterUid: string;
  reporterName: string;
  targetType: 'video' | 'short' | 'post' | 'comment' | 'user' | 'live' | 'story';
  targetId: string;
  targetOwnerUid?: string;
  reason: 'spam' | 'harassment' | 'hate_speech' | 'fraud' | 'copyright' | 'unsafe' | 'other';
  details: string;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  resolutionNote?: string;
  resolvedBy?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AdminLogItem {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt?: Timestamp | null;
}

export interface MonetizationEvaluationResult {
  uid: string;
  eligibleViews: number;
  invalidViewsFlagged: number;
  engagementActionsCounted: number;
  rpmUsd: number;
  engagementBonusUsd: number;
  platformFeePercent: number;
  minPayoutCents: number;
  viewsGrossCents: number;
  engagementGrossCents: number;
  grossCents: number;
  platformFeeCents: number;
  netCents: number;
  riskScore: number;
  riskLevel: 'low' | 'medium' | 'high';
  riskFlags: string[];
  checks: {
    age18: boolean;
    views: boolean;
    audience: boolean;
    shares: boolean;
    likes: boolean;
    comments: boolean;
    originalVideos: boolean;
    originalPhotos: boolean;
    verifiedAccount: boolean;
    policyCompliant: boolean;
    fraudClear: boolean;
    accountAge: boolean;
    subscribers: boolean;
    videos: boolean;
  };
  progress: {
    views: { current: number; required: number };
    audience: { current: number; required: number };
    shares: { current: number; required: number };
    likes: { current: number; required: number };
    comments: { current: number; required: number };
    videos: { current: number; required: number };
    photos: { current: number; required: number };
    accountAgeDays: { current: number; required: number };
  };
  meetsEligibility: boolean;
  checksum: string;
  evaluatedAt: string;
}

export interface SharePayload {
  section: 'video' | 'shorts' | 'social';
  id: string;
  title: string;
  imageUrl?: string;
}

export interface BlockedUserRecord {
  uid: string;
  displayName: string;
  handle?: string;
  avatarUrl?: string;
  createdAt?: Timestamp | null;
}

export type AdPlacement = 'social_post' | 'video_feed' | 'shorts_sponsor';
export type AdStatus = 'pending_review' | 'active' | 'paused' | 'rejected' | 'completed' | 'removed';
export type AdPaymentStatus = 'unpaid' | 'awaiting_payment' | 'verified' | 'refunded' | 'failed';
export type AdPaymentProvider =
  | 'mtn_momo'
  | 'airtel_money'
  | 'visa'
  | 'mastercard'
  | 'stripe'
  | 'flutterwave'
  | 'bank_wire';

export const AD_PROVIDER_LABELS: Record<AdPaymentProvider, string> = {
  mtn_momo: 'MTN Mobile Money (Gateway)',
  airtel_money: 'Airtel Money (Gateway)',
  visa: 'Visa (Authorized Gateway)',
  mastercard: 'Mastercard (Authorized Gateway)',
  flutterwave: 'Flutterwave (Cards & MoMo)',
  stripe: 'Stripe (Cards)',
  bank_wire: 'Bank Wire (Invoice)',
};

export type AdRejectionCategory =
  | 'scam'
  | 'fraud'
  | 'misleading_claims'
  | 'prohibited_products'
  | 'harmful_content'
  | 'copyright'
  | 'age_inappropriate'
  | 'suspicious_link'
  | 'other';

export const AD_REJECTION_LABELS: Record<AdRejectionCategory, string> = {
  scam: 'Scams / Deceptive Offers',
  fraud: 'Fraudulent Activity',
  misleading_claims: 'Misleading Claims',
  prohibited_products: 'Prohibited Products / Services',
  harmful_content: 'Harmful or Unsafe Content',
  copyright: 'Copyright / Trademark Violation',
  age_inappropriate: 'Age-Inappropriate Advertising',
  suspicious_link: 'Suspicious or Unsafe Link',
  other: 'Other Policy Violation',
};

export interface AdvertiserAccount {
  uid: string;
  businessName: string;
  contactEmail: string;
  website?: string;
  country: string;
  taxIdMask?: string;
  status: 'pending' | 'verified' | 'suspended';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AdCampaignItem {
  id: string;
  advertiserUid: string;
  advertiserName: string;
  title: string;
  copy: string;
  placement: AdPlacement;
  mediaType?: 'image' | 'video' | 'none';
  mediaUrl?: string;
  targetUrl?: string;
  ctaText: string;
  durationDays?: number;
  startDate?: string;
  endDate?: string;
  budgetCents: number;
  spentCents: number;
  cpmCents: number;
  cpcCents: number;
  impressionsCount: number;
  clicksCount: number;
  status: AdStatus;
  paymentStatus?: AdPaymentStatus;
  paymentProvider?: AdPaymentProvider;
  invoiceNumber?: string;
  currency?: string;
  rejectionReason?: AdRejectionCategory;
  safetyRiskFlags?: string[];
  reviewNote?: string;
  reviewedBy?: string;
  removedBy?: string;
  removedByEmail?: string;
  removedAt?: Timestamp | null;
  removalReason?: string;
  isTestData: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AdTransactionItem {
  id: string;
  campaignId: string;
  campaignTitle: string;
  advertiserUid: string;
  advertiserName: string;
  invoiceNumber: string;
  provider: AdPaymentProvider;
  providerReference?: string;
  amountCents: number;
  currency: string;
  status: 'awaiting_payment' | 'verified' | 'refunded' | 'failed';
  webhookVerified: boolean;
  refundReason?: string;
  reviewedBy?: string;
  isTestData: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type ExpenseCategory = 'infrastructure' | 'payments' | 'moderation' | 'marketing' | 'legal' | 'other';

export interface PlatformExpenseItem {
  id: string;
  title: string;
  category: ExpenseCategory;
  amountCents: number;
  currency: string;
  period: string;
  note: string;
  isTestData: boolean;
  recordedBy: string;
  recordedByEmail: string;
  createdAt?: Timestamp | null;
}

export interface SystemConfig {
  maintenanceMode: boolean;
  registrationsEnabled: boolean;
  adsSubmissionsEnabled: boolean;
  creatorApplicationsEnabled: boolean;
  sandboxPaymentMode: boolean;
  requireOwner2FA: boolean;
  supportEmail: string;
  defaultCurrency: string;
  updatedBy?: string;
  updatedAt?: Timestamp | null;
}

export const DEFAULT_SYSTEM_CONFIG: SystemConfig = {
  maintenanceMode: false,
  registrationsEnabled: true,
  adsSubmissionsEnabled: true,
  creatorApplicationsEnabled: true,
  sandboxPaymentMode: true,
  requireOwner2FA: true,
  supportEmail: 'egideemanuel@gmail.com',
  defaultCurrency: 'USD',
};

export interface AdAppealItem {
  id: string;
  campaignId: string;
  campaignTitle: string;
  advertiserUid: string;
  advertiserName: string;
  rejectionReason?: AdRejectionCategory;
  message: string;
  status: 'open' | 'reviewing' | 'approved' | 'rejected';
  adminNote?: string;
  resolvedBy?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AdComplaintItem {
  id: string;
  campaignId: string;
  campaignTitle: string;
  reporterUid: string;
  reporterName: string;
  category: AdRejectionCategory;
  details: string;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  adminNote?: string;
  resolvedBy?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AdSafetyScanResult {
  urlValid: boolean;
  riskLevel: 'low' | 'medium' | 'high';
  flags: string[];
  suggestedCategory: AdRejectionCategory | null;
}

export interface MonetizationAppealItem {
  id: string;
  uid: string;
  displayName: string;
  handle: string;
  previousStatus: 'rejected' | 'suspended' | 'held_fraud' | 'other';
  message: string;
  status: 'open' | 'reviewing' | 'approved' | 'rejected';
  adminNote?: string;
  resolvedBy?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface SupportTicketItem {
  id: string;
  uid: string;
  displayName: string;
  category: 'account' | 'monetization' | 'ads' | 'safety' | 'bug' | 'other';
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  adminReply?: string;
  respondedBy?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AiRecommendationItem {
  id: string;
  type: 'video' | 'short' | 'post';
  title: string;
  reason: string;
  authorName?: string;
}

// ==================== BUSINESS & WORK ====================
export interface BusinessOrg {
  id: string;
  name: string;
  category: string;
  ownerUid: string;
  ownerName: string;
  ownerEmail: string;
  description: string;
  verified: boolean;
  departments: string[];
  logoUrl?: string;
  phone?: string;
  address?: string;
  createdAt?: Timestamp | null;
}

export interface BusinessMember {
  id: string;
  orgId: string;
  uid: string;
  displayName: string;
  email: string;
  role: 'boss' | 'manager' | 'employee';
  department: string;
  title: string;
  salaryMonthlyUsd?: number;
  joinedAt?: Timestamp | null;
}

export interface BusinessTask {
  id: string;
  orgId: string;
  title: string;
  description: string;
  assignedToUid: string;
  assignedToName: string;
  assignedByUid: string;
  assignedByName: string;
  department: string;
  deadline: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'pending' | 'in_progress' | 'completed' | 'blocked';
  progressPct: number;
  notes?: string;
  createdAt?: Timestamp | null;
}

export interface WorkSchedule {
  id: string;
  orgId: string;
  uid: string;
  displayName: string;
  department: string;
  dayOfWeek: string;
  shiftStart: string;
  shiftEnd: string;
  notes?: string;
}

export interface LeaveRequest {
  id: string;
  orgId: string;
  uid: string;
  displayName: string;
  department: string;
  leaveType: 'vacation' | 'sick' | 'personal' | 'emergency';
  startDate: string;
  endDate: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewNote?: string;
  createdAt?: Timestamp | null;
}

export interface BusinessAnnouncement {
  id: string;
  orgId: string;
  title: string;
  content: string;
  authorName: string;
  authorUid: string;
  pinned: boolean;
  createdAt?: Timestamp | null;
}

export interface BusinessFinancialEntry {
  id: string;
  orgId: string;
  type: 'income' | 'expense';
  category: string;
  amountUsd: number;
  description: string;
  referenceNumber: string;
  verified: boolean;
  date: string;
  createdAt?: Timestamp | null;
}

// ==================== MARKETPLACE & DELIVERY ====================
export interface MarketplaceProduct {
  id: string;
  sellerUid: string;
  sellerName: string;
  sellerShopName: string;
  sellerShopId: string;
  title: string;
  description: string;
  priceUsd: number;
  category: string;
  imageUrl: string;
  videoUrl?: string;
  stock: number;
  rating: number;
  reviewsCount: number;
  verifiedSeller: boolean;
  createdAt?: Timestamp | null;
}

export interface MarketplaceOrder {
  id: string;
  buyerUid: string;
  buyerName: string;
  buyerEmail?: string;
  sellerUid: string;
  sellerShopName: string;
  productId: string;
  productTitle: string;
  productPrice: number;
  quantity: number;
  totalUsd: number;
  status: 'pending' | 'accepted' | 'rejected' | 'in_transit' | 'delivered' | 'cancelled';
  shippingAddress: string;
  trackingNumber?: string;
  deliveryProviderId?: string;
  paymentMethod: 'card' | 'momo' | 'airtel' | 'wallet';
  paymentStatus: 'paid' | 'pending' | 'unpaid' | 'refunded';
  createdAt?: Timestamp | null;
}

export interface DeliveryOrder {
  id: string;
  orderId: string;
  customerName: string;
  dropoffArea: string;
  pickupLocation: string;
  status: 'requested' | 'assigned' | 'picked_up' | 'in_transit' | 'delivered' | 'failed';
  assignedAgentUid?: string;
  assignedAgentName?: string;
  estimatedMinutes?: number;
  confirmationCode?: string;
  feeUsd: number;
  createdAt?: Timestamp | null;
}

export interface DeliveryAgent {
  id: string;
  uid: string;
  displayName: string;
  vehicleType: 'bicycle' | 'motorcycle' | 'car' | 'van';
  status: 'available' | 'busy' | 'offline';
  completedDeliveries: number;
  rating: number;
  phone?: string;
}

export type ExtendedPlatformRole =
  | 'platform_owner'
  | 'business_boss'
  | 'business_manager'
  | 'employee'
  | 'seller'
  | 'buyer'
  | 'delivery_provider'
  | 'content_creator'
  | 'advertiser';

// ==================== LEARNING, JOBS & SERVICES ====================
export interface CourseLesson {
  id: string;
  title: string;
  durationMinutes: number;
  videoUrl?: string;
  summary: string;
}

export interface CourseQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctOptionIndex: number;
}

export interface CourseItem {
  id: string;
  title: string;
  instructorName: string;
  instructorTitle: string;
  category: 'Tech & Code' | 'Filmmaking & Media' | 'Business & Finance' | 'Design & Creative' | 'Marketing';
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  thumbnailUrl: string;
  durationHours: number;
  lessonsCount: number;
  rating: number;
  enrolledCount: number;
  description: string;
  lessons: CourseLesson[];
  quiz?: CourseQuizQuestion[];
}

export interface JobListingItem {
  id: string;
  title: string;
  companyName: string;
  companyLogoUrl?: string;
  location: string;
  employmentType: 'Full-time' | 'Part-time' | 'Contract' | 'Internship' | 'Remote';
  salaryRangeUsd: string;
  category: string;
  description: string;
  requirements: string[];
  postedDate: string;
  applicationsCount: number;
}

export interface JobApplicationItem {
  id: string;
  jobId: string;
  jobTitle: string;
  applicantUid: string;
  applicantName: string;
  applicantEmail: string;
  resumeSummary: string;
  portfolioUrl?: string;
  status: 'submitted' | 'reviewing' | 'interview' | 'accepted' | 'rejected';
  appliedAt?: Timestamp | null;
}

export interface ProfessionalServiceItem {
  id: string;
  providerUid: string;
  providerName: string;
  title: string;
  serviceCategory: 'Video Editing' | 'Audio Mastering' | 'Graphic Design' | 'Software Dev' | 'Legal & Business';
  rateUsdPerHour: number;
  rating: number;
  reviewsCount: number;
  deliveryDays: number;
  description: string;
  availability: 'available' | 'booked';
}

export interface ServiceBookingItem {
  id: string;
  serviceId: string;
  serviceTitle: string;
  clientUid: string;
  clientName: string;
  providerName: string;
  appointmentDate: string;
  notes: string;
  status: 'requested' | 'confirmed' | 'completed' | 'cancelled';
  priceUsd: number;
}

// ----------------------------------------------------
// 1. LIVE MATCH — WATCH SPORTS LIVE MODELS
// ----------------------------------------------------
export type SportType = 'football' | 'basketball' | 'rugby' | 'tennis' | 'athletics';

export type MatchStatus = 'live' | 'upcoming' | 'finished' | 'half_time' | 'postponed';

export interface SportsTeamInfo {
  id: string;
  name: string;
  shortName: string;
  logoUrl: string;
  country?: string;
  primaryColor?: string;
}

export interface MatchScore {
  home: number;
  away: number;
  periodScores?: {
    period: string;
    home: number;
    away: number;
  }[];
}

export interface MatchEvent {
  id: string;
  minute: number;
  type: 'goal' | 'yellow_card' | 'red_card' | 'sub' | 'point' | 'try' | 'ace';
  teamId: string;
  player: string;
  detail?: string;
}

export interface MatchStatistics {
  possessionHome: number;
  possessionAway: number;
  shotsOnTargetHome: number;
  shotsOnTargetAway: number;
  totalShotsHome: number;
  totalShotsAway: number;
  cornersHome: number;
  cornersAway: number;
  foulsHome: number;
  foulsAway: number;
  yellowCardsHome: number;
  yellowCardsAway: number;
  redCardsHome: number;
  redCardsAway: number;
}

export type StreamErrorCode =
  | 'temporarily_unavailable'
  | 'regional_restriction'
  | 'broadcast_not_started'
  | 'invalid_stream'
  | 'network_error'
  | 'provider_unavailable'
  | 'unsupported_format';

export interface StreamQualityOption {
  id: string;
  label: string;
  bitrate?: number;
  width?: number;
  height?: number;
}

export interface StreamDiagnosticCheck {
  id: 'provider' | 'stream_url' | 'connectivity' | 'region' | 'broadcast_window' | 'codec';
  label: string;
  status: 'pass' | 'fail' | 'warn';
  detail: string;
}

export interface StreamDiagnosticsReport {
  matchId: string;
  playable: boolean;
  errorCode?: StreamErrorCode;
  errorTitle?: string;
  errorMessage?: string;
  providerName: string;
  providerReachable: boolean;
  streamUrlValid: boolean;
  streamFormat: 'hls' | 'mp4' | 'webm' | 'unknown';
  httpStatus?: number;
  contentType?: string;
  corsAllowed?: boolean;
  supportsByteRange?: boolean;
  detectedRegion: string;
  rightsVerified: boolean;
  regionalAllowed: boolean;
  allowedRegions: string[];
  broadcastState: 'live' | 'not_started' | 'ended' | 'unavailable';
  checkedAt: string;
  latencyMs?: number;
  checks: StreamDiagnosticCheck[];
  resolvedStreamUrl?: string;
}

export interface AuthorizedStreamInfo {
  isAuthorized: boolean;
  broadcasterName: string;
  broadcasterLogo?: string;
  streamUrl?: string; // Authorized official stream URL
  streamFormat?: 'hls' | 'mp4' | 'webm';
  providerId?: string;
  rightsVerified?: boolean;
  requiresSubscription?: boolean;
  allowedCountryCodes?: string[];
  regionalAvailability: string[]; // Explicit verified regions (never unverified global claims)
  licenseNotice: string;
}

export interface LiveMatchItem {
  id: string;
  sport: SportType;
  competition: string;
  competitionLogo: string;
  round?: string;
  venue: string;
  startTime: string; // ISO string
  minute?: number;
  status: MatchStatus;
  statusLabel: string; // "74'", "HT", "19:00", "FT"
  homeTeam: SportsTeamInfo;
  awayTeam: SportsTeamInfo;
  score: MatchScore;
  events: MatchEvent[];
  statistics: MatchStatistics;
  authorizedStream?: AuthorizedStreamInfo;
  isFeatured?: boolean;
  lastUpdated: string; // ISO string
}

export interface FavoriteTeamRecord {
  teamId: string;
  name: string;
  sport: SportType;
  logoUrl: string;
  pinnedAt: string;
}

export interface MatchNotificationAlert {
  matchId: string;
  notifyKickoff: boolean;
  notifyGoals: boolean;
  notifyFinalResult: boolean;
  notifyCards: boolean;
}

// ----------------------------------------------------
// 4. COMPLETE SETTINGS CENTER (23 CATEGORIES)
// ----------------------------------------------------
export type SettingsCategoryKey =
  | 'account'
  | 'security'
  | 'privacy'
  | 'notifications'
  | 'language'
  | 'appearance'
  | 'accessibility'
  | 'video_prefs'
  | 'shorts_prefs'
  | 'live_match_prefs'
  | 'chat_settings'
  | 'social_settings'
  | 'downloads_storage'
  | 'blocked_accounts'
  | 'creator_tools'
  | 'ads_prefs'
  | 'wallet_payment'
  | 'parental_controls'
  | 'help_support'
  | 'report_problem'
  | 'terms_privacy'
  | 'about'
  | 'logout_deletion';

export interface ComprehensiveSettingsData {
  // 1. Account & Profile
  displayName: string;
  handle: string;
  bio: string;
  location: string;
  email: string;
  phone: string;
  avatarUrl: string;
  // 2. Security
  twoFactorEnabled: boolean;
  sessionTimeoutMinutes: number;
  // 3. Privacy
  profileVisibility: 'public' | 'friends' | 'private';
  whoCanMessage: 'everyone' | 'friends' | 'none';
  hideOnlineStatus: boolean;
  hideLastSeen: boolean;
  // 4. Notifications
  pushNotifications: boolean;
  emailDigest: boolean;
  soundAlerts: boolean;
  vibrateOnAlert: boolean;
  // 5. Language
  language: AppLanguage;
  // 6. Appearance
  theme: 'dark' | 'light' | 'system';
  accentColor: string;
  // 7. Accessibility
  fontScale: 'small' | 'normal' | 'large' | 'extra-large';
  highContrast: boolean;
  reduceMotion: boolean;
  screenReaderOptimized: boolean;
  // 8. Video Preferences
  videoAutoplay: boolean;
  videoDefaultQuality: 'Auto' | '4K (2160p)' | '1080p' | '720p' | '480p';
  subtitlesDefaultOn: boolean;
  defaultPlaybackSpeed: number;
  // 9. Shorts Preferences
  shortsAutoAdvance: boolean;
  shortsLoop: boolean;
  shortsMuteStart: boolean;
  shortsDataSaver: boolean;
  // 10. Live Match Preferences
  liveMatchAutoRefreshSec: number; // 15, 30, 60
  liveMatchGoalSounds: boolean;
  liveMatchSpoilerProtection: boolean;
  favoriteSports: SportType[];
  // 11. Chat Settings
  readReceipts: boolean;
  enterToSend: boolean;
  mediaAutoDownloadWifi: boolean;
  // 12. Social Settings
  defaultPostVisibility: 'public' | 'friends';
  allowTagging: boolean;
  allowPublicComments: boolean;
  // 13. Downloads & Storage
  downloadQuality: 'Standard' | 'High' | 'Max 4K';
  cacheClearedTimestamp?: string;
  // 14. Blocked Accounts
  blockedUsers: { uid: string; handle: string; blockedAt: string }[];
  // 15. Creator Tools
  defaultContentLicense: 'Standard DIEUDONNE License' | 'Creative Commons (BY-NC)';
  autoFilterAbuse: boolean;
  // 16. Ads Preferences
  personalizedAds: boolean;
  // 17. Wallet & Payment
  preferredPaymentMethod: 'mtn_momo' | 'airtel_money' | 'card' | 'wallet';
  currency: string;
  // 18. Parental Controls
  restrictedMode18Plus: boolean;
  screenTimeLimitMinutes: number;
}

// ----------------------------------------------------
// 5. DIEUDONNE PROFESSIONAL VIDEO & AUDIO STUDIO
// ----------------------------------------------------
export type StudioProjectType = 'video' | 'audio';
export type StudioWorkspaceView = 'home' | 'video_editor' | 'audio_editor' | 'library' | 'tutorials';
export type StudioAspectRatio = '16:9' | '9:16' | '1:1' | '4:5' | 'custom';
export type StudioResolution = '360p' | '480p' | '720p' | '1080p' | '4k';
export type StudioVideoFormat = 'mp4' | 'webm';
export type StudioAudioFormat = 'wav' | 'mp3' | 'aac' | 'm4a';
export type StudioTrackKind = 'video' | 'overlay' | 'text' | 'audio';
export type StudioFilterPreset = 'none' | 'cinematic' | 'bw' | 'vivid' | 'warm' | 'cool' | 'vintage';
export type StudioTransitionType = 'none' | 'fade' | 'slide_left' | 'zoom' | 'wipe';
export type StudioTextAnimation = 'none' | 'fade' | 'pop' | 'slide_up' | 'typewriter';

export interface StudioMediaAsset {
  id: string;
  name: string;
  kind: 'video' | 'audio' | 'image';
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  width?: number;
  height?: number;
  createdAt: string;
  folder: string;
  protectedOriginal: boolean;
  sourceOrigin: 'import' | 'recording' | 'library' | 'extracted';
  waveformPeaks?: number[];
}

export interface StudioAudioDSP {
  eqLowDb: number; // -12 to +12 (Bass ~120Hz)
  eqMidDb: number; // -12 to +12 (Presence ~1.8kHz)
  eqHighDb: number; // -12 to +12 (Treble ~7.5kHz)
  noiseReduce: boolean;
  voiceEnhance: boolean;
  compressor: boolean;
  limiter: boolean;
  normalize: boolean;
  reverbMix: number; // 0 to 1
  echoMix: number; // 0 to 1
  channelMode: 'stereo' | 'mono';
  pan: number; // -1 to 1
  pitchSemitones: number; // -12 to +12
}

export interface StudioClip {
  id: string;
  trackId: string;
  kind: StudioTrackKind;
  assetId?: string;
  label: string;
  timelineStart: number; // seconds
  duration: number; // output duration on timeline (affected by speed)
  trimStart: number; // seconds into source
  trimEnd: number; // seconds into source
  sourceDuration: number;
  muted: boolean;
  locked: boolean;
  volume: number; // 0..2
  fadeInSec: number;
  fadeOutSec: number;
  ducking: boolean;
  audioSyncOffsetSec: number;

  // Video & Overlay transform / FX
  crop: { x: number; y: number; w: number; h: number }; // normalized 0..1
  rotation: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  speed: number; // 0.25..4
  reverse: boolean;
  freezeFrameAt?: number | null; // source seconds
  transitionIn: StudioTransitionType;
  transitionDurationSec: number;
  filterPreset: StudioFilterPreset;
  brightness: number; // 50..150 (100 default)
  contrast: number; // 50..150 (100 default)
  saturation: number; // 0..200 (100 default)
  blur: number; // 0..20 px
  stabilize: boolean;
  pipEnabled: boolean;
  pipX: number; // 0..1
  pipY: number; // 0..1
  pipScale: number; // 0.15..0.85
  chromaKeyEnabled: boolean;
  chromaKeyColor: string;
  chromaKeyTolerance: number; // 10..120

  // Text overlay properties
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  textColor?: string;
  bgColor?: string;
  textX?: number; // 0..100 %
  textY?: number; // 0..100 %
  textAnimation?: StudioTextAnimation;

  // Per-clip Audio DSP
  dsp: StudioAudioDSP;
}

export interface StudioTrack {
  id: string;
  name: string;
  kind: StudioTrackKind;
  muted: boolean;
  locked: boolean;
  visible: boolean;
  solo?: boolean;
}

export interface StudioSubtitleCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
  language: AppLanguage;
  position: 'bottom' | 'top' | 'center';
  textColor: string;
  bgColor: string;
}

export interface StudioExportRecord {
  id: string;
  fileName: string;
  mediaType: 'video' | 'audio';
  format: string;
  qualityLabel: string;
  aspectRatio?: StudioAspectRatio;
  sizeBytes: number;
  durationSec: number;
  createdAt: string;
  publishedTo?: string[];
}

export interface StudioProject {
  id: string;
  ownerUid: string;
  title: string;
  type: StudioProjectType;
  folder: string;
  status: 'draft' | 'ready' | 'exported';
  templateId?: string;
  aspectRatio: StudioAspectRatio;
  customWidth: number;
  customHeight: number;
  resolution: StudioResolution;
  fps: 24 | 30 | 60;
  durationSec: number;
  tracks: StudioTrack[];
  clips: StudioClip[];
  subtitles: StudioSubtitleCue[];
  masterAudio: StudioAudioDSP;
  thumbnailDataUrl?: string;
  exportHistory: StudioExportRecord[];
  autosavedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudioTemplate {
  id: string;
  title: string;
  category:
    | 'YouTube'
    | 'YouTube Shorts'
    | 'TikTok Vertical'
    | 'Instagram Stories'
    | 'Facebook Video'
    | 'Advertisement'
    | 'Business Presentation'
    | 'Tutorial'
    | 'Music Video'
    | 'Event Promo'
    | 'Sports Highlights';
  projectType: StudioProjectType;
  aspectRatio: StudioAspectRatio;
  resolution: StudioResolution;
  recommendedDurationSec: number;
  accentHex: string;
  headlineSample: string;
  subtitleSample: string;
  filterPreset: StudioFilterPreset;
  transitionIn: StudioTransitionType;
  description: string;
}

export interface StudioSoundItem {
  id: string;
  title: string;
  category: 'Music' | 'SFX' | 'Intro & Outro' | 'Creator Pack' | 'User Audio';
  durationSec: number;
  bpm?: number;
  synthPreset?:
    | 'afrobeat_groove'
    | 'cinematic_pad'
    | 'lofi_chill'
    | 'news_intro'
    | 'whoosh_sfx'
    | 'stadium_horn'
    | 'success_chime'
    | 'podcast_bed';
  licenseTitle: string;
  commercialAllowed: boolean;
  attributionRequired: boolean;
  usageNotice: string;
  assetId?: string;
}