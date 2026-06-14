'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Receipt,
  Calendar,
  User,
  Shield,
  Hash,
  MessageSquare,
  XCircle,
  AlertCircle,
} from 'lucide-react';

import { useAuth } from '@/lib/hooks/useAuth';
import dynamic from 'next/dynamic';
import StatusBadge from '@/components/ui/StatusBadge';
import { SkeletonCard, SkeletonTable } from '@/components/ui/LoadingSkeleton';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { formatRupiah } from '@/lib/utils/currency';
import { safeToDate } from '@/lib/utils/date';
import {
  getPembayaranById,
  cancelPembayaran,
} from '@/lib/firebase/services/pembayaran';
import type { Pembayaran } from '@/types';

const PrintReceiptButton = dynamic(
  () => import('./PrintReceiptButton'),
  { ssr: false }
);

export default function PembayaranDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = React.use(params);
  const { user } = useAuth();

  const [pembayaran, setPembayaran] = useState<Pembayaran | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [alasan, setAlasan] = useState('');
  const [cancelling, setCancelling] = useState(false);

  async function fetchData() {
    try {
      setLoading(true);
      setNotFound(false);
      const data = await getPembayaranById(id);
      if (!data) {
        setNotFound(true);
      } else {
        setPembayaran(data);
      }
    } catch (error) {
      console.error('Error fetching pembayaran detail:', error);
      toast.error('Gagal memuat detail pembayaran');
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (id) {
      fetchData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function handleCancel() {
    if (!user || !pembayaran || !alasan.trim()) return;

    try {
      setCancelling(true);
      await cancelPembayaran(id, alasan.trim(), user.uid);
      toast.success('Pembayaran berhasil dibatalkan');
      setCancelDialogOpen(false);
      setAlasan('');
      await fetchData();
    } catch (error) {
      console.error('Error cancelling pembayaran:', error);
      toast.error('Gagal membatalkan pembayaran');
    } finally {
      setCancelling(false);
    }
  }

  // Loading state
  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 bg-gray-200 rounded animate-pulse" />
          <div className="h-4 w-48 bg-gray-200 rounded animate-pulse" />
        </div>
        <SkeletonCard />
        <SkeletonTable rows={4} columns={4} />
      </div>
    );
  }

  // Not found state
  if (notFound || !pembayaran) {
    return (
      <div className="space-y-6">
        <Link
          href="/pembayaran"
          className="inline-flex items-center gap-2 text-sm text-[#6b7280] hover:text-gray-900 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Daftar Pembayaran
        </Link>
        <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl p-12 flex flex-col items-center justify-center">
          <div className="w-14 h-14 rounded-full bg-red-50 flex items-center justify-center mb-4">
            <AlertCircle className="h-7 w-7 text-red-500" />
          </div>
          <p className="text-sm font-medium text-gray-900">
            Data pembayaran tidak ditemukan
          </p>
          <p className="text-sm text-[#6b7280] mt-1">
            Pembayaran dengan ID tersebut tidak ada atau telah dihapus
          </p>
          <Link
            href="/pembayaran"
            className="mt-4 inline-flex items-center gap-2 bg-[#1e3a5f] text-white hover:bg-[#162d4a] rounded-lg px-4 py-2.5 text-sm font-medium transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Back button */}
      <Link
        href="/pembayaran"
        className="inline-flex items-center gap-2 text-sm text-[#6b7280] hover:text-gray-900 transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Kembali ke Daftar Pembayaran
      </Link>

      {/* Info Card */}
      <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#1e3a5f]/10 flex items-center justify-center">
              <Receipt className="h-5 w-5 text-[#1e3a5f]" />
            </div>
            <div>
              <p className="text-xs text-[#6b7280] uppercase tracking-wider font-medium">
                Nota ID
              </p>
              <p className="text-xl font-bold font-mono text-gray-900">
                {pembayaran.notaId}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <PrintReceiptButton pembayaran={pembayaran} />
            <StatusBadge status={pembayaran.status} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
            <Calendar className="h-4 w-4 text-[#6b7280] mt-0.5 shrink-0" />
            <div>
              <p className="text-xs text-[#6b7280] font-medium">Tanggal</p>
              <p className="text-sm font-medium text-gray-900 mt-0.5">
                {(() => {
                  const d = safeToDate(pembayaran.tanggalInput);
                  return d ? format(d, 'dd MMMM yyyy', { locale: localeId }) : '-';
                })()}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
            <User className="h-4 w-4 text-[#6b7280] mt-0.5 shrink-0" />
            <div>
              <p className="text-xs text-[#6b7280] font-medium">Mahasiswa</p>
              <p className="text-sm font-medium text-gray-900 mt-0.5">
                {pembayaran.mahasiswaNama}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
            <Hash className="h-4 w-4 text-[#6b7280] mt-0.5 shrink-0" />
            <div>
              <p className="text-xs text-[#6b7280] font-medium">NIM</p>
              <p className="text-sm font-medium text-gray-900 font-mono mt-0.5">
                {pembayaran.mahasiswaNIM}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
            <Shield className="h-4 w-4 text-[#6b7280] mt-0.5 shrink-0" />
            <div>
              <p className="text-xs text-[#6b7280] font-medium">
                Admin Pencatat
              </p>
              <p className="text-sm font-medium text-gray-900 mt-0.5">
                {pembayaran.adminNama}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Items Table */}
      <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100">
          <h2 className="text-sm font-semibold text-gray-900">
            Item Pembayaran
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/50">
                <th className="text-left font-medium text-gray-500 px-6 py-3 w-12">
                  No
                </th>
                <th className="text-left font-medium text-gray-500 px-6 py-3">
                  Jenis
                </th>
                <th className="text-left font-medium text-gray-500 px-6 py-3">
                  Label
                </th>
                <th className="text-right font-medium text-gray-500 px-6 py-3">
                  Nominal
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {pembayaran.items.map((item, index) => (
                <tr key={index} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-3 text-gray-500">{index + 1}</td>
                  <td className="px-6 py-3">
                    <span className="inline-flex items-center px-2 py-0.5 bg-[#2563eb]/10 text-[#2563eb] text-xs font-medium rounded">
                      {item.jenisPembayaran}
                    </span>
                  </td>
                  <td className="px-6 py-3 text-gray-900">{item.label}</td>
                  <td className="px-6 py-3 text-right font-medium text-gray-900">
                    {formatRupiah(item.nominal)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-gray-50 border-t border-gray-200">
                <td
                  colSpan={3}
                  className="px-6 py-3 text-right font-bold text-gray-900"
                >
                  Total
                </td>
                <td className="px-6 py-3 text-right font-bold text-gray-900">
                  {formatRupiah(pembayaran.totalNominal)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Catatan */}
      {pembayaran.catatan && (
        <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-3">
            <MessageSquare className="h-4 w-4 text-[#6b7280]" />
            <h2 className="text-sm font-semibold text-gray-900">Catatan</h2>
          </div>
          <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-wrap">
            {pembayaran.catatan}
          </p>
        </div>
      )}

      {/* Cancellation Info (if cancelled) */}
      {pembayaran.status === 'dibatalkan' && (
        <div className="bg-red-50 ring-1 ring-red-100 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <XCircle className="h-5 w-5 text-red-600" />
            <h2 className="text-sm font-semibold text-red-900">
              Pembayaran Dibatalkan
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <p className="text-xs text-red-600/70 font-medium">
                Alasan Pembatalan
              </p>
              <p className="text-sm text-red-900 mt-0.5">
                {pembayaran.alasanPembatalan || '-'}
              </p>
            </div>
            <div>
              <p className="text-xs text-red-600/70 font-medium">
                Tanggal Dibatalkan
              </p>
              <p className="text-sm text-red-900 mt-0.5">
                {(() => {
                  const d = safeToDate(pembayaran.dibatalkanPada);
                  return d ? format(d, 'dd MMMM yyyy, HH:mm', { locale: localeId }) : '-';
                })()}
              </p>
            </div>
            <div>
              <p className="text-xs text-red-600/70 font-medium">
                Dibatalkan Oleh
              </p>
              <p className="text-sm text-red-900 mt-0.5">
                {pembayaran.dibatalkanOleh || '-'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Action (if active) */}
      {pembayaran.status === 'aktif' && (
        <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-gray-900">
                Tindakan
              </h2>
              <p className="text-sm text-[#6b7280] mt-0.5">
                Batalkan pembayaran ini jika terjadi kesalahan input
              </p>
            </div>
            <button
              onClick={() => {
                if (!alasan.trim()) {
                  toast.error('Alasan pembatalan harus diisi terlebih dahulu');
                  return;
                }
                setCancelDialogOpen(true);
              }}
              className="inline-flex items-center gap-2 bg-red-600 text-white hover:bg-red-700 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors"
            >
              <XCircle className="h-4 w-4" />
              Batalkan Pembayaran
            </button>
          </div>

          {/* Alasan textarea */}
          <div className="mt-4">
            <label
              htmlFor="alasan-pembatalan"
              className="block text-sm font-medium text-gray-700 mb-1.5"
            >
              Alasan Pembatalan
            </label>
            <textarea
              id="alasan-pembatalan"
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              placeholder="Tuliskan alasan pembatalan pembayaran..."
              rows={3}
              className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-colors resize-none"
            />
          </div>
        </div>
      )}

      {/* Confirm Dialog */}
      <ConfirmDialog
        open={cancelDialogOpen}
        onClose={() => {
          setCancelDialogOpen(false);
        }}
        onConfirm={handleCancel}
        title="Batalkan Pembayaran"
        message={`Anda akan membatalkan pembayaran dengan Nota ID "${pembayaran.notaId}". Tindakan ini tidak dapat dibatalkan. Ketik Nota ID untuk mengonfirmasi.`}
        confirmText="Ya, Batalkan"
        cancelText="Tidak"
        variant="danger"
        requireTyping={pembayaran.notaId}
        loading={cancelling}
      />
    </div>
  );
}
