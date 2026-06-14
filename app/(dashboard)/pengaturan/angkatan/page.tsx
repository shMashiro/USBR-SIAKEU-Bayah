'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  X,
  GraduationCap,
  DollarSign,
  BookOpen,
} from 'lucide-react';
import { toast } from 'sonner';

import { useAuth } from '@/lib/hooks/useAuth';
import { SkeletonTable } from '@/components/ui/LoadingSkeleton';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { formatRupiah } from '@/lib/utils/currency';
import {
  getAngkatanList,
  createAngkatan,
  updateAngkatan,
  deleteAngkatan,
} from '@/lib/firebase/services/angkatan';
import type { Angkatan, AngkatanFormData, BiayaAngkatan } from '@/types';

/* ------------------------------------------------------------------ */
/*  Biaya field config                                                */
/* ------------------------------------------------------------------ */

interface BiayaFieldConfig {
  key: keyof BiayaAngkatan;
  label: string;
  defaultValue: number;
}

const BIAYA_FIELDS: BiayaFieldConfig[] = [
  { key: 'pmb', label: 'Biaya PMB', defaultValue: 0 },
  { key: 'pkkmb', label: 'Biaya PKKMB', defaultValue: 0 },
  { key: 'dsp', label: 'Dana Sumbangan Pendidikan', defaultValue: 0 },
  { key: 'reg_kms', label: 'Registrasi & Kemahasiswaan', defaultValue: 0 },
  { key: 'spp_per_sks', label: 'SPP per SKS', defaultValue: 50000 },
  { key: 'bkm', label: 'Bakti Karya Mahasiswa / KKN', defaultValue: 0 },
  { key: 'pplk', label: 'PPLK / Kerja Praktik', defaultValue: 0 },
  { key: 'sk_bim', label: 'SK Bimbingan', defaultValue: 0 },
  { key: 'bimbingan', label: 'Bimbingan', defaultValue: 0 },
  { key: 'sidang', label: 'Sidang', defaultValue: 0 },
  { key: 'wisuda', label: 'Wisuda', defaultValue: 0 },
  { key: 'semester_pendek_per_sks', label: 'Semester Pendek per SKS', defaultValue: 0 },
];

function getDefaultBiaya(): BiayaAngkatan {
  const biaya: Record<string, number> = {};
  BIAYA_FIELDS.forEach((f) => {
    biaya[f.key] = f.defaultValue;
  });
  return biaya as unknown as BiayaAngkatan;
}

function getTotalBiaya(biaya: BiayaAngkatan): number {
  return (
    biaya.pmb +
    biaya.pkkmb +
    biaya.dsp +
    biaya.reg_kms +
    biaya.bkm +
    biaya.pplk +
    biaya.sk_bim +
    biaya.bimbingan +
    biaya.sidang +
    biaya.wisuda
  );
}

/* ------------------------------------------------------------------ */
/*  Rupiah Input — number field with display formatting               */
/* ------------------------------------------------------------------ */

function RupiahInput({
  label,
  value,
  onChange,
  id,
}: {
  label: string;
  value: number;
  onChange: (val: number) => void;
  id: string;
}) {
  const [displayValue, setDisplayValue] = useState(value.toString());
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setDisplayValue(value.toString());
    }
  }, [value, isFocused]);

  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-gray-700 mb-1.5">
        {label}
      </label>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted select-none">
          Rp
        </span>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          value={isFocused ? displayValue : new Intl.NumberFormat('id-ID').format(value)}
          onChange={(e) => {
            const raw = e.target.value.replace(/[^\d]/g, '');
            setDisplayValue(raw);
            onChange(parseInt(raw, 10) || 0);
          }}
          onFocus={() => {
            setIsFocused(true);
            setDisplayValue(value === 0 ? '' : value.toString());
          }}
          onBlur={() => setIsFocused(false)}
          className="
            w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3
            text-sm text-gray-900
            focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]/20
            transition-colors
          "
          placeholder="0"
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Modal form                                                        */
/* ------------------------------------------------------------------ */

interface AngkatanModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (data: AngkatanFormData) => Promise<void>;
  editData?: Angkatan | null;
}

function AngkatanModal({ open, onClose, onSave, editData }: AngkatanModalProps) {
  const isEdit = !!editData;
  const [saving, setSaving] = useState(false);
  const [formId, setFormId] = useState(editData?.id || '');
  const [namaAngkatan, setNamaAngkatan] = useState(editData?.namaAngkatan || '');
  const [tahunMasuk, setTahunMasuk] = useState(editData?.tahunMasuk || '');
  const [biaya, setBiaya] = useState<BiayaAngkatan>(editData?.biaya || getDefaultBiaya());

  // Reset form when editData changes
  useEffect(() => {
    if (open) {
      setFormId(editData?.id || '');
      setNamaAngkatan(editData?.namaAngkatan || '');
      setTahunMasuk(editData?.tahunMasuk || '');
      setBiaya(editData?.biaya || getDefaultBiaya());
    }
  }, [open, editData]);

  const handleBiayaChange = (key: keyof BiayaAngkatan, value: number) => {
    setBiaya((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formId.trim() || !namaAngkatan.trim() || !tahunMasuk.trim()) {
      toast.error('Mohon lengkapi semua field yang wajib diisi');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        id: formId.trim(),
        namaAngkatan: namaAngkatan.trim(),
        tahunMasuk: tahunMasuk.trim(),
        biaya,
      });
      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Terjadi kesalahan';
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal card */}
      <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-2xl animate-scale-in max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1e3a5f]/10">
              <GraduationCap size={18} className="text-[#1e3a5f]" />
            </div>
            <h2 className="text-lg font-semibold text-gray-900">
              {isEdit ? 'Edit Angkatan' : 'Tambah Angkatan'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors"
            aria-label="Tutup"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body — scrollable */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="overflow-y-auto flex-1 px-6 py-5 space-y-6">
            {/* Basic info */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                <BookOpen size={14} className="text-muted" />
                Informasi Dasar
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="angkatan-id" className="block text-xs font-medium text-gray-700 mb-1.5">
                    ID (Tahun) <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="angkatan-id"
                    type="text"
                    value={formId}
                    onChange={(e) => setFormId(e.target.value)}
                    disabled={isEdit}
                    placeholder="2025"
                    className="
                      w-full rounded-lg border border-gray-300 px-3 py-2 text-sm
                      focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]/20
                      transition-colors disabled:bg-gray-50 disabled:text-muted
                    "
                  />
                </div>
                <div>
                  <label htmlFor="angkatan-nama" className="block text-xs font-medium text-gray-700 mb-1.5">
                    Nama Angkatan <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="angkatan-nama"
                    type="text"
                    value={namaAngkatan}
                    onChange={(e) => setNamaAngkatan(e.target.value)}
                    placeholder="Angkatan 2025"
                    className="
                      w-full rounded-lg border border-gray-300 px-3 py-2 text-sm
                      focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]/20
                      transition-colors
                    "
                  />
                </div>
                <div>
                  <label htmlFor="angkatan-tahun" className="block text-xs font-medium text-gray-700 mb-1.5">
                    Tahun Masuk <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="angkatan-tahun"
                    type="text"
                    value={tahunMasuk}
                    onChange={(e) => setTahunMasuk(e.target.value)}
                    placeholder="2025"
                    className="
                      w-full rounded-lg border border-gray-300 px-3 py-2 text-sm
                      focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]/20
                      transition-colors
                    "
                  />
                </div>
              </div>
            </div>

            {/* Biaya fields */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                <DollarSign size={14} className="text-muted" />
                Struktur Biaya
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {BIAYA_FIELDS.map((field) => (
                  <RupiahInput
                    key={field.key}
                    id={`biaya-${field.key}`}
                    label={field.label}
                    value={biaya[field.key]}
                    onChange={(val) => handleBiayaChange(field.key, val)}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 border-t border-gray-100 px-6 py-4 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="
                rounded-lg border border-gray-300 px-4 py-2.5
                text-sm font-medium text-gray-700
                hover:bg-gray-50 active:bg-gray-100
                transition-colors disabled:opacity-50
              "
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="
                flex items-center gap-2 rounded-lg bg-[#1e3a5f] px-5 py-2.5
                text-sm font-medium text-white
                hover:bg-[#162d4a] active:scale-[0.98]
                transition-all disabled:opacity-50 disabled:cursor-not-allowed
              "
            >
              {saving && (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              )}
              {isEdit ? 'Simpan Perubahan' : 'Tambah Angkatan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Page component                                                    */
/* ------------------------------------------------------------------ */

export default function AngkatanPage() {
  const { loading: authLoading } = useAuth();
  const [angkatanList, setAngkatanList] = useState<Angkatan[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Angkatan | null>(null);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<Angkatan | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  /* Fetch data */
  const fetchData = useCallback(async () => {
    try {
      const list = await getAngkatanList();
      setAngkatanList(list);
    } catch (err) {
      toast.error('Gagal memuat data angkatan');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  /* Handlers */
  const handleOpenCreate = () => {
    setEditTarget(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (angkatan: Angkatan) => {
    setEditTarget(angkatan);
    setModalOpen(true);
  };

  const handleSave = async (data: AngkatanFormData) => {
    if (editTarget) {
      await updateAngkatan(editTarget.id, {
        namaAngkatan: data.namaAngkatan,
        tahunMasuk: data.tahunMasuk,
        biaya: data.biaya,
      });
      toast.success('Angkatan berhasil diperbarui');
    } else {
      await createAngkatan(data);
      toast.success('Angkatan berhasil ditambahkan');
    }
    await fetchData();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      await deleteAngkatan(deleteTarget.id);
      toast.success(`Angkatan "${deleteTarget.namaAngkatan}" berhasil dihapus`);
      setDeleteTarget(null);
      await fetchData();
    } catch (err) {
      toast.error('Gagal menghapus angkatan');
      console.error(err);
    } finally {
      setDeleteLoading(false);
    }
  };

  /* Render */
  const isLoading = authLoading || loading;

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Kelola Angkatan</h1>
          <p className="text-sm text-muted mt-0.5">
            Atur data angkatan dan struktur biaya pendidikan
          </p>
        </div>
        <button
          onClick={handleOpenCreate}
          className="
            inline-flex items-center gap-2 rounded-lg bg-[#1e3a5f] px-4 py-2.5
            text-sm font-medium text-white shadow-sm
            hover:bg-[#162d4a] active:scale-[0.98]
            transition-all
          "
        >
          <Plus size={16} />
          Tambah Angkatan
        </button>
      </div>

      {/* Table card */}
      <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-100 overflow-hidden">
        {isLoading ? (
          <SkeletonTable rows={5} columns={5} />
        ) : angkatanList.length === 0 ? (
          /* Empty state */
          <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gray-100 mb-4">
              <GraduationCap size={24} className="text-gray-400" />
            </div>
            <h3 className="text-sm font-semibold text-gray-900 mb-1">
              Belum ada data angkatan
            </h3>
            <p className="text-xs text-muted mb-4 max-w-xs">
              Mulai dengan menambahkan angkatan pertama beserta struktur biayanya
            </p>
            <button
              onClick={handleOpenCreate}
              className="
                inline-flex items-center gap-2 rounded-lg bg-[#1e3a5f] px-4 py-2
                text-sm font-medium text-white
                hover:bg-[#162d4a] transition-colors
              "
            >
              <Plus size={14} />
              Tambah Angkatan
            </button>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50/50">
                    <th className="px-5 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">
                      Nama Angkatan
                    </th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">
                      Tahun Masuk
                    </th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">
                      SPP / SKS
                    </th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">
                      Total Biaya Tetap
                    </th>
                    <th className="px-5 py-3 text-right text-xs font-semibold text-muted uppercase tracking-wider">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {angkatanList.map((a) => (
                    <tr
                      key={a.id}
                      className="border-b border-gray-100 last:border-0 hover:bg-gray-50 transition-colors"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-xs font-bold text-[#1e3a5f]">
                            {a.id}
                          </div>
                          <span className="font-medium text-gray-900">
                            {a.namaAngkatan}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-gray-600">{a.tahunMasuk}</td>
                      <td className="px-5 py-4 text-gray-600 font-mono text-xs">
                        {formatRupiah(a.biaya.spp_per_sks)}
                      </td>
                      <td className="px-5 py-4 text-gray-600 font-mono text-xs">
                        {formatRupiah(getTotalBiaya(a.biaya))}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => handleOpenEdit(a)}
                            className="
                              flex h-8 w-8 items-center justify-center rounded-lg
                              text-gray-400 hover:bg-[#1e3a5f]/10 hover:text-[#1e3a5f]
                              transition-colors
                            "
                            title="Edit"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            onClick={() => setDeleteTarget(a)}
                            className="
                              flex h-8 w-8 items-center justify-center rounded-lg
                              text-gray-400 hover:bg-red-50 hover:text-red-600
                              transition-colors
                            "
                            title="Hapus"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="md:hidden divide-y divide-gray-100">
              {angkatanList.map((a) => (
                <div key={a.id} className="p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-xs font-bold text-[#1e3a5f]">
                        {a.id}
                      </div>
                      <div>
                        <p className="font-medium text-gray-900 text-sm">{a.namaAngkatan}</p>
                        <p className="text-xs text-muted">Tahun Masuk: {a.tahunMasuk}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleOpenEdit(a)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 hover:bg-[#1e3a5f]/10 hover:text-[#1e3a5f] transition-colors"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        onClick={() => setDeleteTarget(a)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-gray-50 px-3 py-2">
                      <p className="text-muted">SPP / SKS</p>
                      <p className="font-mono font-medium text-gray-900">
                        {formatRupiah(a.biaya.spp_per_sks)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-gray-50 px-3 py-2">
                      <p className="text-muted">Total Biaya Tetap</p>
                      <p className="font-mono font-medium text-gray-900">
                        {formatRupiah(getTotalBiaya(a.biaya))}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Create / Edit Modal */}
      <AngkatanModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditTarget(null);
        }}
        onSave={handleSave}
        editData={editTarget}
      />

      {/* Delete confirmation */}
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        variant="danger"
        title="Hapus Angkatan"
        message={`Anda yakin ingin menghapus "${deleteTarget?.namaAngkatan}"? Data ini tidak dapat dikembalikan.`}
        confirmText="Ya, Hapus"
        requireTyping={deleteTarget?.namaAngkatan}
        loading={deleteLoading}
      />
    </div>
  );
}
