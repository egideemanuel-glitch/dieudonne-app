import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  EmailAuthProvider,
  RecaptchaVerifier,
  createUserWithEmailAndPassword,
  deleteUser,
  multiFactor,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { deleteOwnUserData, fetchUserRole } from '../services/platformService';
import {
  ensureUserProfile,
  subscribeConversations,
  subscribeNotifications,
  updatePresence,
} from '../services/socialService';
import type { ConversationItem, NotificationItem, UserProfile, UserRole } from '../types/models';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  role: UserRole;
  isSuperAdmin: boolean;
  isModerator: boolean;
  mfaFactorCount: number;
  is2FAEnrolled: boolean;
  ownerStepUpAt: number | null;
  isOwnerStepUpFresh: boolean;
  reauthenticateOwnerWithGoogle: () => Promise<void>;
  reauthenticateOwnerWithPassword: (password: string) => Promise<void>;
  clearOwnerStepUp: () => void;
  authReady: boolean;
  isVerified: boolean;
  notifications: NotificationItem[];
  unreadNotificationsCount: number;
  liveToast: NotificationItem | null;
  dismissLiveToast: () => void;
  conversations: ConversationItem[];
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  sendPhoneOtp: (phoneNumber: string, containerId: string) => Promise<void>;
  verifyPhoneOtp: (otpCode: string, displayName?: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerification: () => Promise<boolean>;
  logout: () => Promise<void>;
  deleteAccountAndData: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  authModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  requireAuth: () => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function isUserVerified(firebaseUser: User | null): boolean {
  if (!firebaseUser) return false;
  return Boolean(firebaseUser.emailVerified || firebaseUser.phoneNumber);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<UserRole>('user');
  const [authReady, setAuthReady] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [liveToast, setLiveToast] = useState<NotificationItem | null>(null);
  const [ownerStepUpAt, setOwnerStepUpAt] = useState<number | null>(null);
  const [mfaFactorCount, setMfaFactorCount] = useState(0);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const initializedNotifsRef = useRef(false);
  const phoneConfirmationRef = useRef<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  const readMfaCount = useCallback((firebaseUser: User | null): number => {
    if (!firebaseUser) return 0;
    try {
      return multiFactor(firebaseUser).enrolledFactors.length;
    } catch {
      return 0;
    }
  }, []);

  const loadProfile = useCallback(async (firebaseUser: User) => {
    if (!isUserVerified(firebaseUser)) {
      setProfile(null);
      setRole('user');
      return;
    }
    try {
      const [p, resolvedRole] = await Promise.all([
        ensureUserProfile({
          uid: firebaseUser.uid,
          displayName:
            firebaseUser.displayName ||
            firebaseUser.email?.split('@')[0] ||
            firebaseUser.phoneNumber ||
            'DIEUDONNE User',
          email: firebaseUser.email || '',
          photoURL: firebaseUser.photoURL || '',
        }),
        fetchUserRole(firebaseUser.uid, firebaseUser.email, firebaseUser.emailVerified),
      ]);
      setProfile(p);
      setRole(resolvedRole);
      void updatePresence(firebaseUser.uid, true);
    } catch (err) {
      console.error('Failed to ensure user profile:', err);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      initializedNotifsRef.current = false;
      seenNotifIdsRef.current.clear();
      if (firebaseUser) {
        setMfaFactorCount(readMfaCount(firebaseUser));
        await loadProfile(firebaseUser);
      } else {
        setMfaFactorCount(0);
        setOwnerStepUpAt(null);
        setProfile(null);
        setRole('user');
        setNotifications([]);
        setConversations([]);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadProfile, readMfaCount]);

  const uid = user?.uid;
  const verified = isUserVerified(user);

  // Presence visibility tracking (zero polling)
  useEffect(() => {
    if (!uid || !verified) return;
    const onVisibility = () => {
      void updatePresence(uid, document.visibilityState === 'visible');
    };
    const onBeforeUnload = () => {
      void updatePresence(uid, false);
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [uid, verified]);

  // Live notifications + conversations subscription
  useEffect(() => {
    if (!authReady || !uid || !verified) return;
    const unsubNotif = subscribeNotifications(uid, (items) => {
      if (initializedNotifsRef.current) {
        const fresh = items.find((n) => !n.read && !seenNotifIdsRef.current.has(n.id));
        if (fresh) {
          setLiveToast(fresh);
          window.setTimeout(() => {
            setLiveToast((curr) => (curr?.id === fresh.id ? null : curr));
          }, 4200);
        }
      }
      for (const item of items) seenNotifIdsRef.current.add(item.id);
      initializedNotifsRef.current = true;
      setNotifications(items);
    });
    const unsubConv = subscribeConversations(uid, setConversations);
    return () => {
      unsubNotif();
      unsubConv();
    };
  }, [authReady, uid, verified]);

  const signInWithGoogle = useCallback(async () => {
    const result = await signInWithPopup(auth, googleProvider);
    await loadProfile(result.user);
    setAuthModalOpen(false);
  }, [loadProfile]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      const result = await signInWithEmailAndPassword(auth, email.trim(), password);
      await loadProfile(result.user);
      setAuthModalOpen(false);
    },
    [loadProfile],
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName: string) => {
      const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (displayName.trim()) {
        await updateProfile(result.user, { displayName: displayName.trim() });
      }
      await sendEmailVerification(result.user);
      setUser(result.user);
      setAuthModalOpen(false);
    },
    [],
  );

  const sendPhoneOtp = useCallback(async (phoneNumber: string, containerId: string) => {
    if (recaptchaRef.current) {
      recaptchaRef.current.clear();
      recaptchaRef.current = null;
    }
    const verifier = new RecaptchaVerifier(auth, containerId, { size: 'invisible' });
    recaptchaRef.current = verifier;
    const confirmation = await signInWithPhoneNumber(auth, phoneNumber.trim(), verifier);
    phoneConfirmationRef.current = confirmation;
  }, []);

  const verifyPhoneOtp = useCallback(
    async (otpCode: string, displayName?: string) => {
      if (!phoneConfirmationRef.current) {
        throw new Error('Request an OTP code first.');
      }
      const result = await phoneConfirmationRef.current.confirm(otpCode.trim());
      if (displayName?.trim() && !result.user.displayName) {
        await updateProfile(result.user, { displayName: displayName.trim() });
      }
      phoneConfirmationRef.current = null;
      await loadProfile(result.user);
      setAuthModalOpen(false);
    },
    [loadProfile],
  );

  const sendPasswordReset = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  }, []);

  const refreshVerification = useCallback(async () => {
    if (!auth.currentUser) return false;
    await reload(auth.currentUser);
    const current = auth.currentUser;
    setUser(current);
    if (isUserVerified(current)) {
      await loadProfile(current);
      return true;
    }
    return false;
  }, [loadProfile]);

  const logout = useCallback(async () => {
    if (auth.currentUser?.uid && isUserVerified(auth.currentUser)) {
      await updatePresence(auth.currentUser.uid, false);
    }
    await signOut(auth);
    setOwnerStepUpAt(null);
    setMfaFactorCount(0);
    setProfile(null);
    setRole('user');
    setNotifications([]);
    setConversations([]);
  }, []);

  const reauthenticateOwnerWithGoogle = useCallback(async () => {
    if (!auth.currentUser) throw new Error('Please sign in first.');
    const result = await reauthenticateWithPopup(auth.currentUser, googleProvider);
    setMfaFactorCount(readMfaCount(result.user));
    setOwnerStepUpAt(Date.now());
  }, [readMfaCount]);

  const reauthenticateOwnerWithPassword = useCallback(
    async (password: string) => {
      if (!auth.currentUser || !auth.currentUser.email) {
        throw new Error('Password confirmation requires an email-based sign-in.');
      }
      const cred = EmailAuthProvider.credential(auth.currentUser.email, password);
      const result = await reauthenticateWithCredential(auth.currentUser, cred);
      setMfaFactorCount(readMfaCount(result.user));
      setOwnerStepUpAt(Date.now());
    },
    [readMfaCount],
  );

  const clearOwnerStepUp = useCallback(() => {
    setOwnerStepUpAt(null);
  }, []);

  const deleteAccountAndData = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return;
    const currentUid = current.uid;
    await deleteOwnUserData(currentUid);
    await deleteUser(current);
    setProfile(null);
    setRole('user');
    setNotifications([]);
    setConversations([]);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser) {
      await loadProfile(auth.currentUser);
    }
  }, [loadProfile]);

  const openAuthModal = useCallback(() => setAuthModalOpen(true), []);
  const closeAuthModal = useCallback(() => setAuthModalOpen(false), []);
  const dismissLiveToast = useCallback(() => setLiveToast(null), []);

  const requireAuth = useCallback(() => {
    if (user && isUserVerified(user) && profile) return true;
    setAuthModalOpen(true);
    return false;
  }, [user, profile]);

  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;
  const isSuperAdmin = role === 'super_admin';
  const isModerator = role === 'super_admin' || role === 'moderator';
  const is2FAEnrolled = mfaFactorCount > 0;
  const isOwnerStepUpFresh = Boolean(ownerStepUpAt && Date.now() - ownerStepUpAt < 15 * 60 * 1000);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        role,
        isSuperAdmin,
        isModerator,
        mfaFactorCount,
        is2FAEnrolled,
        ownerStepUpAt,
        isOwnerStepUpFresh,
        reauthenticateOwnerWithGoogle,
        reauthenticateOwnerWithPassword,
        clearOwnerStepUp,
        authReady,
        isVerified: verified,
        notifications,
        unreadNotificationsCount,
        liveToast,
        dismissLiveToast,
        conversations,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPhoneOtp,
        verifyPhoneOtp,
        sendPasswordReset,
        resendVerificationEmail,
        refreshVerification,
        logout,
        deleteAccountAndData,
        refreshProfile,
        authModalOpen,
        openAuthModal,
        closeAuthModal,
        requireAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
