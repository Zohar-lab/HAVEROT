import { useCallback, useEffect, useState } from 'react';
import type {
  RepositoryContributionKind,
  RepositoryContributionStatus,
  RepositoryJoinRole,
  RepositoryRole,
  UserRole,
} from '../types';
import { LIMITS, REPOSITORY_DOMAIN_IDS, sanitizeText } from './validation';

export interface LocalRepositoryContribution {
  id: string;
  kind: RepositoryContributionKind;
  domainId: string;
  title: string;
  niqqudText: string;
  emoji: string;
  familyId: string;
  notes: string;
  authorName: string;
  status: RepositoryContributionStatus;
  reviewerNote: string;
  createdAtMs: number;
}

export interface LocalJoinRequest {
  id: string;
  email: string;
  fullName: string;
  schoolName: string;
  requestedRole: RepositoryJoinRole;
  requestedDomains: string[];
  notes: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAtMs: number;
}

export interface LocalAssignedRole {
  id: string;
  email: string;
  displayName: string;
  role: RepositoryRole;
  domains: string[];
  createdAtMs: number;
}

export interface LocalRepositoryState {
  activeSimulatedRole: UserRole;
  activeSimulatedDomains: string[];
  contributions: LocalRepositoryContribution[];
  joinRequests: LocalJoinRequest[];
  assignedRoles: LocalAssignedRole[];
}

const LOCAL_REPO_STORAGE_KEY = 'kesher_local_repository_portal_v1';
const LOCAL_REPO_EVENT = 'kesher-local-repo-updated';

const SEED_CONTRIBUTIONS: LocalRepositoryContribution[] = [
  {
    id: 'local-seed-1',
    kind: 'symbol',
    domainId: 'regulation',
    title: 'אוזניות שקט',
    niqqudText: 'אָזְנִיּוֹת שֶׁקֶט',
    emoji: '🎧',
    familyId: 'needs',
    notes: 'סמל עזר לוויסות רעש בכיתה',
    authorName: 'צוות מאגר מקומי',
    status: 'approved',
    reviewerNote: '',
    createdAtMs: 1700000000000,
  },
  {
    id: 'local-seed-2',
    kind: 'social_script',
    domainId: 'social_scripts',
    title: 'אפשר לשבת לידך בארוחה?',
    niqqudText: 'אֶפְשָׁר לָשֶׁבֶת לְיָדְךָ בָּאֲרוּחָה?',
    emoji: '🥪',
    familyId: 'people',
    notes: 'פנייה חברתית להפסקת אוכל',
    authorName: 'צוות מאגר מקומי',
    status: 'approved',
    reviewerNote: '',
    createdAtMs: 1700000001000,
  },
  {
    id: 'local-seed-3',
    kind: 'context_board',
    domainId: 'recess',
    title: 'התור שלי במגלשה מתקרב',
    niqqudText: 'הַתּוֹר שֶׁלִּי בַּמִּגְלָשָׁה מִתְקָרֵב',
    emoji: '🛝',
    familyId: 'actions',
    notes: 'משפט הקשר לחצר',
    authorName: 'צוות מאגר מקומי',
    status: 'approved',
    reviewerNote: '',
    createdAtMs: 1700000002000,
  },
];

const DEFAULT_STATE: LocalRepositoryState = {
  activeSimulatedRole: 'super_admin',
  activeSimulatedDomains: ['feelings', 'classroom'],
  contributions: SEED_CONTRIBUTIONS,
  joinRequests: [],
  assignedRoles: [],
};

export function loadLocalRepositoryState(): LocalRepositoryState {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_STATE;
    const raw = localStorage.getItem(LOCAL_REPO_STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<LocalRepositoryState>;
    return {
      activeSimulatedRole: parsed.activeSimulatedRole || 'super_admin',
      activeSimulatedDomains: Array.isArray(parsed.activeSimulatedDomains)
        ? parsed.activeSimulatedDomains
        : DEFAULT_STATE.activeSimulatedDomains,
      contributions: Array.isArray(parsed.contributions)
        ? parsed.contributions
        : SEED_CONTRIBUTIONS,
      joinRequests: Array.isArray(parsed.joinRequests) ? parsed.joinRequests : [],
      assignedRoles: Array.isArray(parsed.assignedRoles) ? parsed.assignedRoles : [],
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function saveLocalRepositoryState(next: LocalRepositoryState): void {
  try {
    localStorage.setItem(LOCAL_REPO_STORAGE_KEY, JSON.stringify(next));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(LOCAL_REPO_EVENT));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function sanitizeLocalDomains(domains: string[]): string[] {
  return Array.from(
    new Set(
      domains.filter((d) => REPOSITORY_DOMAIN_IDS.includes(d)),
    ),
  ).slice(0, LIMITS.REPOSITORY_DOMAINS_MAX);
}

export function useLocalRepositoryStore() {
  const [state, setState] = useState<LocalRepositoryState>(loadLocalRepositoryState);

  useEffect(() => {
    const sync = () => setState(loadLocalRepositoryState());
    window.addEventListener(LOCAL_REPO_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(LOCAL_REPO_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const updateState = useCallback((updater: (prev: LocalRepositoryState) => LocalRepositoryState) => {
    const current = loadLocalRepositoryState();
    const next = updater(current);
    saveLocalRepositoryState(next);
    setState(next);
  }, []);

  const setSimulatedRole = useCallback(
    (role: UserRole, domains?: string[]) => {
      updateState((prev) => ({
        ...prev,
        activeSimulatedRole: role,
        activeSimulatedDomains: domains ? sanitizeLocalDomains(domains) : prev.activeSimulatedDomains,
      }));
    },
    [updateState],
  );

  const addContribution = useCallback(
    (input: {
      kind: RepositoryContributionKind;
      domainId: string;
      title: string;
      niqqudText?: string;
      emoji: string;
      familyId?: string;
      notes?: string;
      authorName?: string;
    }) => {
      const title = sanitizeText(input.title, LIMITS.CONTRIB_TITLE_MAX);
      if (!title) return;
      const item: LocalRepositoryContribution = {
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: input.kind,
        domainId: REPOSITORY_DOMAIN_IDS.includes(input.domainId) ? input.domainId : 'classroom',
        title,
        niqqudText: sanitizeText(input.niqqudText || title, LIMITS.CONTRIB_NIQQUD_MAX) || title,
        emoji: sanitizeText(input.emoji || '⭐', LIMITS.TOKEN_EMOJI_MAX) || '⭐',
        familyId: sanitizeText(input.familyId || 'custom', LIMITS.CUSTOM_SYMBOL_FAMILY_MAX) || 'custom',
        notes: sanitizeText(input.notes || '', LIMITS.CONTRIB_NOTES_MAX),
        authorName: sanitizeText(input.authorName || 'משתמש הדגמה', LIMITS.DISPLAY_NAME_MAX),
        status: 'pending',
        reviewerNote: '',
        createdAtMs: Date.now(),
      };
      updateState((prev) => ({
        ...prev,
        contributions: [item, ...prev.contributions].slice(0, 120),
      }));
    },
    [updateState],
  );

  const reviewContribution = useCallback(
    (id: string, status: 'approved' | 'rejected', reviewerNote = '') => {
      updateState((prev) => ({
        ...prev,
        contributions: prev.contributions.map((c) =>
          c.id === id ? { ...c, status, reviewerNote: sanitizeText(reviewerNote, 120) } : c,
        ),
      }));
    },
    [updateState],
  );

  const deleteContribution = useCallback(
    (id: string) => {
      updateState((prev) => ({
        ...prev,
        contributions: prev.contributions.filter((c) => c.id !== id),
      }));
    },
    [updateState],
  );

  const submitJoinRequest = useCallback(
    (input: {
      email: string;
      fullName: string;
      schoolName: string;
      requestedRole: RepositoryJoinRole;
      requestedDomains: string[];
      notes: string;
    }) => {
      const req: LocalJoinRequest = {
        id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        email: sanitizeText(input.email, LIMITS.EMAIL_MAX),
        fullName: sanitizeText(input.fullName, LIMITS.DISPLAY_NAME_MAX),
        schoolName: sanitizeText(input.schoolName, LIMITS.SCHOOL_NAME_MAX),
        requestedRole: input.requestedRole,
        requestedDomains: sanitizeLocalDomains(input.requestedDomains),
        notes: sanitizeText(input.notes, LIMITS.REQUEST_NOTES_MAX),
        status: 'pending',
        createdAtMs: Date.now(),
      };
      updateState((prev) => ({
        ...prev,
        joinRequests: [req, ...prev.joinRequests].slice(0, 50),
      }));
    },
    [updateState],
  );

  const reviewJoinRequest = useCallback(
    (id: string, status: 'approved' | 'rejected') => {
      updateState((prev) => {
        const target = prev.joinRequests.find((r) => r.id === id);
        let nextAssigned = prev.assignedRoles;
        if (target && status === 'approved' && target.requestedRole !== 'teacher') {
          const filtered = prev.assignedRoles.filter((a) => a.email !== target.email);
          nextAssigned = [
            {
              id: `role-${Date.now()}`,
              email: target.email,
              displayName: target.fullName,
              role: target.requestedRole,
              domains: target.requestedDomains,
              createdAtMs: Date.now(),
            },
            ...filtered,
          ];
        }
        return {
          ...prev,
          joinRequests: prev.joinRequests.map((r) => (r.id === id ? { ...r, status } : r)),
          assignedRoles: nextAssigned,
        };
      });
    },
    [updateState],
  );

  const saveAssignedRole = useCallback(
    (input: { email: string; displayName: string; role: RepositoryRole; domains: string[] }) => {
      const email = sanitizeText(input.email, LIMITS.EMAIL_MAX);
      if (!email) return;
      updateState((prev) => ({
        ...prev,
        assignedRoles: [
          {
            id: `role-${Date.now()}`,
            email,
            displayName: sanitizeText(input.displayName || email, LIMITS.DISPLAY_NAME_MAX),
            role: input.role,
            domains: sanitizeLocalDomains(input.domains),
            createdAtMs: Date.now(),
          },
          ...prev.assignedRoles.filter((a) => a.email !== email),
        ],
      }));
    },
    [updateState],
  );

  const removeAssignedRole = useCallback(
    (id: string) => {
      updateState((prev) => ({
        ...prev,
        assignedRoles: prev.assignedRoles.filter((a) => a.id !== id),
      }));
    },
    [updateState],
  );

  return {
    state,
    setSimulatedRole,
    addContribution,
    reviewContribution,
    deleteContribution,
    submitJoinRequest,
    reviewJoinRequest,
    saveAssignedRole,
    removeAssignedRole,
  };
}
