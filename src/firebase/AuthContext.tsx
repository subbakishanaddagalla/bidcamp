import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import type { RoomState } from '../shared/types.ts';
import { isSiteOwnerEmail } from '../shared/owner.ts';
import { auth, googleProvider } from './config.ts';
import {
  ensureUserProfileAndPrivateAccount,
  fetchUserProfileAndResults,
  recordCompletedAuction,
  updateProfilePreferences,
  type CareerAuctionResult,
  type CareerProfile,
} from './careerService.ts';

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  isSiteOwner: boolean;
  profile: CareerProfile | null;
  results: CareerAuctionResult[];
  profileLoading: boolean;
  authBusy: boolean;
  authError: string | null;
  getIdToken: () => Promise<string | null>;
  signInWithGoogle: (fallbackName?: string) => Promise<boolean>;
  signOutUser: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updatePreferences: (patch: { displayName?: string; isPublic?: boolean }) => Promise<void>;
  recordAuction: (room: RoomState, sessionId: string) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const FirebaseAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<CareerProfile | null>(null);
  const [results, setResults] = useState<CareerAuctionResult[]>([]);
  const [profileLoading, setProfileLoading] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadForUser = useCallback(async (u: User) => {
    setProfileLoading(true);
    try {
      await ensureUserProfileAndPrivateAccount(u);
      const data = await fetchUserProfileAndResults(u.uid);
      setProfile(data.profile);
      setResults(data.results);
    } catch (err) {
      console.error('Could not load career profile:', err);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void loadForUser(nextUser);
      } else {
        setProfile(null);
        setResults([]);
        setProfileLoading(false);
      }
    });
    return unsubscribe;
  }, [loadForUser]);

  const signInWithGoogle = useCallback(async (fallbackName?: string): Promise<boolean> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        await ensureUserProfileAndPrivateAccount(cred.user, fallbackName);
        const data = await fetchUserProfileAndResults(cred.user.uid);
        setProfile(data.profile);
        setResults(data.results);
      }
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (!msg.includes('popup-closed-by-user') && !msg.includes('cancelled-popup-request')) {
        setAuthError('Could not complete Google sign-in. Please try again.');
      }
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      setProfile(null);
      setResults([]);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    setProfileLoading(true);
    try {
      const data = await fetchUserProfileAndResults(auth.currentUser.uid);
      setProfile(data.profile);
      setResults(data.results);
    } catch (err) {
      console.error('Could not refresh profile:', err);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  const updatePreferences = useCallback(
    async (patch: { displayName?: string; isPublic?: boolean }) => {
      if (!auth.currentUser) return;
      await updateProfilePreferences(auth.currentUser.uid, patch);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              displayName:
                patch.displayName !== undefined
                  ? patch.displayName.trim().slice(0, 32) || prev.displayName
                  : prev.displayName,
              isPublic: patch.isPublic !== undefined ? patch.isPublic : prev.isPublic,
            }
          : prev
      );
    },
    []
  );

  const recordAuction = useCallback(
    async (room: RoomState, sessionId: string): Promise<boolean> => {
      const current = auth.currentUser;
      if (!current) return false;
      try {
        const outcome = await recordCompletedAuction(current, room, sessionId);
        if (outcome.profile) {
          setProfile(outcome.profile);
        }
        if (outcome.recorded) {
          const data = await fetchUserProfileAndResults(current.uid);
          setProfile(data.profile);
          setResults(data.results);
        }
        return outcome.recorded;
      } catch (err) {
        console.error('Could not record completed auction:', err);
        return false;
      }
    },
    []
  );

  const isSiteOwner = isSiteOwnerEmail(user?.email, user?.emailVerified);

  const getIdToken = useCallback(async (): Promise<string | null> => {
    if (!auth.currentUser) return null;
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        user,
        isSiteOwner,
        profile,
        results,
        profileLoading,
        authBusy,
        authError,
        getIdToken,
        signInWithGoogle,
        signOutUser,
        refreshProfile,
        updatePreferences,
        recordAuction,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useFirebaseAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth must be used inside FirebaseAuthProvider');
  }
  return ctx;
}
