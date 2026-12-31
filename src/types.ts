import type { Timestamp } from 'firebase/firestore';
import type { AllowedDomain } from './lib/validation';

export type RepositoryRole = 'recommender' | 'editor' | 'domain_editor';
export type RepositoryJoinRole = 'teacher' | RepositoryRole;
export type UserRole = 'super_admin' | 'teacher' | RepositoryRole | 'student';

export interface UserProfile {
  uid: string;
  displayName: string;
  orgHandle: string;
  domain: AllowedDomain;
  stationLabel: string;
  role: UserRole;
  termsAcceptedVersion?: string;
  termsAcceptedAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface EmailDirectoryEntry {
  uid: string;
  displayName: string;
  orgHandle: string;
  domain: AllowedDomain;
  stationLabel: string;
  updatedAt?: Timestamp | null;
}

export interface StationCodeDoc {
  code: string;
  uid: string;
  displayName: string;
  orgHandle: string;
  domain: AllowedDomain;
  stationLabel: string;
  roomId: string;
  createdAt?: Timestamp | null;
}

export interface TeacherDoc {
  emailHash: string;
  email: string;
  displayName: string;
  role: 'teacher';
  addedBy: string;
  createdAt?: Timestamp | null;
}

export type TeacherRequestStatus = 'pending' | 'approved' | 'rejected';

export interface TeacherRequestDoc {
  emailHash: string;
  uid: string;
  email: string;
  fullName: string;
  phone: string;
  schoolName: string;
  roleTitle: string;
  requestedRole?: RepositoryJoinRole;
  requestedDomains?: string[];
  notes: string;
  status: TeacherRequestStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  reviewedBy: string;
  reviewedAt?: Timestamp | null;
}

export interface RepositoryRoleDoc {
  emailHash: string;
  email: string;
  displayName: string;
  role: RepositoryRole;
  domains: string[];
  addedBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type RepositoryContributionKind = 'symbol' | 'social_script' | 'context_board';
export type RepositoryContributionStatus = 'pending' | 'approved' | 'rejected';

export interface RepositoryContributionDoc {
  id: string;
  kind: RepositoryContributionKind;
  domainId: string;
  title: string;
  niqqudText: string;
  emoji: string;
  familyId: string;
  notes: string;
  tenantDomain: string;
  authorUid: string;
  authorName: string;
  authorEmailHash: string;
  status: RepositoryContributionStatus;
  reviewedBy: string;
  reviewerNote: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  reviewedAt?: Timestamp | null;
}

export type FeedbackCategory = 'bug' | 'idea' | 'pedagogy' | 'symbols' | 'other';
export type FeedbackSource = 'about' | 'guide' | 'workspace';
export type FeedbackStatus = 'new' | 'reviewed';

export interface TeacherFeedbackDoc {
  id: string;
  uid: string;
  senderName: string;
  senderHandle: string;
  senderRole: 'super_admin' | 'teacher';
  category: FeedbackCategory;
  rating: number;
  subject: string;
  message: string;
  source: FeedbackSource;
  status: FeedbackStatus;
  createdAt?: Timestamp | null;
  reviewedBy: string;
  reviewedAt?: Timestamp | null;
}

export interface ModerationConfigDoc {
  words: string[];
  blockSending: boolean;
  updatedBy: string;
  updatedAt?: Timestamp | null;
}

export interface ModerationAlertDoc {
  id: string;
  roomId: string;
  roomTitle: string;
  senderId: string;
  senderName: string;
  senderHandle: string;
  matchedWords: string[];
  excerpt: string;
  status: 'new' | 'handled';
  blocked: boolean;
  createdAt?: Timestamp | null;
  handledBy: string;
  handledAt?: Timestamp | null;
}

export type RoomType = 'direct' | 'lan_pair';
export type RoomStatus = 'pending_approval' | 'waiting' | 'active' | 'closed' | 'archived';

export interface RoomDoc {
  roomId: string;
  type: RoomType;
  title: string;
  createdBy: string;
  participantIds: string[];
  lastMessageText: string;
  lastMessageSenderId: string;
  status: RoomStatus;
  stationCode: string;
  domain?: string;
  chatPaused?: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  lastMessageAt?: Timestamp | null;
}

export interface RoomMemberDoc {
  uid: string;
  displayName: string;
  orgHandle: string;
  domain: AllowedDomain;
  stationLabel: string;
  role: 'owner' | 'peer';
  joinedAt?: Timestamp | null;
  lastReadAt?: Timestamp | null;
  e2eePublicKey?: string;
  handRaised?: boolean;
}

export type DeliveryMode = 'cloud' | 'lan_p2p';

export interface SymbolToken {
  word: string;
  emoji: string;
}

export interface EncryptedPayload {
  text: string;
  tokens: SymbolToken[];
}

export interface MessageDoc {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderHandle: string;
  deliveryMode: DeliveryMode;
  encryption: 'aes-gcm-256';
  ciphertext: string;
  iv: string;
  createdAt?: Timestamp | null;
}

export interface DecryptedMessage extends MessageDoc {
  text: string;
  tokens: SymbolToken[];
  decryptFailed?: boolean;
}

export type SignalKind = 'offer' | 'answer' | 'candidate' | 'hangup';

export interface SignalDoc {
  id: string;
  roomId: string;
  senderId: string;
  targetId: string;
  kind: SignalKind;
  payload: string;
  createdAt?: Timestamp | null;
}

export type P2PStatus = 'idle' | 'connecting' | 'connected' | 'unavailable';

export interface P2PDirectPacket {
  type: 'ping' | 'pong' | 'typing' | 'message_hint';
  ts: number;
  messageId?: string;
}

export type RateLimitActionType =
  | 'message'
  | 'room_create'
  | 'room_join'
  | 'feedback'
  | 'teacher_request'
  | 'suspension';

export interface UserRateLimitDoc {
  uid: string;
  lastActionAt?: Timestamp | null;
  suspendedUntil?: Timestamp | null;
  lastActionType: RateLimitActionType;
  violationCount: number;
  updatedAt?: Timestamp | null;
}

export interface GatewayProtectionDoc {
  blocked: boolean;
  blockedUntil?: Timestamp | null;
  reason: string;
  sourceGroup: string;
  incidentCountInWindow: number;
  triggeredBy: string;
  updatedAt?: Timestamp | null;
}

export type FloodIncidentType =
  | 'rate_limit'
  | 'char_spam'
  | 'enter_flood'
  | 'user_suspension'
  | 'gateway_flood_block';

export type FloodIncidentSeverity = 'warning' | 'high' | 'critical';

export type FloodIncidentAction =
  | 'message'
  | 'room_create'
  | 'room_join'
  | 'enter_key'
  | 'text_input'
  | 'feedback'
  | 'teacher_request'
  | 'gateway';

export interface FloodIncidentDoc {
  id: string;
  type: FloodIncidentType;
  severity: FloodIncidentSeverity;
  uid: string;
  userName: string;
  userHandle: string;
  userRole: UserRole;
  roomId: string;
  action: FloodIncidentAction;
  sourceGroup: string;
  clientInfo: string;
  requestsInWindow: number;
  windowSeconds: number;
  suspendedUntilMs: number;
  blockedUntilMs: number;
  reason: string;
  status: 'new' | 'reviewed';
  createdAt?: Timestamp | null;
  reviewedBy: string;
  reviewedAt?: Timestamp | null;
}

export interface CustomSymbolDoc {
  id: string;
  word: string;
  niqqudWord: string;
  emoji: string;
  familyId: string;
  domain: string;
  createdBy: string;
  createdAt?: Timestamp | null;
}

export interface AppFeatureConfigDoc {
  conversationEnabled: boolean;
  updatedBy: string;
  updatedAt?: Timestamp | null;
}

export type UserPresenceMode = 'practice' | 'chat';

export interface UserPresenceDoc {
  uid: string;
  displayName: string;
  orgHandle: string;
  domain: AllowedDomain;
  tenantDomain: string;
  stationLabel: string;
  role: UserRole;
  mode: UserPresenceMode;
  online: boolean;
  lastSeenAt?: Timestamp | null;
}

export interface ClassroomDoc {
  classId: string;
  name: string;
  classCode: string;
  teacherUid: string;
  teacherName: string;
  teacherHandle: string;
  domain: AllowedDomain;
  tenantDomain: string;
  active: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ClassCodeDoc {
  code: string;
  classId: string;
  className: string;
  teacherUid: string;
  teacherName: string;
  domain: AllowedDomain;
  tenantDomain: string;
  createdAt?: Timestamp | null;
}

export type ClassEnrollmentStatus = 'pending' | 'approved' | 'rejected';

export interface ClassEnrollmentDoc {
  id: string;
  classId: string;
  className: string;
  classCode: string;
  teacherUid: string;
  uid: string;
  displayName: string;
  orgHandle: string;
  domain: AllowedDomain;
  tenantDomain: string;
  stationLabel: string;
  status: ClassEnrollmentStatus;
  reviewedBy: string;
  requestedAt?: Timestamp | null;
  reviewedAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type LoginLogEventType =
  | 'app_signin'
  | 'app_signout'
  | 'class_join_request'
  | 'class_approved'
  | 'class_rejected'
  | 'conversation_opened';

export interface LoginLogDoc {
  id: string;
  eventType: LoginLogEventType;
  actorUid: string;
  actorName: string;
  actorHandle: string;
  actorRole: UserRole;
  domain: AllowedDomain;
  tenantDomain: string;
  stationLabel: string;
  classId: string;
  className: string;
  classCode: string;
  targetUid: string;
  targetName: string;
  details: string;
  createdAt?: Timestamp | null;
}
