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
  detectDuplicates,
  type BackupHistoryItem,
  type DuplicateItem,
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

  // New duplicate check states
  const [duplicates, setDuplicates] = useState<DuplicateItem[]>([]);
  const [resolutions, setResolutions] = useState<Record<string, 'replace' | 'skip'>>({});
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);

  // Manual Backup customization states
  const COLLECTIONS_LIST = [
    { key: 'admins', label: 'Admins' },
    { key: 'angkatan', label: 'Angkatan & Biaya Pokok' },
    { key: 'semester', label: 'Semester / Tahun Akademik' },
    { key: 'mahasiswa', label: 'Data Mahasiswa' },
    { key: 'tagihan', label: 'Tagihan Mahasiswa' },
    { key: 'pembayaran', label: 'Transaksi & Nota Pembayaran' },
    { key: 'notifikasi', label: 'Log Notifikasi' },
    { key: 'jenis_biaya', label: 'Master Jenis Biaya' },
    { key: 'tarif_biaya', label: 'Tarif Biaya Jurusan' },
    { key: 'kms_holds', label: 'Holds REG / KMS' },
    { key: 'tagihan_payment_items', label: 'Rincian Alokasi Transaksi' },
  ];

  const [selectedBackupCollections, setSelectedBackupCollections] = useState<string[]>(
    COLLECTIONS_LIST.map((c) => c.key)
  );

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
      const { fileName, fileContent } = await createManualBackup(adminData.nama || 'Admin', selectedBackupCollections);

      // Trigger direct download to device
      const blob = new Blob([fileContent], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success('Backup manual berhasil diunduh ke perangkat!', { id: 'backup' });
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
    reader.onload = async (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        setSelectedJsonData(parsed);
        setCheckingDuplicates(true);
        toast.loading('Memeriksa duplikasi data...', { id: 'dup-check' });

        const dups = await detectDuplicates(parsed);
        setDuplicates(dups);

        // Initialize all resolutions to 'skip' (safe default)
        const initialResolutions: Record<string, 'replace' | 'skip'> = {};
        dups.forEach((dup) => {
          initialResolutions[`${dup.collection}/${dup.id}`] = 'skip';
        });
        setResolutions(initialResolutions);

        toast.dismiss('dup-check');
        if (dups.length > 0) {
          toast.warning(`Menemukan ${dups.length} data duplikat. Silakan tentukan aksi di tabel bawah.`);
        } else {
          toast.success(`Berkas ${file.name} berhasil dibaca dan tidak ada duplikasi data.`);
        }
      } catch (err) {
        toast.dismiss('dup-check');
        toast.error('Format berkas JSON rusak/tidak valid');
        setSelectedJsonData(null);
        setSelectedFileName('');
        setDuplicates([]);
      } finally {
        setCheckingDuplicates(false);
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
      
      await restoreFromBackup(selectedJsonData, user?.uid, resolutions);
      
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

      {/* Expanded Manual Backup Controls */}
      <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-100 p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
          <Database size={18} className="text-[#1e3a5f]" />
          <h2 className="text-sm font-semibold text-gray-900">Perluas & Kustomisasi Backup Manual</h2>
        </div>
        
        <p className="text-xs text-muted leading-relaxed">
          Pilih koleksi data spesifik yang ingin dicadangkan. Memilih hanya beberapa koleksi akan menghemat kuota pembacaan Firestore (Firestore Reads) dan mengurangi penggunaan bandwidth secara signifikan untuk menekan biaya Firebase Billing Anda.
        </p>

        {/* Checkbox grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {COLLECTIONS_LIST.map((col) => {
            const isChecked = selectedBackupCollections.includes(col.key);
            return (
              <label key={col.key} className="flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer p-2 rounded-lg hover:bg-gray-50 border border-gray-150 transition-colors">
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => {
                    if (isChecked) {
                      setSelectedBackupCollections(selectedBackupCollections.filter((k) => k !== col.key));
                    } else {
                      setSelectedBackupCollections([...selectedBackupCollections, col.key]);
                    }
                  }}
                  className="rounded border-gray-300 text-[#1e3a5f] focus:ring-[#1e3a5f] cursor-pointer"
                />
                {col.label}
              </label>
            );
          })}
        </div>

        {/* Global Select/Deselect buttons */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSelectedBackupCollections(COLLECTIONS_LIST.map((c) => c.key))}
            className="text-[11px] font-semibold text-[#1e3a5f] hover:underline cursor-pointer"
          >
            Pilih Semua (Select All)
          </button>
          <span className="text-gray-300">|</span>
          <button
            type="button"
            onClick={() => setSelectedBackupCollections([])}
            className="text-[11px] font-semibold text-gray-600 hover:underline cursor-pointer"
          >
            Bersihkan (Clear)
          </button>
        </div>

        {/* Action Button */}
        <div className="pt-2 border-t border-gray-100 flex justify-end">
          <button
            onClick={handleBackup}
            disabled={backingUp || selectedBackupCollections.length === 0}
            className="
              flex items-center gap-2 rounded-lg bg-[#1e3a5f] px-5 py-2.5
              text-sm font-medium text-white hover:bg-[#162d4a] active:scale-[0.98]
              transition-all duration-200 shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed
            "
          >
            <Database size={16} />
            {backingUp ? 'Memproses Backup...' : 'Mulai Backup Data Terpilih'}
          </button>
        </div>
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
                Proses pemulihan data (Restore) sekarang bersifat <strong>additive</strong> (tidak akan menghapus data database yang sudah ada).
                Jika terdeteksi ID dokumen yang sama (duplikat), Anda dapat memilih apakah ingin menimpa data tersebut (Overwrite) atau mengabaikannya (Keep).
                Data Admin yang saat ini sedang login tidak akan terganggu atau hilang.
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

          {/* Duplicate resolution table */}
          {duplicates.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/30 p-4 space-y-3">
              <div className="flex items-center gap-2 text-amber-800">
                <AlertTriangle size={18} />
                <h3 className="text-sm font-semibold">Resolusi Data Duplikat ({duplicates.length} data)</h3>
              </div>
              <p className="text-xs text-amber-700">
                Dokumen-dokumen berikut sudah terdaftar di database saat ini. Silakan pilih aksi untuk masing-masing dokumen:
              </p>
              <div className="overflow-x-auto max-h-60 rounded-lg border border-amber-200 bg-white">
                <table className="w-full text-xs text-left">
                  <thead className="bg-amber-50 text-amber-800 font-semibold border-b border-amber-200">
                    <tr>
                      <th className="px-4 py-2">Koleksi</th>
                      <th className="px-4 py-2">ID Dokumen</th>
                      <th className="px-4 py-2">Info Pendukung</th>
                      <th className="px-4 py-2 text-center w-40">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {duplicates.map((dup) => {
                      const resKey = `${dup.collection}/${dup.id}`;
                      const currentVal = resolutions[resKey] || 'skip';

                      // Extract helper information labels
                      let infoStr = '—';
                      if (dup.existingData?.nama) infoStr = `Nama: ${dup.existingData.nama}`;
                      else if (dup.existingData?.label) infoStr = `Label: ${dup.existingData.label}`;
                      else if (dup.existingData?.nim) infoStr = `NIM: ${dup.existingData.nim}`;
                      else if (dup.existingData?.namaAngkatan) infoStr = `Nama Angkatan: ${dup.existingData.namaAngkatan}`;

                      return (
                        <tr key={resKey} className="hover:bg-amber-50/10">
                          <td className="px-4 py-2 font-medium text-gray-700 capitalize">{dup.collection.replace('_', ' ')}</td>
                          <td className="px-4 py-2 font-mono text-gray-600">{dup.id}</td>
                          <td className="px-4 py-2 text-gray-500">{infoStr}</td>
                          <td className="px-4 py-2 text-center">
                            <select
                              value={currentVal}
                              onChange={(e) => {
                                setResolutions({
                                  ...resolutions,
                                  [resKey]: e.target.value as 'replace' | 'skip',
                                });
                              }}
                              className="rounded border border-gray-300 p-1 text-xs focus:outline-none focus:ring-1 focus:ring-amber-500"
                            >
                              <option value="skip">Abaikan (Keep)</option>
                              <option value="replace">Ganti (Overwrite)</option>
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex gap-2 justify-end text-xs">
                <button
                  type="button"
                  onClick={() => {
                    const newRes = { ...resolutions };
                    duplicates.forEach((dup) => {
                      newRes[`${dup.collection}/${dup.id}`] = 'replace';
                    });
                    setResolutions(newRes);
                  }}
                  className="px-2.5 py-1 rounded bg-amber-100 text-amber-800 font-medium hover:bg-amber-200 cursor-pointer"
                >
                  Ganti Semua (Overwrite All)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const newRes = { ...resolutions };
                    duplicates.forEach((dup) => {
                      newRes[`${dup.collection}/${dup.id}`] = 'skip';
                    });
                    setResolutions(newRes);
                  }}
                  className="px-2.5 py-1 rounded bg-gray-100 text-gray-700 font-medium hover:bg-gray-200 cursor-pointer"
                >
                  Abaikan Semua (Keep All)
                </button>
              </div>
            </div>
          )}

          {/* Restore button */}
          <div className="flex justify-end">
            <button
              onClick={() => setConfirmOpen(true)}
              disabled={!selectedJsonData || restoring || checkingDuplicates}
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
