import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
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
import { db, handleFirestoreError, OperationType } from './firebase';
import { normalizeWordEntry } from './moderation';
import {
  buildDirectRoomId,
  extractOrgIdentity,
  isAllowedOrgEmail,
  LIMITS,
  normalizeEmail,
  PHONE_REGEX,
  sanitizeStationCode,
  sanitizeText,
  SUPER_ADMIN_EMAIL,
} from './validation';
import type {
  DeliveryMode,
  EmailDirectoryEntry,
  FeedbackCategory,
  FeedbackSource,
  RoomDoc,
  RoomMemberDoc,
  RoomStatus,
  SignalKind,
  StationCodeDoc,
  SymbolToken,
  TeacherRequestDoc,
  UserProfile,
  UserRole,
} from '../types';

const DEFAULT_STATION_STORAGE_KEY = 'kesher_haifa_station_label';

export function isStaffRole(role: UserRole): boolean {
  return role === 'super_admin' || role === 'teacher';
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

async function resolveUserRole(user: User, email: string, emailHash: string): Promise<UserRole> {
  if (normalizeEmail(email) === SUPER_ADMIN_EMAIL) {
    return 'super_admin';
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    if (adminSnap.exists()) return 'super_admin';
  } catch {
    // Ignore if absent
  }
  try {
    const teacherSnap = await getDoc(doc(db, 'teachers', emailHash));
    if (teacherSnap.exists()) return 'teacher';
  } catch {
    // Ignore if not a teacher
  }
  return 'student';
}

export async function syncUserProfile(user: User): Promise<UserProfile> {
  const email = user.email ? normalizeEmail(user.email) : '';
  if (!isAllowedOrgEmail(email)) {
    throw new Error('כתובת האימייל אינה שייכת לדומיין הארגוני (@edu-haifa.org / @edu-haifa.org.il).');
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

export async function findPeerByOrgEmail(rawEmail: string): Promise<EmailDirectoryEntry | null> {
  const normalized = normalizeEmail(rawEmail);
  if (!isAllowedOrgEmail(normalized)) {
    throw new Error('יש להזין כתובת ארגונית תקינה בפורמט name@edu-haifa.org או name@edu-haifa.org.il');
  }
  const emailHash = await sha256Email(normalized);
  const path = `emailDirectory/${emailHash}`;
  try {
    const snap = await getDoc(doc(db, 'emailDirectory', emailHash));
    if (!snap.exists()) return null;
    return snap.data() as EmailDirectoryEntry;
  } catch (error) {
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

  const deterministicId = buildDirectRoomId(me.uid, peer.uid);
  let roomId = deterministicId;

  try {
    const existing = await getDoc(doc(db, 'rooms', deterministicId));
    if (existing.exists()) {
      const existingRoom = existing.data() as RoomDoc;
      if (existingRoom.status !== 'closed' && existingRoom.status !== 'archived') {
        return deterministicId;
      }
      // Previous room was permanently closed & wiped; create a brand-new room ID.
      roomId = generateDocId('dm');
    }

    const roomRef = doc(db, 'rooms', roomId);
    const initialStatus: RoomStatus = isStaffRole(me.role) ? 'active' : 'pending_approval';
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
    return roomId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}`);
  }
}

export async function createLanPairingRoom(
  me: UserProfile,
  customTitle?: string,
): Promise<{ roomId: string; code: string }> {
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
  const initialStatus: RoomStatus = isStaffRole(me.role) ? 'waiting' : 'pending_approval';
  const title =
    sanitizeText(customTitle || `עמדת ${me.stationLabel || me.orgHandle}`, LIMITS.ROOM_TITLE_MAX) ||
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

  const roomRef = doc(db, 'rooms', codeData.roomId);
  const myMemberRef = doc(db, 'rooms', codeData.roomId, 'members', me.uid);

  try {
    const batch = writeBatch(db);
    batch.update(roomRef, {
      participantIds: [codeData.uid, me.uid],
      status: 'active',
      updatedAt: serverTimestamp(),
    });
    batch.set(myMemberRef, {
      uid: me.uid,
      displayName: me.displayName,
      orgHandle: me.orgHandle,
      domain: me.domain,
      stationLabel: me.stationLabel,
      role: 'peer',
      joinedAt: serverTimestamp(),
      lastReadAt: serverTimestamp(),
    });
    await batch.commit();
    return codeData.roomId;
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    const errCode = (error as { code?: string })?.code || '';
    if (errCode === 'permission-denied' || msg.includes('permission')) {
      throw new Error('החדר עדיין ממתין לאישור מורה (או שכבר נסגר / מלא). נסו שוב לאחר אישור המורה.');
    }
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${codeData.roomId}`);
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

  try {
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
    await batch.commit();
    return messageId;
  } catch (error) {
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

export async function addTeacher(
  me: UserProfile,
  rawEmail: string,
  rawDisplayName: string,
): Promise<void> {
  const email = normalizeEmail(rawEmail);
  if (!isAllowedOrgEmail(email)) {
    throw new Error('כתובת המורה חייבת להסתיים ב-@edu-haifa.org או @edu-haifa.org.il');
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

export interface SubmitTeacherRequestInput {
  fullName: string;
  phone: string;
  schoolName: string;
  roleTitle: string;
  notes: string;
}

export async function submitTeacherRequest(
  me: UserProfile,
  rawEmail: string,
  input: SubmitTeacherRequestInput,
): Promise<TeacherRequestDoc> {
  const email = normalizeEmail(rawEmail);
  if (!isAllowedOrgEmail(email)) {
    throw new Error('כתובת האימייל חייבת להיות ארגונית (@edu-haifa.org או @edu-haifa.org.il).');
  }

  const fullName = sanitizeText(input.fullName, LIMITS.DISPLAY_NAME_MAX);
  const phone = sanitizeText(input.phone, LIMITS.PHONE_MAX);
  const schoolName = sanitizeText(input.schoolName, LIMITS.SCHOOL_NAME_MAX);
  const roleTitle = sanitizeText(input.roleTitle, LIMITS.ROLE_TITLE_MAX);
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

export async function approveTeacherRequest(
  me: UserProfile,
  req: TeacherRequestDoc,
): Promise<void> {
  const path = `teacherRequests/${req.emailHash}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'teachers', req.emailHash), {
      emailHash: req.emailHash,
      email: normalizeEmail(req.email),
      displayName: sanitizeText(req.fullName, LIMITS.DISPLAY_NAME_MAX) || req.email.split('@')[0],
      role: 'teacher',
      addedBy: me.uid,
      createdAt: serverTimestamp(),
    });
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
