'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  ChevronDown,
  Save,
  Settings2,
  GraduationCap,
  Plus,
  Trash2,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';

import { getAngkatanList, updateAngkatan } from '@/lib/firebase/services/angkatan';
import { getMahasiswaList } from '@/lib/firebase/services/mahasiswa';
import { generateAllTagihanForStudent } from '@/lib/firebase/services/billing';
import type { Angkatan, BiayaAngkatan, AngkatanFormData } from '@/types';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface BiayaFieldConfig {
  key: keyof BiayaAngkatan;
  label: string;
  category: string;
  description?: string;
}

const BIAYA_FIELDS: BiayaFieldConfig[] = [
  // Pembayaran Awal
  { key: 'pmb', label: 'Biaya PMB', category: 'Pembayaran Awal', description: 'Penerimaan Mahasiswa Baru — dibayar sekali saat masuk' },
  { key: 'pkkmb', label: 'Biaya PKKMB', category: 'Pembayaran Awal', description: 'Program Pengenalan Kampus — dibayar sekali saat masuk' },
  { key: 'dsp', label: 'Dana Sumbangan Pendidikan (DSP)', category: 'Pembayaran Awal', description: 'Sumbangan pengembangan kampus — dibayar sekali saat masuk' },
  // Per Semester
  { key: 'reg_kms', label: 'Registrasi & Kemahasiswaan', category: 'Per Semester', description: 'Biaya tetap tiap semester (Semester 1-8)' },
  // Biaya Akhir
  { key: 'bkm', label: 'BKM / KKN', category: 'Biaya Akhir', description: 'Bakti Karya Mahasiswa atau Kuliah Kerja Nyata' },
  { key: 'pplk', label: 'PPLK / Kerja Praktik', category: 'Biaya Akhir', description: 'Program Praktek Lapangan Kependidikan' },
  { key: 'sk_bim', label: 'SK Bimbingan', category: 'Biaya Akhir', description: 'Surat Keputusan Bimbingan Tugas Akhir' },
  { key: 'bimbingan', label: 'Bimbingan', category: 'Biaya Akhir', description: 'Biaya bimbingan Tugas Akhir' },
  { key: 'sidang', label: 'Sidang', category: 'Biaya Akhir', description: 'Biaya Sidang / Ujian Akhir' },
  { key: 'wisuda', label: 'Wisuda', category: 'Biaya Akhir', description: 'Biaya pelaksanaan Wisuda' },
];

function getDefaultBiaya(): BiayaAngkatan {
  return {
    pmb: 0, pkkmb: 0, dsp: 0, reg_kms: 0,
    spp_per_jurusan: {},
    bkm: 0, pplk: 0, sk_bim: 0, bimbingan: 0, sidang: 0, wisuda: 0,
    semester_pendek_per_sks: 0,
  };
}

/* ------------------------------------------------------------------ */
/*  RupiahInput component                                              */
/* ------------------------------------------------------------------ */

function RupiahInput({
  label,
  description,
  value,
  onChange,
  id,
}: {
  label: string;
  description?: string;
  value: number;
  onChange: (val: number) => void;
  id: string;
}) {
  const [displayValue, setDisplayValue] = useState(value.toString());
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) setDisplayValue(value.toString());
  }, [value, isFocused]);

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-gray-800 mb-0.5">
        {label}
      </label>
      {description && (
        <p className="text-xs text-gray-400 mb-1.5">{description}</p>
      )}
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
            w-full rounded-lg border border-gray-200 py-2 pl-9 pr-3
            text-sm text-gray-900 focus:border-[#1e3a5f]
            focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]/20
            transition-colors
          "
          placeholder="0"
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Section card component                                             */
/* ------------------------------------------------------------------ */

function SectionCard({ title, children, accent }: { title: string; children: React.ReactNode; accent: string }) {
  return (
    <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-100 overflow-hidden">
      <div className={`h-1 ${accent}`} />
      <div className="px-6 py-5">
        <h3 className="text-sm font-semibold text-gray-900 mb-4">{title}</h3>
        {children}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main Page                                                          */
/* ------------------------------------------------------------------ */

export default function SettingTagihanPage() {
  const [angkatanList, setAngkatanList] = useState<Angkatan[]>([]);
  const [selectedAngkatanId, setSelectedAngkatanId] = useState<string>('');
  const [biaya, setBiaya] = useState<BiayaAngkatan>(getDefaultBiaya());
  const [originalBiaya, setOriginalBiaya] = useState<BiayaAngkatan>(getDefaultBiaya());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  // SPP per jurusan state
  const [sppRows, setSppRows] = useState<{ prodi: string; nominal: number }[]>([]);
  const [availableProdi, setAvailableProdi] = useState<string[]>([]);

  // Migration state
  const [migrating, setMigrating] = useState(false);
  const [migrateProgress, setMigrateProgress] = useState<string | null>(null);

  /* Load data */
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [angkatan, mahasiswaAll] = await Promise.all([
        getAngkatanList(),
        getMahasiswaList(),
      ]);
      setAngkatanList(angkatan);
      if (angkatan.length > 0) {
        setSelectedAngkatanId((prev) => prev || angkatan[0].id);
      }
      const prodiSet = new Set<string>(mahasiswaAll.map((m) => m.prodi).filter(Boolean));
      setAvailableProdi(Array.from(prodiSet).sort());
    } catch (err) {
      toast.error('Gagal memuat data');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  /* When angkatan selection changes, load its biaya */
  useEffect(() => {
    if (!selectedAngkatanId) return;
    const ang = angkatanList.find((a) => a.id === selectedAngkatanId);
    if (ang) {
      const b = ang.biaya || getDefaultBiaya();
      setBiaya(b);
      setOriginalBiaya(b);
      setIsDirty(false);
      const rows = Object.entries(b.spp_per_jurusan || {}).map(([prodi, nominal]) => ({
        prodi,
        nominal: nominal as number,
      }));
      setSppRows(rows);
    }
  }, [selectedAngkatanId, angkatanList]);

  /* Track dirty state */
  useEffect(() => {
    setIsDirty(JSON.stringify(biaya) !== JSON.stringify(originalBiaya));
  }, [biaya, originalBiaya]);

  const updateBiayaField = (key: keyof BiayaAngkatan, value: number) => {
    setBiaya((prev) => ({ ...prev, [key]: value }));
  };

  const updateSppRow = (idx: number, field: 'prodi' | 'nominal', value: string | number) => {
    setSppRows((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      const sppMap: Record<string, number> = {};
      next.forEach((r) => { if (r.prodi) sppMap[r.prodi] = r.nominal; });
      setBiaya((b) => ({ ...b, spp_per_jurusan: sppMap }));
      return next;
    });
  };

  const addSppRow = () => {
    setSppRows((prev) => [...prev, { prodi: '', nominal: 0 }]);
  };

  const removeSppRow = (idx: number) => {
    setSppRows((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      const sppMap: Record<string, number> = {};
      next.forEach((r) => { if (r.prodi) sppMap[r.prodi] = r.nominal; });
      setBiaya((b) => ({ ...b, spp_per_jurusan: sppMap }));
      return next;
    });
  };

  const handleSave = async () => {
    if (!selectedAngkatanId) return;
    setSaving(true);
    try {
      const ang = angkatanList.find((a) => a.id === selectedAngkatanId);
      if (!ang) throw new Error('Angkatan tidak ditemukan');

      const cleanSpp: Record<string, number> = {};
      sppRows.forEach((r) => { if (r.prodi.trim()) cleanSpp[r.prodi.trim()] = r.nominal; });
      const finalBiaya = { ...biaya, spp_per_jurusan: cleanSpp };

      const formData: AngkatanFormData = {
        id: ang.id,
        namaAngkatan: ang.namaAngkatan,
        tahunMasuk: ang.tahunMasuk,
        biaya: finalBiaya,
      };
      await updateAngkatan(selectedAngkatanId, formData);
      toast.success('Setting tagihan berhasil disimpan');

      const updated = await getAngkatanList();
      setAngkatanList(updated);
      const updatedAng = updated.find((a) => a.id === selectedAngkatanId);
      if (updatedAng) {
        setBiaya(updatedAng.biaya);
        setOriginalBiaya(updatedAng.biaya);
        setIsDirty(false);
      }
    } catch (err: any) {
      toast.error(err.message || 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  };

  /* Migration: generate all tagihan for existing students in this angkatan */
  const handleMigrateAngkatan = async () => {
    if (!selectedAngkatanId) return;
    setMigrating(true);
    setMigrateProgress('Memuat daftar mahasiswa...');
    try {
      const mahasiswas = await getMahasiswaList({ angkatanId: selectedAngkatanId });
      let done = 0;
      for (const mhs of mahasiswas) {
        setMigrateProgress(`Generate tagihan: ${mhs.nama} (${done + 1}/${mahasiswas.length})...`);
        await generateAllTagihanForStudent(mhs.id);
        done++;
      }
      toast.success(`Berhasil generate tagihan untuk ${done} mahasiswa`);
      setMigrateProgress(null);
    } catch (err: any) {
      toast.error(err.message || 'Gagal generate tagihan');
      console.error(err);
      setMigrateProgress(null);
    } finally {
      setMigrating(false);
    }
  };

  /* Grouped fields */
  const fieldsByCategory = BIAYA_FIELDS.reduce<Record<string, BiayaFieldConfig[]>>((acc, f) => {
    if (!acc[f.category]) acc[f.category] = [];
    acc[f.category].push(f);
    return acc;
  }, {});

  const categoryAccents: Record<string, string> = {
    'Pembayaran Awal': 'bg-blue-500',
    'Per Semester': 'bg-[#1e3a5f]',
    'Biaya Akhir': 'bg-purple-500',
  };

  const selectedAngkatan = angkatanList.find((a) => a.id === selectedAngkatanId);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-6 w-48 rounded bg-gray-200 animate-pulse" />
        <div className="h-48 rounded-xl bg-gray-100 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Setting Tagihan</h1>
          <p className="text-sm text-muted mt-0.5">
            Atur rincian biaya per angkatan — digunakan saat generate tagihan mahasiswa
          </p>
        </div>
        {isDirty && (
          <button
            onClick={handleSave}
            disabled={saving}
            className="
              inline-flex items-center gap-2 rounded-lg bg-[#1e3a5f] px-4 py-2.5
              text-sm font-medium text-white hover:bg-[#162d4a]
              transition-all disabled:opacity-50 shadow-sm
            "
          >
            {saving ? (
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            ) : (
              <Save size={15} />
            )}
            Simpan Perubahan
          </button>
        )}
      </div>

      {/* Angkatan selector */}
      <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-100 p-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <GraduationCap size={18} className="text-[#1e3a5f]" />
            <span className="text-sm font-medium text-gray-700">Angkatan:</span>
          </div>
          <div className="relative flex-1 max-w-xs">
            <select
              id="setting-angkatan-select"
              value={selectedAngkatanId}
              onChange={(e) => setSelectedAngkatanId(e.target.value)}
              className="
                w-full rounded-lg border border-gray-300 py-2 pl-3 pr-9
                text-sm text-gray-900 appearance-none
                focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]/20
                transition-colors
              "
            >
              {angkatanList.map((a) => (
                <option key={a.id} value={a.id}>{a.namaAngkatan} ({a.tahunMasuk})</option>
              ))}
            </select>
            <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
          </div>
          {selectedAngkatan && (
            <span className="text-xs text-muted">
              Tahun masuk: {selectedAngkatan.tahunMasuk}
            </span>
          )}
        </div>
      </div>

      {angkatanList.length === 0 ? (
        <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-100 p-12 text-center">
          <Settings2 size={32} className="text-gray-300 mx-auto mb-3" />
          <p className="text-sm text-muted">Belum ada angkatan. Buat angkatan terlebih dahulu di halaman Mahasiswa.</p>
        </div>
      ) : (
        <>
          {isDirty && (
            <div className="flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-100 px-4 py-3 text-sm text-amber-700">
              <AlertCircle size={15} />
              <span>Ada perubahan yang belum disimpan.</span>
            </div>
          )}

          {/* Biaya Fields by category */}
          {Object.entries(fieldsByCategory).map(([category, fields]) => (
            <SectionCard key={category} title={category} accent={categoryAccents[category] || 'bg-gray-400'}>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {fields.map((f) => (
                  <RupiahInput
                    key={f.key}
                    id={`field-${f.key}`}
                    label={f.label}
                    description={f.description}
                    value={(biaya[f.key] as number) ?? 0}
                    onChange={(v) => updateBiayaField(f.key, v)}
                  />
                ))}
              </div>
            </SectionCard>
          ))}

          {/* SPP per Jurusan */}
          <SectionCard title="SPP per Program Studi" accent="bg-[#1e3a5f]">
            <p className="text-xs text-muted mb-4">
              SPP dibayar tiap semester (Semester 1-8). Atur nominal berdasarkan program studi.
            </p>
            {sppRows.length === 0 ? (
              <div className="text-center py-4 text-sm text-muted">
                Belum ada tarif SPP. Klik tombol + untuk menambahkan.
              </div>
            ) : (
              <div className="space-y-3 mb-4">
                {sppRows.map((row, idx) => (
                  <div key={idx} className="flex items-end gap-3">
                    <div className="flex-1">
                      <label className="block text-xs font-medium text-gray-700 mb-1.5">
                        Program Studi
                      </label>
                      <div className="relative">
                        <select
                          value={row.prodi}
                          onChange={(e) => updateSppRow(idx, 'prodi', e.target.value)}
                          className="
                            w-full rounded-lg border border-gray-200 py-2 pl-3 pr-8
                            text-sm text-gray-900 appearance-none
                            focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]/20
                            transition-colors
                          "
                        >
                          <option value="">-- Pilih Prodi --</option>
                          {availableProdi.map((p) => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                          {!availableProdi.includes(row.prodi) && row.prodi && (
                            <option value={row.prodi}>{row.prodi}</option>
                          )}
                        </select>
                        <ChevronDown size={12} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                      </div>
                    </div>
                    <div className="flex-1">
                      <RupiahInput
                        id={`spp-nominal-${idx}`}
                        label="Nominal SPP"
                        value={row.nominal}
                        onChange={(v) => updateSppRow(idx, 'nominal', v)}
                      />
                    </div>
                    <button
                      onClick={() => removeSppRow(idx)}
                      className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-500 hover:bg-red-100 transition-colors"
                      title="Hapus baris"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <button
              onClick={addSppRow}
              className="
                inline-flex items-center gap-2 rounded-lg border border-dashed border-gray-300
                px-4 py-2 text-sm text-gray-600 hover:border-[#1e3a5f] hover:text-[#1e3a5f]
                transition-colors
              "
            >
              <Plus size={14} />
              Tambah Prodi
            </button>
          </SectionCard>

          {/* Save button */}
          <div className="flex justify-end">
            <button
              onClick={handleSave}
              disabled={saving || !isDirty}
              className="
                inline-flex items-center gap-2 rounded-lg bg-[#1e3a5f] px-5 py-2.5
                text-sm font-medium text-white hover:bg-[#162d4a]
                transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-sm
              "
            >
              {saving ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              ) : (
                <Save size={15} />
              )}
              {saving ? 'Menyimpan...' : isDirty ? 'Simpan Perubahan' : 'Tersimpan'}
            </button>
          </div>

          {/* Generate Tagihan section */}
          <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-100 overflow-hidden">
            <div className="h-1 bg-orange-400" />
            <div className="px-6 py-5">
              <h3 className="text-sm font-semibold text-gray-900 mb-1">
                Generate Tagihan untuk Angkatan Ini
              </h3>
              <p className="text-xs text-muted mb-4">
                Buat tagihan lengkap (Semester 1-8, biaya awal, dan biaya akhir) bagi seluruh mahasiswa
                angkatan <strong>{selectedAngkatan?.namaAngkatan}</strong> yang belum memiliki tagihan lengkap.
                Tagihan yang sudah ada tidak akan digandakan.
              </p>

              {migrateProgress && (
                <div className="flex items-center gap-2 rounded-lg bg-blue-50 border border-blue-100 px-4 py-3 text-sm text-blue-700 mb-4">
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600 shrink-0" />
                  <span>{migrateProgress}</span>
                </div>
              )}

              <button
                id="btn-generate-tagihan-angkatan"
                onClick={handleMigrateAngkatan}
                disabled={migrating}
                className="
                  inline-flex items-center gap-2 rounded-lg border border-orange-200
                  bg-orange-50 px-4 py-2.5 text-sm font-medium text-orange-700
                  hover:bg-orange-100 transition-colors disabled:opacity-50
                "
              >
                {migrating ? (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-orange-300 border-t-orange-600" />
                ) : (
                  <RefreshCw size={15} />
                )}
                {migrating ? 'Sedang generate...' : 'Generate Tagihan Lengkap'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
