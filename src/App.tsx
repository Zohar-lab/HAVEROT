import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AuthGate } from './components/AuthGate';
import { DemoWorkspace } from './components/DemoWorkspace';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FloatingSpeechController } from './components/FloatingSpeechController';
import { PracticeWorkspace } from './components/PracticeWorkspace';
import {
  hasAcceptedTerms,
  markTermsAccepted,
  TERMS_VERSION,
  TermsOfUseModal,
} from './components/TermsOfUseModal';
import { WorkspaceShell } from './components/WorkspaceShell';
import { stopSpeech } from './hooks/useHebrewSpeech';
import { useRemoteConversationEnabled } from './hooks/useRemoteConversationEnabled';
import { readDemoLaunchParams, type DemoRole } from './lib/demoRoomEngine';
import { auth, googleProvider, testConnection } from './lib/firebase';
import { isAllowedOrgEmail } from './lib/validation';
import {
  acceptUserTerms,
  getAuthenticatedOrgEmail,
  isStaffRole,
  syncUserProfile,
} from './lib/workspaceService';
import type { UserProfile } from './types';

function isEmbedKeyboardRoute(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('embed') === 'keyboard';
  } catch {
    return false;
  }
}

function WorkspaceApp() {
  const { conversationEnabled } = useRemoteConversationEnabled();
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [deniedEmail, setDeniedEmail] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [openTeacherReqAfterAuth, setOpenTeacherReqAfterAuth] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [practiceOpen, setPracticeOpen] = useState(true);
  const [initialDemo] = useState(() => readDemoLaunchParams());
  const [demoOpen, setDemoOpen] = useState(initialDemo.active);
  const [demoRoomCode, setDemoRoomCode] = useState(initialDemo.roomCode);
  const [demoRole, setDemoRole] = useState<DemoRole>(initialDemo.role);

  useEffect(() => {
    void testConnection();
  }, []);

  // Ensure visitors offline or on networks blocking Firebase can enter Practice mode quickly
  useEffect(() => {
    if (authReady) return undefined;
    const timeoutId = window.setTimeout(() => {
      setAuthReady(true);
    }, 4_000);
    return () => window.clearTimeout(timeoutId);
  }, [authReady]);

  // If Conversation Mode is disabled remotely while viewing Demo or Auth gateway, return to Practice Mode
  useEffect(() => {
    if (!conversationEnabled) {
      setDemoOpen(false);
    }
  }, [conversationEnabled]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthError(null);

      if (!user) {
        setProfile(null);
        setDeniedEmail(null);
        setAuthReady(true);
        return;
      }

      const email = getAuthenticatedOrgEmail(user);
      if (!user.emailVerified || !isAllowedOrgEmail(email)) {
        setProfile(null);
        setDeniedEmail(email || null);
        setAuthReady(true);
        return;
      }

      setDeniedEmail(null);
      void (async () => {
        try {
          const synced = await syncUserProfile(user);
          const acceptedRemote = synced.termsAcceptedVersion === TERMS_VERSION;
          const acceptedLocal = hasAcceptedTerms(synced.uid, synced.role);
          const accepted = acceptedRemote || acceptedLocal;

          if (acceptedRemote) {
            markTermsAccepted(synced.uid, synced.role);
          } else if (acceptedLocal) {
            // Migrate prior local approval to Firestore so it persists across devices
            void acceptUserTerms(synced.uid, TERMS_VERSION).catch((err) => {
              console.warn('Could not sync terms acceptance to Firestore:', err);
            });
            synced.termsAcceptedVersion = TERMS_VERSION;
          }

          setProfile(synced);
          setTermsAccepted(accepted);
          setDemoOpen(false);
        } catch (err) {
          setAuthError(
            err instanceof Error ? err.message : 'לא ניתן היה לטעון את הפרופיל הארגוני.',
          );
          setProfile(null);
        } finally {
          setAuthReady(true);
        }
      })();
    });

    return unsubscribe;
  }, []);

  const handleSignIn = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user')) {
        // User intentionally closed sign-in popup
      } else if (msg.includes('popup-blocked')) {
        setAuthError('הדפדפן חסם את חלון ההתחברות. אפשר חלונות קופצים ונסה שוב.');
      } else {
        setAuthError('התחברות נכשלה. ודא שבחרת חשבון רשום ופעיל בדפדפן ונסה שוב.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    stopSpeech();
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOut(auth);
      setProfile(null);
      setDeniedEmail(null);
      setTermsAccepted(false);
      setPracticeOpen(true);
    } finally {
      setAuthBusy(false);
    }
  };

  // Local Demo Mode ("שיח סמלים") is available only when Conversation Mode is enabled remotely
  if (demoOpen && conversationEnabled) {
    return (
      <DemoWorkspace
        initialRoomCode={demoRoomCode}
        initialRole={demoRole}
        onBack={() => {
          setDemoOpen(false);
          setPracticeOpen(true);
        }}
        onOpenPractice={() => {
          setDemoOpen(false);
          setPracticeOpen(true);
        }}
        onSignIn={() => {
          setDemoOpen(false);
          void handleSignIn();
        }}
      />
    );
  }

  if (!authReady || (firebaseUser && !deniedEmail && !profile && !authError)) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-slate-50 flex items-center justify-center p-6"
      >
        <div className="text-center space-y-2.5">
          <img
            src="./logo.png"
            alt="לוגו חברימ.ות"
            className="w-20 h-20 rounded-2xl border border-slate-200/90 bg-white p-1 mx-auto object-contain shadow-xs"
          />
          <div className="brand-wordmark text-2xl font-bold text-slate-900 leading-tight">
            חברימ<span className="text-[#2571AD]">.</span>ות
          </div>
          <div className="text-sm font-medium text-[#2571AD] -mt-1">
            מאמן תקשורת חליפית
          </div>
          <p className="text-sm text-slate-500">טוען סביבת אימון...</p>
          <button
            type="button"
            onClick={() => {
              setAuthReady(true);
              setPracticeOpen(true);
            }}
            className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EFF8F3] hover:bg-[#dff2e7] border border-[#C5E4D3] text-[#18442D] text-xs font-semibold cursor-pointer transition-colors"
          >
            פתח מצב אימון מיד
          </button>
        </div>
      </div>
    );
  }

  if (practiceOpen && (!firebaseUser || !profile || deniedEmail)) {
    return (
      <PracticeWorkspace
        mode="guest"
        defaultNiqqud
        conversationEnabled={conversationEnabled}
        onBack={() => setPracticeOpen(true)}
        onSwitchToChat={
          conversationEnabled
            ? () => {
                setPracticeOpen(false);
              }
            : undefined
        }
        onSignIn={() => void handleSignIn()}
      />
    );
  }

  if (deniedEmail) {
    return (
      <AuthGate
        mode="denied"
        deniedEmail={deniedEmail}
        authBusy={authBusy}
        authError={authError}
        conversationEnabled={conversationEnabled}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
        onOpenPractice={() => setPracticeOpen(true)}
        onOpenDemo={
          conversationEnabled
            ? () => {
                setDemoRoomCode('DEMO1');
                setDemoRole('student');
                setDemoOpen(true);
              }
            : undefined
        }
      />
    );
  }

  if (!firebaseUser || !profile) {
    return (
      <AuthGate
        mode="signin"
        authBusy={authBusy}
        authError={authError}
        conversationEnabled={conversationEnabled}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
        onOpenPractice={() => setPracticeOpen(true)}
        onOpenDemo={
          conversationEnabled
            ? () => {
                setDemoRoomCode('DEMO1');
                setDemoRole('student');
                setDemoOpen(true);
              }
            : undefined
        }
        onRequestTeacherAccess={() => {
          setOpenTeacherReqAfterAuth(true);
          void handleSignIn();
        }}
      />
    );
  }

  if (!termsAccepted) {
    return (
      <TermsOfUseModal
        open
        mode="gate"
        isStaff={isStaffRole(profile.role)}
        preferTeacher={openTeacherReqAfterAuth}
        displayName={profile.displayName}
        onAccept={() => {
          markTermsAccepted(profile.uid, profile.role);
          setTermsAccepted(true);
          setProfile((prev) =>
            prev ? { ...prev, termsAcceptedVersion: TERMS_VERSION } : prev,
          );
          void acceptUserTerms(profile.uid, TERMS_VERSION).catch((err) => {
            console.warn('Could not persist terms acceptance to Firestore:', err);
          });
        }}
        onDecline={() => void handleSignOut()}
      />
    );
  }

  return (
    <WorkspaceShell
      me={profile}
      userEmail={getAuthenticatedOrgEmail(firebaseUser)}
      conversationEnabled={conversationEnabled}
      initialOpenTeacherRequest={openTeacherReqAfterAuth}
      onTeacherRequestOpened={() => setOpenTeacherReqAfterAuth(false)}
      onProfileUpdated={setProfile}
      onSignOut={() => void handleSignOut()}
    />
  );
}

export default function App() {
  const [embedKeyboardMode] = useState(() => isEmbedKeyboardRoute());
  return (
    <ErrorBoundary>
      {embedKeyboardMode ? (
        <PracticeWorkspace
          mode="guest"
          embedKeyboard
          defaultNiqqud
          onBack={() => {}}
        />
      ) : (
        <WorkspaceApp />
      )}
      <FloatingSpeechController />
    </ErrorBoundary>
  );
}
