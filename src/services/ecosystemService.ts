import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AdAppealItem,
  AdCampaignItem,
  AdComplaintItem,
  AdPaymentProvider,
  AdPaymentStatus,
  AdPlacement,
  AdRejectionCategory,
  AdSafetyScanResult,
  AdStatus,
  AdTransactionItem,
  AdvertiserAccount,
  AiRecommendationItem,
  BlockedUserRecord,
  MonetizationAppealItem,
  SupportTicketItem,
  UserProfile,
} from '../types/models';
import { LIMITS } from '../types/models';
import { writeAdminLog } from './platformService';

// ---------- User Blocking ----------
export async function fetchBlockedUsers(uid: string): Promise<BlockedUserRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'blocked'), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<BlockedUserRecord, 'uid'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/blocked`);
  }
}

export async function blockUserAccount(
  myUid: string,
  target: { uid: string; displayName: string; handle?: string; avatarUrl?: string },
): Promise<void> {
  if (!target.uid || target.uid === myUid) return;
  try {
    await setDoc(doc(db, 'users', myUid, 'blocked', target.uid), {
      uid: target.uid,
      displayName: target.displayName.slice(0, LIMITS.displayName),
      handle: (target.handle || '').slice(0, LIMITS.handle),
      avatarUrl: (target.avatarUrl || '').slice(0, LIMITS.url),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${myUid}/blocked/${target.uid}`);
  }
}

export async function unblockUserAccount(myUid: string, blockedUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', myUid, 'blocked', blockedUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${myUid}/blocked/${blockedUid}`);
  }
}

export async function updatePrivacySettings(
  uid: string,
  settings: { hideOnlineStatus?: boolean; defaultPostVisibility?: 'public' | 'friends' },
): Promise<void> {
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (typeof settings.hideOnlineStatus === 'boolean') {
      payload.hideOnlineStatus = settings.hideOnlineStatus;
    }
    if (settings.defaultPostVisibility === 'public' || settings.defaultPostVisibility === 'friends') {
      payload.defaultPostVisibility = settings.defaultPostVisibility;
    }
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveUserLanguage(
  uid: string,
  language: 'en' | 'rw' | 'fr' | 'sw' | 'ar' | 'es' | 'pt' | 'zh',
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      preferredLanguage: language,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

// ---------- Advertising System ----------
export function computeEstimatedAdSpendCents(ad: Pick<AdCampaignItem, 'impressionsCount' | 'clicksCount' | 'cpmCents' | 'cpcCents' | 'budgetCents'>): number {
  const impressionCost = Math.round((ad.impressionsCount / 1000) * ad.cpmCents);
  const clickCost = ad.clicksCount * ad.cpcCents;
  return Math.min(ad.budgetCents, impressionCost + clickCost);
}

export async function fetchActiveAds(placement?: AdPlacement): Promise<AdCampaignItem[]> {
  try {
    const constraints = [where('status', '==', 'active'), limit(20)];
    const snap = await getDocs(query(collection(db, 'adCampaigns'), ...constraints));
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdCampaignItem, 'id'>) }));
    return placement ? items.filter((a) => a.placement === placement) : items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adCampaigns');
  }
}

export async function fetchMyAdCampaigns(advertiserUid: string): Promise<AdCampaignItem[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'adCampaigns'), where('advertiserUid', '==', advertiserUid), orderBy('createdAt', 'desc'), limit(50)),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdCampaignItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adCampaigns');
  }
}

export async function fetchAllAdCampaignsAdmin(): Promise<AdCampaignItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'adCampaigns'), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdCampaignItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adCampaigns');
  }
}

export async function createAdCampaign(input: {
  advertiser: UserProfile;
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
  budgetUsd: number;
  cpmUsd: number;
  cpcUsd: number;
  paymentProvider?: AdPaymentProvider;
  invoiceNumber?: string;
  safetyRiskFlags?: string[];
  isTestData: boolean;
}): Promise<string> {
  const ref = doc(collection(db, 'adCampaigns'));
  try {
    const cleanTarget = (input.targetUrl || '').trim();
    const safeTarget = cleanTarget && /^https?:\/\//i.test(cleanTarget) ? cleanTarget.slice(0, LIMITS.url) : '';
    const cleanMedia = (input.mediaUrl || '').trim();
    const safeMedia = cleanMedia && (cleanMedia.startsWith('https://') || cleanMedia.startsWith('http://') || cleanMedia.startsWith('/'))
      ? cleanMedia.slice(0, LIMITS.url)
      : '';
    const mediaType = safeMedia ? (input.mediaType === 'video' ? 'video' : 'image') : 'none';
    const budgetCents = Math.max(100, Math.round(input.budgetUsd * 100));
    const durationDays = Math.min(365, Math.max(1, Math.floor(input.durationDays || 7)));

    await setDoc(ref, {
      advertiserUid: input.advertiser.uid,
      advertiserName: input.advertiser.displayName.slice(0, LIMITS.displayName),
      title: input.title.trim().slice(0, LIMITS.adTitle),
      copy: input.copy.trim().slice(0, LIMITS.adCopy),
      placement: input.placement,
      mediaType,
      mediaUrl: safeMedia,
      targetUrl: safeTarget,
      ctaText: (input.ctaText.trim() || 'Learn More').slice(0, LIMITS.adCta),
      durationDays,
      startDate: (input.startDate || '').slice(0, 32),
      endDate: (input.endDate || '').slice(0, 32),
      budgetCents,
      spentCents: 0,
      cpmCents: Math.min(10000, Math.max(0, Math.round(input.cpmUsd * 100))),
      cpcCents: Math.min(5000, Math.max(0, Math.round(input.cpcUsd * 100))),
      impressionsCount: 0,
      clicksCount: 0,
      status: 'pending_review',
      paymentStatus: input.invoiceNumber ? 'awaiting_payment' : 'unpaid',
      paymentProvider: input.paymentProvider || 'flutterwave',
      invoiceNumber: (input.invoiceNumber || '').slice(0, LIMITS.invoiceNumber),
      currency: 'USD',
      safetyRiskFlags: (input.safetyRiskFlags || []).slice(0, 12).map((f) => f.slice(0, 160)),
      isTestData: Boolean(input.isTestData),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `adCampaigns/${ref.id}`);
  }
}

export async function toggleOwnAdCampaign(campaignId: string, nextStatus: 'paused' | 'pending_review'): Promise<void> {
  try {
    await updateDoc(doc(db, 'adCampaigns', campaignId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `adCampaigns/${campaignId}`);
  }
}

export async function deleteAdCampaign(campaignId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'adCampaigns', campaignId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `adCampaigns/${campaignId}`);
  }
}

export async function softRemoveAdCampaignAdmin(
  admin: { uid: string; email: string; role: 'super_admin' | 'moderator' },
  campaignId: string,
  title: string,
  reason: string,
): Promise<void> {
  const cleanReason = reason.trim().slice(0, LIMITS.reviewNote) || 'Removed by platform owner';
  try {
    await updateDoc(doc(db, 'adCampaigns', campaignId), {
      status: 'removed',
      removedBy: admin.uid,
      removedByEmail: (admin.email || '').slice(0, 200),
      removedAt: serverTimestamp(),
      removalReason: cleanReason,
      updatedAt: serverTimestamp(),
    });
    await writeAdminLog(
      admin,
      'ad_removed_soft',
      'ad_campaign',
      campaignId,
      `Removed campaign "${title.slice(0, 50)}" (history preserved): ${cleanReason}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `adCampaigns/${campaignId}`);
  }
}

export async function adminDeleteAdCampaign(
  admin: { uid: string; email: string; role: 'super_admin' | 'moderator' },
  campaignId: string,
  title: string,
): Promise<void> {
  await deleteAdCampaign(campaignId);
  await writeAdminLog(admin, 'ad_deleted', 'ad_campaign', campaignId, `Deleted campaign "${title.slice(0, 60)}"`);
}

export async function recordAdImpression(campaignId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'adCampaigns', campaignId), {
      impressionsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking best-effort metric when viewer is signed out or offline
  }
}

export async function recordAdClick(campaignId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'adCampaigns', campaignId), {
      clicksCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking best-effort metric when viewer is signed out or offline
  }
}

export async function moderateAdCampaignAdmin(
  admin: { uid: string; email: string; role: 'super_admin' | 'moderator' },
  campaignId: string,
  status: AdStatus,
  reviewNote: string,
  options?: {
    spentCents?: number;
    rejectionReason?: AdRejectionCategory;
    paymentStatus?: AdPaymentStatus;
  },
): Promise<void> {
  try {
    const patch: Record<string, unknown> = {
      status,
      reviewNote: reviewNote.trim().slice(0, LIMITS.reviewNote),
      reviewedBy: admin.uid,
      updatedAt: serverTimestamp(),
    };
    if (typeof options?.spentCents === 'number' && Number.isFinite(options.spentCents) && options.spentCents >= 0) {
      patch.spentCents = Math.round(options.spentCents);
    }
    if (options?.rejectionReason) {
      patch.rejectionReason = options.rejectionReason;
    }
    if (options?.paymentStatus) {
      patch.paymentStatus = options.paymentStatus;
    }
    await updateDoc(doc(db, 'adCampaigns', campaignId), patch);
    await writeAdminLog(
      admin,
      `ad_${status}`,
      'ad_campaign',
      campaignId,
      `Set campaign ${campaignId.slice(0, 8)} to ${status}${options?.rejectionReason ? ` (${options.rejectionReason})` : ''}${reviewNote ? `: ${reviewNote}` : ''}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `adCampaigns/${campaignId}`);
  }
}

// ---------- Advertiser Accounts ----------
export async function fetchMyAdvertiserAccount(uid: string): Promise<AdvertiserAccount | null> {
  try {
    const snap = await getDoc(doc(db, 'advertiserAccounts', uid));
    return snap.exists() ? (snap.data() as AdvertiserAccount) : null;
  } catch {
    return null;
  }
}

export async function fetchAllAdvertiserAccountsAdmin(): Promise<AdvertiserAccount[]> {
  try {
    const snap = await getDocs(query(collection(db, 'advertiserAccounts'), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => d.data() as AdvertiserAccount);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'advertiserAccounts');
  }
}

export async function saveAdvertiserAccount(
  uid: string,
  input: { businessName: string; contactEmail: string; website?: string; country: string; taxIdMask?: string },
  existing: AdvertiserAccount | null,
): Promise<void> {
  const ref = doc(db, 'advertiserAccounts', uid);
  const cleanWeb = (input.website || '').trim();
  const safeWeb = cleanWeb && /^https?:\/\//i.test(cleanWeb) ? cleanWeb.slice(0, LIMITS.url) : '';
  const payload = {
    businessName: input.businessName.trim().slice(0, LIMITS.businessName),
    contactEmail: input.contactEmail.trim().slice(0, 200),
    website: safeWeb,
    country: input.country.trim().slice(0, 80),
    taxIdMask: (input.taxIdMask || '').trim().slice(0, LIMITS.taxIdMask),
    updatedAt: serverTimestamp(),
  };
  try {
    if (existing) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        uid,
        ...payload,
        status: 'pending',
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `advertiserAccounts/${uid}`);
  }
}

export async function reviewAdvertiserAccountAdmin(
  admin: { uid: string; email: string; role: 'super_admin' | 'moderator' },
  uid: string,
  status: 'verified' | 'suspended',
): Promise<void> {
  try {
    await updateDoc(doc(db, 'advertiserAccounts', uid), {
      status,
      updatedAt: serverTimestamp(),
    });
    await writeAdminLog(admin, `advertiser_${status}`, 'advertiser_account', uid, `Set advertiser ${uid.slice(0, 8)} to ${status}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `advertiserAccounts/${uid}`);
  }
}

// ---------- Advertising Payment Invoices & Verified Transactions ----------
export async function createAdInvoiceTransaction(input: {
  campaignId: string;
  campaignTitle: string;
  advertiser: UserProfile;
  invoiceNumber: string;
  provider: AdPaymentProvider;
  amountCents: number;
  currency: string;
  isTestData: boolean;
}): Promise<string> {
  const ref = doc(collection(db, 'adTransactions'));
  try {
    await setDoc(ref, {
      campaignId: input.campaignId,
      campaignTitle: input.campaignTitle.slice(0, LIMITS.adTitle),
      advertiserUid: input.advertiser.uid,
      advertiserName: input.advertiser.displayName.slice(0, LIMITS.displayName),
      invoiceNumber: input.invoiceNumber.slice(0, LIMITS.invoiceNumber),
      provider: input.provider,
      providerReference: '',
      amountCents: Math.max(100, Math.round(input.amountCents)),
      currency: input.currency.slice(0, 8),
      status: 'awaiting_payment',
      webhookVerified: false,
      isTestData: Boolean(input.isTestData),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `adTransactions/${ref.id}`);
  }
}

export async function fetchMyAdTransactions(uid: string): Promise<AdTransactionItem[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'adTransactions'), where('advertiserUid', '==', uid), orderBy('createdAt', 'desc'), limit(50)),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdTransactionItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adTransactions');
  }
}

export async function fetchAllAdTransactionsAdmin(): Promise<AdTransactionItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'adTransactions'), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdTransactionItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adTransactions');
  }
}

export async function adminUpdateTransactionStatus(
  admin: { uid: string; email: string; role: 'super_admin' | 'moderator' },
  tx: AdTransactionItem,
  status: 'verified' | 'refunded' | 'failed',
  options?: { providerReference?: string; refundReason?: string; webhookVerified?: boolean },
): Promise<void> {
  try {
    const txPatch: Record<string, unknown> = {
      status,
      reviewedBy: admin.uid,
      updatedAt: serverTimestamp(),
    };
    if (options?.providerReference) {
      txPatch.providerReference = options.providerReference.trim().slice(0, LIMITS.providerRef);
    }
    if (options?.refundReason) {
      txPatch.refundReason = options.refundReason.trim().slice(0, LIMITS.reviewNote);
    }
    if (typeof options?.webhookVerified === 'boolean') {
      txPatch.webhookVerified = options.webhookVerified;
    }
    await updateDoc(doc(db, 'adTransactions', tx.id), txPatch);
    await updateDoc(doc(db, 'adCampaigns', tx.campaignId), {
      paymentStatus: status,
      ...(status === 'refunded' ? { status: 'paused' } : {}),
      updatedAt: serverTimestamp(),
    });
    await writeAdminLog(
      admin,
      `ad_tx_${status}`,
      'ad_transaction',
      tx.id,
      `Invoice ${tx.invoiceNumber} ($${(tx.amountCents / 100).toFixed(2)}) -> ${status}${options?.refundReason ? `: ${options.refundReason}` : ''}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `adTransactions/${tx.id}`);
  }
}

// ---------- Advertiser Campaign Appeals ----------
export async function submitAdAppeal(input: {
  campaignId: string;
  campaignTitle: string;
  advertiser: UserProfile;
  rejectionReason?: AdRejectionCategory;
  message: string;
}): Promise<string> {
  const ref = doc(collection(db, 'adAppeals'));
  try {
    await setDoc(ref, {
      campaignId: input.campaignId,
      campaignTitle: input.campaignTitle.slice(0, LIMITS.adTitle),
      advertiserUid: input.advertiser.uid,
      advertiserName: input.advertiser.displayName.slice(0, LIMITS.displayName),
      ...(input.rejectionReason ? { rejectionReason: input.rejectionReason } : {}),
      message: input.message.trim().slice(0, LIMITS.appealMessage),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `adAppeals/${ref.id}`);
  }
}

export async function fetchMyAdAppeals(uid: string): Promise<AdAppealItem[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'adAppeals'), where('advertiserUid', '==', uid), orderBy('createdAt', 'desc'), limit(30)),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdAppealItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adAppeals');
  }
}

export async function fetchAllAdAppealsAdmin(): Promise<AdAppealItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'adAppeals'), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdAppealItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adAppeals');
  }
}

export async function resolveAdAppealAdmin(
  admin: { uid: string; email: string; role: 'super_admin' | 'moderator' },
  appealId: string,
  status: 'reviewing' | 'approved' | 'rejected',
  adminNote: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'adAppeals', appealId), {
      status,
      adminNote: adminNote.trim().slice(0, LIMITS.reviewNote),
      resolvedBy: admin.uid,
      updatedAt: serverTimestamp(),
    });
    await writeAdminLog(admin, `ad_appeal_${status}`, 'ad_appeal', appealId, `Ad appeal ${appealId.slice(0, 8)} -> ${status}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `adAppeals/${appealId}`);
  }
}

// ---------- User Complaints About Advertisements ----------
export async function submitAdComplaint(input: {
  campaignId: string;
  campaignTitle: string;
  reporter: UserProfile;
  category: AdRejectionCategory;
  details: string;
}): Promise<string> {
  const ref = doc(collection(db, 'adComplaints'));
  try {
    await setDoc(ref, {
      campaignId: input.campaignId,
      campaignTitle: input.campaignTitle.slice(0, LIMITS.adTitle),
      reporterUid: input.reporter.uid,
      reporterName: input.reporter.displayName.slice(0, LIMITS.displayName),
      category: input.category,
      details: input.details.trim().slice(0, LIMITS.reportDetails),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `adComplaints/${ref.id}`);
  }
}

export async function fetchAllAdComplaintsAdmin(): Promise<AdComplaintItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'adComplaints'), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdComplaintItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adComplaints');
  }
}

export async function resolveAdComplaintAdmin(
  admin: { uid: string; email: string; role: 'super_admin' | 'moderator' },
  complaintId: string,
  status: 'reviewing' | 'resolved' | 'dismissed',
  adminNote: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'adComplaints', complaintId), {
      status,
      adminNote: adminNote.trim().slice(0, LIMITS.reviewNote),
      resolvedBy: admin.uid,
      updatedAt: serverTimestamp(),
    });
    await writeAdminLog(admin, `ad_complaint_${status}`, 'ad_complaint', complaintId, `Ad complaint ${complaintId.slice(0, 8)} -> ${status}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `adComplaints/${complaintId}`);
  }
}

// ---------- Server-side Ad Safety Scan, Payment Status & Checkout Intent ----------
export async function runAdSafetyScan(input: {
  title: string;
  copy: string;
  targetUrl?: string;
}): Promise<AdSafetyScanResult> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to run the safety scan.');
  const token = await user.getIdToken();
  const res = await fetch('/api/ads/safety-scan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(input),
  });
  const data = (await res.json()) as AdSafetyScanResult & { error?: string };
  if (!res.ok) throw new Error(data.error || 'Safety scan failed.');
  return data;
}

export interface PaymentProviderStatus {
  webhookConfigured: boolean;
  stripeConfigured: boolean;
  flutterwaveConfigured: boolean;
  mtnMomoConfigured: boolean;
  airtelMoneyConfigured: boolean;
  visaMastercardConfigured: boolean;
  sandboxModeRecommended: boolean;
  neverStoresCardData: boolean;
  settlementRequiresServiceAccount: boolean;
}

export async function fetchPaymentProviderStatus(): Promise<PaymentProviderStatus> {
  const res = await fetch('/api/payments/status');
  if (!res.ok) {
    return {
      webhookConfigured: false,
      stripeConfigured: false,
      flutterwaveConfigured: false,
      mtnMomoConfigured: false,
      airtelMoneyConfigured: false,
      visaMastercardConfigured: false,
      sandboxModeRecommended: true,
      neverStoresCardData: true,
      settlementRequiresServiceAccount: true,
    };
  }
  return (await res.json()) as PaymentProviderStatus;
}

export interface SecurityHealthResult {
  tokenVerificationActive: boolean;
  privateChatsIsolated: boolean;
  rawCardStorageDisabled: boolean;
  screenshotPaymentProofBlocked: boolean;
  rateLimitingActive: boolean;
  webhookSignatureEnforced: boolean;
  webhookReplayProtectionActive: boolean;
  securityHeadersActive: boolean;
  emailVerified: boolean;
  aiConfigured: boolean;
  checkedAt: string;
}

export async function fetchSecurityHealth(): Promise<SecurityHealthResult> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to run the security health check.');
  const token = await user.getIdToken();
  const res = await fetch('/api/security/health', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  });
  const data = (await res.json()) as SecurityHealthResult & { error?: string };
  if (!res.ok) throw new Error(data.error || 'Could not check security health.');
  return data;
}

export async function requestAdCheckoutIntent(input: {
  budgetUsd: number;
  durationDays: number;
  provider: AdPaymentProvider;
  currency?: string;
}): Promise<{
  invoiceNumber: string;
  amountCents: number;
  currency: string;
  provider: AdPaymentProvider;
  startDate: string;
  endDate: string;
  gatewayReady: boolean;
  paymentStatus: 'awaiting_payment';
  notice: string;
}> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to create a campaign invoice.');
  const token = await user.getIdToken();
  const res = await fetch('/api/ads/checkout-intent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(input),
  });
  const data = (await res.json()) as {
    invoiceNumber: string;
    amountCents: number;
    currency: string;
    provider: AdPaymentProvider;
    startDate: string;
    endDate: string;
    gatewayReady: boolean;
    paymentStatus: 'awaiting_payment';
    notice: string;
    error?: string;
  };
  if (!res.ok) throw new Error(data.error || 'Could not generate invoice.');
  return data;
}

// ---------- Monetization Appeals ----------
export async function fetchMyAppeals(uid: string): Promise<MonetizationAppealItem[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'monetizationAppeals'), where('uid', '==', uid), orderBy('createdAt', 'desc'), limit(20)),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MonetizationAppealItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'monetizationAppeals');
  }
}

export async function fetchAllAppealsAdmin(): Promise<MonetizationAppealItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'monetizationAppeals'), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MonetizationAppealItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'monetizationAppeals');
  }
}

export async function submitMonetizationAppeal(
  profile: UserProfile,
  previousStatus: MonetizationAppealItem['previousStatus'],
  message: string,
): Promise<string> {
  const ref = doc(collection(db, 'monetizationAppeals'));
  try {
    await setDoc(ref, {
      uid: profile.uid,
      displayName: profile.displayName.slice(0, LIMITS.displayName),
      handle: profile.handle.slice(0, LIMITS.handle),
      previousStatus,
      message: message.trim().slice(0, LIMITS.appealMessage),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `monetizationAppeals/${ref.id}`);
  }
}

export async function resolveAppealAdmin(
  admin: { uid: string; email: string; role: 'super_admin' | 'moderator' },
  appealId: string,
  status: 'reviewing' | 'approved' | 'rejected',
  adminNote: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'monetizationAppeals', appealId), {
      status,
      adminNote: adminNote.trim().slice(0, LIMITS.reviewNote),
      resolvedBy: admin.uid,
      updatedAt: serverTimestamp(),
    });
    await writeAdminLog(
      admin,
      `appeal_${status}`,
      'monetization_appeal',
      appealId,
      `Marked appeal ${appealId.slice(0, 8)} as ${status}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `monetizationAppeals/${appealId}`);
  }
}

// ---------- User Support Tickets ----------
export async function fetchMySupportTickets(uid: string): Promise<SupportTicketItem[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'supportTickets'), where('uid', '==', uid), orderBy('createdAt', 'desc'), limit(30)),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicketItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'supportTickets');
  }
}

export async function fetchAllSupportTicketsAdmin(): Promise<SupportTicketItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'supportTickets'), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicketItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'supportTickets');
  }
}

export async function submitSupportTicket(
  profile: UserProfile,
  category: SupportTicketItem['category'],
  subject: string,
  message: string,
): Promise<string> {
  const ref = doc(collection(db, 'supportTickets'));
  try {
    await setDoc(ref, {
      uid: profile.uid,
      displayName: profile.displayName.slice(0, LIMITS.displayName),
      category,
      subject: subject.trim().slice(0, LIMITS.supportSubject),
      message: message.trim().slice(0, LIMITS.supportBody),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `supportTickets/${ref.id}`);
  }
}

export async function closeOwnSupportTicket(ticketId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'supportTickets', ticketId), {
      status: 'closed',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `supportTickets/${ticketId}`);
  }
}

export async function respondSupportTicketAdmin(
  admin: { uid: string; email: string; role: 'super_admin' | 'moderator' },
  ticketId: string,
  status: 'in_progress' | 'resolved' | 'closed',
  adminReply: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'supportTickets', ticketId), {
      status,
      adminReply: adminReply.trim().slice(0, LIMITS.supportReply),
      respondedBy: admin.uid,
      updatedAt: serverTimestamp(),
    });
    await writeAdminLog(
      admin,
      `support_${status}`,
      'support_ticket',
      ticketId,
      `Updated support ticket ${ticketId.slice(0, 8)} to ${status}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `supportTickets/${ticketId}`);
  }
}

// ---------- AI Content Recommendations ----------
export async function fetchAiRecommendations(input: {
  language: string;
  interests?: string;
  catalog: { id: string; type: 'video' | 'short' | 'post'; title: string; category?: string; authorName?: string }[];
}): Promise<AiRecommendationItem[]> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to generate personalized AI recommendations.');
  const token = await user.getIdToken();
  const res = await fetch('/api/ai/recommendations', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  });
  const data = (await res.json()) as { recommendations?: AiRecommendationItem[]; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Could not load AI recommendations.');
  }
  return Array.isArray(data.recommendations) ? data.recommendations : [];
}
