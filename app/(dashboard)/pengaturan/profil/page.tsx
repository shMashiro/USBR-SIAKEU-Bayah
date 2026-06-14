'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Shield,
  UserCheck,
  UserX,
  UserPlus,
  Mail,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';

import { useAuth } from '@/lib/hooks/useAuth';
import { SkeletonCard } from '@/components/ui/LoadingSkeleton';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import StatusBadge from '@/components/ui/StatusBadge';
import {
  getAdminList,
  approveAdmin,
  deactivateAdmin,
  reactivateAdmin,
} from '@/lib/firebase/services/admin';
import type { Admin } from '@/types';

/* ------------------------------------------------------------------ */
/*  Helpers                                                           */
/* ------------------------------------------------------------------ */

function getInitials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((n) => n.charAt(0).toUpperCase())
    .join('');
}

function sortAdminsByStatus(admins: Admin[]): Admin[] {
  const order: Record<string, number> = { waiting: 0, active: 1, inactive: 2 };
  return [...admins].sort((a, b) => (order[a.status] ?? 3) - (order[b.status] ?? 3));
}

/* ------------------------------------------------------------------ */
/*  Admin avatar component                                            */
/* ------------------------------------------------------------------ */

function AdminAvatar({
  photoURL,
  name,
  size = 'md',
}: {
  photoURL?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizeMap = {
    sm: 'h-9 w-9 text-xs',
    md: 'h-11 w-11 text-sm',
    lg: 'h-20 w-20 text-xl',
  };

  if (photoURL) {
    return (
      <img
        src={photoURL}
        alt={name}
        className={`${sizeMap[size]} rounded-full object-cover ring-2 ring-white shadow-sm`}
        referrerPolicy="no-referrer"
      />
    );
  }

  return (
    <div
      className={`
        ${sizeMap[size]} rounded-full flex items-center justify-center
        bg-gradient-to-br from-[#1e3a5f] to-[#2d5a8e] text-white font-semibold
        ring-2 ring-white shadow-sm
      `}
    >
      {getInitials(name)}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Admin card component                                              */
/* ------------------------------------------------------------------ */

interface AdminCardProps {
  admin: Admin;
  isSelf: boolean;
  actionLoading: string | null;
  onApprove: (uid: string) => void;
  onDeactivate: (admin: Admin) => void;
  onReactivate: (uid: string) => void;
}

function AdminCard({
  admin,
  isSelf,
  actionLoading,
  onApprove,
  onDeactivate,
  onReactivate,
}: AdminCardProps) {
  const isActionLoading = actionLoading === admin.uid;

  return (
    <div
      className={`
        rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-100
        hover:shadow-md transition-all duration-200
        ${isSelf ? 'ring-[#1e3a5f]/20' : ''}
      `}
    >
      <div className="flex items-start gap-4">
        <AdminAvatar name={admin.nama} size="md" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-semibold text-gray-900 truncate">
              {admin.nama}
            </h3>
            {isSelf && (
              <span className="inline-flex items-center rounded-full bg-[#1e3a5f]/10 px-2 py-0.5 text-[10px] font-medium text-[#1e3a5f]">
                Anda
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <Mail size={12} className="text-muted shrink-0" />
            <p className="text-xs text-muted truncate">{admin.email}</p>
          </div>
          <div className="mt-2">
            <StatusBadge status={admin.status} />
          </div>
        </div>
      </div>

      {/* Action buttons */}
      {!isSelf && (
        <div className="mt-4 flex gap-2">
          {admin.status === 'waiting' && (
            <button
              onClick={() => onApprove(admin.uid)}
              disabled={isActionLoading}
              className="
                flex items-center gap-1.5 rounded-lg px-3 py-2
                text-xs font-medium text-white
                bg-green-600 hover:bg-green-700
                active:scale-[0.98] transition-all
                disabled:opacity-50 disabled:cursor-not-allowed
              "
            >
              {isActionLoading ? (
                <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              ) : (
                <UserCheck size={13} />
              )}
              Setujui
            </button>
          )}

          {admin.status === 'active' && (
            <button
              onClick={() => onDeactivate(admin)}
              disabled={isActionLoading}
              className="
                flex items-center gap-1.5 rounded-lg px-3 py-2
                text-xs font-medium text-white
                bg-red-600 hover:bg-red-700
                active:scale-[0.98] transition-all
                disabled:opacity-50 disabled:cursor-not-allowed
              "
            >
              {isActionLoading ? (
                <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              ) : (
                <UserX size={13} />
              )}
              Nonaktifkan
            </button>
          )}

          {admin.status === 'inactive' && (
            <button
              onClick={() => onReactivate(admin.uid)}
              disabled={isActionLoading}
              className="
                flex items-center gap-1.5 rounded-lg px-3 py-2
                text-xs font-medium text-white
                bg-[#1e3a5f] hover:bg-[#162d4a]
                active:scale-[0.98] transition-all
                disabled:opacity-50 disabled:cursor-not-allowed
              "
            >
              {isActionLoading ? (
                <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              ) : (
                <UserPlus size={13} />
              )}
              Aktifkan Kembali
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Page component                                                    */
/* ------------------------------------------------------------------ */

export default function ProfilPage() {
  const { user, adminData, loading: authLoading } = useAuth();
  const [adminList, setAdminList] = useState<Admin[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Deactivate confirmation
  const [deactivateTarget, setDeactivateTarget] = useState<Admin | null>(null);
  const [deactivateLoading, setDeactivateLoading] = useState(false);

  /* Fetch data */
  const fetchData = useCallback(async () => {
    try {
      const list = await getAdminList();
      setAdminList(sortAdminsByStatus(list));
    } catch (err) {
      toast.error('Gagal memuat daftar admin');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  /* Handlers */
  const handleApprove = async (uid: string) => {
    setActionLoading(uid);
    try {
      await approveAdmin(uid);
      toast.success('Admin berhasil disetujui');
      await fetchData();
    } catch (err) {
      toast.error('Gagal menyetujui admin');
      console.error(err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeactivateConfirm = async () => {
    if (!deactivateTarget) return;
    setDeactivateLoading(true);
    try {
      await deactivateAdmin(deactivateTarget.uid);
      toast.success(`Admin "${deactivateTarget.nama}" berhasil dinonaktifkan`);
      setDeactivateTarget(null);
      await fetchData();
    } catch (err) {
      toast.error('Gagal menonaktifkan admin');
      console.error(err);
    } finally {
      setDeactivateLoading(false);
    }
  };

  const handleReactivate = async (uid: string) => {
    setActionLoading(uid);
    try {
      await reactivateAdmin(uid);
      toast.success('Admin berhasil diaktifkan kembali');
      await fetchData();
    } catch (err) {
      toast.error('Gagal mengaktifkan kembali admin');
      console.error(err);
    } finally {
      setActionLoading(null);
    }
  };

  /* Stats */
  const waitingCount = adminList.filter((a) => a.status === 'waiting').length;
  const activeCount = adminList.filter((a) => a.status === 'active').length;
  const inactiveCount = adminList.filter((a) => a.status === 'inactive').length;

  /* Render */
  const isLoading = authLoading || loading;

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Profil & Admin</h1>
        <p className="text-sm text-muted mt-0.5">
          Kelola profil Anda dan daftar administrator sistem
        </p>
      </div>

      {/* Current admin profile */}
      <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-100 overflow-hidden">
        <div className="bg-gradient-to-r from-[#1e3a5f] to-[#2d5a8e] px-6 py-8">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
            {isLoading ? (
              <div className="h-20 w-20 rounded-full bg-white/20 animate-pulse" />
            ) : (
              <AdminAvatar
                photoURL={user?.photoURL}
                name={adminData?.nama || 'Admin'}
                size="lg"
              />
            )}
            <div className="text-center sm:text-left">
              {isLoading ? (
                <div className="space-y-2">
                  <div className="h-6 w-40 rounded bg-white/20 animate-pulse" />
                  <div className="h-4 w-56 rounded bg-white/15 animate-pulse" />
                </div>
              ) : (
                <>
                  <h2 className="text-xl font-bold text-white">
                    {adminData?.nama || '—'}
                  </h2>
                  <div className="flex items-center gap-2 mt-1 justify-center sm:justify-start">
                    <Mail size={14} className="text-white/70" />
                    <p className="text-sm text-white/80">
                      {adminData?.email || user?.email || '—'}
                    </p>
                  </div>
                  <div className="mt-3">
                    {adminData && (
                      <StatusBadge
                        status={adminData.status}
                        className="!bg-white/20 !text-white"
                      />
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Profile stats */}
        <div className="grid grid-cols-3 divide-x divide-gray-100 border-t border-gray-100">
          <div className="px-4 py-4 text-center">
            <p className="text-lg font-bold text-gray-900">{activeCount}</p>
            <p className="text-xs text-muted">Admin Aktif</p>
          </div>
          <div className="px-4 py-4 text-center">
            <p className="text-lg font-bold text-amber-600">{waitingCount}</p>
            <p className="text-xs text-muted">Menunggu</p>
          </div>
          <div className="px-4 py-4 text-center">
            <p className="text-lg font-bold text-gray-400">{inactiveCount}</p>
            <p className="text-xs text-muted">Nonaktif</p>
          </div>
        </div>
      </div>

      {/* Admin list */}
      <div>
        <div className="flex items-center gap-2 mb-4">
          <Users size={18} className="text-muted" />
          <h2 className="text-lg font-semibold text-gray-900">Daftar Admin</h2>
          <span className="ml-auto inline-flex items-center rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-muted">
            {adminList.length} admin
          </span>
        </div>

        {/* Waiting admin alert */}
        {waitingCount > 0 && (
          <div className="flex items-center gap-3 rounded-lg bg-amber-50 px-4 py-3 text-sm mb-4 ring-1 ring-amber-200/50">
            <Shield size={16} className="text-amber-600 shrink-0" />
            <p className="text-amber-800">
              <span className="font-semibold">{waitingCount} admin</span> menunggu persetujuan
            </p>
          </div>
        )}

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <SkeletonCard key={i} rows={3} />
            ))}
          </div>
        ) : adminList.length === 0 ? (
          <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-100 p-10 text-center">
            <Users size={32} className="text-gray-300 mx-auto mb-3" />
            <p className="text-sm text-muted">Belum ada data admin</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {adminList.map((admin) => (
              <AdminCard
                key={admin.uid}
                admin={admin}
                isSelf={user?.uid === admin.uid}
                actionLoading={actionLoading}
                onApprove={handleApprove}
                onDeactivate={(a) => setDeactivateTarget(a)}
                onReactivate={handleReactivate}
              />
            ))}
          </div>
        )}
      </div>

      {/* Deactivate confirmation */}
      <ConfirmDialog
        open={!!deactivateTarget}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={handleDeactivateConfirm}
        variant="danger"
        title="Nonaktifkan Admin"
        message={`Anda yakin ingin menonaktifkan admin "${deactivateTarget?.nama}"? Admin ini tidak akan bisa mengakses sistem sampai diaktifkan kembali.`}
        confirmText="Ya, Nonaktifkan"
        requireTyping={deactivateTarget?.nama}
        loading={deactivateLoading}
      />
    </div>
  );
}
