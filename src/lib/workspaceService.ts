import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  clearRoomKeyPair,
  encryptRoomPayload,
  generateDocId,
  generateStationCode,
  sha256Email,
} from './crypto';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { normalizeWordEntry } from './moderation';
import {
  applyUserSuspension,
  buildClientSourceGroup,
  checkUserActionAllowed,
  getCompactClientInfo,
  recordSuccessfulUserAction,
  saveLocalGatewayBlock,
  shouldWriteIncidentToDb,
} from './antiFlood';
import {
  ANTI_FLOOD_LIMITS,
  buildDirectRoomId,
  extractOrgIdentity,
  getTenantDomain,
  isAllowedOrgEmail,
  isSameTenantDomain,
  isSuperAdminEmail,
  LIMITS,
  normalizeEmail,
  PHONE_REGEX,
  REPOSITORY_DOMAIN_IDS,
  sanitizeStationCode,
  sanitizeText,
} from './validation';
import type {
  DeliveryMode,
  EmailDirectoryEntry,
  FeedbackCategory,
  FeedbackSource,
  FloodIncidentAction,
  FloodIncidentSeverity,
  FloodIncidentType,
  RepositoryContributionDoc,
  RepositoryContributionKind,
  RepositoryJoinRole,
  RepositoryRole,
  RepositoryRoleDoc,
  RoomDoc,
  RoomMemberDoc,
  RoomStatus,
  SignalKind,
  StationCodeDoc,
  SymbolToken,
  TeacherRequestDoc,
  UserPresenceMode,
  UserProfile,
  UserRateLimitDoc,
  UserRole,
} from '../types';

const DEFAULT_STATION_STORAGE_KEY = 'kesher_haifa_station_label';

export function isStaffRole(role: UserRole): boolean {
  return role === 'super_admin' || role === 'teacher';
}

export function isRepositoryEditorRole(role: UserRole): boolean {
  return role === 'super_admin' || role === 'editor' || role === 'domain_editor';
}

export function sanitizeRepositoryDomains(domains: unknown): string[] {
  if (!Array.isArray(domains)) return [];
  return Array.from(
    new Set(
      domains
        .filter((d): d is string => typeof d === 'string')
        .map((d) => d.trim())
        .filter((d) => REPOSITORY_DOMAIN_IDS.includes(d)),
    ),
  ).slice(0, LIMITS.REPOSITORY_DOMAINS_MAX);
}

export function getSavedStationLabel(): string {
  try {
    const raw = localStorage.getItem(DEFAULT_STATION_STORAGE_KEY) || '';
    return sanitizeText(raw, LIMITS.STATION_LABEL_MAX);
  } catch {
    return '';
  }
}

export function saveLocalStationLabel(label: string): void {
  try {
    localStorage.setItem(DEFAULT_STATION_STORAGE_KEY, sanitizeText(label, LIMITS.STATION_LABEL_MAX));
  } catch {
    // Ignore storage errors in restricted iframes
  }
}

export function getAuthenticatedOrgEmail(user: User): string {
  const direct = user.email ? normalizeEmail(user.email) : '';
  if (direct && isAllowedOrgEmail(direct)) return direct;
  const googleEmail = user.providerData?.find((p) => p.providerId === 'google.com')?.email;
  if (googleEmail) {
    const normalized = normalizeEmail(googleEmail);
    if (isAllowedOrgEmail(normalized)) return normalized;
  }
  return direct || (googleEmail ? normalizeEmail(googleEmail) : '');
}

async function resolveUserRole(user: User, email: string, emailHash: string): Promise<UserRole> {
  if (isSuperAdminEmail(email)) {
    return 'super_admin';
  }

  const checkDocs = async (): Promise<UserRole> => {
    let hadError = false;
    try {
      const adminSnap = await getDoc(doc(db, 'admins', user.uid));
      if (adminSnap.exists()) return 'super_admin';
    } catch (err) {
      hadError = true;
      console.warn('Admin role check failed:', err);
    }
    try {
      const teacherSnap = await getDoc(doc(db, 'teachers', emailHash));
      if (teacherSnap.exists()) return 'teacher';
    } catch (err) {
      hadError = true;
      console.warn('Teacher role check failed:', err);
    }
    try {
      const repoRoleSnap = await getDoc(doc(db, 'repositoryRoles', emailHash));
      if (repoRoleSnap.exists()) {
        const data = repoRoleSnap.data() as Partial<RepositoryRoleDoc>;
        if (
          data.role === 'editor' ||
          data.role === 'domain_editor' ||
          data.role === 'recommender'
        ) {
          return data.role;
        }
      }
    } catch (err) {
      // repositoryRoles may not be provisioned yet on older snapshots
      console.warn('Repository role check failed:', err);
    }
    if (hadError) {
      throw new Error('Role verification encountered an error');
    }
    return 'student';
  };

  try {
    return await checkDocs();
  } catch {
    // Retry once after forcing a fresh Firebase ID token (handles stale cross-origin sessions)
    try {
      await user.getIdToken(true);
      return await checkDocs();
    } catch (retryErr) {
      console.warn('Role resolution retry failed; falling back to student:', retryErr);
      return 'student';
    }
  }
}

export async function syncUserProfile(user: User): Promise<UserProfile> {
  const email = getAuthenticatedOrgEmail(user);
  if (!isAllowedOrgEmail(email)) {
    throw new Error('כתובת האימייל אינה תקינה. נא להתחבר באמצעות חשבון רשום ומאומת בדפדפן.');
  }

  const { orgHandle, domain } = extractOrgIdentity(email);
  const displayName = sanitizeText(user.displayName || orgHandle, LIMITS.DISPLAY_NAME_MAX) || orgHandle;
  const userRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'info');
  const emailHash = await sha256Email(email);
  const dirRef = doc(db, 'emailDirectory', emailHash);

  try {
    const [existingSnap, privateSnap, dirSnap, role] = await Promise.all([
      getDoc(userRef),
      getDoc(privateRef),
      getDoc(dirRef),
      resolveUserRole(user, email, emailHash),
    ]);

    const localLabel = getSavedStationLabel();
    const existingData = existingSnap.exists() ? (existingSnap.data() as Partial<UserProfile>) : null;
    const stationLabel = sanitizeText(
      localLabel || existingData?.stationLabel || 'עמדת עבודה',
      LIMITS.STATION_LABEL_MAX,
    );

    const batch = writeBatch(db);

    if (existingSnap.exists()) {
      batch.update(userRef, {
        displayName,
        orgHandle,
        domain,
        stationLabel,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(userRef, {
        uid: user.uid,
        displayName,
        orgHandle,
        domain,
        stationLabel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (privateSnap.exists()) {
      batch.update(privateRef, {
        email,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(privateRef, {
        uid: user.uid,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (dirSnap.exists()) {
      batch.update(dirRef, {
        displayName,
        orgHandle,
        domain,
        stationLabel,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(dirRef, {
        uid: user.uid,
        displayName,
        orgHandle,
        domain,
        stationLabel,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    saveLocalStationLabel(stationLabel);

    return {
      uid: user.uid,
      displayName,
      orgHandle,
      domain,
      stationLabel,
      role,
      termsAcceptedVersion:
        typeof existingData?.termsAcceptedVersion === 'string'
          ? existingData.termsAcceptedVersion
          : undefined,
      termsAcceptedAt: existingData?.termsAcceptedAt ?? null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function acceptUserTerms(uid: string, version: string): Promise<void> {
  const safeVersion = sanitizeText(version, 32).replace(/[^a-zA-Z0-9._-]/g, '');
  if (!safeVersion) {
    throw new Error('גרסת תנאי שימוש לא תקינה.');
  }
  try {
    await updateDoc(doc(db, 'users', uid), {
      termsAcceptedVersion: safeVersion,
      termsAcceptedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateUserStationLabel(
  profile: UserProfile,
  email: string,
  newLabel: string,
): Promise<UserProfile> {
  const sanitized = sanitizeText(newLabel, LIMITS.STATION_LABEL_MAX) || 'עמדת עבודה';
  const userRef = doc(db, 'users', profile.uid);
  const emailHash = await sha256Email(email);
  const dirRef = doc(db, 'emailDirectory', emailHash);

  try {
    const batch = writeBatch(db);
    batch.update(userRef, {
      displayName: profile.displayName,
      orgHandle: profile.orgHandle,
      domain: profile.domain,
      stationLabel: sanitized,
      updatedAt: serverTimestamp(),
    });
    batch.update(dirRef, {
      displayName: profile.displayName,
      orgHandle: profile.orgHandle,
      domain: profile.domain,
      stationLabel: sanitized,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    saveLocalStationLabel(sanitized);
    return {
      ...profile,
      stationLabel: sanitized,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${profile.uid}`);
  }
}

export async function findPeerByOrgEmail(
  rawEmail: string,
  myDomain?: string,
): Promise<EmailDirectoryEntry | null> {
  const normalized = normalizeEmail(rawEmail);
  if (!isAllowedOrgEmail(normalized)) {
    throw new Error('יש להזין כתובת אימייל תקינה.');
  }
  if (myDomain && !isSameTenantDomain(myDomain, normalized)) {
    throw new Error(
      `לא ניתן לפנות למשתמש מדומיין אחר. התקשורת מותרת רק בין תלמידים ומורים באותו דומיין (${getTenantDomain(myDomain)}).`,
    );
  }
  const emailHash = await sha256Email(normalized);
  const path = `emailDirectory/${emailHash}`;
  try {
    const snap = await getDoc(doc(db, 'emailDirectory', emailHash));
    if (!snap.exists()) return null;
    const entry = snap.data() as EmailDirectoryEntry;
    if (myDomain && !isSameTenantDomain(myDomain, entry.domain)) {
      throw new Error('התקשורת מותרת רק בין תלמידים ומורים באותו דומיין.');
    }
    return entry;
  } catch (error) {
    const errCode = (error as { code?: string })?.code || '';
    if (errCode === 'permission-denied') {
      throw new Error('לא ניתן לאתר משתמש מדומיין אחר. התקשורת מותרת רק באותו דומיין.');
    }
    if (error instanceof Error && error.message.includes('דומיין')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createOrOpenDirectRoom(
  me: UserProfile,
  peer: EmailDirectoryEntry,
): Promise<string> {
  if (me.uid === peer.uid) {
    throw new Error('לא ניתן לפתוח שיחה אישית עם עצמך.');
  }
  if (!isSameTenantDomain(me.domain, peer.domain)) {
    throw new Error('לא ניתן לפתוח שיחה עם משתמש מדומיין אחר. התקשורת מותרת רק באותו דומיין.');
  }

  const deterministicId = buildDirectRoomId(me.uid, peer.uid);
  let roomId = deterministicId;

  const existing = await getDoc(doc(db, 'rooms', deterministicId));
  if (existing.exists()) {
    const existingRoom = existing.data() as RoomDoc;
    if (existingRoom.status !== 'closed' && existingRoom.status !== 'archived') {
      return deterministicId;
    }
    // Previous room was permanently closed & wiped; create a brand-new room ID.
    roomId = generateDocId('dm');
  }

  if (!isStaffRole(me.role)) {
    throw new Error('רק מורה או מנהל יכולים לפתוח חדר שיחה חדש.');
  }

  const rlCheck = checkUserActionAllowed({
    uid: me.uid,
    isStaff: isStaffRole(me.role),
    action: 'room_create',
  });
  if (!rlCheck.allowed) {
    if (rlCheck.shouldSuspend) {
      const until = rlCheck.suspendedUntilMs || applyUserSuspension(me.uid);
      void applyRemoteUserSuspension(me, until);
    }
    if (shouldWriteIncidentToDb(me.uid, rlCheck.incidentType || 'rate_limit')) {
      void logFloodIncident(me, {
        type: rlCheck.incidentType || 'rate_limit',
        severity: rlCheck.shouldSuspend ? 'high' : 'warning',
        action: 'room_create',
        requestsInWindow: rlCheck.requestsInWindow,
        windowSeconds: rlCheck.windowSeconds,
        suspendedUntilMs: rlCheck.suspendedUntilMs,
        reason: rlCheck.reason,
      });
    }
    throw new Error(rlCheck.reason);
  }

  try {
    const roomRef = doc(db, 'rooms', roomId);
    const initialStatus: RoomStatus = 'active';
    const title = sanitizeText(peer.displayName, LIMITS.ROOM_TITLE_MAX) || peer.orgHandle;
    const batch = writeBatch(db);

    batch.set(roomRef, {
      roomId,
      type: 'direct',
      title,
      createdBy: me.uid,
      participantIds: [me.uid, peer.uid],
      lastMessageText: '',
      lastMessageSenderId: '',
      status: initialStatus,
      stationCode: '',
      domain: getTenantDomain(me.domain),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastMessageAt: serverTimestamp(),
    });

    const myMemberRef = doc(db, 'rooms', roomId, 'members', me.uid);
    batch.set(myMemberRef, {
      uid: me.uid,
      displayName: me.displayName,
      orgHandle: me.orgHandle,
      domain: me.domain,
      stationLabel: me.stationLabel,
      role: 'owner',
      joinedAt: serverTimestamp(),
      lastReadAt: serverTimestamp(),
    });

    const peerMemberRef = doc(db, 'rooms', roomId, 'members', peer.uid);
    batch.set(peerMemberRef, {
      uid: peer.uid,
      displayName: peer.displayName,
      orgHandle: peer.orgHandle,
      domain: peer.domain,
      stationLabel: peer.stationLabel,
      role: 'peer',
      joinedAt: serverTimestamp(),
      lastReadAt: serverTimestamp(),
    });

    await batch.commit();
    recordSuccessfulUserAction(me.uid);
    return roomId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}`);
  }
}

export async function createLanPairingRoom(
  me: UserProfile,
  customTitle?: string,
): Promise<{ roomId: string; code: string }> {
  if (!isStaffRole(me.role)) {
    throw new Error('רק מורה או מנהל יכולים לפתוח חדר שיחה חדש.');
  }

  const rlCheck = checkUserActionAllowed({
    uid: me.uid,
    isStaff: isStaffRole(me.role),
    action: 'room_create',
  });
  if (!rlCheck.allowed) {
    if (rlCheck.shouldSuspend) {
      const until = rlCheck.suspendedUntilMs || applyUserSuspension(me.uid);
      void applyRemoteUserSuspension(me, until);
    }
    if (shouldWriteIncidentToDb(me.uid, rlCheck.incidentType || 'rate_limit')) {
      void logFloodIncident(me, {
        type: rlCheck.incidentType || 'rate_limit',
        severity: rlCheck.shouldSuspend ? 'high' : 'warning',
        action: 'room_create',
        requestsInWindow: rlCheck.requestsInWindow,
        windowSeconds: rlCheck.windowSeconds,
        suspendedUntilMs: rlCheck.suspendedUntilMs,
        reason: rlCheck.reason,
      });
    }
    throw new Error(rlCheck.reason);
  }

  let code = generateStationCode();
  for (let attempt = 0; attempt < 4; attempt++) {
    const existingCode = await getDoc(doc(db, 'stationCodes', code)).catch(() => null);
    if (!existingCode || !existingCode.exists()) break;
    code = generateStationCode();
  }

  const roomId = generateDocId('lan');
  const roomRef = doc(db, 'rooms', roomId);
  const memberRef = doc(db, 'rooms', roomId, 'members', me.uid);
  const codeRef = doc(db, 'stationCodes', code);
  const initialStatus: RoomStatus = 'waiting';
  const rawLabel = (me.stationLabel || me.orgHandle || '').trim();
  const normalizedStationTitle = rawLabel
    ? /^עמדת(\s|$)/.test(rawLabel)
      ? rawLabel
      : `עמדת ${rawLabel}`
    : '';
  const title =
    sanitizeText(customTitle || normalizedStationTitle, LIMITS.ROOM_TITLE_MAX) ||
    `חיבור ${code}`;

  try {
    const batch = writeBatch(db);

    batch.set(roomRef, {
      roomId,
      type: 'lan_pair',
      title,
      createdBy: me.uid,
      participantIds: [me.uid],
      lastMessageText: '',
      lastMessageSenderId: '',
      status: initialStatus,
      stationCode: code,
      domain: getTenantDomain(me.domain),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastMessageAt: serverTimestamp(),
    });

    batch.set(memberRef, {
      uid: me.uid,
      displayName: me.displayName,
      orgHandle: me.orgHandle,
      domain: me.domain,
      stationLabel: me.stationLabel,
      role: 'owner',
      joinedAt: serverTimestamp(),
      lastReadAt: serverTimestamp(),
    });

    batch.set(codeRef, {
      code,
      uid: me.uid,
      displayName: me.displayName,
      orgHandle: me.orgHandle,
      domain: me.domain,
      stationLabel: me.stationLabel,
      roomId,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    recordSuccessfulUserAction(me.uid);
    return { roomId, code };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}`);
  }
}

export async function joinLanPairingRoom(me: UserProfile, rawCode: string): Promise<string> {
  const code = sanitizeStationCode(rawCode);
  if (code.length !== LIMITS.STATION_CODE_LENGTH) {
    throw new Error('קוד התחנה חייב להכיל בדיוק 6 אותיות אנגליות או ספרות.');
  }

  const rlCheck = checkUserActionAllowed({
    uid: me.uid,
    isStaff: isStaffRole(me.role),
    action: 'room_join',
  });
  if (!rlCheck.allowed) {
    if (rlCheck.shouldSuspend) {
      const until = rlCheck.suspendedUntilMs || applyUserSuspension(me.uid);
      void applyRemoteUserSuspension(me, until);
    }
    if (shouldWriteIncidentToDb(me.uid, rlCheck.incidentType || 'rate_limit')) {
      void logFloodIncident(me, {
        type: rlCheck.incidentType || 'rate_limit',
        severity: rlCheck.shouldSuspend ? 'high' : 'warning',
        action: 'room_join',
        requestsInWindow: rlCheck.requestsInWindow,
        windowSeconds: rlCheck.windowSeconds,
        suspendedUntilMs: rlCheck.suspendedUntilMs,
        reason: rlCheck.reason,
      });
    }
    throw new Error(rlCheck.reason);
  }

  let codeData: StationCodeDoc;
  try {
    const codeSnap = await getDoc(doc(db, 'stationCodes', code));
    if (!codeSnap.exists()) {
      throw new Error('לא נמצאה עמדה פעילה עם הקוד שהוזן. בדוק את הקוד במחשב השני.');
    }
    codeData = codeSnap.data() as StationCodeDoc;
  } catch (error) {
    if (error instanceof Error && error.message.includes('לא נמצאה עמדה')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, `stationCodes/${code}`);
  }

  if (codeData.uid === me.uid) {
    return codeData.roomId;
  }
  if (!isSameTenantDomain(me.domain, codeData.domain)) {
    throw new Error('קוד התחנה שייך לדומיין אחר. התקשורת מותרת רק באותו דומיין.');
  }

  const roomRef = doc(db, 'rooms', codeData.roomId);
  const myMemberRef = doc(db, 'rooms', codeData.roomId, 'members', me.uid);

  // If this user is already a participant (or staff), inspect the room first so retries succeed cleanly.
  try {
    const existingRoomSnap = await getDoc(roomRef);
    if (existingRoomSnap.exists()) {
      const existingRoom = existingRoomSnap.data() as RoomDoc;
      if (existingRoom.status === 'closed' || existingRoom.status === 'archived') {
        throw new Error('החדר כבר נסגר ואינו פעיל.');
      }
      if (existingRoom.participantIds?.includes(me.uid)) {
        return codeData.roomId;
      }
      if (existingRoom.status === 'pending_approval') {
        throw new Error('החדר עדיין ממתין לאישור מורה.');
      }
      if (existingRoom.participantIds && existingRoom.participantIds.length >= 2) {
        throw new Error('החדר כבר מלא (2 משתתפים מחוברים).');
      }
    }
  } catch (precheckErr) {
    if (
      precheckErr instanceof Error &&
      (precheckErr.message.includes('החדר כבר') ||
        precheckErr.message.includes('ממתין לאישור'))
    ) {
      throw precheckErr;
    }
    // Expected permission-denied for a non-member student before joining; proceed to atomic join batch.
  }

  const safeDisplayName =
    sanitizeText(me.displayName || me.orgHandle || 'תלמיד', LIMITS.DISPLAY_NAME_MAX) || 'תלמיד';
  const safeOrgHandle =
    (me.orgHandle || 'user').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, LIMITS.ORG_HANDLE_MAX) ||
    'user';
  const safeStationLabel = sanitizeText(me.stationLabel || '', LIMITS.STATION_LABEL_MAX);

  const roomUpdatePayload = {
    participantIds: [codeData.uid, me.uid],
    status: 'active' as RoomStatus,
    updatedAt: serverTimestamp(),
  };
  const memberCreatePayload = {
    uid: me.uid,
    displayName: safeDisplayName,
    orgHandle: safeOrgHandle,
    domain: me.domain,
    stationLabel: safeStationLabel,
    role: 'peer' as const,
    joinedAt: serverTimestamp(),
    lastReadAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.update(roomRef, roomUpdatePayload);
    batch.set(myMemberRef, memberCreatePayload);
    await batch.commit();
    recordSuccessfulUserAction(me.uid);
    return codeData.roomId;
  } catch (batchError) {
    const batchMsg = batchError instanceof Error ? batchError.message.toLowerCase() : '';
    const batchCode = (batchError as { code?: string })?.code || 'unknown';

    if (batchCode !== 'permission-denied' && !batchMsg.includes('permission')) {
      handleFirestoreError(batchError, OperationType.UPDATE, `rooms/${codeData.roomId}`);
    }

    // Fallback to sequential commit to isolate whether room_update or member_create failed (and avoid any batch rule cycle).
    let stage: 'room_update' | 'member_create' = 'room_update';
    try {
      await updateDoc(roomRef, roomUpdatePayload);
      stage = 'member_create';
      await setDoc(myMemberRef, memberCreatePayload);
      recordSuccessfulUserAction(me.uid);
      return codeData.roomId;
    } catch (stepError) {
      const errCode = (stepError as { code?: string })?.code || batchCode;
      const rawMessage = stepError instanceof Error ? stepError.message : String(stepError);
      console.error('joinLanPairingRoom failed:', {
        stage,
        code,
        roomId: codeData.roomId,
        ownerUid: codeData.uid,
        meUid: me.uid,
        meDomain: me.domain,
        codeDomain: codeData.domain,
        emailVerified: auth.currentUser?.emailVerified,
        errCode,
        message: rawMessage,
      });
      if (auth.currentUser && !auth.currentUser.emailVerified) {
        throw new Error('כתובת האימייל שלך אינה מאומתת. נא להתנתק ולהתחבר מחדש דרך Google.');
      }
      const stageLabel = stage === 'room_update' ? 'עדכון חדר' : 'הוספת משתתף';
      throw new Error(
        `ההצטרפות נדחתה (${stageLabel} · ${errCode} · חשבון: ${me.domain} · קוד: ${codeData.domain} · ${code}). ייתכן שהחדר כבר מלא ב-2 משתתפים, נסגר, או ממתין לאישור.`,
      );
    }
  }
}

export async function approveRoom(room: RoomDoc): Promise<RoomStatus> {
  if (room.status !== 'pending_approval') return room.status;
  const nextStatus: RoomStatus =
    room.type === 'direct'
      ? 'active'
      : room.participantIds.length >= 2
        ? 'active'
        : 'waiting';
  try {
    await updateDoc(doc(db, 'rooms', room.roomId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    return nextStatus;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${room.roomId}`);
  }
}

/**
 * Permanently closes a room and wipes ALL messages, signaling packets,
 * preview text, and temporary station pairing code. No conversation content is retained.
 */
export async function closeAndWipeRoom(room: RoomDoc, myUid?: string): Promise<void> {
  const path = `rooms/${room.roomId}`;
  try {
    if (myUid) {
      clearRoomKeyPair(myUid, room.roomId);
    }
    const roomRef = doc(db, 'rooms', room.roomId);
    const shouldReadMessages = room.status !== 'closed';

    const [msgSnap, sigSnap] = await Promise.all([
      shouldReadMessages
        ? getDocs(collection(db, 'rooms', room.roomId, 'messages')).catch(() => null)
        : Promise.resolve(null),
      getDocs(collection(db, 'rooms', room.roomId, 'signals')).catch(() => null),
    ]);

    const deleteRefs = [
      ...(msgSnap?.docs.map((d) => d.ref) ?? []),
      ...(sigSnap?.docs.map((d) => d.ref) ?? []),
    ];

    const stationCodeRef = room.stationCode ? doc(db, 'stationCodes', room.stationCode) : null;

    // For typical sessions (<= 400 docs), delete everything atomically with status='closed'
    // so Firestore rules validate getAfter(room).status == 'closed' for student creators too.
    if (deleteRefs.length <= 400) {
      const batch = writeBatch(db);
      for (const ref of deleteRefs) {
        batch.delete(ref);
      }
      if (room.status !== 'closed' && room.status !== 'archived') {
        batch.update(roomRef, {
          status: 'closed',
          lastMessageText: '',
          lastMessageSenderId: '',
          updatedAt: serverTimestamp(),
        });
      }
      if (stationCodeRef) {
        batch.delete(stationCodeRef);
      }
      await batch.commit();
      return;
    }

    // Large room fallback (chunked deletes, then final close batch)
    for (let i = 0; i < deleteRefs.length; i += 400) {
      const chunk = deleteRefs.slice(i, i + 400);
      const isLast = i + 400 >= deleteRefs.length;
      const batch = writeBatch(db);
      for (const ref of chunk) {
        batch.delete(ref);
      }
      if (isLast && room.status !== 'closed' && room.status !== 'archived') {
        batch.update(roomRef, {
          status: 'closed',
          lastMessageText: '',
          lastMessageSenderId: '',
          updatedAt: serverTimestamp(),
        });
      }
      if (isLast && stationCodeRef) {
        batch.delete(stationCodeRef);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function sendRoomMessage(
  roomId: string,
  me: UserProfile,
  aesKey: CryptoKey,
  rawText: string,
  deliveryMode: DeliveryMode,
  rawTokens?: SymbolToken[],
): Promise<string> {
  const text = sanitizeText(rawText, LIMITS.MESSAGE_TEXT_MAX);
  if (!text) {
    throw new Error('לא ניתן לשלוח הודעה ריקה.');
  }

  const tokens: SymbolToken[] = Array.isArray(rawTokens)
    ? rawTokens
        .slice(0, LIMITS.TOKEN_COUNT_MAX)
        .map((t) => ({
          word: sanitizeText(t.word || '', LIMITS.TOKEN_WORD_MAX),
          emoji: sanitizeText(t.emoji || '💬', LIMITS.TOKEN_EMOJI_MAX) || '💬',
        }))
        .filter((t) => t.word.length > 0)
    : [];

  const { ciphertext, iv } = await encryptRoomPayload(aesKey, { text, tokens });
  if (ciphertext.length > LIMITS.CIPHERTEXT_MAX || iv.length > LIMITS.IV_MAX) {
    throw new Error('ההודעה ארוכה מדי להצפנה. קצרו מעט את המשפט ונסו שוב.');
  }

  const messageId = generateDocId('msg');
  const messageRef = doc(db, 'rooms', roomId, 'messages', messageId);
  const roomRef = doc(db, 'rooms', roomId);
  const rateLimitRef = doc(db, 'rateLimits', me.uid);

  try {
    const rlSnap = await getDoc(rateLimitRef).catch(() => null);
    const batch = writeBatch(db);
    batch.set(messageRef, {
      id: messageId,
      roomId,
      senderId: me.uid,
      senderName: me.displayName,
      senderHandle: me.orgHandle,
      deliveryMode,
      encryption: 'aes-gcm-256',
      ciphertext,
      iv,
      createdAt: serverTimestamp(),
    });
    // Store generic encrypted marker instead of plaintext message preview
    batch.update(roomRef, {
      lastMessageText: 'הודעה מוצפנת',
      lastMessageSenderId: me.uid,
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (rlSnap && rlSnap.exists()) {
      batch.update(rateLimitRef, {
        lastActionAt: serverTimestamp(),
        lastActionType: 'message',
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(rateLimitRef, {
        uid: me.uid,
        lastActionAt: serverTimestamp(),
        suspendedUntil: serverTimestamp(),
        lastActionType: 'message',
        violationCount: 0,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    recordSuccessfulUserAction(me.uid);
    return messageId;
  } catch (error) {
    const errCode = (error as { code?: string })?.code || '';
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (errCode === 'permission-denied' || msg.includes('permission')) {
      throw new Error(
        'הפעולה נחסמה על ידי מנגנון ההגנה מפני הצפה (מותר לשלוח בקשה אחת כל 10 שניות או שהמשתמש מושהה זמנית).',
      );
    }
    handleFirestoreError(error, OperationType.WRITE, `rooms/${roomId}/messages/${messageId}`);
  }
}

export async function publishMemberPublicKey(
  roomId: string,
  member: RoomMemberDoc,
  e2eePublicKey: string,
): Promise<void> {
  if (!e2eePublicKey || e2eePublicKey.length > LIMITS.PUBLIC_KEY_MAX) return;
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'members', member.uid), {
      displayName: member.displayName,
      orgHandle: member.orgHandle,
      domain: member.domain,
      stationLabel: member.stationLabel,
      e2eePublicKey,
      lastReadAt: serverTimestamp(),
    });
  } catch {
    // Will retry cleanly on next snapshot if transient
  }
}

export async function deleteRoomMessage(roomId: string, messageId: string): Promise<void> {
  const path = `rooms/${roomId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function markMemberRead(roomId: string, member: RoomMemberDoc): Promise<void> {
  const path = `rooms/${roomId}/members/${member.uid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'members', member.uid), {
      displayName: member.displayName,
      orgHandle: member.orgHandle,
      domain: member.domain,
      stationLabel: member.stationLabel,
      lastReadAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal read receipt update
  }
}

export async function renameRoom(room: RoomDoc, rawTitle: string): Promise<string> {
  const title = sanitizeText(rawTitle, LIMITS.ROOM_TITLE_MAX);
  if (!title) {
    throw new Error('נא להזין שם חדר תקין.');
  }
  const path = `rooms/${room.roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', room.roomId), {
      title,
      updatedAt: serverTimestamp(),
    });
    return title;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setRoomChatPaused(room: RoomDoc, paused: boolean): Promise<void> {
  if (room.status !== 'active') return;
  const path = `rooms/${room.roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', room.roomId), {
      chatPaused: Boolean(paused),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setMemberHandRaised(
  roomId: string,
  targetMember: RoomMemberDoc,
  raised: boolean,
  isSelf: boolean,
): Promise<void> {
  const path = `rooms/${roomId}/members/${targetMember.uid}`;
  try {
    if (isSelf) {
      await updateDoc(doc(db, 'rooms', roomId, 'members', targetMember.uid), {
        displayName: targetMember.displayName,
        orgHandle: targetMember.orgHandle,
        domain: targetMember.domain,
        stationLabel: targetMember.stationLabel,
        handRaised: Boolean(raised),
        lastReadAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'rooms', roomId, 'members', targetMember.uid), {
        handRaised: Boolean(raised),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addTeacher(
  me: UserProfile,
  rawEmail: string,
  rawDisplayName: string,
): Promise<void> {
  const email = normalizeEmail(rawEmail);
  if (!isAllowedOrgEmail(email)) {
    throw new Error('נא להזין כתובת אימייל תקינה.');
  }
  const displayName =
    sanitizeText(rawDisplayName || email.split('@')[0] || 'מורה', LIMITS.DISPLAY_NAME_MAX) ||
    'מורה';
  const emailHash = await sha256Email(email);
  const path = `teachers/${emailHash}`;
  try {
    await setDoc(doc(db, 'teachers', emailHash), {
      emailHash,
      email,
      displayName,
      role: 'teacher',
      addedBy: me.uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeTeacher(emailHash: string): Promise<void> {
  const path = `teachers/${emailHash}`;
  try {
    await deleteDoc(doc(db, 'teachers', emailHash));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getMyTeacherRequest(rawEmail: string): Promise<TeacherRequestDoc | null> {
  const email = normalizeEmail(rawEmail);
  if (!isAllowedOrgEmail(email)) return null;
  const emailHash = await sha256Email(email);
  try {
    const snap = await getDoc(doc(db, 'teacherRequests', emailHash));
    if (!snap.exists()) return null;
    return snap.data() as TeacherRequestDoc;
  } catch {
    return null;
  }
}

export async function getMyRepositoryRoleDoc(rawEmail: string): Promise<RepositoryRoleDoc | null> {
  const email = normalizeEmail(rawEmail);
  if (!isAllowedOrgEmail(email)) return null;
  const emailHash = await sha256Email(email);
  try {
    const snap = await getDoc(doc(db, 'repositoryRoles', emailHash));
    if (!snap.exists()) return null;
    return snap.data() as RepositoryRoleDoc;
  } catch {
    return null;
  }
}

export interface SubmitTeacherRequestInput {
  fullName: string;
  phone: string;
  schoolName: string;
  roleTitle: string;
  requestedRole?: RepositoryJoinRole;
  requestedDomains?: string[];
  notes: string;
}

export async function submitTeacherRequest(
  me: UserProfile,
  rawEmail: string,
  input: SubmitTeacherRequestInput,
): Promise<TeacherRequestDoc> {
  const email = normalizeEmail(rawEmail);
  if (!isAllowedOrgEmail(email)) {
    throw new Error('כתובת האימייל אינה תקינה.');
  }

  const fullName = sanitizeText(input.fullName, LIMITS.DISPLAY_NAME_MAX);
  const phone = sanitizeText(input.phone, LIMITS.PHONE_MAX);
  const schoolName = sanitizeText(input.schoolName, LIMITS.SCHOOL_NAME_MAX);
  const roleTitle = sanitizeText(input.roleTitle, LIMITS.ROLE_TITLE_MAX);
  const requestedRole: RepositoryJoinRole =
    input.requestedRole === 'recommender' ||
    input.requestedRole === 'editor' ||
    input.requestedRole === 'domain_editor'
      ? input.requestedRole
      : 'teacher';
  const requestedDomains = sanitizeRepositoryDomains(input.requestedDomains);
  const notes = sanitizeText(input.notes, LIMITS.REQUEST_NOTES_MAX);

  if (fullName.length < 2) {
    throw new Error('נא להזין שם מלא תקין (לפחות 2 תווים).');
  }
  if (!PHONE_REGEX.test(phone)) {
    throw new Error('נא להזין מספר טלפון תקין ליצירת קשר (לפחות 7 ספרות).');
  }
  if (schoolName.length < 2) {
    throw new Error('נא להזין את שם בית הספר או המסגרת החינוכית.');
  }
  if (roleTitle.length < 2) {
    throw new Error('נא לבחור או להזין תפקיד.');
  }

  const emailHash = await sha256Email(email);
  const ref = doc(db, 'teacherRequests', emailHash);
  const path = `teacherRequests/${emailHash}`;

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const existingData = existing.data() as TeacherRequestDoc;
      if (existingData.status === 'approved') {
        return existingData;
      }
      await updateDoc(ref, {
        fullName,
        phone,
        schoolName,
        roleTitle,
        requestedRole,
        requestedDomains,
        notes,
        status: 'pending',
        reviewedBy: '',
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        emailHash,
        uid: me.uid,
        email,
        fullName,
        phone,
        schoolName,
        roleTitle,
        requestedRole,
        requestedDomains,
        notes,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        reviewedBy: '',
        reviewedAt: serverTimestamp(),
      });
    }

    const updated = await getDoc(ref);
    return updated.data() as TeacherRequestDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function approveRoleRequest(
  me: UserProfile,
  req: TeacherRequestDoc,
): Promise<void> {
  const targetRole: RepositoryJoinRole = req.requestedRole || 'teacher';
  const path = `teacherRequests/${req.emailHash}`;
  const cleanEmail = normalizeEmail(req.email);
  const displayName = sanitizeText(req.fullName, LIMITS.DISPLAY_NAME_MAX) || req.email.split('@')[0];

  try {
    const batch = writeBatch(db);
    if (targetRole === 'teacher') {
      batch.set(doc(db, 'teachers', req.emailHash), {
        emailHash: req.emailHash,
        email: cleanEmail,
        displayName,
        role: 'teacher',
        addedBy: me.uid,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.set(doc(db, 'repositoryRoles', req.emailHash), {
        emailHash: req.emailHash,
        email: cleanEmail,
        displayName,
        role: targetRole,
        domains: sanitizeRepositoryDomains(req.requestedDomains),
        addedBy: me.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'teacherRequests', req.emailHash), {
      status: 'approved',
      reviewedBy: me.uid,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function approveTeacherRequest(
  me: UserProfile,
  req: TeacherRequestDoc,
): Promise<void> {
  return approveRoleRequest(me, req);
}

export async function saveRepositoryRole(
  me: UserProfile,
  input: { email: string; displayName: string; role: RepositoryRole; domains: string[] },
): Promise<void> {
  const email = normalizeEmail(input.email);
  if (!isAllowedOrgEmail(email)) {
    throw new Error('נא להזין כתובת אימייל תקינה.');
  }
  const displayName =
    sanitizeText(input.displayName || email.split('@')[0] || 'עורך מאגר', LIMITS.DISPLAY_NAME_MAX) ||
    'עורך מאגר';
  const domains = sanitizeRepositoryDomains(input.domains);
  if (input.role === 'domain_editor' && domains.length === 0) {
    throw new Error('יש לבחור לפחות תחום תוכן אחד עבור מנהל תחום.');
  }
  const emailHash = await sha256Email(email);
  const ref = doc(db, 'repositoryRoles', emailHash);
  const path = `repositoryRoles/${emailHash}`;
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        displayName,
        role: input.role,
        domains,
        addedBy: me.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        emailHash,
        email,
        displayName,
        role: input.role,
        domains,
        addedBy: me.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeRepositoryRole(emailHash: string): Promise<void> {
  const path = `repositoryRoles/${emailHash}`;
  try {
    await deleteDoc(doc(db, 'repositoryRoles', emailHash));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitRepositoryContribution(
  me: UserProfile,
  rawEmail: string,
  input: {
    kind: RepositoryContributionKind;
    domainId: string;
    title: string;
    niqqudText?: string;
    emoji?: string;
    familyId?: string;
    notes?: string;
  },
): Promise<string> {
  const title = sanitizeText(input.title, LIMITS.CONTRIB_TITLE_MAX);
  if (title.length < 2) {
    throw new Error('יש להזין כותרת או מילה באורך של 2 תווים לפחות.');
  }
  const domainId = REPOSITORY_DOMAIN_IDS.includes(input.domainId) ? input.domainId : 'classroom';
  const niqqudText = sanitizeText(input.niqqudText || title, LIMITS.CONTRIB_NIQQUD_MAX) || title;
  const emoji = sanitizeText(input.emoji || '⭐', LIMITS.TOKEN_EMOJI_MAX) || '⭐';
  const familyId = sanitizeText(input.familyId || 'custom', LIMITS.CUSTOM_SYMBOL_FAMILY_MAX) || 'custom';
  const notes = sanitizeText(input.notes || '', LIMITS.CONTRIB_NOTES_MAX);
  const email = normalizeEmail(rawEmail || `${me.orgHandle}@${me.domain}`);
  const authorEmailHash = await sha256Email(email);

  const id = generateDocId('rep');
  const path = `repositoryContributions/${id}`;
  try {
    await setDoc(doc(db, 'repositoryContributions', id), {
      id,
      kind: input.kind,
      domainId,
      title,
      niqqudText,
      emoji,
      familyId,
      notes,
      tenantDomain: getTenantDomain(me.domain),
      authorUid: me.uid,
      authorName: sanitizeText(me.displayName, LIMITS.DISPLAY_NAME_MAX) || me.orgHandle,
      authorEmailHash,
      status: 'pending',
      reviewedBy: '',
      reviewerNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      reviewedAt: serverTimestamp(),
    } satisfies Omit<RepositoryContributionDoc, 'createdAt' | 'updatedAt' | 'reviewedAt'> & {
      createdAt: ReturnType<typeof serverTimestamp>;
      updatedAt: ReturnType<typeof serverTimestamp>;
      reviewedAt: ReturnType<typeof serverTimestamp>;
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function reviewRepositoryContribution(
  me: UserProfile,
  contribId: string,
  status: 'approved' | 'rejected',
  reviewerNote = '',
): Promise<void> {
  const path = `repositoryContributions/${contribId}`;
  try {
    await updateDoc(doc(db, 'repositoryContributions', contribId), {
      status,
      reviewedBy: me.uid,
      reviewerNote: sanitizeText(reviewerNote, LIMITS.CONTRIB_NOTES_MAX),
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRepositoryContribution(contribId: string): Promise<void> {
  const path = `repositoryContributions/${contribId}`;
  try {
    await deleteDoc(doc(db, 'repositoryContributions', contribId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function rejectTeacherRequest(
  me: UserProfile,
  emailHash: string,
): Promise<void> {
  const path = `teacherRequests/${emailHash}`;
  try {
    await updateDoc(doc(db, 'teacherRequests', emailHash), {
      status: 'rejected',
      reviewedBy: me.uid,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTeacherRequest(emailHash: string): Promise<void> {
  const path = `teacherRequests/${emailHash}`;
  try {
    await deleteDoc(doc(db, 'teacherRequests', emailHash));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitTeacherFeedback(
  me: UserProfile,
  input: {
    category: FeedbackCategory;
    rating: number;
    subject: string;
    message: string;
    source: FeedbackSource;
  },
): Promise<void> {
  if (!isStaffRole(me.role)) {
    throw new Error('שליחת משוב זמינה למורים ולצוות חינוכי מורשה בלבד.');
  }

  const subject = sanitizeText(input.subject, LIMITS.FEEDBACK_SUBJECT_MAX);
  const message = sanitizeText(input.message, LIMITS.FEEDBACK_MESSAGE_MAX);
  const rating = Math.max(0, Math.min(5, Math.round(input.rating)));

  if (subject.length < 2) {
    throw new Error('יש להזין נושא קצר (לפחות 2 תווים).');
  }
  if (message.length < 5) {
    throw new Error('יש להזין תוכן משוב (לפחות 5 תווים).');
  }

  const id = generateDocId('fbk');
  const path = `teacherFeedback/${id}`;
  try {
    await setDoc(doc(db, 'teacherFeedback', id), {
      id,
      uid: me.uid,
      senderName: sanitizeText(me.displayName, LIMITS.DISPLAY_NAME_MAX) || me.orgHandle,
      senderHandle: me.orgHandle,
      senderRole: me.role === 'super_admin' ? 'super_admin' : 'teacher',
      category: input.category,
      rating,
      subject,
      message,
      source: input.source,
      status: 'new',
      createdAt: serverTimestamp(),
      reviewedBy: '',
      reviewedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markFeedbackReviewed(me: UserProfile, feedbackId: string): Promise<void> {
  const path = `teacherFeedback/${feedbackId}`;
  try {
    await updateDoc(doc(db, 'teacherFeedback', feedbackId), {
      status: 'reviewed',
      reviewedBy: me.uid,
      reviewedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTeacherFeedback(feedbackId: string): Promise<void> {
  const path = `teacherFeedback/${feedbackId}`;
  try {
    await deleteDoc(doc(db, 'teacherFeedback', feedbackId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveModerationConfig(
  me: UserProfile,
  words: string[],
  blockSending: boolean,
): Promise<void> {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const w of words) {
    const trimmed = w.trim().slice(0, LIMITS.MODERATION_WORD_LEN_MAX);
    const key = normalizeWordEntry(trimmed);
    if (!trimmed || !key || seen.has(key)) continue;
    seen.add(key);
    cleaned.push(trimmed);
    if (cleaned.length >= LIMITS.MODERATION_WORDS_MAX) break;
  }

  try {
    await setDoc(doc(db, 'moderationConfig', 'words'), {
      words: cleaned,
      blockSending: Boolean(blockSending),
      updatedBy: me.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'moderationConfig/words');
  }
}

export async function createModerationAlert(
  me: UserProfile,
  room: RoomDoc,
  matchedWords: string[],
  excerpt: string,
  blocked: boolean,
): Promise<void> {
  const cleanedMatched = matchedWords
    .map((w) => sanitizeText(w, LIMITS.MODERATION_WORD_LEN_MAX))
    .filter(Boolean)
    .slice(0, LIMITS.ALERT_MATCHED_MAX);

  if (cleanedMatched.length === 0) return;

  const id = generateDocId('alr');
  try {
    await setDoc(doc(db, 'moderationAlerts', id), {
      id,
      roomId: room.roomId,
      roomTitle: sanitizeText(room.title, LIMITS.ROOM_TITLE_MAX) || 'חדר שיחה',
      senderId: me.uid,
      senderName: sanitizeText(me.displayName, LIMITS.DISPLAY_NAME_MAX) || me.orgHandle,
      senderHandle: me.orgHandle,
      matchedWords: cleanedMatched,
      excerpt: sanitizeText(excerpt, LIMITS.ALERT_EXCERPT_MAX),
      status: 'new',
      blocked: Boolean(blocked),
      createdAt: serverTimestamp(),
      handledBy: '',
      handledAt: serverTimestamp(),
    });
  } catch {
    // Do not interrupt student UI if alert dispatch transiently fails
  }
}

export async function markAlertHandled(me: UserProfile, alertId: string): Promise<void> {
  const path = `moderationAlerts/${alertId}`;
  try {
    await updateDoc(doc(db, 'moderationAlerts', alertId), {
      status: 'handled',
      handledBy: me.uid,
      handledAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteModerationAlert(alertId: string): Promise<void> {
  const path = `moderationAlerts/${alertId}`;
  try {
    await deleteDoc(doc(db, 'moderationAlerts', alertId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function revokeStationCode(code: string): Promise<void> {
  if (!code) return;
  try {
    await deleteDoc(doc(db, 'stationCodes', code));
  } catch {
    // Already deleted or expired
  }
}

export async function sendSignal(
  roomId: string,
  senderId: string,
  targetId: string,
  kind: SignalKind,
  payloadObj: unknown,
): Promise<void> {
  const payload = JSON.stringify(payloadObj).slice(0, LIMITS.SIGNAL_PAYLOAD_MAX);
  const id = generateDocId('sig');
  const signalRef = doc(db, 'rooms', roomId, 'signals', id);
  try {
    await setDoc(signalRef, {
      id,
      roomId,
      senderId,
      targetId,
      kind,
      payload,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Signaling failure gracefully leaves cloud sync active
  }
}

export async function deleteSignal(roomId: string, signalId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'signals', signalId));
  } catch {
    // Cleanup is best-effort
  }
}

// ---------------------------------------------------------
// Anti-Flood Protection, Suspensions, Gateway Block & Audit Log
// ---------------------------------------------------------

export interface LogFloodIncidentInput {
  type: FloodIncidentType;
  severity: FloodIncidentSeverity;
  roomId?: string;
  action: FloodIncidentAction;
  requestsInWindow: number;
  windowSeconds: number;
  suspendedUntilMs?: number;
  blockedUntilMs?: number;
  reason: string;
}

export async function logFloodIncident(
  me: UserProfile,
  input: LogFloodIncidentInput,
): Promise<string | null> {
  const id = generateDocId('inc');
  const sourceGroup = buildClientSourceGroup(me.domain, me.stationLabel);
  const clientInfo = getCompactClientInfo();
  const safeRole =
    me.role === 'super_admin' ? 'super_admin' : me.role === 'teacher' ? 'teacher' : 'student';

  try {
    await setDoc(doc(db, 'floodIncidents', id), {
      id,
      type: input.type,
      severity: input.severity,
      uid: me.uid,
      userName: sanitizeText(me.displayName, LIMITS.DISPLAY_NAME_MAX) || me.orgHandle,
      userHandle: me.orgHandle,
      userRole: safeRole,
      roomId: sanitizeText(input.roomId || '', LIMITS.ID_MAX),
      action: input.action,
      sourceGroup,
      clientInfo,
      requestsInWindow: Math.max(0, Math.min(10000, Math.round(input.requestsInWindow))),
      windowSeconds: Math.max(1, Math.min(3600, Math.round(input.windowSeconds))),
      suspendedUntilMs: Math.max(0, Math.round(input.suspendedUntilMs ?? 0)),
      blockedUntilMs: Math.max(0, Math.round(input.blockedUntilMs ?? 0)),
      reason: sanitizeText(input.reason, LIMITS.INCIDENT_REASON_MAX) || 'זוהתה חריגת קצב או הצפה',
      status: 'new',
      createdAt: serverTimestamp(),
      reviewedBy: '',
      reviewedAt: serverTimestamp(),
    });
    return id;
  } catch {
    // Do not interrupt UX or amplify errors if incident logging transiently fails
    return null;
  }
}

export async function applyRemoteUserSuspension(
  me: UserProfile,
  suspendedUntilMs: number,
): Promise<void> {
  const rateLimitRef = doc(db, 'rateLimits', me.uid);
  const targetMs = Math.max(Date.now() + 58_000, Math.min(suspendedUntilMs, Date.now() + 62_000));
  try {
    const snap = await getDoc(rateLimitRef).catch(() => null);
    if (snap && snap.exists()) {
      const existing = snap.data() as Partial<UserRateLimitDoc>;
      const nextCount = Math.min(10000, (existing.violationCount ?? 0) + 1);
      await updateDoc(rateLimitRef, {
        suspendedUntil: Timestamp.fromMillis(targetMs),
        lastActionType: 'suspension',
        violationCount: nextCount,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(rateLimitRef, {
        uid: me.uid,
        lastActionAt: serverTimestamp(),
        suspendedUntil: Timestamp.fromMillis(targetMs),
        lastActionType: 'suspension',
        violationCount: 1,
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Local suspension remains enforced immediately even if offline/throttled
  }
}

export async function liftUserSuspension(uid: string): Promise<void> {
  const path = `rateLimits/${uid}`;
  try {
    await updateDoc(doc(db, 'rateLimits', uid), {
      suspendedUntil: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function triggerGatewayBlock(
  me: UserProfile,
  reason: string,
  incidentCountInWindow: number,
  blockMs: number = ANTI_FLOOD_LIMITS.GATEWAY_BLOCK_MS,
): Promise<number> {
  const safeDuration = Math.max(60_000, Math.min(blockMs, 600_000));
  const blockedUntilMs = Date.now() + safeDuration;
  const sourceGroup = buildClientSourceGroup(me.domain, me.stationLabel);
  const safeReason = sanitizeText(reason, LIMITS.INCIDENT_REASON_MAX) || 'זוהתה הצפת בקשות מבוא';
  saveLocalGatewayBlock(blockedUntilMs, safeReason, sourceGroup);

  try {
    await setDoc(doc(db, 'systemProtection', 'gateway'), {
      blocked: true,
      blockedUntil: Timestamp.fromMillis(blockedUntilMs),
      reason: safeReason,
      sourceGroup,
      incidentCountInWindow: Math.max(4, Math.min(10000, Math.round(incidentCountInWindow))),
      triggeredBy: me.uid,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Local gateway block remains active immediately; cooldown prevents malicious re-triggers
  }
  return blockedUntilMs;
}

export async function clearGatewayBlock(me: UserProfile): Promise<void> {
  const sourceGroup = buildClientSourceGroup(me.domain, me.stationLabel);
  saveLocalGatewayBlock(0, '', '');
  const path = 'systemProtection/gateway';
  try {
    await setDoc(doc(db, 'systemProtection', 'gateway'), {
      blocked: false,
      blockedUntil: serverTimestamp(),
      reason: 'שוחרר על ידי צוות חינוכי / מנהל על',
      sourceGroup,
      incidentCountInWindow: 0,
      triggeredBy: me.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markFloodIncidentReviewed(
  me: UserProfile,
  incidentId: string,
): Promise<void> {
  const path = `floodIncidents/${incidentId}`;
  try {
    await updateDoc(doc(db, 'floodIncidents', incidentId), {
      status: 'reviewed',
      reviewedBy: me.uid,
      reviewedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFloodIncident(incidentId: string): Promise<void> {
  const path = `floodIncidents/${incidentId}`;
  try {
    await deleteDoc(doc(db, 'floodIncidents', incidentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CreateCustomSymbolInput {
  word: string;
  niqqudWord?: string;
  emoji: string;
  familyId: string;
}

export async function createCustomSymbol(
  me: UserProfile,
  input: CreateCustomSymbolInput,
): Promise<string> {
  const word = sanitizeText(input.word, LIMITS.CUSTOM_SYMBOL_WORD_MAX);
  const niqqudWord = sanitizeText(input.niqqudWord || '', LIMITS.CUSTOM_SYMBOL_NIQQUD_MAX);
  const emoji = sanitizeText(input.emoji, LIMITS.TOKEN_EMOJI_MAX) || '⭐';
  const familyId = sanitizeText(input.familyId, LIMITS.CUSTOM_SYMBOL_FAMILY_MAX) || 'custom';
  if (!word) {
    throw new Error('יש להזין מילה או ביטוי קצר לסמל.');
  }

  const id = generateDocId('sym');
  const path = `customSymbols/${id}`;
  try {
    await setDoc(doc(db, 'customSymbols', id), {
      id,
      word,
      niqqudWord,
      emoji,
      familyId,
      domain: getTenantDomain(me.domain),
      createdBy: me.uid,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCustomSymbol(symbolId: string): Promise<void> {
  const path = `customSymbols/${symbolId}`;
  try {
    await deleteDoc(doc(db, 'customSymbols', symbolId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function setConversationModeEnabled(
  me: UserProfile,
  enabled: boolean,
): Promise<void> {
  const path = 'appConfig/features';
  try {
    await setDoc(doc(db, 'appConfig', 'features'), {
      conversationEnabled: Boolean(enabled),
      updatedBy: me.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertMyPresence(
  me: UserProfile,
  mode: UserPresenceMode,
  online = true,
): Promise<void> {
  const path = `presence/${me.uid}`;
  const displayName = sanitizeText(me.displayName, LIMITS.DISPLAY_NAME_MAX) || me.orgHandle;
  const stationLabel = sanitizeText(me.stationLabel, LIMITS.STATION_LABEL_MAX);
  try {
    await setDoc(doc(db, 'presence', me.uid), {
      uid: me.uid,
      displayName,
      orgHandle: me.orgHandle,
      domain: me.domain,
      tenantDomain: getTenantDomain(me.domain),
      stationLabel,
      role: me.role,
      mode,
      online,
      lastSeenAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Presence heartbeat skipped:', path, error);
  }
}

export async function markMyPresenceOffline(uid: string): Promise<void> {
  if (!uid) return;
  try {
    await updateDoc(doc(db, 'presence', uid), {
      online: false,
      lastSeenAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal during sign-out or page unload
  }
}
