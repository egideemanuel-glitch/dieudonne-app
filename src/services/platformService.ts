import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DEFAULT_MONETIZATION_CONFIG,
  DEFAULT_SYSTEM_CONFIG,
  LIMITS,
  SUPER_ADMIN_EMAIL,
  type AdminLogItem,
  type AppLanguage,
  type CreatorWallet,
  type EarningLedgerItem,
  type ExpenseCategory,
  type IdVerificationMethod,
  type LiveChatMessage,
  type LiveStreamItem,
  type MonetizationApplication,
  type MonetizationConfig,
  type MonetizationEvaluationResult,
  type PayoutMethod,
  type PayoutRequestItem,
  type PlatformExpenseItem,
  type ReportItem,
  type RoleRecord,
  type StoryItem,
  type SystemConfig,
  type UserProfile,
  type UserRole,
  type VideoCategory,
} from '../types/models';
import { truncate } from '../utils/format';
import { createNotification } from './socialService';

async function getBearerHeaders(): Promise<HeadersInit> {
  const token = auth.currentUser ? await auth.currentUser.getIdToken() : '';
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

// ---------- RBAC Roles ----------
export async function fetchUserRole(uid: string, email?: string | null, emailVerified?: boolean): Promise<UserRole> {
  if (emailVerified && email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()) {
    return 'super_admin';
  }
  try {
    const snap = await getDoc(doc(db, 'roles', uid));
    if (snap.exists()) {
      const data = snap.data() as RoleRecord;
      return data.role || 'user';
    }
    return 'user';
  } catch {
    return 'user';
  }
}

export async function listRoleRecords(): Promise<RoleRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'roles'), limit(100)));
    return snap.docs.map((d) => d.data() as RoleRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'roles');
  }
}

export async function assignUserRole(
  targetUid: string,
  role: UserRole,
  actor: { uid: string; email: string; role: UserRole },
): Promise<void> {
  try {
    await setDoc(doc(db, 'roles', targetUid), {
      uid: targetUid,
      role,
      assignedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await writeAdminLog(actor, 'ASSIGN_ROLE', 'user', targetUid, `Set role to ${role}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `roles/${targetUid}`);
  }
}

export async function adminUpdateUserFlags(
  targetUid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | 'isVerifiedCreator'
      | 'identityVerificationStatus'
      | 'isAge18Verified'
      | 'isSuspended'
      | 'monetizationStatus'
    >
  >,
  actor: { uid: string; email: string; role: UserRole; displayName: string },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    const summary = Object.entries(updates)
      .map(([k, v]) => `${k}=${String(v)}`)
      .join(', ');
    await writeAdminLog(actor, 'UPDATE_USER_FLAGS', 'user', targetUid, summary);
    if (updates.isVerifiedCreator === true) {
      void createNotification(targetUid, { uid: actor.uid, displayName: actor.displayName }, {
        type: 'verification',
        text: 'granted your account a Verified Creator badge.',
        targetSection: 'profile',
        targetId: targetUid,
      });
    }
    if (updates.identityVerificationStatus === 'verified') {
      void createNotification(targetUid, { uid: actor.uid, displayName: actor.displayName }, {
        type: 'verification',
        text: 'verified your identity and 18+ age eligibility.',
        targetSection: 'creator',
        targetId: targetUid,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
  }
}

// ---------- Immutable Admin Audit Logs ----------
export async function writeAdminLog(
  actor: { uid: string; email: string; role: UserRole },
  action: string,
  targetType: string,
  targetId: string,
  summary: string,
): Promise<void> {
  try {
    const ref = doc(collection(db, 'adminLogs'));
    await setDoc(ref, {
      actorUid: actor.uid,
      actorEmail: truncate(actor.email || '', 200),
      actorRole: actor.role,
      action: truncate(action, 80),
      targetType: truncate(targetType, 40),
      targetId: truncate(targetId, 128),
      summary: truncate(summary, LIMITS.logSummary),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Admin log write skipped:', err);
  }
}

export async function listAdminLogs(max = 80): Promise<AdminLogItem[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'adminLogs'), orderBy('createdAt', 'desc'), limit(max)),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminLogItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adminLogs');
  }
}

// ---------- Unique Daily Video Views (Fraud Prevention) ----------
export function todayBucket(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function recordUniqueVideoView(
  videoId: string,
  authorId: string,
  viewerUid: string,
): Promise<void> {
  const dayBucket = todayBucket();
  const viewId = `${videoId}_${viewerUid}_${dayBucket}`;
  const viewRef = doc(db, 'videoViews', viewId);
  try {
    const existing = await getDoc(viewRef);
    if (existing.exists()) return;
    await setDoc(viewRef, {
      videoId,
      viewerUid,
      authorId,
      dayBucket,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking unique view record
  }
}

export async function countUniqueAuthorViews(authorId: string): Promise<number> {
  try {
    const snap = await getDocs(
      query(collection(db, 'videoViews'), where('authorId', '==', authorId), limit(500)),
    );
    return snap.size;
  } catch {
    return 0;
  }
}

// ---------- Monetization Config ----------
export async function getMonetizationConfig(): Promise<MonetizationConfig> {
  try {
    const snap = await getDoc(doc(db, 'platformConfig', 'monetization'));
    if (!snap.exists()) return DEFAULT_MONETIZATION_CONFIG;
    return { ...DEFAULT_MONETIZATION_CONFIG, ...(snap.data() as MonetizationConfig) };
  } catch {
    return DEFAULT_MONETIZATION_CONFIG;
  }
}

export async function saveMonetizationConfig(
  config: Omit<MonetizationConfig, 'updatedBy' | 'updatedAt'>,
  actor: { uid: string; email: string; role: UserRole },
): Promise<void> {
  try {
    await setDoc(doc(db, 'platformConfig', 'monetization'), {
      minAgeYears: Math.min(99, Math.max(13, Math.floor(config.minAgeYears))),
      minSubscribers: Math.max(0, Math.floor(config.minSubscribers)),
      minVideos: Math.max(0, Math.floor(config.minVideos)),
      minPhotos: Math.max(0, Math.floor(config.minPhotos)),
      minViews: Math.max(0, Math.floor(config.minViews)),
      minShares: Math.max(0, Math.floor(config.minShares)),
      minLikes: Math.max(0, Math.floor(config.minLikes)),
      minComments: Math.max(0, Math.floor(config.minComments)),
      minAccountDays: Math.max(0, Math.floor(config.minAccountDays)),
      requireVerifiedAccount: Boolean(config.requireVerifiedAccount),
      requireIdentityVerification: Boolean(config.requireIdentityVerification),
      rpmPerThousandViewsUsd: Math.min(50, Math.max(0, Number(config.rpmPerThousandViewsUsd))),
      engagementBonusPerActionUsd: Math.min(1, Math.max(0, Number(config.engagementBonusPerActionUsd))),
      platformFeePercent: Math.min(60, Math.max(0, Number(config.platformFeePercent))),
      minPayoutUsd: Math.min(500, Math.max(1, Number(config.minPayoutUsd))),
      updatedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await writeAdminLog(
      actor,
      'UPDATE_MONETIZATION_CONFIG',
      'platformConfig',
      'monetization',
      `Views ${config.minViews}, Subs ${config.minSubscribers}, Likes ${config.minLikes}, Comments ${config.minComments}, Shares ${config.minShares}, RPM $${config.rpmPerThousandViewsUsd}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'platformConfig/monetization');
  }
}

// ---------- Server-side Deterministic Monetization Evaluation ----------
export async function evaluateMonetizationOnServer(payload: {
  subscribers: number;
  followers: number;
  videosCount: number;
  photosCount: number;
  totalViews: number;
  uniqueDailyViews: number;
  likes: number;
  comments: number;
  shares: number;
  engagementActions: number;
  accountAgeDays: number;
  accountVerified: boolean;
  age18Confirmed: boolean;
  identityVerified: boolean;
  policyCompliant: boolean;
  rules: MonetizationConfig;
}): Promise<MonetizationEvaluationResult> {
  const headers = await getBearerHeaders();
  const res = await fetch('/api/monetization/evaluate', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as MonetizationEvaluationResult & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Could not evaluate monetization eligibility.');
  }
  return data;
}

// ---------- Monetization Applications ----------
export async function getMonetizationApplication(
  uid: string,
): Promise<MonetizationApplication | null> {
  try {
    const snap = await getDoc(doc(db, 'monetizationApplications', uid));
    return snap.exists() ? (snap.data() as MonetizationApplication) : null;
  } catch {
    return null;
  }
}

export async function listMonetizationApplications(): Promise<MonetizationApplication[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'monetizationApplications'), orderBy('updatedAt', 'desc'), limit(100)),
    );
    return snap.docs.map((d) => d.data() as MonetizationApplication);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'monetizationApplications');
  }
}

export async function submitIdentityVerificationRequest(
  uid: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      identityVerificationStatus: 'pending',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function submitMonetizationApplication(
  profile: UserProfile,
  params: {
    snapshotViews: number;
    snapshotVideos: number;
    snapshotPhotos: number;
    snapshotLikes: number;
    snapshotComments: number;
    snapshotShares: number;
    declaredAdultConfirmed: boolean;
    policyComplianceAccepted: boolean;
    idVerificationMethod: IdVerificationMethod;
    idReferenceMask: string;
    payoutMethod: PayoutMethod;
    payoutDestination: string;
  },
): Promise<void> {
  const appRef = doc(db, 'monetizationApplications', profile.uid);
  const existing = await getDoc(appRef);
  const basePayload = {
    uid: profile.uid,
    displayName: truncate(profile.displayName, LIMITS.displayName),
    handle: profile.handle,
    snapshotSubscribers: profile.subscribersCount || 0,
    snapshotFollowers: profile.followersCount || 0,
    snapshotViews: params.snapshotViews,
    snapshotVideos: params.snapshotVideos,
    snapshotPhotos: params.snapshotPhotos,
    snapshotLikes: params.snapshotLikes,
    snapshotComments: params.snapshotComments,
    snapshotShares: params.snapshotShares,
    declaredAdultConfirmed: Boolean(params.declaredAdultConfirmed),
    policyComplianceAccepted: Boolean(params.policyComplianceAccepted),
    idVerificationMethod: params.idVerificationMethod,
    idReferenceMask: truncate(params.idReferenceMask.trim(), 80),
    payoutMethod: params.payoutMethod,
    payoutDestination: truncate(params.payoutDestination, LIMITS.payoutDestination),
    status: 'pending' as const,
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    if (existing.exists()) {
      batch.update(appRef, basePayload);
    } else {
      batch.set(appRef, { ...basePayload, createdAt: serverTimestamp() });
    }
    batch.update(doc(db, 'users', profile.uid), {
      monetizationStatus: 'pending',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `monetizationApplications/${profile.uid}`);
  }
}

export async function reviewMonetizationApplication(
  application: MonetizationApplication,
  status: 'approved' | 'rejected' | 'suspended',
  reviewNote: string,
  actor: { uid: string; email: string; role: UserRole; displayName: string },
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'monetizationApplications', application.uid), {
      status,
      reviewerUid: actor.uid,
      reviewNote: truncate(reviewNote, LIMITS.reviewNote),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', application.uid), {
      monetizationStatus: status,
      updatedAt: serverTimestamp(),
    });
    if (status === 'approved') {
      const walletRef = doc(db, 'creatorWallets', application.uid);
      const walletSnap = await getDoc(walletRef);
      if (walletSnap.exists()) {
        batch.update(walletRef, { isMonetized: true, updatedAt: serverTimestamp() });
      } else {
        batch.set(walletRef, {
          uid: application.uid,
          pendingBalanceCents: 0,
          approvedBalanceCents: 0,
          paidBalanceCents: 0,
          totalEarnedCents: 0,
          eligibleViews: application.snapshotViews,
          invalidViewsFlagged: 0,
          riskScore: 0,
          isMonetized: true,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    await writeAdminLog(
      actor,
      `MONETIZATION_${status.toUpperCase()}`,
      'monetizationApplication',
      application.uid,
      `${application.displayName}: ${reviewNote || status}`,
    );
    void createNotification(application.uid, { uid: actor.uid, displayName: actor.displayName }, {
      type: 'monetization',
      text: `updated your monetization application status to ${status}.`,
      targetSection: 'creator',
      targetId: application.uid,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `monetizationApplications/${application.uid}`);
  }
}

// ---------- Creator Wallets & Earning Ledgers ----------
export async function getCreatorWallet(uid: string): Promise<CreatorWallet | null> {
  try {
    const snap = await getDoc(doc(db, 'creatorWallets', uid));
    return snap.exists() ? (snap.data() as CreatorWallet) : null;
  } catch {
    return null;
  }
}

export async function listEarningLedgers(creatorUid?: string): Promise<EarningLedgerItem[]> {
  try {
    const q = creatorUid
      ? query(
          collection(db, 'earningLedgers'),
          where('creatorUid', '==', creatorUid),
          orderBy('createdAt', 'desc'),
          limit(60),
        )
      : query(collection(db, 'earningLedgers'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EarningLedgerItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'earningLedgers');
  }
}

export async function adminRecordEarningLedger(
  params: {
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
  },
  actor: { uid: string; email: string; role: UserRole },
): Promise<void> {
  const ledgerRef = doc(collection(db, 'earningLedgers'));
  const walletRef = doc(db, 'creatorWallets', params.creatorUid);
  try {
    const walletSnap = await getDoc(walletRef);
    const current = walletSnap.exists()
      ? (walletSnap.data() as CreatorWallet)
      : {
          uid: params.creatorUid,
          pendingBalanceCents: 0,
          approvedBalanceCents: 0,
          paidBalanceCents: 0,
          totalEarnedCents: 0,
          eligibleViews: 0,
          invalidViewsFlagged: 0,
          riskScore: 0,
          isMonetized: true,
        };

    const batch = writeBatch(db);
    batch.set(ledgerRef, {
      ...params,
      creatorName: truncate(params.creatorName, LIMITS.displayName),
      period: truncate(params.period, 32),
      note: truncate(params.note, LIMITS.reviewNote),
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const addPending = params.status === 'pending' ? params.netCents : 0;
    const addApproved = params.status === 'approved' ? params.netCents : 0;
    const addPaid = params.status === 'paid' ? params.netCents : 0;
    const addTotal = params.status === 'held_fraud' ? 0 : params.netCents;

    batch.set(walletRef, {
      uid: params.creatorUid,
      pendingBalanceCents: current.pendingBalanceCents + addPending,
      approvedBalanceCents: current.approvedBalanceCents + addApproved,
      paidBalanceCents: current.paidBalanceCents + addPaid,
      totalEarnedCents: current.totalEarnedCents + addTotal,
      eligibleViews: current.eligibleViews + params.eligibleViews,
      invalidViewsFlagged: current.invalidViewsFlagged + params.invalidViews,
      riskScore: Math.min(100, params.invalidViews > params.eligibleViews ? 65 : current.riskScore),
      isMonetized: current.isMonetized,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    await writeAdminLog(
      actor,
      'RECORD_EARNING_LEDGER',
      'earningLedger',
      ledgerRef.id,
      `${params.creatorName} (${params.period}): $${(params.netCents / 100).toFixed(2)} [${params.status}]${params.isTestData ? ' [TEST]' : ''}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'earningLedgers');
  }
}

// ---------- Payout Requests ----------
export async function listPayoutRequests(creatorUid?: string): Promise<PayoutRequestItem[]> {
  try {
    const q = creatorUid
      ? query(
          collection(db, 'payoutRequests'),
          where('creatorUid', '==', creatorUid),
          orderBy('createdAt', 'desc'),
          limit(60),
        )
      : query(collection(db, 'payoutRequests'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PayoutRequestItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'payoutRequests');
  }
}

export async function createPayoutRequest(
  profile: UserProfile,
  params: { amountCents: number; payoutMethod: PayoutMethod; accountMask: string },
): Promise<void> {
  const ref = doc(collection(db, 'payoutRequests'));
  try {
    await setDoc(ref, {
      creatorUid: profile.uid,
      creatorName: truncate(profile.displayName, LIMITS.displayName),
      amountCents: Math.floor(params.amountCents),
      payoutMethod: params.payoutMethod,
      accountMask: truncate(params.accountMask, LIMITS.payoutDestination),
      status: 'requested',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `payoutRequests/${ref.id}`);
  }
}

export async function adminProcessPayout(
  payout: PayoutRequestItem,
  status: 'approved' | 'paid' | 'rejected',
  adminNote: string,
  actor: { uid: string; email: string; role: UserRole; displayName: string },
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'payoutRequests', payout.id), {
      status,
      adminNote: truncate(adminNote, LIMITS.reviewNote),
      processedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    if (status === 'paid') {
      const walletRef = doc(db, 'creatorWallets', payout.creatorUid);
      const walletSnap = await getDoc(walletRef);
      if (walletSnap.exists()) {
        const w = walletSnap.data() as CreatorWallet;
        batch.update(walletRef, {
          approvedBalanceCents: Math.max(0, w.approvedBalanceCents - payout.amountCents),
          paidBalanceCents: w.paidBalanceCents + payout.amountCents,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    await writeAdminLog(
      actor,
      `PAYOUT_${status.toUpperCase()}`,
      'payoutRequest',
      payout.id,
      `${payout.creatorName}: $${(payout.amountCents / 100).toFixed(2)} -> ${status}`,
    );
    void createNotification(payout.creatorUid, { uid: actor.uid, displayName: actor.displayName }, {
      type: 'payout',
      text: `marked your payout request ($${(payout.amountCents / 100).toFixed(2)}) as ${status}.`,
      targetSection: 'creator',
      targetId: payout.id,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `payoutRequests/${payout.id}`);
  }
}

// ---------- Content Moderation & Reports ----------
export async function submitReport(
  actor: UserProfile,
  params: {
    targetType: ReportItem['targetType'];
    targetId: string;
    targetOwnerUid?: string;
    reason: ReportItem['reason'];
    details: string;
  },
): Promise<void> {
  const ref = doc(collection(db, 'reports'));
  try {
    await setDoc(ref, {
      reporterUid: actor.uid,
      reporterName: truncate(actor.displayName, LIMITS.displayName),
      targetType: params.targetType,
      targetId: params.targetId,
      targetOwnerUid: params.targetOwnerUid || '',
      reason: params.reason,
      details: truncate(params.details, LIMITS.reportDetails),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${ref.id}`);
  }
}

export async function listReports(): Promise<ReportItem[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(100)),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReportItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reports');
  }
}

export async function resolveReport(
  report: ReportItem,
  status: 'reviewing' | 'resolved' | 'dismissed',
  resolutionNote: string,
  actor: { uid: string; email: string; role: UserRole },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'reports', report.id), {
      status,
      resolutionNote: truncate(resolutionNote, LIMITS.reviewNote),
      resolvedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await writeAdminLog(
      actor,
      `REPORT_${status.toUpperCase()}`,
      report.targetType,
      report.targetId,
      `Report ${report.reason}: ${resolutionNote || status}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${report.id}`);
  }
}

// ---------- Stories (24-Hour Vertical) ----------
export async function listActiveStories(max = 30): Promise<StoryItem[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'stories'),
        where('visibility', '==', 'public'),
        orderBy('createdAt', 'desc'),
        limit(max),
      ),
    );
    const nowMs = Date.now();
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StoryItem, 'id'>) }))
      .filter((s) => !s.expiresAt || s.expiresAt.toMillis() > nowMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'stories');
  }
}

export async function createStory(
  actor: UserProfile,
  params: { mediaType: 'image' | 'video' | 'text'; mediaUrl: string; caption: string; bgColor: string },
): Promise<StoryItem> {
  const ref = doc(collection(db, 'stories'));
  const expiresAt = Timestamp.fromDate(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const data = {
    authorId: actor.uid,
    authorName: truncate(actor.displayName, LIMITS.displayName),
    authorHandle: actor.handle,
    authorAvatar: truncate(actor.avatarUrl || '', LIMITS.url),
    authorVerified: Boolean(actor.isVerifiedCreator),
    mediaType: params.mediaType,
    mediaUrl: truncate(params.mediaUrl, LIMITS.url),
    caption: truncate(params.caption, LIMITS.storyCaption),
    bgColor: params.bgColor || '#E5484D',
    viewsCount: 0,
    visibility: 'public' as const,
    expiresAt,
  };
  try {
    await setDoc(ref, { ...data, createdAt: serverTimestamp() });
    return { id: ref.id, ...data, createdAt: null };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `stories/${ref.id}`);
  }
}

export async function deleteStory(storyId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'stories', storyId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `stories/${storyId}`);
  }
}

export async function incrementStoryView(storyId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'stories', storyId), { viewsCount: increment(1) });
  } catch {
    // Non-blocking view increment
  }
}

// ---------- Live Streams & Live Chat ----------
export function subscribeLiveStreams(onData: (items: LiveStreamItem[]) => void): Unsubscribe {
  const q = query(collection(db, 'liveStreams'), orderBy('startedAt', 'desc'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LiveStreamItem, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'liveStreams'),
  );
}

export async function startLiveStream(
  actor: UserProfile,
  params: { title: string; category: VideoCategory; streamUrl: string; posterUrl: string },
): Promise<LiveStreamItem> {
  const ref = doc(collection(db, 'liveStreams'));
  const data = {
    hostId: actor.uid,
    hostName: truncate(actor.displayName, LIMITS.displayName),
    hostHandle: actor.handle,
    hostAvatar: truncate(actor.avatarUrl || '', LIMITS.url),
    hostVerified: Boolean(actor.isVerifiedCreator),
    title: truncate(params.title, LIMITS.liveTitle),
    category: params.category,
    streamUrl: truncate(params.streamUrl, LIMITS.url),
    posterUrl: truncate(params.posterUrl, LIMITS.url),
    status: 'live' as const,
    viewersCount: 0,
    likesCount: 0,
  };
  try {
    await setDoc(ref, {
      ...data,
      startedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id: ref.id, ...data, startedAt: null, updatedAt: null };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `liveStreams/${ref.id}`);
  }
}

export async function endLiveStream(streamId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'liveStreams', streamId), {
      status: 'ended',
      endedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `liveStreams/${streamId}`);
  }
}

export async function likeLiveStream(streamId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'liveStreams', streamId), {
      likesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking live heart
  }
}

export function subscribeLiveMessages(
  streamId: string,
  onData: (items: LiveChatMessage[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'liveStreams', streamId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LiveChatMessage, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `liveStreams/${streamId}/messages`),
  );
}

export async function sendLiveMessage(
  streamId: string,
  actor: UserProfile,
  text: string,
): Promise<void> {
  const clean = truncate(text, LIMITS.liveMessage);
  if (!clean) return;
  const ref = doc(collection(db, 'liveStreams', streamId, 'messages'));
  try {
    await setDoc(ref, {
      senderId: actor.uid,
      senderName: truncate(actor.displayName, LIMITS.displayName),
      senderAvatar: truncate(actor.avatarUrl || '', LIMITS.url),
      text: clean,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `liveStreams/${streamId}/messages/${ref.id}`);
  }
}

// ---------- AI Assistant Client Call ----------
export async function askAiAssistant(params: {
  message: string;
  language: AppLanguage;
  mode: 'general' | 'studio' | 'monetization' | 'translate';
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
}): Promise<string> {
  const headers = await getBearerHeaders();
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as { reply?: string; error?: string };
  if (!res.ok || !data.reply) {
    throw new Error(data.error || 'Could not reach the AI assistant right now.');
  }
  return data.reply;
}

// ---------- Account Data Deletion ----------
export async function deleteOwnUserData(uid: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'private', 'info'));
    batch.delete(doc(db, 'users', uid));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}

// ---------- Owner System Configuration ----------
export async function getSystemConfig(): Promise<SystemConfig> {
  try {
    const snap = await getDoc(doc(db, 'platformConfig', 'system'));
    if (!snap.exists()) return DEFAULT_SYSTEM_CONFIG;
    return { ...DEFAULT_SYSTEM_CONFIG, ...(snap.data() as SystemConfig) };
  } catch {
    return DEFAULT_SYSTEM_CONFIG;
  }
}

export async function saveSystemConfig(
  config: Omit<SystemConfig, 'updatedBy' | 'updatedAt'>,
  actor: { uid: string; email: string; role: UserRole },
): Promise<void> {
  try {
    await setDoc(doc(db, 'platformConfig', 'system'), {
      maintenanceMode: Boolean(config.maintenanceMode),
      registrationsEnabled: Boolean(config.registrationsEnabled),
      adsSubmissionsEnabled: Boolean(config.adsSubmissionsEnabled),
      creatorApplicationsEnabled: Boolean(config.creatorApplicationsEnabled),
      sandboxPaymentMode: Boolean(config.sandboxPaymentMode),
      requireOwner2FA: Boolean(config.requireOwner2FA),
      supportEmail: truncate((config.supportEmail || '').trim(), 200),
      defaultCurrency: truncate((config.defaultCurrency || 'USD').trim().toUpperCase(), 8),
      updatedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await writeAdminLog(
      actor,
      'UPDATE_SYSTEM_CONFIG',
      'platformConfig',
      'system',
      `Maintenance=${config.maintenanceMode}, Sandbox=${config.sandboxPaymentMode}, 2FA=${config.requireOwner2FA}, Ads=${config.adsSubmissionsEnabled}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'platformConfig/system');
  }
}

// ---------- Platform Expenses (for Net Platform Revenue) ----------
export async function listPlatformExpenses(): Promise<PlatformExpenseItem[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'platformExpenses'), orderBy('createdAt', 'desc'), limit(150)),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PlatformExpenseItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'platformExpenses');
  }
}

export async function recordPlatformExpense(
  input: {
    title: string;
    category: ExpenseCategory;
    amountUsd: number;
    currency: string;
    period: string;
    note: string;
    isTestData: boolean;
  },
  actor: { uid: string; email: string; role: UserRole },
): Promise<void> {
  const ref = doc(collection(db, 'platformExpenses'));
  const amountCents = Math.max(1, Math.round(input.amountUsd * 100));
  try {
    await setDoc(ref, {
      title: truncate(input.title.trim(), 120),
      category: input.category,
      amountCents,
      currency: truncate((input.currency || 'USD').toUpperCase(), 8),
      period: truncate(input.period.trim(), 32),
      note: truncate(input.note.trim(), LIMITS.reviewNote),
      isTestData: Boolean(input.isTestData),
      recordedBy: actor.uid,
      recordedByEmail: truncate(actor.email || '', 200),
      createdAt: serverTimestamp(),
    });
    await writeAdminLog(
      actor,
      'RECORD_EXPENSE',
      'platformExpense',
      ref.id,
      `${input.title.slice(0, 40)} ($${(amountCents / 100).toFixed(2)}, ${input.category})${input.isTestData ? ' [TEST]' : ''}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `platformExpenses/${ref.id}`);
  }
}

export async function deletePlatformExpense(
  expenseId: string,
  title: string,
  actor: { uid: string; email: string; role: UserRole },
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'platformExpenses', expenseId));
    await writeAdminLog(
      actor,
      'DELETE_EXPENSE',
      'platformExpense',
      expenseId,
      `Deleted expense "${title.slice(0, 50)}"`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `platformExpenses/${expenseId}`);
  }
}

// ---------- Safe Operational Backup Export (Excludes Private Messages & PII) ----------
export async function logBackupExport(
  actor: { uid: string; email: string; role: UserRole },
  summary: string,
): Promise<void> {
  await writeAdminLog(actor, 'EXPORT_SAFE_BACKUP', 'platform', 'backup', summary);
}

