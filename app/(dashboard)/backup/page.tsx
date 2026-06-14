'use client';

import { useState, useEffect } from 'react';
import {
  Shield,
  Database,
  RotateCcw,
  Clock,
  HardDrive,
  Upload,
  AlertTriangle,
  FileJson,
  Info,
  CheckCircle,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';

import { useAuth } from '@/lib/hooks/useAuth';
import { safeToDate } from '@/lib/utils/date';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import {
  createManualBackup,
  getBackupHistory,
  restoreFromBackup,
  type BackupHistoryItem,
} from '@/lib/firebase/services/backup';

export default function BackupPage() {
  const { user, adminData, loading: authLoading } = useAuth();
  const [history, setHistory] = useState<BackupHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  // States for actions
  const [backingUp, setBackingUp] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [selectedJsonData, setSelectedJsonData] = useState<any>(null);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Fetch backup logs
  async function loadHistory() {
    try {
      setLoadingHistory(true);
      const data = await getBackupHistory();
      setHistory(data);
    } catch (err) {
      console.error('Failed to load backup logs:', err);
    } finally {
      setLoadingHistory(false);
    }
  }

  useEffect(() => {
    loadHistory();
  }, []);

  // Handle Backup Manual
  async function handleBackup() {
    if (!adminData) return;
    try {
      setBackingUp(true);
      toast.loading('Sedang membuat backup data...', { id: 'backup' });
      await createManualBackup(adminData.nama || 'Admin');
      toast.success('Backup manual berhasil dibuat dan disimpan!', { id: 'backup' });
      await loadHistory();
    } catch (err) {
      console.error(err);
      toast.error('Gagal membuat backup data', { id: 'backup' });
    } finally {
      setBackingUp(false);
    }
  }

  // Handle file select/drag for restore
  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    processFile(file);
  }

  function processFile(file: File) {
    if (!file.name.endsWith('.json')) {
      toast.error('File harus berupa berkas JSON (.json)');
      return;
    }

    setSelectedFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        setSelectedJsonData(parsed);
        toast.success(`Berkas ${file.name} berhasil dibaca. Klik 'Restore Data' di bawah.`);
      } catch (err) {
        toast.error('Format berkas JSON rusak/tidak valid');
        setSelectedJsonData(null);
        setSelectedFileName('');
      }
    };
    reader.readAsText(file);
  }

  // Execute restore
  async function handleRestore() {
    if (!selectedJsonData) return;
    try {
      setRestoring(true);
      setConfirmOpen(false);
      toast.loading('Sedang memulihkan data sistem...', { id: 'restore' });
      
      await restoreFromBackup(selectedJsonData, user?.uid);
      
      toast.success('Data sistem berhasil dipulihkan! Halaman akan dimuat ulang.', { id: 'restore' });
      setTimeout(() => {
        window.location.reload();
      }, 2000);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Gagal memulihkan data sistem', { id: 'restore' });
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Page title */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Backup &amp; Restore</h1>
        <p className="text-sm text-muted mt-0.5">
          Kelola cadangan dan pemulihan data keuangan sistem
        </p>
      </div>

      {/* Auto-backup info card */}
      <div className="flex items-start gap-4 rounded-xl border border-blue-200 bg-blue-50 p-5 animate-fade-in">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-100">
          <Shield size={20} className="text-blue-600" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-blue-900">Backup Otomatis</h2>
          <p className="mt-1 text-sm text-blue-700 leading-relaxed">
            Sistem melakukan backup otomatis secara periodik ke Firebase Storage.
            Data yang di-backup meliputi seluruh koleksi database (mahasiswa, tagihan, pembayaran, angkatan, dll).
          </p>
          <div className="mt-3 flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-medium text-blue-700">
              <Clock size={12} />
              Setiap Minggu, 00:00 WIB
            </div>
            <div className="flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-medium text-blue-700">
              <Database size={12} />
              Semua Koleksi
            </div>
          </div>
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex flex-wrap gap-3">
        <button
          onClick={handleBackup}
          disabled={backingUp}
          className="
            flex items-center gap-2 rounded-lg bg-[#1e3a5f] px-5 py-2.5
            text-sm font-medium text-white hover:bg-[#162d4a] active:scale-[0.98]
            transition-all duration-200 shadow-sm cursor-pointer disabled:opacity-60
          "
        >
          <Database size={16} />
          {backingUp ? 'Memproses...' : 'Backup Manual Sekarang'}
        </button>
      </div>

      {/* Backup history section */}
      <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-100 overflow-hidden">
        <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-4">
          <Clock size={18} className="text-muted" />
          <h2 className="text-sm font-semibold text-gray-900">Riwayat Backup Logs</h2>
        </div>

        {loadingHistory ? (
          <div className="p-8 space-y-3">
            <div className="h-6 w-full bg-gray-100 rounded animate-pulse" />
            <div className="h-6 w-full bg-gray-100 rounded animate-pulse" />
          </div>
        ) : history.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/50 text-left font-medium text-gray-500">
                  <th className="px-5 py-3 w-16">No</th>
                  <th className="px-5 py-3">Nama Berkas</th>
                  <th className="px-5 py-3">Tanggal Dibuat</th>
                  <th className="px-5 py-3">Ukuran</th>
                  <th className="px-5 py-3">Jenis</th>
                  <th className="px-5 py-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {history.map((item, index) => (
                  <tr key={item.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-5 py-3.5 text-gray-500">{index + 1}</td>
                    <td className="px-5 py-3.5 font-mono text-[#1e3a5f] font-medium truncate max-w-xs">
                      {item.fileName}
                    </td>
                    <td className="px-5 py-3.5 text-gray-600">
                      {(() => {
                        const d = safeToDate(item.createdAt);
                        return d
                          ? format(d, 'dd MMMM yyyy, HH:mm', {
                              locale: localeId,
                            })
                          : '-';
                      })()}
                    </td>
                    <td className="px-5 py-3.5 text-gray-600">{item.ukuranFile}</td>
                    <td className="px-5 py-3.5">
                      <span className="inline-flex items-center rounded bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-800">
                        {item.type === 'manual' ? 'Manual' : 'Otomatis'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-center">
                      {item.status === 'berhasil' ? (
                        <span className="inline-flex items-center gap-1 text-green-700 bg-green-50 px-2 py-0.5 rounded text-xs font-semibold">
                          <CheckCircle size={12} />
                          Berhasil
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-red-700 bg-red-50 px-2 py-0.5 rounded text-xs font-semibold">
                          <XCircle size={12} />
                          Gagal
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          /* Empty state */
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gray-100 mb-4">
              <HardDrive size={28} className="text-gray-300" />
            </div>
            <p className="text-sm font-medium text-gray-500">Belum ada riwayat backup</p>
            <p className="text-xs text-gray-400 mt-1">
              Catatan backup manual dan otomatis akan tampil di sini setelah dilakukan.
            </p>
          </div>
        )}
      </div>

      {/* Restore section */}
      <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-100 overflow-hidden">
        <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-4">
          <RotateCcw size={18} className="text-muted" />
          <h2 className="text-sm font-semibold text-gray-900">Restore Data Sistem</h2>
        </div>

        <div className="p-5 space-y-5">
          {/* Warning alert */}
          <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
            <AlertTriangle size={20} className="text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-amber-800">Perhatian Sebelum Memulihkan Data</p>
              <p className="mt-1 text-sm text-amber-700 leading-relaxed">
                Proses pemulihan data (Restore) akan menghapus seluruh data aktif di Firestore saat ini (mahasiswa, tagihan, pembayaran, angkatan, dll) dan menggantinya dengan data dari file backup JSON yang Anda upload. 
                Tindakan ini <strong>tidak dapat dibatalkan</strong>.
              </p>
            </div>
          </div>

          {/* File upload area */}
          <div className="relative rounded-xl border-2 border-dashed border-gray-300 hover:border-[#1e3a5f]/40 transition-colors">
            <input
              type="file"
              accept=".json"
              onChange={handleFileChange}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gray-100 mb-4">
                <Upload size={24} className="text-gray-400" />
              </div>
              {selectedFileName ? (
                <div>
                  <p className="text-sm font-semibold text-[#1e3a5f]">{selectedFileName}</p>
                  <p className="text-xs text-green-600 font-medium mt-1">Berkas JSON terpilih</p>
                </div>
              ) : (
                <>
                  <p className="text-sm font-medium text-gray-600">
                    Klik di sini atau tarik file backup (.json) untuk memilih berkas
                  </p>
                  <p className="text-xs text-gray-400 mt-1.5">Format yang didukung: .json saja</p>
                </>
              )}
            </div>
          </div>

          {/* Restore button */}
          <div className="flex justify-end">
            <button
              onClick={() => setConfirmOpen(true)}
              disabled={!selectedJsonData || restoring}
              className="
                flex items-center gap-2 rounded-lg bg-amber-600 px-5 py-2.5
                text-sm font-medium text-white hover:bg-amber-700 active:scale-[0.98]
                transition-all duration-200 shadow-sm cursor-pointer
                disabled:opacity-50 disabled:cursor-not-allowed
              "
            >
              <RotateCcw size={16} className={restoring ? 'animate-spin' : ''} />
              {restoring ? 'Memulihkan...' : 'Mulai Restore Data'}
            </button>
          </div>

          {/* Info note */}
          <div className="flex items-start gap-2 rounded-lg bg-gray-50 px-4 py-3">
            <Info size={16} className="text-muted shrink-0 mt-0.5" />
            <p className="text-xs text-muted leading-relaxed">
              Proses restore mengharuskan halaman di-refresh setelah selesai. Jangan menutup browser atau mematikan koneksi internet selama data sedang dikirimkan ke database.
            </p>
          </div>
        </div>
      </div>

      {/* Confirmation Dialog for Restore */}
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleRestore}
        title="Konfirmasi Pemulihan Data (Restore)"
        message="Apakah Anda yakin ingin memulihkan data? Seluruh data Firestore yang aktif akan digantikan dengan isi berkas backup ini. Untuk melanjutkan, silakan ketik 'PULIHKAN' di bawah."
        confirmText="Ya, Mulai Restore"
        cancelText="Batal"
        variant="danger"
        requireTyping="PULIHKAN"
        loading={restoring}
      />
    </div>
  );
}
