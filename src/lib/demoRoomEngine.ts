import { textToTokens } from '../data/symbols';
import type { CustomSymbolDoc, SymbolToken } from '../types';

export type DemoRole = 'teacher' | 'student';

export interface DemoMessage {
  id: string;
  roomCode: string;
  senderId: string;
  senderName: string;
  senderRole: DemoRole;
  text: string;
  tokens: SymbolToken[];
  createdAtMs: number;
  timeLabel: string;
  isSimulated?: boolean;
  flaggedWords?: string[];
  blocked?: boolean;
}

export interface DemoParticipant {
  id: string;
  displayName: string;
  role: DemoRole;
  handRaised: boolean;
  lastSeenAtMs: number;
  isSimulated?: boolean;
}

export type DemoIncidentKind = 'moderation' | 'rate_limit' | 'spam';

export interface DemoIncident {
  id: string;
  kind: DemoIncidentKind;
  senderName: string;
  senderRole: DemoRole;
  reason: string;
  excerpt: string;
  matchedWords: string[];
  createdAtMs: number;
  timeLabel: string;
}

export interface DemoRoomState {
  roomCode: string;
  chatPaused: boolean;
  simPartnerEnabled: boolean;
  updatedAtMs: number;
  messages: DemoMessage[];
  incidents: DemoIncident[];
}

export type DemoChannelPacket =
  | { type: 'sync_state'; state: DemoRoomState; fromTabId: string }
  | { type: 'presence'; participant: DemoParticipant; fromTabId: string }
  | { type: 'ping_presence'; fromTabId: string }
  | { type: 'leave'; participantId: string; fromTabId: string }
  | { type: 'custom_symbols_updated'; symbols: CustomSymbolDoc[]; fromTabId: string }
  | { type: 'reset_room'; fromTabId: string; updatedAtMs: number };

const ROOM_STORAGE_PREFIX = 'kesher_demo_room_v1_';
const CUSTOM_SYMBOLS_KEY = 'kesher_demo_custom_symbols_v1';
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_DEMO_MESSAGES = 80;
const MAX_DEMO_INCIDENTS = 40;
export const DEMO_PRESENCE_TTL_MS = 16_000;
export const DEMO_SIM_BOT_ID = 'demo-sim-partner';
export const DEMO_HABIT_UID = 'demo_local_room';

export function formatDemoTime(ts = Date.now()): string {
  try {
    return new Intl.DateTimeFormat('he-IL', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export function normalizeDemoRoomCode(raw: string | null | undefined): string {
  const cleaned = (raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
  return cleaned;
}

export function generateDemoRoomCode(): string {
  let code = '';
  for (let i = 0; i < 5; i += 1) {
    code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

export function getDemoChannelName(roomCode: string): string {
  return `aac-hebrew-demo-${normalizeDemoRoomCode(roomCode) || 'DEMO1'}`;
}

export function readDemoLaunchParams(): { active: boolean; roomCode: string; role: DemoRole } {
  if (typeof window === 'undefined') {
    return { active: false, roomCode: 'DEMO1', role: 'student' };
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const rawCode = params.get('demo');
    const rawRole = params.get('role');
    const role: DemoRole = rawRole === 'teacher' ? 'teacher' : 'student';
    if (rawCode !== null) {
      const normalized = normalizeDemoRoomCode(rawCode);
      return {
        active: true,
        roomCode: normalized.length >= 3 ? normalized : generateDemoRoomCode(),
        role,
      };
    }
    return { active: false, roomCode: 'DEMO1', role: 'student' };
  } catch {
    return { active: false, roomCode: 'DEMO1', role: 'student' };
  }
}

export function buildDemoRoomUrl(roomCode: string, role: DemoRole): string {
  const normalized = normalizeDemoRoomCode(roomCode) || 'DEMO1';
  if (typeof window === 'undefined') {
    return `./?demo=${encodeURIComponent(normalized)}&role=${role}`;
  }
  const url = new URL(window.location.href);
  url.searchParams.set('demo', normalized);
  url.searchParams.set('role', role);
  url.hash = '';
  return url.toString();
}

export function createEmptyDemoRoomState(roomCode: string): DemoRoomState {
  return {
    roomCode: normalizeDemoRoomCode(roomCode) || 'DEMO1',
    chatPaused: false,
    simPartnerEnabled: true,
    updatedAtMs: Date.now(),
    messages: [],
    incidents: [],
  };
}

export function loadDemoRoomState(roomCode: string): DemoRoomState {
  const normalized = normalizeDemoRoomCode(roomCode) || 'DEMO1';
  try {
    if (typeof localStorage === 'undefined') {
      return createEmptyDemoRoomState(normalized);
    }
    const raw = localStorage.getItem(`${ROOM_STORAGE_PREFIX}${normalized}`);
    if (!raw) return createEmptyDemoRoomState(normalized);
    const parsed = JSON.parse(raw) as Partial<DemoRoomState>;
    const messages = Array.isArray(parsed.messages)
      ? parsed.messages
          .filter(
            (m): m is DemoMessage =>
              Boolean(m) &&
              typeof m.id === 'string' &&
              typeof m.text === 'string' &&
              Array.isArray(m.tokens),
          )
          .slice(-MAX_DEMO_MESSAGES)
      : [];
    const incidents = Array.isArray(parsed.incidents)
      ? parsed.incidents
          .filter((inc): inc is DemoIncident => Boolean(inc) && typeof inc.id === 'string')
          .slice(0, MAX_DEMO_INCIDENTS)
      : [];
    return {
      roomCode: normalized,
      chatPaused: Boolean(parsed.chatPaused),
      simPartnerEnabled:
        typeof parsed.simPartnerEnabled === 'boolean' ? parsed.simPartnerEnabled : true,
      updatedAtMs: typeof parsed.updatedAtMs === 'number' ? parsed.updatedAtMs : Date.now(),
      messages,
      incidents,
    };
  } catch {
    return createEmptyDemoRoomState(normalized);
  }
}

export function saveDemoRoomState(state: DemoRoomState): void {
  const normalized = normalizeDemoRoomCode(state.roomCode) || 'DEMO1';
  try {
    if (typeof localStorage === 'undefined') return;
    const bounded: DemoRoomState = {
      ...state,
      roomCode: normalized,
      messages: state.messages.slice(-MAX_DEMO_MESSAGES),
      incidents: state.incidents.slice(0, MAX_DEMO_INCIDENTS),
    };
    localStorage.setItem(`${ROOM_STORAGE_PREFIX}${normalized}`, JSON.stringify(bounded));
  } catch {
    // Ignore storage quota or restricted-mode errors
  }
}

export function clearDemoRoomState(roomCode: string): DemoRoomState {
  const normalized = normalizeDemoRoomCode(roomCode) || 'DEMO1';
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(`${ROOM_STORAGE_PREFIX}${normalized}`);
    }
  } catch {
    // Ignore storage errors
  }
  return createEmptyDemoRoomState(normalized);
}

export function loadDemoCustomSymbols(): CustomSymbolDoc[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(CUSTOM_SYMBOLS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is CustomSymbolDoc =>
          Boolean(item) && typeof item.id === 'string' && typeof item.word === 'string',
      )
      .slice(0, 60);
  } catch {
    return [];
  }
}

export function saveDemoCustomSymbols(symbols: CustomSymbolDoc[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(CUSTOM_SYMBOLS_KEY, JSON.stringify(symbols.slice(0, 60)));
  } catch {
    // Ignore storage errors
  }
}

export function mergeDemoMessages(
  existing: DemoMessage[],
  incoming: DemoMessage[],
): DemoMessage[] {
  const map = new Map<string, DemoMessage>();
  for (const msg of existing) {
    map.set(msg.id, msg);
  }
  for (const msg of incoming) {
    map.set(msg.id, msg);
  }
  return Array.from(map.values())
    .sort((a, b) => a.createdAtMs - b.createdAtMs)
    .slice(-MAX_DEMO_MESSAGES);
}

export function mergeDemoIncidents(
  existing: DemoIncident[],
  incoming: DemoIncident[],
): DemoIncident[] {
  const map = new Map<string, DemoIncident>();
  for (const inc of existing) {
    map.set(inc.id, inc);
  }
  for (const inc of incoming) {
    map.set(inc.id, inc);
  }
  return Array.from(map.values())
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, MAX_DEMO_INCIDENTS);
}

export function pickSimulatedPartnerReply(
  userText: string,
  senderRole: DemoRole,
): { text: string; tokens: SymbolToken[] } {
  const normalized = userText.replace(/[\u0591-\u05C7]/g, '').trim();

  let replyText = 'תודה שכתבת! אני כאן להקשיב ולעזור.';

  if (/(שלום|היי|בוקר טוב|צהריים טובים|ערב טוב)/.test(normalized)) {
    replyText = senderRole === 'teacher' ? 'שלום! כיף לדבר היום בכיתה' : 'שלום! שמח לדבר איתך';
  } else if (/(עזרה|לעזור|קשה|לא הבנתי|מבולבל)/.test(normalized)) {
    replyText = 'בטח, אני עוזר לך עכשיו ביחד';
  } else if (/(שמח|טוב לי|כיף|מצוין|אהבתי|נהדר)/.test(normalized)) {
    replyText = 'איזה כיף לשמוע! אני שמח גם';
  } else if (/(עצוב|כועס|עייף|כואב|משעמם|פחד)/.test(normalized)) {
    replyText = 'אני מבין אותך. רוצה הפסקה קצת?';
  } else if (/(מים|שתייה|צמא|רעב|לאכול|כריך|חטיף|פרי)/.test(normalized)) {
    replyText = 'בסדר גמור, אפשר לקחת הפסקה קצרה לשתות';
  } else if (/(לשחק|כדור|חצר|ציור|ספר|מוזיקה|מחשב)/.test(normalized)) {
    replyText = 'רעיון נהדר! אפשר לשחק ביחד אחר כך';
  } else if (/(שירותים|הפסקה|שקט)/.test(normalized)) {
    replyText = 'כמובן, אפשר הפסקה ושקט עכשיו';
  } else if (/(תודה|סליחה|בבקשה)/.test(normalized)) {
    replyText = 'בבקשה! שמח תמיד לדבר איתך';
  } else if (/(להתראות|ביי|סיימתי)/.test(normalized)) {
    replyText = 'כל הכבוד! להתראות בשיחה הבאה';
  } else if (/(כן|בטח|הבנתי)/.test(normalized)) {
    replyText = 'מצוין! מה תרצה לעשות עכשיו?';
  } else if (/(לא|רגע)/.test(normalized)) {
    replyText = 'בסדר גמור, יש עוד זמן לחשוב';
  }

  return {
    text: replyText,
    tokens: textToTokens(replyText).slice(0, 14),
  };
}
