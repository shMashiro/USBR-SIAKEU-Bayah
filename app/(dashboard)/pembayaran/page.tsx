'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { Search, Plus, Eye, FileText, Receipt } from 'lucide-react';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';
import { toast } from 'sonner';

import { useAuth } from '@/lib/hooks/useAuth';
import StatusBadge from '@/components/ui/StatusBadge';
import { SkeletonTable } from '@/components/ui/LoadingSkeleton';
import { formatRupiah } from '@/lib/utils/currency';
import { safeToDate } from '@/lib/utils/date';
import { getPembayaranList } from '@/lib/firebase/services/pembayaran';
import { getOfflinePayments, syncOfflinePayments, type OfflinePayment } from '@/lib/firebase/services/offlinePayment';
import { AlertCircle, RefreshCw } from 'lucide-react';
import type { Pembayaran } from '@/types';

export default function PembayaranPage() {
  const { user, loading: authLoading } = useAuth();
  const [pembayaranList, setPembayaranList] = useState<Pembayaran[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('semua');
  const [limitCount, setLimitCount] = useState(50);
  
  const [offlinePayments, setOfflinePayments] = useState<OfflinePayment[]>([]);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    setOfflinePayments(getOfflinePayments());
  }, []);

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const results = await syncOfflinePayments();
      const successCount = results.filter((r) => r.success).length;
      const failCount = results.length - successCount;
      if (successCount > 0) {
        toast.success(`${successCount} pembayaran offline berhasil disinkronisasi`);
        const data = await getPembayaranList({ limitCount });
        setPembayaranList(data);
      }
      if (failCount > 0) {
        toast.error(`${failCount} pembayaran gagal disinkronisasi. Pastikan kuota reset.`);
      }
      setOfflinePayments(getOfflinePayments());
    } catch (err) {
      console.error('Error syncing:', err);
      toast.error('Gagal sinkronisasi data offline');
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    async function fetchData() {
      try {
        setLoading(true);
        const data = await getPembayaranList({ limitCount });
        setPembayaranList(data);
      } catch (error) {
        console.error('Error fetching pembayaran:', error);
        toast.error('Gagal memuat data pembayaran');
      } finally {
        setLoading(false);
      }
    }

    if (!authLoading && user) {
      fetchData();
    }
  }, [authLoading, user, limitCount]);

  const filteredData = useMemo(() => {
    return pembayaranList.filter((p) => {
      // Status filter
      if (statusFilter !== 'semua' && p.status !== statusFilter) {
        return false;
      }

      // Search filter
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const matchNotaId = p.notaId?.toLowerCase().includes(q);
        const matchNama = p.mahasiswaNama?.toLowerCase().includes(q);
        if (!matchNotaId && !matchNama) {
          return false;
        }
      }

      return true;
    });
  }, [pembayaranList, statusFilter, search]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Data Pembayaran</h1>
          <p className="text-sm text-[#6b7280] mt-1">
            Kelola data pembayaran mahasiswa
          </p>
        </div>
        <Link
          href="/pembayaran/input"
          className="inline-flex items-center gap-2 bg-[#1e3a5f] text-white hover:bg-[#162d4a] rounded-lg px-4 py-2.5 text-sm font-medium transition-colors"
        >
          <Plus className="h-4 w-4" />
          Input Pembayaran
        </Link>
      </div>

      {/* Offline payments banner */}
      {offlinePayments.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-amber-50 border border-amber-200 rounded-xl p-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-amber-900">
                Ada {offlinePayments.length} Pembayaran Offline Pending
              </h3>
              <p className="text-xs text-amber-700 mt-0.5 leading-relaxed">
                Tersimpan aman di browser Anda karena kuota Firebase habis. 
                <strong className="text-amber-850"> JANGAN hapus cache/riwayat browser</strong> sebelum disinkronkan!
              </p>
            </div>
          </div>
          <button
            onClick={handleSync}
            disabled={syncing}
            className="flex items-center justify-center gap-1.5 self-start sm:self-center shrink-0 px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50 transition-all rounded-lg shadow-sm cursor-pointer"
          >
            <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Cari nota ID atau nama mahasiswa..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb] transition-colors"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-4 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb] transition-colors bg-white min-w-[160px]"
        >
          <option value="semua">Semua Status</option>
          <option value="aktif">Aktif</option>
          <option value="dibatalkan">Dibatalkan</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white shadow-sm ring-1 ring-gray-100 rounded-xl overflow-hidden">
        {loading && pembayaranList.length === 0 ? (
          <div className="p-6">
            <SkeletonTable rows={8} columns={7} />
          </div>
        ) : filteredData.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-4">
            <div className="w-14 h-14 rounded-full bg-gray-100 flex items-center justify-center mb-4">
              <FileText className="h-7 w-7 text-gray-400" />
            </div>
            <p className="text-sm font-medium text-gray-900">
              Belum ada data pembayaran
            </p>
            <p className="text-sm text-[#6b7280] mt-1">
              {search || statusFilter !== 'semua'
                ? 'Tidak ada data yang cocok dengan filter'
                : 'Data pembayaran akan muncul di sini'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/50">
                  <th className="text-left font-medium text-gray-500 px-4 py-3 w-12">
                    No
                  </th>
                  <th className="text-left font-medium text-gray-500 px-4 py-3">
                    Nota ID
                  </th>
                  <th className="text-left font-medium text-gray-500 px-4 py-3">
                    Tanggal
                  </th>
                  <th className="text-left font-medium text-gray-500 px-4 py-3">
                    Mahasiswa
                  </th>
                  <th className="text-left font-medium text-gray-500 px-4 py-3">
                    NIM
                  </th>
                  <th className="text-right font-medium text-gray-500 px-4 py-3">
                    Total
                  </th>
                  <th className="text-center font-medium text-gray-500 px-4 py-3">
                    Status
                  </th>
                  <th className="text-center font-medium text-gray-500 px-4 py-3 w-20">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filteredData.map((p, index) => (
                  <tr
                    key={p.id}
                    className="hover:bg-gray-50 transition-colors"
                  >
                    <td className="px-4 py-3 text-gray-500">{index + 1}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Receipt className="h-4 w-4 text-[#2563eb] shrink-0" />
                        <span className="font-mono text-xs font-medium text-gray-900">
                          {p.notaId}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {(() => {
                        const d = safeToDate(p.tanggalInput);
                        return d ? format(d, 'dd MMM yyyy', { locale: localeId }) : '-';
                      })()}
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-900">
                      {p.mahasiswaNama}
                    </td>
                    <td className="px-4 py-3 text-gray-600 font-mono text-xs">
                      {p.mahasiswaNIM}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-gray-900">
                      {formatRupiah(p.totalNominal)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Link
                        href={`/pembayaran/${p.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50 hover:text-gray-900 transition-colors"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Detail
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Result count & Load More */}
      {!loading && filteredData.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mt-2">
          <p className="text-xs text-[#6b7280]">
            Menampilkan {filteredData.length} dari {pembayaranList.length} data pembayaran terbaru.
          </p>
          {pembayaranList.length >= limitCount && (
            <button
              onClick={() => setLimitCount((prev) => prev + 50)}
              disabled={loading}
              className="px-4 py-2 text-sm font-medium text-[#1e3a5f] bg-white border border-gray-200 rounded-lg hover:bg-gray-50 focus:outline-none transition-colors cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Memuat...' : 'Muat Lebih Banyak'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
