import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { User } from '../types';

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  user: User | null;
  isAuthReady: boolean;
  isAdmin: boolean;
  isSigningIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  setActiveDisplayUser: (u: User) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function computeInitials(name: string, email: string): string {
  const source = (name || email || 'PT').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setFirebaseUser(null);
        setUser(null);
        setIsAdmin(false);
        setIsAuthReady(true);
        return;
      }

      setFirebaseUser(fbUser);
      const email = fbUser.email || '';
      const displayName = fbUser.displayName || email.split('@')[0] || 'User';
      const initials = computeInitials(displayName, email);
      const isBootstrapAdmin =
        fbUser.emailVerified && email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

      const userRef = doc(db, 'users', fbUser.uid);
      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          const role = isBootstrapAdmin ? 'Admin' : 'Plant Planner';
          await setDoc(userRef, {
            uid: fbUser.uid,
            name: displayName,
            email,
            initials,
            role,
            department: isBootstrapAdmin ? 'IT & Systems Management' : 'Operations',
            status: 'Active',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          if (isBootstrapAdmin) {
            await setDoc(doc(db, 'admins', fbUser.uid), {
              uid: fbUser.uid,
              email,
              createdAt: serverTimestamp(),
            });
          }

          setUser({ name: displayName, email, role, initials });
          setIsAdmin(isBootstrapAdmin);
        } else {
          const data = snap.data();
          const role = (data.role as string) || (isBootstrapAdmin ? 'Admin' : 'Plant Planner');
          setUser({
            name: (data.name as string) || displayName,
            email: (data.email as string) || email,
            role,
            initials: (data.initials as string) || initials,
          });
          setIsAdmin(isBootstrapAdmin || role === 'Admin');
        }
      } catch (err) {
        console.error('Failed to sync user profile:', err);
        if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
          handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
        }
        setUser({
          name: displayName,
          email,
          role: isBootstrapAdmin ? 'Admin' : 'Plant Planner',
          initials,
        });
        setIsAdmin(isBootstrapAdmin);
      } finally {
        setIsAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      const msg = err?.message || 'Google Sign-In failed. Please try again.';
      setAuthError(msg);
    } finally {
      setIsSigningIn(false);
    }
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        user,
        isAuthReady,
        isAdmin,
        isSigningIn,
        authError,
        signInWithGoogle,
        signOut,
        setActiveDisplayUser: setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
