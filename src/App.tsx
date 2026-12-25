import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WorkspaceShell } from './components/WorkspaceShell';
import { auth, googleProvider, testConnection } from './lib/firebase';
import { isAllowedOrgEmail, normalizeEmail } from './lib/validation';
import { syncUserProfile } from './lib/workspaceService';
import type { UserProfile } from './types';

function WorkspaceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [deniedEmail, setDeniedEmail] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    void testConnection();
  }, []);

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

      const email = user.email ? normalizeEmail(user.email) : '';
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
          setProfile(synced);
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
        setAuthError('התחברות נכשלה. ודא שבחרת חשבון Google ארגוני פעיל ונסה שוב.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOut(auth);
      setProfile(null);
      setDeniedEmail(null);
    } finally {
      setAuthBusy(false);
    }
  };

  if (!authReady || (firebaseUser && !deniedEmail && !profile && !authError)) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-slate-50 flex items-center justify-center p-6"
      >
        <div className="text-center space-y-2.5">
          <img
            src="/logo.png"
            alt="לוגו מאמן תקשורת סמלים"
            className="w-20 h-20 rounded-2xl border border-slate-200/90 bg-white p-1 mx-auto object-contain shadow-xs"
          />
          <div className="text-lg font-bold text-slate-900 font-[var(--font-display)]">
            מאמן תקשורת סמלים
          </div>
          <p className="text-sm text-slate-500">טוען סביבת עבודה ארגונית...</p>
        </div>
      </div>
    );
  }

  if (deniedEmail) {
    return (
      <AuthGate
        mode="denied"
        deniedEmail={deniedEmail}
        authBusy={authBusy}
        authError={authError}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  if (!firebaseUser || !profile) {
    return (
      <AuthGate
        mode="signin"
        authBusy={authBusy}
        authError={authError}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  return (
    <WorkspaceShell
      me={profile}
      userEmail={normalizeEmail(firebaseUser.email || '')}
      onProfileUpdated={setProfile}
      onSignOut={() => void handleSignOut()}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
