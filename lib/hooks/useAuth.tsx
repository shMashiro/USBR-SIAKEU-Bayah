'use client';

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react';
import { type User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase/client';
import type { Admin } from '@/types';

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

export function AuthProvider(props: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [adminData, setAdminData] = useState<Admin | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchAdminData = useCallback(async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('admins')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) {
        setAdminData(null);
      } else if (data) {
        setAdminData({
          uid: data.id,
          nama: data.nama,
          email: data.email,
          status: data.status,
          photoURL: data.photo_url,
          qrCodeUrl: data.qr_code_url,
          notifikasiSettings: data.notifikasi_settings,
          createdAt: { seconds: new Date(data.created_at).getTime() / 1000 },
          approvedAt: data.approved_at ? { seconds: new Date(data.approved_at).getTime() / 1000 } : null,
        } as unknown as Admin);
      }
    } catch (err) {
      console.error('Error fetching admin data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  // 1. Run auth session check and listen to auth changes ONLY ONCE on mount
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        setUser(session.user);
        fetchAdminData(session.user.id);
      } else {
        setLoading(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) {
        setUser(session.user);
        fetchAdminData(session.user.id);
      } else {
        setUser(null);
        setAdminData(null);
        setLoading(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [fetchAdminData]);

  // 2. Listen to real-time admin changes ONLY when user.id changes
  useEffect(() => {
    if (!user?.id) return;

    const channel = supabase
      .channel(`admin-changes-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'admins',
          filter: `id=eq.${user.id}`,
        },
        (payload) => {
          const data = payload.new as any;
          setAdminData({
            uid: data.id,
            nama: data.nama,
            email: data.email,
            status: data.status,
            photoURL: data.photo_url,
            qrCodeUrl: data.qr_code_url,
            notifikasiSettings: data.notifikasi_settings,
            createdAt: { seconds: new Date(data.created_at).getTime() / 1000 },
            approvedAt: data.approved_at ? { seconds: new Date(data.approved_at).getTime() / 1000 } : null,
          } as unknown as Admin);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

  const handleSignOut = useCallback(async () => {
    try {
      await supabase.auth.signOut();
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

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  return context;
}
