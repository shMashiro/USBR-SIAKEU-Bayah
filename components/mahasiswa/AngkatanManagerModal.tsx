'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  X,
  GraduationCap,
  DollarSign,
  BookOpen,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';

import { SkeletonTable } from '@/components/ui/LoadingSkeleton';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import {
  getAngkatanList,
  createAngkatan,
  updateAngkatan,
  deleteAngkatan,
} from '@/lib/firebase/services/angkatan';
import type { Angkatan, AngkatanFormData, BiayaAngkatan, Mahasiswa } from '@/types';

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
  { key: 'bkm', label: 'Bakti Karya Mahasiswa / KKN', defaultValue: 0 },
  { key: 'pplk', label: 'PPLK / Kerja Praktik', defaultValue: 0 },
  { key: 'sk_bim', label: 'SK Bimbingan', defaultValue: 0 },
  { key: 'bimbingan', label: 'Bimbingan', defaultValue: 0 },
  { key: 'sidang', label: 'Sidang', defaultValue: 0 },
  { key: 'wisuda', label: 'Wisuda', defaultValue: 0 },
  { key: 'semester_pendek_per_sks', label: 'Semester Pendek per SKS', defaultValue: 0 },
];

function getDefaultBiaya(): BiayaAngkatan {
  const biaya: Record<string, any> = {};
  BIAYA_FIELDS.forEach((f) => {
    biaya[f.key] = f.defaultValue;
  });
  biaya.spp_per_jurusan = {};
  return biaya as unknown as BiayaAngkatan;
}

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

interface AngkatanFormModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (data: AngkatanFormData) => Promise<void>;
  editData?: Angkatan | null;
  prodiOptions: string[];
}

function AngkatanFormModal({ open, onClose, onSave, editData, prodiOptions }: AngkatanFormModalProps) {
  const isEdit = !!editData;
  const [saving, setSaving] = useState(false);
  const [formId, setFormId] = useState(editData?.id || '');
  const [namaAngkatan, setNamaAngkatan] = useState(editData?.namaAngkatan || '');
  const [tahunMasuk, setTahunMasuk] = useState(editData?.tahunMasuk || '');
  const [biaya, setBiaya] = useState<BiayaAngkatan>(editData?.biaya || getDefaultBiaya());
  const [sppPerJurusan, setSppPerJurusan] = useState<Record<string, number>>({});

  useEffect(() => {
    if (open) {
      setFormId(editData?.id || '');
      setNamaAngkatan(editData?.namaAngkatan || '');
      setTahunMasuk(editData?.tahunMasuk || '');
      setBiaya(editData?.biaya || getDefaultBiaya());
      setSppPerJurusan(editData?.biaya?.spp_per_jurusan ?? {});
    }
  }, [open, editData]);

  const sppEntries = Object.entries(sppPerJurusan);

  const handleBiayaChange = (key: keyof BiayaAngkatan, value: number) => {
    setBiaya((prev) => ({ ...prev, [key]: value }));
  };

  const handleAddSppRow = () => {
    const key = `__new_${Date.now()}`;
    setSppPerJurusan((prev) => ({ ...prev, [key]: 0 }));
  };

  const handleRemoveSppRow = (key: string) => {
    setSppPerJurusan((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSppProdiChange = (oldKey: string, newProdi: string) => {
    setSppPerJurusan((prev) => {
      const next: Record<string, number> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (k === oldKey) {
          next[newProdi] = v;
        } else {
          next[k] = v;
        }
      }
      return next;
    });
  };

  const handleSppNominalChange = (key: string, value: number) => {
    setSppPerJurusan((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formId.trim() || !namaAngkatan.trim() || !tahunMasuk.trim()) {
      toast.error('Mohon lengkapi semua field yang wajib diisi');
      return;
    }

    const cleanSpp: Record<string, number> = {};
    for (const [k, v] of Object.entries(sppPerJurusan)) {
      const cleanKey = k.startsWith('__new_') ? '' : k;
      if (cleanKey && v > 0) {
        cleanSpp[cleanKey] = v;
      }
    }

    setSaving(true);
    try {
      await onSave({
        id: formId.trim(),
        namaAngkatan: namaAngkatan.trim(),
        tahunMasuk: tahunMasuk.trim(),
        biaya: { ...biaya, spp_per_jurusan: cleanSpp },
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
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-2xl max-h-[85vh] flex flex-col z-10 animate-scale-up">
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1e3a5f]/10">
              <GraduationCap size={18} className="text-[#1e3a5f]" />
            </div>
            <h2 className="text-lg font-semibold text-gray-900">
              {isEdit ? 'Edit Struktur Biaya Angkatan' : 'Tambah Angkatan Baru'}
            </h2>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:bg-gray-100 p-1.5 rounded-full transition-colors">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="overflow-y-auto flex-1 px-6 py-5 space-y-6">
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
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]/20 transition-colors disabled:bg-gray-50"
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
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]/20 transition-colors"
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
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]/20 transition-colors"
                  />
                </div>
              </div>
            </div>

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
                    value={(biaya as any)[field.key] ?? field.defaultValue}
                    onChange={(val) => handleBiayaChange(field.key, val)}
                  />
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                <GraduationCap size={14} className="text-muted" />
                SPP per Jurusan
              </h3>
              <div className="space-y-3">
                {sppEntries.map(([prodi, nominal]) => {
                  const isNewRow = prodi.startsWith('__new_');
                  return (
                    <div key={prodi} className="flex items-end gap-3">
                      <div className="flex-1">
                        <label className="block text-xs font-medium text-gray-700 mb-1.5">Program Studi</label>
                        {isNewRow ? (
                          <select
                            value=""
                            onChange={(e) => {
                              if (e.target.value === '__custom__') {
                                const custom = prompt('Masukkan nama program studi:');
                                if (custom?.trim()) {
                                  handleSppProdiChange(prodi, custom.trim());
                                }
                              } else if (e.target.value) {
                                handleSppProdiChange(prodi, e.target.value);
                              }
                            }}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm bg-white focus:border-[#1e3a5f] outline-none"
                          >
                            <option value="">Pilih Prodi...</option>
                            {prodiOptions
                              .filter((p) => !sppPerJurusan[p])
                              .map((p) => (
                                <option key={p} value={p}>{p}</option>
                              ))}
                            <option value="__custom__">Lainnya (input manual)...</option>
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={prodi}
                            readOnly
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm bg-gray-50 text-gray-500"
                          />
                        )}
                      </div>

                      <div className="w-48">
                        <RupiahInput
                          label="Nominal SPP"
                          id={`spp-${prodi}`}
                          value={nominal}
                          onChange={(val) => handleSppNominalChange(prodi, val)}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveSppRow(prodi)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 transition-colors shrink-0"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleAddSppRow}
                className="mt-3 inline-flex items-center gap-2 rounded-lg border border-dashed border-gray-300 px-4 py-2 text-sm font-medium text-gray-600 hover:border-[#1e3a5f] hover:text-[#1e3a5f] transition-colors"
              >
                <Plus size={14} />
                Tambah Jurusan
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-gray-100 px-6 py-4 shrink-0 bg-gray-50/50">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 rounded-lg bg-[#1e3a5f] px-5 py-2 text-sm font-medium text-white hover:bg-[#162d4a] transition-all disabled:opacity-50"
            >
              {saving && <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />}
              {isEdit ? 'Simpan Perubahan' : 'Tambah Angkatan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export interface AngkatanManagerModalProps {
  open: boolean;
  onClose: () => void;
  mahasiswaList: Mahasiswa[];
  onAngkatanChanged: () => void;
}

export default function AngkatanManagerModal({
  open,
  onClose,
  mahasiswaList,
  onAngkatanChanged,
}: AngkatanManagerModalProps) {
  const [angkatanList, setAngkatanList] = useState<Angkatan[]>([]);
  const [loading, setLoading] = useState(true);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Angkatan | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Angkatan | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const fetchAngkatans = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getAngkatanList();
      setAngkatanList(data);
    } catch (err) {
      toast.error('Gagal memuat data angkatan');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      fetchAngkatans();
    }
  }, [open, fetchAngkatans]);

  const mhsStats = useMemo(() => {
    const statsMap: Record<string, { reguler: number; nonReguler: number; nonaktif: number }> = {};
    mahasiswaList.forEach((mhs) => {
      if (!statsMap[mhs.angkatanId]) {
        statsMap[mhs.angkatanId] = { reguler: 0, nonReguler: 0, nonaktif: 0 };
      }
      const entry = statsMap[mhs.angkatanId];
      if (mhs.isPindahan) {
        entry.nonReguler++;
      } else if (['cuti', 'lulus', 'keluar'].includes(mhs.statusMahasiswa)) {
        entry.nonaktif++;
      } else if (mhs.statusMahasiswa === 'aktif') {
        entry.reguler++;
      }
    });
    return statsMap;
  }, [mahasiswaList]);

  const prodiOptions = useMemo(() => {
    const set = new Set(mahasiswaList.map((m) => m.prodi).filter(Boolean));
    return Array.from(set).sort();
  }, [mahasiswaList]);

  const handleOpenCreate = () => {
    setEditTarget(null);
    setFormModalOpen(true);
  };

  const handleOpenEdit = (a: Angkatan) => {
    setEditTarget(a);
    setFormModalOpen(true);
  };

  const handleSave = async (data: AngkatanFormData) => {
    if (editTarget) {
      await updateAngkatan(editTarget.id, {
        namaAngkatan: data.namaAngkatan,
        tahunMasuk: data.tahunMasuk,
        biaya: data.biaya,
      });
      toast.success('Struktur angkatan berhasil diperbarui');
    } else {
      await createAngkatan(data);
      toast.success('Angkatan baru berhasil ditambahkan');
    }
    await fetchAngkatans();
    onAngkatanChanged();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      await deleteAngkatan(deleteTarget.id);
      toast.success(`Angkatan "${deleteTarget.namaAngkatan}" berhasil dihapus`);
      setDeleteTarget(null);
      await fetchAngkatans();
      onAngkatanChanged();
    } catch (err) {
      toast.error('Gagal menghapus angkatan');
      console.error(err);
    } finally {
      setDeleteLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div className="relative w-full max-w-4xl rounded-2xl bg-white shadow-2xl max-h-[85vh] flex flex-col z-10 animate-scale-up">
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1e3a5f]/10">
              <GraduationCap size={18} className="text-[#1e3a5f]" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900">Kelola Angkatan</h2>
              <p className="text-xs text-gray-500">Atur angkatan masuk beserta seluruh rincian struktur biaya</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:bg-gray-100 p-1.5 rounded-full transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
          <span className="text-xs font-semibold text-gray-600 uppercase tracking-wider">Daftar Angkatan</span>
          <button
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1e3a5f] hover:bg-[#162d4a] text-white px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer"
          >
            <Plus size={14} />
            Tambah Angkatan
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {loading ? (
            <div className="py-8"><SkeletonTable rows={4} columns={5} /></div>
          ) : angkatanList.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
              <GraduationCap size={32} className="text-gray-300 mb-3" />
              <h3 className="text-sm font-semibold text-gray-900 mb-1">Belum ada data angkatan</h3>
              <p className="text-xs text-muted mb-4 max-w-xs">Tambahkan data angkatan pertama dan atur struktur biayanya.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-500 font-medium text-xs">
                    <th className="pb-3 text-left">Nama Angkatan</th>
                    <th className="pb-3 text-left">Tahun Masuk</th>
                    <th className="pb-3 text-center">Mhs Reguler</th>
                    <th className="pb-3 text-center">Mhs Non-Reg</th>
                    <th className="pb-3 text-center">Mhs Nonaktif</th>
                    <th className="pb-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {angkatanList.map((a) => {
                    const stats = mhsStats[a.id] || { reguler: 0, nonReguler: 0, nonaktif: 0 };
                    return (
                      <tr key={a.id} className="hover:bg-gray-50/50 transition-colors">
                        <td className="py-3.5 font-medium text-gray-900">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-7.5 w-7.5 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-xs font-bold text-[#1e3a5f]">
                              {a.id}
                            </span>
                            {a.namaAngkatan}
                          </div>
                        </td>
                        <td className="py-3.5 text-gray-600">{a.tahunMasuk}</td>
                        <td className="py-3.5 text-center text-green-700 font-medium">{stats.reguler}</td>
                        <td className="py-3.5 text-center text-purple-700 font-medium">{stats.nonReguler}</td>
                        <td className="py-3.5 text-center text-gray-500">{stats.nonaktif}</td>
                        <td className="py-3.5 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => handleOpenEdit(a)}
                              className="p-1.5 text-gray-400 hover:bg-[#1e3a5f]/10 hover:text-[#1e3a5f] rounded-lg transition-colors"
                              title="Edit Struktur Biaya"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              onClick={() => setDeleteTarget(a)}
                              className="p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600 rounded-lg transition-colors"
                              title="Hapus"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex justify-end border-t border-gray-100 px-6 py-3.5 bg-gray-50/50 shrink-0 rounded-b-2xl">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            Tutup
          </button>
        </div>
      </div>

      <AngkatanFormModal
        open={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        onSave={handleSave}
        editData={editTarget}
        prodiOptions={prodiOptions}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        variant="danger"
        title="Hapus Angkatan"
        message={`Anda yakin ingin menghapus "${deleteTarget?.namaAngkatan}"? Seluruh konfigurasi biaya pendidikan angkatan ini akan hilang.`}
        confirmText="Ya, Hapus"
        requireTyping={deleteTarget?.namaAngkatan}
        loading={deleteLoading}
      />
    </div>
  );
}
