'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Pencil,
  Trash2,
  User,
  GraduationCap,
  Calendar,
  Hash,
  BookOpen,
  ArrowRightLeft,
  Receipt,
  CreditCard,
  ExternalLink,
} from 'lucide-react';

import { useAuth } from '@/lib/hooks/useAuth';
import { safeToDate } from '@/lib/utils/date';
import {
  getMahasiswaById,
  deleteMahasiswa,
} from '@/lib/supabase/services/mahasiswa';
import {
  getTagihanByMahasiswa,
  getPembayaranList,
} from '@/lib/supabase/services/pembayaran';
import { getActiveSemester, getSemesterList } from '@/lib/supabase/services/semester';
import { filterVisibleTagihan } from '@/lib/utils/tagihan';
import StatusBadge from '@/components/ui/StatusBadge';
import { SkeletonCard, SkeletonTable } from '@/components/ui/LoadingSkeleton';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { formatRupiah } from '@/lib/utils/currency';
import type { Mahasiswa, Tagihan, Pembayaran, Semester } from '@/types';
import {
  generateTagihanMilestone,
  generateTagihanKonversi,
  releaseKmsHoldManual,
  checkKmsHoldsForSemester,
} from '@/lib/supabase/services/billing';

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function formatDate(ts: any): string {
  const d = safeToDate(ts);
  if (!d) return '—';
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function formatDateShort(ts: any): string {
  const d = safeToDate(ts);
  if (!d) return '—';
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function getTagihanBorderColor(status: string): string {
  switch (status) {
    case 'lunas':
      return 'border-l-4 border-l-green-400';
    case 'cicilan':
      return 'border-l-4 border-l-amber-400';
    case 'belum_bayar':
      return 'border-l-4 border-l-red-400';
    default:
      return '';
  }
}

import dynamic from 'next/dynamic';

const PrintTunggakanButton = dynamic(() => import('./PrintTunggakanButton'), {
  ssr: false,
});

/* ------------------------------------------------------------------ */
/*  Page component                                                     */
/* ------------------------------------------------------------------ */

export default function MahasiswaDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = React.use(params);
  const router = useRouter();
  const { user } = useAuth();

  /* ---- State ---- */
  const [mahasiswa, setMahasiswa] = useState<Mahasiswa | null>(null);
  const [tagihanList, setTagihanList] = useState<Tagihan[]>([]);
  const [pembayaranList, setPembayaranList] = useState<Pembayaran[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // New billing & KMS hold state
  const [activeSemester, setActiveSemester] = useState<Semester | null>(null);
  const [allSemesters, setAllSemesters] = useState<Semester[]>([]);
  const [kmsHold, setKmsHold] = useState<any | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [milestoneType, setMilestoneType] = useState('');
  const [showMilestoneDialog, setShowMilestoneDialog] = useState(false);
  const [sksCount, setSksCount] = useState(0);
  const [showKonversiDialog, setShowKonversiDialog] = useState(false);

  /* ---- Fetch data ---- */
  const fetchData = useCallback(async () => {
    try {
      const [mhs, allTagihan, pembayaran, activeSem, semesterList] = await Promise.all([
        getMahasiswaById(id),
        getTagihanByMahasiswa(id),
        getPembayaranList({ mahasiswaId: id }),
        getActiveSemester(),
        getSemesterList(),
      ]);
      setMahasiswa(mhs);
      setActiveSemester(activeSem);
      setAllSemesters(semesterList);

      // Show all tagihans (past, active, and future semesters)
      setTagihanList(allTagihan);
      setPembayaranList(pembayaran);

      if (activeSem) {
        const hold = await checkKmsHoldsForSemester(id, activeSem.id);
        setKmsHold(hold);
      } else {
        setKmsHold(null);
      }
    } catch (err) {
      console.error('Error fetching mahasiswa detail:', err);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    fetchData().finally(() => setLoading(false));
  }, [fetchData]);

  /* ---- Action handlers ---- */
  const handleReleaseHold = async () => {
    if (!kmsHold || !user) return;
    setActionLoading(true);
    try {
      await releaseKmsHoldManual(kmsHold.id, user.id);
      toast.success('KMS Hold berhasil dilepas secara manual.');
      await fetchData();
    } catch (err: any) {
      toast.error(err.message || 'Gagal melepas KMS Hold');
    } finally {
      setActionLoading(false);
    }
  };

  const handleGenerateMilestone = async () => {
    if (!milestoneType) return;
    setActionLoading(true);
    try {
      await generateTagihanMilestone(id, milestoneType);
      toast.success('Tagihan milestone berhasil dibuat.');
      setShowMilestoneDialog(false);
      setMilestoneType('');
      await fetchData();
    } catch (err: any) {
      toast.error(err.message || 'Gagal membuat tagihan milestone');
    } finally {
      setActionLoading(false);
    }
  };

  const handleGenerateKonversi = async () => {
    if (sksCount <= 0) return;
    setActionLoading(true);
    try {
      await generateTagihanKonversi(id, sksCount);
      toast.success('Tagihan konversi SKS berhasil dibuat.');
      setShowKonversiDialog(false);
      setSksCount(0);
      await fetchData();
    } catch (err: any) {
      toast.error(err.message || 'Gagal membuat tagihan konversi SKS');
    } finally {
      setActionLoading(false);
    }
  };

  /* ---- Delete handler ---- */
  async function handleDelete() {
    setDeleting(true);
    try {
      await deleteMahasiswa(id);
      router.push('/mahasiswa');
    } catch (err) {
      console.error('Error deleting mahasiswa:', err);
      setDeleting(false);
    }
  }

  /* ---- Loading state ---- */
  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-4 w-48 rounded bg-gray-200 animate-pulse" />
        <SkeletonCard rows={5} />
        <SkeletonTable rows={4} columns={6} />
        <SkeletonTable rows={3} columns={4} />
      </div>
    );
  }

  /* ---- Not found ---- */
  if (!mahasiswa) {
    return (
      <div className="space-y-6">
        <Link
          href="/mahasiswa"
          className="inline-flex items-center gap-2 text-sm text-muted hover:text-gray-900 transition-colors"
        >
          <ArrowLeft size={16} />
          Kembali ke Data Mahasiswa
        </Link>
        <div className="rounded-xl bg-white p-12 shadow-sm ring-1 ring-gray-100 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-50 mx-auto mb-4">
            <User size={28} className="text-red-400" />
          </div>
          <h2 className="text-lg font-semibold text-gray-900 mb-1">
            Data Mahasiswa Tidak Ditemukan
          </h2>
          <p className="text-sm text-muted">
            Mahasiswa dengan ID ini tidak ada atau sudah dihapus.
          </p>
          <Link
            href="/mahasiswa"
            className="inline-flex items-center gap-2 mt-4 text-sm font-medium text-primary hover:underline"
          >
            <ArrowLeft size={14} />
            Kembali ke daftar mahasiswa
          </Link>
        </div>
      </div>
    );
  }

  /* ---- Computed values ---- */
  const totalTagihan = tagihanList.reduce((sum, t) => sum + t.nominal, 0);
  const totalDibayar = tagihanList.reduce((sum, t) => sum + t.totalDibayar, 0);
  const totalSisa = totalTagihan - totalDibayar;

  return (
    <div className="space-y-6">
      {/* ---- Back button ---- */}
      <Link
        href="/mahasiswa"
        className="inline-flex items-center gap-2 text-sm text-muted hover:text-gray-900 transition-colors"
      >
        <ArrowLeft size={16} />
        Kembali ke Data Mahasiswa
      </Link>

      {/* ================================================================ */}
      {/*  Profile card                                                     */}
      {/* ================================================================ */}
      <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-100 overflow-hidden">
        {/* Gradient accent bar */}
        <div className="h-2 bg-gradient-to-r from-[#1e3a5f] to-[#2d5a8e]" />

        <div className="p-6 md:p-8">
          {/* Header */}
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              {/* Avatar */}
              <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-[#1e3a5f]/10 shrink-0">
                <User size={28} className="text-[#1e3a5f]" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900">
                  {mahasiswa.nama}
                </h1>
                <p className="text-sm text-muted font-mono mt-0.5">
                  {mahasiswa.nim}
                </p>
                <div className="mt-2">
                  <StatusBadge status={mahasiswa.statusMahasiswa} />
                </div>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex items-center gap-2">
              <Link
                href={`/mahasiswa/${id}/edit`}
                className="
                  inline-flex items-center gap-2 rounded-lg border border-gray-300
                  px-4 py-2 text-sm font-medium text-gray-700
                  hover:bg-gray-50 transition-colors
                "
              >
                <Pencil size={15} />
                Edit
              </Link>
              <button
                onClick={() => setDeleteDialogOpen(true)}
                className="
                  inline-flex items-center gap-2 rounded-lg
                  bg-red-50 px-4 py-2 text-sm font-medium text-red-600
                  hover:bg-red-100 transition-colors
                "
              >
                <Trash2 size={15} />
                Hapus
              </button>
            </div>
          </div>

          {/* Info grid */}
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-start gap-3 rounded-lg bg-gray-50 p-3.5">
              <BookOpen size={18} className="text-muted mt-0.5 shrink-0" />
              <div>
                <p className="text-xs text-muted">Program Studi</p>
                <p className="text-sm font-medium text-gray-900 mt-0.5">
                  {mahasiswa.prodi}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-lg bg-gray-50 p-3.5">
              <GraduationCap size={18} className="text-muted mt-0.5 shrink-0" />
              <div>
                <p className="text-xs text-muted">Angkatan</p>
                <p className="text-sm font-medium text-gray-900 mt-0.5">
                  {mahasiswa.angkatanId}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-lg bg-gray-50 p-3.5">
              <Hash size={18} className="text-muted mt-0.5 shrink-0" />
              <div>
                <p className="text-xs text-muted">Status</p>
                <div className="mt-1">
                  <StatusBadge status={mahasiswa.statusMahasiswa} />
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-lg bg-gray-50 p-3.5">
              <Calendar size={18} className="text-muted mt-0.5 shrink-0" />
              <div>
                <p className="text-xs text-muted">Tanggal Daftar</p>
                <p className="text-sm font-medium text-gray-900 mt-0.5">
                  {mahasiswa.createdAt ? formatDate(mahasiswa.createdAt) : '—'}
                </p>
              </div>
            </div>
          </div>

          {/* Konversi info (if pindahan) */}
          {mahasiswa.isPindahan && (
            <div className="mt-4 rounded-lg bg-purple-50 border border-purple-100 p-4">
              <div className="flex items-center gap-2 mb-2">
                <ArrowRightLeft size={16} className="text-purple-600" />
                <h3 className="text-sm font-semibold text-purple-900">
                  Informasi Konversi (Mahasiswa Pindahan)
                </h3>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-purple-600">Total SKS Konversi</p>
                  <p className="text-lg font-bold text-purple-900">
                    {mahasiswa.konversiTotal ?? 0} SKS
                  </p>
                </div>
                <div>
                  <p className="text-xs text-purple-600">SKS Dibayar</p>
                  <p className="text-lg font-bold text-purple-900">
                    {mahasiswa.konversiDibayar ?? 0} SKS
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Summary cards */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-blue-50 border border-blue-100 p-3.5 text-center">
              <p className="text-xs text-blue-600">Total Tagihan</p>
              <p className="text-base font-bold text-blue-900 mt-0.5">
                {formatRupiah(totalTagihan)}
              </p>
            </div>
            <div className="rounded-lg bg-green-50 border border-green-100 p-3.5 text-center">
              <p className="text-xs text-green-600">Total Dibayar</p>
              <p className="text-base font-bold text-green-900 mt-0.5">
                {formatRupiah(totalDibayar)}
              </p>
            </div>
            <div className="rounded-lg bg-red-50 border border-red-100 p-3.5 text-center">
              <p className="text-xs text-red-600">Sisa Tunggakan</p>
              <p className="text-base font-bold text-red-900 mt-0.5">
                {formatRupiah(totalSisa)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ================================================================ */}
      {/*  Holds & Billing Controls                                        */}
      {/* ================================================================ */}
      <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-100 p-6 space-y-4">
        <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
          <Receipt size={18} className="text-muted" />
          Aksi Keuangan & Holds
        </h2>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center justify-between">
          <div className="space-y-1">
            <p className="text-sm font-medium text-gray-700">Status KMS Hold</p>
            {kmsHold ? (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-red-100 px-3 py-1 text-xs font-medium text-red-700 animate-pulse">
                  Hold Aktif (REG & KMS)
                </span>
                <p className="text-xs text-muted">Mahasiswa belum dapat KRS sebelum disetujui.</p>
              </div>
            ) : (
              <span className="inline-flex items-center rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700">
                Tidak Ada Hold / Released
              </span>
            )}
          </div>
          
          <div className="flex flex-wrap gap-2">
            {kmsHold && (
              <button
                onClick={handleReleaseHold}
                disabled={actionLoading}
                className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 active:scale-[0.98] transition-all disabled:opacity-60"
              >
                Lepas KMS Hold Manual
              </button>
            )}
            <button
              onClick={() => setShowMilestoneDialog(true)}
              disabled={actionLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3.5 py-2 text-sm font-semibold text-gray-700 bg-white hover:bg-gray-50 active:scale-[0.98] transition-all"
            >
              Generate Tagihan Milestone
            </button>
            {mahasiswa.isPindahan && (
              <button
                onClick={() => setShowKonversiDialog(true)}
                disabled={actionLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-purple-300 px-3.5 py-2 text-sm font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 active:scale-[0.98] transition-all"
              >
                Generate Konversi SKS
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ================================================================ */}
      {/*  Tagihan Section                                                  */}
      {/* ================================================================ */}
      <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-100 p-6 space-y-6">
        <div className="flex items-center justify-between border-b border-gray-100 pb-4">
          <div className="flex items-center gap-2">
            <Receipt size={18} className="text-muted" />
            <h2 className="text-base font-semibold text-gray-900">
              Tagihan Mahasiswa
            </h2>
          </div>
          {tagihanList.length > 0 && (
            <PrintTunggakanButton mahasiswa={mahasiswa} tagihanList={tagihanList} />
          )}
        </div>

        {tagihanList.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <Receipt size={32} className="text-gray-200 mb-2" />
            <p className="text-sm text-muted">Belum ada tagihan</p>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Helper Table Renderer */}
            {(() => {
              const renderTable = (list: Tagihan[]) => {
                if (list.length === 0) {
                  return (
                    <div className="py-4 text-center text-xs text-gray-400 border border-dashed border-gray-200 rounded-lg">
                      Belum ada tagihan pada kategori ini
                    </div>
                  );
                }
                return (
                  <div className="overflow-x-auto border border-gray-100 rounded-lg">
                    <table className="w-full min-w-[700px]">
                      <thead>
                        <tr className="border-b border-gray-100 bg-gray-50/80">
                          <th className="px-5 py-2.5 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                            Jenis
                          </th>
                          <th className="px-5 py-2.5 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                            Label
                          </th>
                          <th className="px-5 py-2.5 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                            Nominal
                          </th>
                          <th className="px-5 py-2.5 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                            Dibayar
                          </th>
                          <th className="px-5 py-2.5 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                            Sisa
                          </th>
                          <th className="px-5 py-2.5 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">
                            Status
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {list.map((tagihan) => {
                          const sisa = tagihan.nominal - tagihan.totalDibayar;
                          return (
                            <tr
                              key={tagihan.id}
                              className={`
                                border-b border-gray-50 last:border-0
                                hover:bg-gray-50/50 transition-colors
                                ${getTagihanBorderColor(tagihan.status)}
                              `}
                            >
                              <td className="px-5 py-3 text-sm font-medium text-gray-900 whitespace-nowrap">
                                {tagihan.jenisPembayaran}
                              </td>
                              <td className="px-5 py-3 text-sm text-gray-600">
                                {tagihan.label}
                              </td>
                              <td className="px-5 py-3 text-sm text-gray-900 text-right font-mono whitespace-nowrap">
                                {formatRupiah(tagihan.nominal)}
                              </td>
                              <td className="px-5 py-3 text-sm text-green-700 text-right font-mono whitespace-nowrap">
                                {formatRupiah(tagihan.totalDibayar)}
                              </td>
                              <td className="px-5 py-3 text-sm text-red-700 text-right font-mono whitespace-nowrap">
                                {formatRupiah(sisa)}
                              </td>
                              <td className="px-5 py-3 text-center">
                                <StatusBadge
                                  status={tagihan.status}
                                  cicilanKe={tagihan.cicilanKe}
                                  maxCicilan={tagihan.maxCicilan}
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              };

              const tagihanAwal = tagihanList.filter(t => ['PMB', 'PKK', 'DSP'].includes(t.jenisPembayaran));
              const tagihanAkhir = tagihanList.filter(t => ['BKM', 'PPL', 'SKB', 'BIM', 'SDG', 'WSD', 'KNV'].includes(t.jenisPembayaran));
              
              const tagihanSemesterAll = tagihanList.filter(t => ['SPP', 'REG', 'SMP'].includes(t.jenisPembayaran));
              const semesterGroups = tagihanSemesterAll.reduce((acc, curr) => {
                const sId = curr.semesterId || 'unknown';
                if (!acc[sId]) acc[sId] = [];
                acc[sId].push(curr);
                return acc;
              }, {} as Record<string, Tagihan[]>);

              const sortedSemesterIds = Object.keys(semesterGroups).sort();

              const getSemesterTitle = (sId: string) => {
                if (sId === 'unknown') return 'Semester Tidak Diketahui';
                const sem = allSemesters.find(s => s.id === sId);
                if (!sem) return `Semester ID: ${sId}`;
                
                if (activeSemester) {
                   if (sem.id === activeSemester.id) return `${sem.label} (Aktif)`;
                   if (sem.id < activeSemester.id) return `${sem.label} (Lampau)`;
                   return `${sem.label} (Belum Aktif)`;
                }
                return sem.label;
              };

              return (
                <>
                  {/* Category 1 */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                      <span className="w-1.5 h-3 bg-[#1e3a5f] rounded-full"></span>
                      Pembayaran Awal Masuk
                    </h3>
                    {renderTable(tagihanAwal)}
                  </div>

                  {/* Category 2 (Grouped by Semester) */}
                  <div className="space-y-6">
                    {sortedSemesterIds.map((sId) => (
                      <div key={sId} className="space-y-3">
                        <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                          <span className="w-1.5 h-3 bg-[#1e3a5f] rounded-full"></span>
                          Pembayaran Semester {getSemesterTitle(sId)}
                        </h3>
                        {renderTable(semesterGroups[sId])}
                      </div>
                    ))}
                    {sortedSemesterIds.length === 0 && (
                      <div className="space-y-3">
                        <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                          <span className="w-1.5 h-3 bg-[#1e3a5f] rounded-full"></span>
                          Pembayaran Semester
                        </h3>
                        <div className="py-4 text-center text-xs text-gray-400 border border-dashed border-gray-200 rounded-lg">
                          Belum ada tagihan pada kategori ini
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Category 3 */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                      <span className="w-1.5 h-3 bg-[#1e3a5f] rounded-full"></span>
                      Pembayaran Akhir / Kelulusan
                    </h3>
                    {renderTable(tagihanAkhir)}
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </div>

      {/* ================================================================ */}
      {/*  Riwayat Pembayaran Section                                       */}
      {/* ================================================================ */}
      <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-100 overflow-hidden">
        <div className="flex items-center gap-2 border-b border-gray-100 px-6 py-4">
          <CreditCard size={18} className="text-muted" />
          <h2 className="text-base font-semibold text-gray-900">
            Riwayat Pembayaran
          </h2>
          <span className="ml-auto text-xs text-muted">
            {pembayaranList.length} transaksi
          </span>
        </div>

        {pembayaranList.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <CreditCard size={32} className="text-gray-200 mb-2" />
            <p className="text-sm text-muted">Belum ada pembayaran</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[550px]">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/80">
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Nota ID
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Tanggal
                  </th>
                  <th className="px-5 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Total
                  </th>
                  <th className="px-5 py-3 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {pembayaranList.map((p) => (
                  <tr
                    key={p.id}
                    className="border-b border-gray-50 last:border-0 hover:bg-gray-50/50 transition-colors"
                  >
                    <td className="px-5 py-3.5">
                      <span className="text-sm font-mono text-gray-900">
                        {p.notaId}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-sm text-gray-600 whitespace-nowrap">
                      {p.tanggalInput ? formatDateShort(p.tanggalInput) : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-sm font-mono text-gray-900 text-right whitespace-nowrap">
                      {formatRupiah(p.totalNominal)}
                    </td>
                    <td className="px-5 py-3.5 text-center">
                      <StatusBadge status={p.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ---- Delete confirmation dialog ---- */}
      <ConfirmDialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={handleDelete}
        variant="danger"
        title="Hapus Mahasiswa"
        message={`Apakah Anda yakin ingin menghapus data mahasiswa "${mahasiswa.nama}"? Tindakan ini tidak dapat dibatalkan.`}
        confirmText="Ya, Hapus"
        cancelText="Batal"
        loading={deleting}
      />

      {/* ---- Milestone Dialog Modal ---- */}
      {showMilestoneDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-gray-100">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Generate Tagihan Milestone</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Pilih Jenis Kegiatan</label>
                <select
                  value={milestoneType}
                  onChange={(e) => setMilestoneType(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]"
                >
                  <option value="">-- Pilih Milestone --</option>
                  <option value="BKM">BKM (Bakti Karya Mahasiswa / KKN)</option>
                  <option value="PPL">PPLK / Kerja Praktik</option>
                  <option value="SKB">SK Bimbingan</option>
                  <option value="BIM_1">Bimbingan 1 (TODO: Nominal)</option>
                  <option value="BIM_2">Bimbingan 2 (TODO: Nominal)</option>
                  <option value="SDG">Sidang</option>
                  <option value="WSD">Wisuda</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 mt-6">
                <button
                  onClick={() => setShowMilestoneDialog(false)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Batal
                </button>
                <button
                  onClick={handleGenerateMilestone}
                  disabled={!milestoneType || actionLoading}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1e3a5f] rounded-lg hover:bg-[#1a3354] disabled:opacity-60"
                >
                  Buat Tagihan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---- Konversi SKS Dialog Modal ---- */}
      {showKonversiDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-gray-100">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Generate Tagihan Konversi SKS</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Jumlah SKS Konversi</label>
                <input
                  type="number"
                  min="1"
                  value={sksCount}
                  onChange={(e) => setSksCount(parseInt(e.target.value, 10) || 0)}
                  className="w-full rounded-lg border border-gray-300 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]"
                />
              </div>
              <div className="flex justify-end gap-2 mt-6">
                <button
                  onClick={() => setShowKonversiDialog(false)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Batal
                </button>
                <button
                  onClick={handleGenerateKonversi}
                  disabled={sksCount <= 0 || actionLoading}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1e3a5f] rounded-lg hover:bg-[#1a3354] disabled:opacity-60"
                >
                  Buat Tagihan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
