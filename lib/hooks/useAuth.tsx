'use client';

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase/client';
import type { Admin } from '@/types';

// ============================================================
// Auth Context Types
// ============================================================

interface AuthContextType {
  user: User | null;
  adminData: Admin | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const defaultCtx: AuthContextType = {
  user: null,
  adminData: null,
  loading: true,
  signOut: async () => {},
};

const AuthContext = createContext<AuthContextType>(defaultCtx);

// ============================================================
// Auth Provider
// ============================================================

export function AuthProvider(props: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [adminData, setAdminData] = useState<Admin | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);

      if (firebaseUser) {
        // Set session cookie for middleware
        firebaseUser.getIdToken().then((token) => {
          const secure = window.location.protocol === 'https:' ? '; Secure' : '';
          document.cookie = `__session=${token}; path=/; max-age=3600; SameSite=Lax${secure}`;
        });

        // Listen to admin document in real-time
        const adminRef = doc(db, 'admins', firebaseUser.uid);
        const unsubscribeAdmin = onSnapshot(
          adminRef,
          (snapshot) => {
            if (snapshot.exists()) {
              const data = snapshot.data();
              setAdminData({ ...data, uid: snapshot.id } as Admin);
            } else {
              setAdminData(null);
            }
            setLoading(false);
          },
          () => {
            setLoading(false);
          }
        );

        return () => unsubscribeAdmin();
      } else {
        setAdminData(null);
        setLoading(false);
        document.cookie = '__session=; path=/; max-age=0';
      }
    });

    return () => unsubscribeAuth();
  }, []);

  const handleSignOut = useCallback(async () => {
    try {
      await firebaseSignOut(auth);
      document.cookie = '__session=; path=/; max-age=0';
      setUser(null);
      setAdminData(null);
      window.location.href = '/login';
    } catch (error) {
      console.error('Error signing out:', error);
    }
  }, []);

  const ctxValue: AuthContextType = {
    user,
    adminData,
    loading,
    signOut: handleSignOut,
  };

  return (
    <AuthContext.Provider value={ctxValue}>
      {props.children}
    </AuthContext.Provider>
  );
}

// ============================================================
// useAuth Hook
// ============================================================

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  return context;
}
