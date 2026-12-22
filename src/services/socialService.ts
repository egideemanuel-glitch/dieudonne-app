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
  writeBatch,
  type Unsubscribe,
  onSnapshot,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  LIMITS,
  STARTER_ASSETS,
  type ChatMessageItem,
  type CommentItem,
  type ConversationItem,
  type ConversationMember,
  type FriendRecord,
  type FriendRequestItem,
  type NotificationItem,
  type PostItem,
  type ReactionType,
  type SharePayload,
  type ShortItem,
  type UserProfile,
  type VideoCategory,
  type VideoItem,
} from '../types/models';
import { slugifyHandle, truncate } from '../utils/format';

export type ContentCollection = 'videos' | 'shorts' | 'posts';

// ---------- Notifications ----------
export async function createNotification(
  recipientId: string,
  actor: Pick<UserProfile, 'uid' | 'displayName' | 'avatarUrl'>,
  payload: Pick<NotificationItem, 'type' | 'text' | 'targetSection' | 'targetId'>,
): Promise<void> {
  if (!recipientId || recipientId === actor.uid) return;
  const notifRef = doc(collection(db, 'users', recipientId, 'notifications'));
  try {
    await setDoc(notifRef, {
      recipientId,
      actorId: actor.uid,
      actorName: truncate(actor.displayName, LIMITS.displayName),
      actorAvatar: truncate(actor.avatarUrl || '', LIMITS.url),
      type: payload.type,
      text: truncate(payload.text, LIMITS.notificationText),
      targetSection: payload.targetSection,
      targetId: payload.targetId || '',
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    // Non-blocking notification failure should log cleanly
    console.warn('Notification write skipped:', err);
  }
}

export async function markNotificationRead(uid: string, notificationId: string): Promise<void> {
  const path = `users/${uid}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(uid: string, items: NotificationItem[]): Promise<void> {
  const unread = items.filter((n) => !n.read);
  if (unread.length === 0) return;
  const batch = writeBatch(db);
  for (const item of unread.slice(0, 50)) {
    batch.update(doc(db, 'users', uid, 'notifications', item.id), { read: true });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/notifications`);
  }
}

export function subscribeNotifications(
  uid: string,
  onData: (items: NotificationItem[]) => void,
): Unsubscribe {
  const path = `users/${uid}/notifications`;
  const q = query(
    collection(db, 'users', uid, 'notifications'),
    where('recipientId', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(40),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) })));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    },
  );
}

// ---------- User Profiles & Discovery ----------
export async function ensureUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
}): Promise<UserProfile> {
  const userRef = doc(db, 'users', params.uid);
  const privateRef = doc(db, 'users', params.uid, 'private', 'info');

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      // Ensure private info exists for owner
      const privSnap = await getDoc(privateRef);
      if (!privSnap.exists()) {
        await setDoc(privateRef, {
          uid: params.uid,
          email: truncate(params.email, 200),
          unreadNotificationsCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return existing;
    }

    const baseName = truncate(params.displayName || params.email.split('@')[0] || 'DIEUDONNE User', LIMITS.displayName);
    const handle = slugifyHandle(params.email.split('@')[0] || baseName);

    const profileData: UserProfile = {
      uid: params.uid,
      displayName: baseName,
      handle,
      bio: 'Sharing stories, videos, and everyday moments on DIEUDONNE.',
      avatarUrl: truncate(params.photoURL || '', LIMITS.url),
      coverUrl: STARTER_ASSETS.socialArchitectureLoft,
      location: '',
      visibility: 'public',
      subscribersCount: 0,
      followersCount: 0,
      friendsCount: 0,
      videosCount: 0,
      isOnline: true,
    };

    const batch = writeBatch(db);
    batch.set(userRef, {
      ...profileData,
      lastSeenAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(privateRef, {
      uid: params.uid,
      email: truncate(params.email, 200),
      unreadNotificationsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return profileData;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${params.uid}`);
  }
}

export async function updatePresence(uid: string, isOnline: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      isOnline,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking presence heartbeat
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<Pick<UserProfile, 'displayName' | 'handle' | 'bio' | 'avatarUrl' | 'coverUrl' | 'location'>>,
): Promise<void> {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.displayName !== undefined) payload.displayName = truncate(updates.displayName, LIMITS.displayName) || 'DIEUDONNE User';
  if (updates.handle !== undefined) payload.handle = slugifyHandle(updates.handle);
  if (updates.bio !== undefined) payload.bio = truncate(updates.bio, LIMITS.bio);
  if (updates.avatarUrl !== undefined) payload.avatarUrl = truncate(updates.avatarUrl, LIMITS.url);
  if (updates.coverUrl !== undefined) payload.coverUrl = truncate(updates.coverUrl, LIMITS.url);
  if (updates.location !== undefined) payload.location = truncate(updates.location, LIMITS.location);

  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function listPublicProfiles(max = 30): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, 'users'), where('visibility', '==', 'public'), limit(max));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function getPublicProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
}

// ---------- Subscriptions & Follows ----------
export async function listUserSubscriptions(uid: string): Promise<Set<string>> {
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'subscriptions'), limit(100)));
    return new Set(snap.docs.map((d) => d.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/subscriptions`);
  }
}

export async function toggleSubscribe(
  channel: { uid: string; displayName: string; avatarUrl?: string },
  actor: UserProfile,
  currentlySubscribed: boolean,
): Promise<boolean> {
  const subRef = doc(db, 'users', actor.uid, 'subscriptions', channel.uid);
  const channelRef = doc(db, 'users', channel.uid);
  const batch = writeBatch(db);
  if (currentlySubscribed) {
    batch.delete(subRef);
    batch.update(channelRef, { subscribersCount: increment(-1), updatedAt: serverTimestamp() });
  } else {
    batch.set(subRef, {
      subscriberId: actor.uid,
      channelId: channel.uid,
      channelName: truncate(channel.displayName, LIMITS.displayName),
      channelAvatar: truncate(channel.avatarUrl || '', LIMITS.url),
      createdAt: serverTimestamp(),
    });
    batch.update(channelRef, { subscribersCount: increment(1), updatedAt: serverTimestamp() });
  }
  try {
    await batch.commit();
    if (!currentlySubscribed) {
      await createNotification(channel.uid, actor, {
        type: 'subscribe',
        text: 'subscribed to your channel',
        targetSection: 'profile',
        targetId: actor.uid,
      });
    }
    return !currentlySubscribed;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${actor.uid}/subscriptions/${channel.uid}`);
  }
}

export async function listUserFollowing(uid: string): Promise<Set<string>> {
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'following'), limit(100)));
    return new Set(snap.docs.map((d) => d.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/following`);
  }
}

export async function toggleFollow(
  target: { uid: string; displayName: string; avatarUrl?: string },
  actor: UserProfile,
  currentlyFollowing: boolean,
): Promise<boolean> {
  const followRef = doc(db, 'users', actor.uid, 'following', target.uid);
  const targetRef = doc(db, 'users', target.uid);
  const batch = writeBatch(db);
  if (currentlyFollowing) {
    batch.delete(followRef);
    batch.update(targetRef, { followersCount: increment(-1), updatedAt: serverTimestamp() });
  } else {
    batch.set(followRef, {
      followerId: actor.uid,
      targetId: target.uid,
      targetName: truncate(target.displayName, LIMITS.displayName),
      targetAvatar: truncate(target.avatarUrl || '', LIMITS.url),
      createdAt: serverTimestamp(),
    });
    batch.update(targetRef, { followersCount: increment(1), updatedAt: serverTimestamp() });
  }
  try {
    await batch.commit();
    if (!currentlyFollowing) {
      await createNotification(target.uid, actor, {
        type: 'follow',
        text: 'started following you',
        targetSection: 'shorts',
        targetId: actor.uid,
      });
    }
    return !currentlyFollowing;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${actor.uid}/following/${target.uid}`);
  }
}

// ---------- Friends & Friend Requests ----------
export async function listFriends(uid: string): Promise<FriendRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'friends'), limit(100)));
    return snap.docs.map((d) => d.data() as FriendRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/friends`);
  }
}

export async function listFriendRequests(uid: string): Promise<FriendRequestItem[]> {
  try {
    const [incomingSnap, outgoingSnap] = await Promise.all([
      getDocs(query(collection(db, 'friendRequests'), where('toUid', '==', uid), limit(50))),
      getDocs(query(collection(db, 'friendRequests'), where('fromUid', '==', uid), limit(50))),
    ]);
    const map = new Map<string, FriendRequestItem>();
    for (const d of [...incomingSnap.docs, ...outgoingSnap.docs]) {
      map.set(d.id, { id: d.id, ...(d.data() as Omit<FriendRequestItem, 'id'>) });
    }
    return Array.from(map.values());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'friendRequests');
  }
}

export async function sendFriendRequest(actor: UserProfile, target: UserProfile): Promise<void> {
  const reqId = `${actor.uid}_${target.uid}`;
  try {
    await setDoc(doc(db, 'friendRequests', reqId), {
      fromUid: actor.uid,
      fromName: truncate(actor.displayName, LIMITS.displayName),
      fromAvatar: truncate(actor.avatarUrl || '', LIMITS.url),
      toUid: target.uid,
      toName: truncate(target.displayName, LIMITS.displayName),
      toAvatar: truncate(target.avatarUrl || '', LIMITS.url),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await createNotification(target.uid, actor, {
      type: 'friend_request',
      text: 'sent you a friend request',
      targetSection: 'profile',
      targetId: reqId,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `friendRequests/${reqId}`);
  }
}

export async function respondFriendRequest(
  req: FriendRequestItem,
  accept: boolean,
  actor: UserProfile,
): Promise<void> {
  const reqRef = doc(db, 'friendRequests', req.id);
  const batch = writeBatch(db);
  batch.update(reqRef, {
    status: accept ? 'accepted' : 'declined',
    updatedAt: serverTimestamp(),
  });

  if (accept) {
    batch.set(doc(db, 'users', req.toUid, 'friends', req.fromUid), {
      uid: req.fromUid,
      displayName: truncate(req.fromName, LIMITS.displayName),
      avatarUrl: truncate(req.fromAvatar || '', LIMITS.url),
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', req.fromUid, 'friends', req.toUid), {
      uid: req.toUid,
      displayName: truncate(req.toName, LIMITS.displayName),
      avatarUrl: truncate(req.toAvatar || '', LIMITS.url),
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', req.toUid), { friendsCount: increment(1), updatedAt: serverTimestamp() });
    batch.update(doc(db, 'users', req.fromUid), { friendsCount: increment(1), updatedAt: serverTimestamp() });
  }

  try {
    await batch.commit();
    if (accept) {
      await createNotification(req.fromUid, actor, {
        type: 'friend_accept',
        text: 'accepted your friend request',
        targetSection: 'profile',
        targetId: actor.uid,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `friendRequests/${req.id}`);
  }
}

// ---------- Generic Atomic Likes & Comments ----------
export async function checkLiked(
  col: ContentCollection,
  itemId: string,
  uid: string,
): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, col, itemId, 'likes', uid));
    return snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `${col}/${itemId}/likes/${uid}`);
  }
}

export async function getPostReaction(
  postId: string,
  uid: string,
): Promise<ReactionType | null> {
  try {
    const snap = await getDoc(doc(db, 'posts', postId, 'likes', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as { reaction?: ReactionType };
    return data.reaction || 'like';
  } catch {
    return null;
  }
}

export async function setPostReaction(
  postId: string,
  ownerUid: string,
  actor: UserProfile,
  reaction: ReactionType | null,
  currentlyReacted: boolean,
): Promise<void> {
  const likeRef = doc(db, 'posts', postId, 'likes', actor.uid);
  const postRef = doc(db, 'posts', postId);
  try {
    if (reaction === null) {
      if (!currentlyReacted) return;
      const batch = writeBatch(db);
      batch.delete(likeRef);
      batch.update(postRef, { likesCount: increment(-1), updatedAt: serverTimestamp() });
      await batch.commit();
      return;
    }
    if (currentlyReacted) {
      await updateDoc(likeRef, { reaction });
      return;
    }
    const batch = writeBatch(db);
    batch.set(likeRef, { userId: actor.uid, reaction, createdAt: serverTimestamp() });
    batch.update(postRef, { likesCount: increment(1), updatedAt: serverTimestamp() });
    await batch.commit();
    if (ownerUid !== actor.uid) {
      await createNotification(ownerUid, actor, {
        type: 'like',
        text: `reacted (${reaction}) to your post`,
        targetSection: 'social',
        targetId: postId,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `posts/${postId}/likes/${actor.uid}`);
  }
}

export async function toggleContentLike(
  col: ContentCollection,
  itemId: string,
  ownerUid: string,
  actor: UserProfile,
  currentlyLiked: boolean,
): Promise<boolean> {
  const likeRef = doc(db, col, itemId, 'likes', actor.uid);
  const itemRef = doc(db, col, itemId);
  const batch = writeBatch(db);

  if (currentlyLiked) {
    batch.delete(likeRef);
    batch.update(itemRef, { likesCount: increment(-1), updatedAt: serverTimestamp() });
  } else {
    batch.set(likeRef, { userId: actor.uid, createdAt: serverTimestamp() });
    batch.update(itemRef, { likesCount: increment(1), updatedAt: serverTimestamp() });
  }

  try {
    await batch.commit();
    if (!currentlyLiked && ownerUid !== actor.uid) {
      await createNotification(ownerUid, actor, {
        type: 'like',
        text: `liked your ${col === 'videos' ? 'video' : col === 'shorts' ? 'short' : 'post'}`,
        targetSection: col === 'posts' ? 'social' : col === 'videos' ? 'video' : 'shorts',
        targetId: itemId,
      });
    }
    return !currentlyLiked;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${col}/${itemId}/likes/${actor.uid}`);
  }
}

export async function listComments(col: ContentCollection, itemId: string): Promise<CommentItem[]> {
  try {
    const q = query(
      collection(db, col, itemId, 'comments'),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommentItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `${col}/${itemId}/comments`);
  }
}

export async function addComment(
  col: ContentCollection,
  itemId: string,
  ownerUid: string,
  actor: UserProfile,
  text: string,
): Promise<CommentItem> {
  const cleanText = truncate(text, LIMITS.commentText);
  if (!cleanText) throw new Error('Comment cannot be empty.');
  const commentRef = doc(collection(db, col, itemId, 'comments'));
  const itemRef = doc(db, col, itemId);
  const batch = writeBatch(db);
  batch.set(commentRef, {
    authorId: actor.uid,
    authorName: truncate(actor.displayName, LIMITS.displayName),
    authorAvatar: truncate(actor.avatarUrl || '', LIMITS.url),
    text: cleanText,
    createdAt: serverTimestamp(),
  });
  batch.update(itemRef, {
    commentsCount: increment(1),
    lastCommentId: commentRef.id,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    if (ownerUid !== actor.uid) {
      await createNotification(ownerUid, actor, {
        type: 'comment',
        text: `commented: "${truncate(cleanText, 60)}"`,
        targetSection: col === 'posts' ? 'social' : col === 'videos' ? 'video' : 'shorts',
        targetId: itemId,
      });
    }
    return {
      id: commentRef.id,
      authorId: actor.uid,
      authorName: actor.displayName,
      authorAvatar: actor.avatarUrl,
      text: cleanText,
      createdAt: null,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${col}/${itemId}/comments`);
  }
}

export async function deleteContentItem(col: ContentCollection, itemId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, col, itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${col}/${itemId}`);
  }
}

// ---------- Videos ----------
export async function listPublicVideos(max = 30): Promise<VideoItem[]> {
  try {
    const q = query(
      collection(db, 'videos'),
      where('visibility', '==', 'public'),
      orderBy('createdAt', 'desc'),
      limit(max),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VideoItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'videos');
  }
}

export async function createVideo(
  actor: UserProfile,
  input: {
    title: string;
    description: string;
    category: VideoCategory;
    videoUrl: string;
    thumbnailUrl: string;
    durationSec: number;
  },
): Promise<VideoItem> {
  const videoRef = doc(collection(db, 'videos'));
  const data = {
    authorId: actor.uid,
    authorName: truncate(actor.displayName, LIMITS.displayName),
    authorHandle: actor.handle,
    authorAvatar: truncate(actor.avatarUrl || '', LIMITS.url),
    title: truncate(input.title, LIMITS.videoTitle),
    description: truncate(input.description, LIMITS.videoDescription),
    category: input.category,
    videoUrl: truncate(input.videoUrl, LIMITS.url),
    thumbnailUrl: truncate(input.thumbnailUrl || STARTER_ASSETS.videoStudioDesk, LIMITS.url),
    durationSec: Math.max(5, Math.floor(input.durationSec || 180)),
    viewsCount: 0,
    likesCount: 0,
    commentsCount: 0,
    visibility: 'public' as const,
  };
  const batch = writeBatch(db);
  batch.set(videoRef, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  batch.update(doc(db, 'users', actor.uid), { videosCount: increment(1), updatedAt: serverTimestamp() });
  try {
    await batch.commit();
    return { id: videoRef.id, ...data, createdAt: null, updatedAt: null };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `videos/${videoRef.id}`);
  }
}

export async function recordVideoView(videoId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'videos', videoId), {
      viewsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // View counter increments are best-effort for signed-in verified sessions
  }
}

// ---------- Shorts ----------
export async function listPublicShorts(max = 30): Promise<ShortItem[]> {
  try {
    const q = query(
      collection(db, 'shorts'),
      where('visibility', '==', 'public'),
      orderBy('createdAt', 'desc'),
      limit(max),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ShortItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'shorts');
  }
}

export async function createShort(
  actor: UserProfile,
  input: { caption: string; soundTitle: string; videoUrl: string; coverUrl: string },
): Promise<ShortItem> {
  const shortRef = doc(collection(db, 'shorts'));
  const data = {
    authorId: actor.uid,
    authorName: truncate(actor.displayName, LIMITS.displayName),
    authorHandle: actor.handle,
    authorAvatar: truncate(actor.avatarUrl || '', LIMITS.url),
    caption: truncate(input.caption, LIMITS.shortCaption),
    soundTitle: truncate(input.soundTitle || `Original audio · ${actor.displayName}`, LIMITS.soundTitle),
    videoUrl: truncate(input.videoUrl, LIMITS.url),
    coverUrl: truncate(input.coverUrl || STARTER_ASSETS.shortNightTokyo, LIMITS.url),
    likesCount: 0,
    commentsCount: 0,
    sharesCount: 0,
    visibility: 'public' as const,
  };
  try {
    await setDoc(shortRef, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    return { id: shortRef.id, ...data, createdAt: null, updatedAt: null };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `shorts/${shortRef.id}`);
  }
}

export async function incrementShareCount(col: 'shorts' | 'posts', itemId: string): Promise<void> {
  try {
    await updateDoc(doc(db, col, itemId), {
      sharesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking share metric
  }
}

// ---------- Social Posts ----------
export async function listPublicPosts(max = 40): Promise<PostItem[]> {
  try {
    const q = query(
      collection(db, 'posts'),
      where('visibility', '==', 'public'),
      orderBy('createdAt', 'desc'),
      limit(max),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'posts');
  }
}

export async function createPost(
  actor: UserProfile,
  input: {
    text: string;
    imageUrl?: string;
    visibility?: 'public' | 'friends';
    shared?: SharePayload;
  },
): Promise<PostItem> {
  const postRef = doc(collection(db, 'posts'));
  const data = {
    authorId: actor.uid,
    authorName: truncate(actor.displayName, LIMITS.displayName),
    authorHandle: actor.handle,
    authorAvatar: truncate(actor.avatarUrl || '', LIMITS.url),
    text: truncate(input.text, LIMITS.postText),
    imageUrl: truncate(input.imageUrl || input.shared?.imageUrl || '', LIMITS.url),
    sharedTitle: truncate(input.shared?.title || '', 140),
    sharedSection: input.shared?.section || ('' as const),
    sharedRefId: input.shared?.id || '',
    visibility: input.visibility || ('public' as const),
    likesCount: 0,
    commentsCount: 0,
    sharesCount: 0,
  };
  try {
    await setDoc(postRef, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    return { id: postRef.id, ...data, createdAt: null, updatedAt: null };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `posts/${postRef.id}`);
  }
}

// ---------- Real-Time Chat (WhatsApp-style) ----------
export function subscribeConversations(
  uid: string,
  onData: (items: ConversationItem[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'conversations'),
    where('memberIds', 'array-contains', uid),
    orderBy('lastMessageAt', 'desc'),
    limit(40),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ConversationItem, 'id'>) })));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'conversations');
    },
  );
}

export function subscribeMessages(
  conversationId: string,
  onData: (items: ChatMessageItem[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'conversations', conversationId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessageItem, 'id'>) })));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, `conversations/${conversationId}/messages`);
    },
  );
}

export function subscribeConversationMembers(
  conversationId: string,
  onData: (members: ConversationMember[]) => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'conversations', conversationId, 'members'), limit(LIMITS.maxGroupMembers)),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as ConversationMember));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, `conversations/${conversationId}/members`);
    },
  );
}

export async function createConversation(
  actor: UserProfile,
  params: {
    type: 'direct' | 'group';
    title: string;
    members: UserProfile[];
    initialMessage?: string;
  },
): Promise<ConversationItem> {
  const uniqueMembersMap = new Map<string, UserProfile>();
  uniqueMembersMap.set(actor.uid, actor);
  for (const m of params.members) {
    if (uniqueMembersMap.size < LIMITS.maxGroupMembers) {
      uniqueMembersMap.set(m.uid, m);
    }
  }
  const allMembers = Array.from(uniqueMembersMap.values());
  const memberIds = allMembers.map((m) => m.uid);

  const convRef =
    params.type === 'direct' && allMembers.length === 2
      ? doc(db, 'conversations', `dm_${[...memberIds].sort().join('_')}`)
      : doc(collection(db, 'conversations'));

  try {
    const existing = await getDoc(convRef);
    if (existing.exists()) {
      return { id: existing.id, ...(existing.data() as Omit<ConversationItem, 'id'>) };
    }

    const preview = truncate(
      params.initialMessage || (params.type === 'group' ? `Created "${params.title}"` : 'Started a conversation'),
      LIMITS.lastMessagePreview,
    );
    const title = truncate(
      params.type === 'group'
        ? params.title || 'New Group'
        : allMembers.find((m) => m.uid !== actor.uid)?.displayName || actor.displayName,
      LIMITS.chatTitle,
    );

    const convData = {
      type: params.type,
      title,
      avatarUrl: truncate(
        params.type === 'direct' ? allMembers.find((m) => m.uid !== actor.uid)?.avatarUrl || '' : '',
        LIMITS.url,
      ),
      createdBy: actor.uid,
      memberIds,
      lastMessageText: preview,
      lastMessageSenderId: actor.uid,
    };

    const batch = writeBatch(db);
    batch.set(convRef, {
      ...convData,
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const m of allMembers) {
      batch.set(doc(db, 'conversations', convRef.id, 'members', m.uid), {
        uid: m.uid,
        displayName: truncate(m.displayName, LIMITS.displayName),
        avatarUrl: truncate(m.avatarUrl || '', LIMITS.url),
        role: m.uid === actor.uid ? 'owner' : 'member',
        unreadCount: 0,
        joinedAt: serverTimestamp(),
        lastReadAt: serverTimestamp(),
      });
    }
    if (params.initialMessage) {
      const msgRef = doc(collection(db, 'conversations', convRef.id, 'messages'));
      batch.set(msgRef, {
        senderId: actor.uid,
        senderName: truncate(actor.displayName, LIMITS.displayName),
        senderAvatar: truncate(actor.avatarUrl || '', LIMITS.url),
        type: 'text',
        text: truncate(params.initialMessage, LIMITS.chatMessage),
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return { id: convRef.id, ...convData, lastMessageAt: null, createdAt: null, updatedAt: null };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${convRef.id}`);
  }
}

export async function sendChatMessage(
  conversation: ConversationItem,
  actor: UserProfile,
  payload: {
    type: 'text' | 'image' | 'video' | 'audio' | 'share';
    text: string;
    imageUrl?: string;
    videoUrl?: string;
    audioUrl?: string;
    share?: SharePayload;
  },
): Promise<void> {
  const cleanText = truncate(payload.text, LIMITS.chatMessage);
  const preview =
    payload.type === 'image'
      ? cleanText || 'Shared a photo'
      : payload.type === 'video'
        ? cleanText || 'Shared a video'
        : payload.type === 'audio'
          ? cleanText || 'Voice message'
          : payload.type === 'share'
            ? `Shared: ${payload.share?.title || 'content'}`
            : cleanText;

  if (!cleanText && !payload.imageUrl && !payload.videoUrl && !payload.audioUrl && !payload.share) return;

  const msgRef = doc(collection(db, 'conversations', conversation.id, 'messages'));
  const convRef = doc(db, 'conversations', conversation.id);
  const batch = writeBatch(db);

  batch.set(msgRef, {
    senderId: actor.uid,
    senderName: truncate(actor.displayName, LIMITS.displayName),
    senderAvatar: truncate(actor.avatarUrl || '', LIMITS.url),
    type: payload.type,
    text: cleanText,
    imageUrl: truncate(payload.imageUrl || payload.share?.imageUrl || '', LIMITS.url),
    videoUrl: truncate(payload.videoUrl || '', LIMITS.url),
    audioUrl: truncate(payload.audioUrl || '', LIMITS.url),
    shareTitle: truncate(payload.share?.title || '', 140),
    shareSection: payload.share?.section || '',
    shareRefId: payload.share?.id || '',
    createdAt: serverTimestamp(),
  });

  batch.update(convRef, {
    lastMessageText: truncate(preview, LIMITS.lastMessagePreview),
    lastMessageSenderId: actor.uid,
    lastMessageAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const memberId of conversation.memberIds) {
    if (memberId !== actor.uid) {
      batch.update(doc(db, 'conversations', conversation.id, 'members', memberId), {
        unreadCount: increment(1),
      });
    }
  }

  try {
    await batch.commit();
    for (const memberId of conversation.memberIds) {
      if (memberId !== actor.uid) {
        void createNotification(memberId, actor, {
          type: 'message',
          text: truncate(preview, 100),
          targetSection: 'chat',
          targetId: conversation.id,
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${conversation.id}/messages`);
  }
}

export async function markConversationRead(conversationId: string, uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'members', uid), {
      unreadCount: 0,
      lastReadAt: serverTimestamp(),
    });
  } catch {
    // Member read sync is non-blocking
  }
}

// ---------- One-Time Starter Showcase Seed (Explicit User Action, <= 10 docs) ----------
export async function checkStarterSeeded(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'meta', 'seed_v1'));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function seedStarterShowcase(actor: UserProfile): Promise<boolean> {
  const sentinelRef = doc(db, 'meta', 'seed_v1');
  try {
    const snap = await getDoc(sentinelRef);
    if (snap.exists()) return false;

    const batch = writeBatch(db);
    batch.set(sentinelRef, { seededBy: actor.uid, createdAt: serverTimestamp() });

    const baseAuthor = {
      authorId: actor.uid,
      authorName: truncate(actor.displayName, LIMITS.displayName),
      authorHandle: actor.handle,
      authorAvatar: truncate(actor.avatarUrl || '', LIMITS.url),
    };

    // 3 Long-form Videos
    batch.set(doc(db, 'videos', 'starter_vid_grading'), {
      ...baseAuthor,
      title: 'Color Grading Documentary Footage in Natural Window Light',
      description:
        'A calm walkthrough of balancing overcast skin tones, shadow density, and subtle halation inside a compact studio setup.',
      category: 'Documentary',
      videoUrl: '',
      thumbnailUrl: STARTER_ASSETS.videoStudioDesk,
      durationSec: 842,
      viewsCount: 0,
      likesCount: 0,
      commentsCount: 0,
      visibility: 'public',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'videos', 'starter_vid_alpine'), {
      ...baseAuthor,
      title: 'First Light Across the Ridge: 48 Hours Above the Cloud Line',
      description:
        'High-altitude bivouac notes, lightweight pack breakdown, and sunrise cinematography filmed on the western crest.',
      category: 'Travel',
      videoUrl: '',
      thumbnailUrl: STARTER_ASSETS.videoAlpineHike,
      durationSec: 1126,
      viewsCount: 0,
      likesCount: 0,
      commentsCount: 0,
      visibility: 'public',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'videos', 'starter_vid_ramen'), {
      ...baseAuthor,
      title: 'Eighteen-Hour Broth: Inside a Six-Seat Counter Kitchen',
      description:
        'Following the morning prep ritual from handmade noodles to the final ladle before doors open.',
      category: 'Culinary',
      videoUrl: '',
      thumbnailUrl: STARTER_ASSETS.videoRamenKitchen,
      durationSec: 694,
      viewsCount: 0,
      likesCount: 0,
      commentsCount: 0,
      visibility: 'public',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 2 Vertical Shorts
    batch.set(doc(db, 'shorts', 'starter_short_tokyo'), {
      ...baseAuthor,
      caption: 'Quiet backstreets after a heavy evening shower. Reflections everywhere.',
      soundTitle: 'Rain on Shinjuku Asphalt · Field Recording',
      videoUrl: '',
      coverUrl: STARTER_ASSETS.shortNightTokyo,
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      visibility: 'public',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'shorts', 'starter_short_coffee'), {
      ...baseAuthor,
      caption: 'Morning sunbeams and a clean rosette pour on travertine.',
      soundTitle: 'Morning Espresso · Studio Lo-Fi',
      videoUrl: '',
      coverUrl: STARTER_ASSETS.shortCoffeePour,
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      visibility: 'public',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 2 Social Posts
    batch.set(doc(db, 'posts', 'starter_post_loft'), {
      ...baseAuthor,
      text: 'Spent the afternoon rearranging the reading corner to catch the late-day light across the concrete wall. Warm oak softens everything.',
      imageUrl: STARTER_ASSETS.socialArchitectureLoft,
      sharedTitle: '',
      sharedSection: '',
      sharedRefId: '',
      visibility: 'public',
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'posts', 'starter_post_welcome'), {
      ...baseAuthor,
      text: 'Welcome to DIEUDONNE — videos, vertical shorts, social posts, and live messaging connected to one account. Upload your first clip or start a group chat to explore everything.',
      imageUrl: '',
      sharedTitle: '',
      sharedSection: '',
      sharedRefId: '',
      visibility: 'public',
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'meta/seed_v1');
  }
}
