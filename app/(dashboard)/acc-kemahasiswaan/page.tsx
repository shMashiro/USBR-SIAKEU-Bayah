'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { ClipboardCheck, Clock, CheckCircle2, Filter } from 'lucide-react';
import { toast } from 'sonner';

import { useAuth } from '@/lib/hooks/useAuth';
import { SkeletonTable } from '@/components/ui/LoadingSkeleton';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import {
  getAccKemahasiswaanList,
  approveAccKemahasiswaan,
} from '@/lib/firebase/services/accKemahasiswaan';
import type { AccKemahasiswaan, AccKemahasiswaanStatus } from '@/types';

/* ------------------------------------------------------------------ */
/*  Status badge for ACC                                              */
/* ------------------------------------------------------------------ */

function AccStatusBadge({ status }: { status: AccKemahasiswaanStatus }) {
  if (status === 'disetujui') {
    return (
      <span className="inline-flex items-center rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700">
        Disetujui
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-700">
      Menunggu
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  Page component                                                    */
/* ------------------------------------------------------------------ */

export default function AccKemahasiswaanPage() {
  const { user, loading: authLoading } = useAuth();
  const [list, setList] = useState<AccKemahasiswaan[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'menunggu' | 'semua'>('menunggu');

  // Approve dialog
  const [approveTarget, setApproveTarget] = useState<AccKemahasiswaan | null>(null);
  const [approveLoading, setApproveLoading] = useState(false);

  /* Fetch data */
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getAccKemahasiswaanList();
      setList(data);
    } catch (err) {
      toast.error('Gagal memuat data ACC Kemahasiswaan');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  /* Filtered list */
  const filteredList = useMemo(() => {
    if (tab === 'menunggu') {
      return list.filter((item) => item.status === 'menunggu');
    }
    return list;
  }, [list, tab]);

  /* Approve handler */
  const handleApproveConfirm = async () => {
    if (!approveTarget || !user) return;
    setApproveLoading(true);
    try {
      await approveAccKemahasiswaan(approveTarget.id, user.uid);
      toast.success(
        `ACC untuk ${approveTarget.mahasiswaNama} berhasil disetujui`
      );
      setApproveTarget(null);
      await fetchData();
    } catch (err) {
      toast.error('Gagal menyetujui ACC');
      console.error(err);
    } finally {
      setApproveLoading(false);
    }
  };

  /* Stats */
  const menungguCount = list.filter((i) => i.status === 'menunggu').length;
  const disetujuiCount = list.filter((i) => i.status === 'disetujui').length;

  /* Format date */
  function formatDate(ts: any): string {
    if (!ts) return '—';
    const d = ts.toDate ? ts.toDate() : new Date(ts.seconds * 1000);
    return d.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  }

  const isLoading = authLoading || loading;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <div className="h-8 w-48 bg-gray-200 rounded-lg animate-pulse" />
          <div className="h-4 w-72 bg-gray-100 rounded-lg animate-pulse mt-2" />
        </div>
        <SkeletonTable />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">ACC Kemahasiswaan</h1>
        <p className="text-sm text-muted mt-0.5">
          Kelola approval ACC untuk registrasi mahasiswa di SIAKAD
        </p>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted">Menunggu ACC</p>
              <p className="text-2xl font-bold text-amber-600 mt-1">{menungguCount}</p>
            </div>
            <div className="flex-shrink-0 w-12 h-12 bg-amber-50 rounded-xl flex items-center justify-center">
              <Clock className="w-6 h-6 text-amber-600" />
            </div>
          </div>
        </div>
        <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted">Sudah Disetujui</p>
              <p className="text-2xl font-bold text-green-600 mt-1">{disetujuiCount}</p>
            </div>
            <div className="flex-shrink-0 w-12 h-12 bg-green-50 rounded-xl flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6 text-green-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Tab filter */}
      <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl p-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-sm font-medium text-muted">
            <Filter className="w-4 h-4" />
            <span>Filter:</span>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setTab('menunggu')}
              className={`
                px-4 py-2 text-sm font-medium rounded-lg transition-colors
                ${tab === 'menunggu'
                  ? 'bg-[#1e3a5f] text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }
              `}
            >
              Menunggu ({menungguCount})
            </button>
            <button
              onClick={() => setTab('semua')}
              className={`
                px-4 py-2 text-sm font-medium rounded-lg transition-colors
                ${tab === 'semua'
                  ? 'bg-[#1e3a5f] text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }
              `}
            >
              Semua ({list.length})
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      {filteredList.length === 0 ? (
        <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl p-12">
          <div className="flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center mb-4">
              <CheckCircle2 className="w-8 h-8 text-green-500" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-1">
              {tab === 'menunggu'
                ? 'Tidak ada ACC yang menunggu'
                : 'Belum ada data ACC Kemahasiswaan'}
            </h3>
            <p className="text-sm text-muted">
              {tab === 'menunggu'
                ? 'Semua ACC sudah diproses'
                : 'Data ACC akan muncul saat mahasiswa menyelesaikan pembayaran registrasi'}
            </p>
          </div>
        </div>
      ) : (
        <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                <ClipboardCheck size={18} className="text-muted" />
                Daftar ACC
              </h2>
              <span className="text-sm text-muted">
                {filteredList.length} data
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-50/80">
                  <th className="text-left text-xs font-semibold text-muted uppercase tracking-wider px-5 py-3">
                    Nama
                  </th>
                  <th className="text-left text-xs font-semibold text-muted uppercase tracking-wider px-5 py-3">
                    NIM
                  </th>
                  <th className="text-left text-xs font-semibold text-muted uppercase tracking-wider px-5 py-3">
                    Semester
                  </th>
                  <th className="text-left text-xs font-semibold text-muted uppercase tracking-wider px-5 py-3">
                    Tanggal
                  </th>
                  <th className="text-center text-xs font-semibold text-muted uppercase tracking-wider px-5 py-3">
                    Status
                  </th>
                  <th className="text-right text-xs font-semibold text-muted uppercase tracking-wider px-5 py-3">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredList.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-gray-50 transition-colors"
                  >
                    <td className="px-5 py-3.5 text-sm font-medium text-gray-900">
                      {item.mahasiswaNama}
                    </td>
                    <td className="px-5 py-3.5 text-sm font-mono text-gray-600">
                      {item.mahasiswaNIM}
                    </td>
                    <td className="px-5 py-3.5 text-sm text-gray-600">
                      {item.semesterLabel}
                    </td>
                    <td className="px-5 py-3.5 text-sm text-gray-600">
                      {formatDate(item.createdAt)}
                    </td>
                    <td className="px-5 py-3.5 text-center">
                      <AccStatusBadge status={item.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {item.status === 'menunggu' && (
                        <button
                          onClick={() => setApproveTarget(item)}
                          className="
                            inline-flex items-center gap-1.5 rounded-lg px-3 py-2
                            text-xs font-medium text-white
                            bg-green-600 hover:bg-green-700
                            active:scale-[0.98] transition-all
                          "
                        >
                          <CheckCircle2 size={13} />
                          Tandai Sudah di-ACC
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Approve confirmation */}
      <ConfirmDialog
        open={!!approveTarget}
        onClose={() => setApproveTarget(null)}
        onConfirm={handleApproveConfirm}
        variant="info"
        title="Setujui ACC Kemahasiswaan"
        message={`Tandai ACC Kemahasiswaan untuk "${approveTarget?.mahasiswaNama}" (${approveTarget?.mahasiswaNIM}) semester ${approveTarget?.semesterLabel} sebagai sudah disetujui?`}
        confirmText="Ya, Setujui"
        loading={approveLoading}
      />
    </div>
  );
}
