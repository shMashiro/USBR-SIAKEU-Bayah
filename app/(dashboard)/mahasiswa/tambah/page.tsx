'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Save,
  Loader2,
  AlertCircle,
  CheckCircle,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/hooks/useAuth';
import {
  createMahasiswa,
  getMahasiswaByNIM,
  getMahasiswaList,
} from '@/lib/firebase/services/mahasiswa';
import { getAngkatanList } from '@/lib/firebase/services/angkatan';
import type { MahasiswaFormData, StatusMahasiswa, Angkatan } from '@/types';

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */

const PRODI_OPTIONS = [
  'Teknik Informatika',
  'Manajemen',
  'Akuntansi',
  'Hukum',
];

const STATUS_OPTIONS: { value: StatusMahasiswa; label: string }[] = [
  { value: 'aktif', label: 'Aktif' },
  { value: 'cuti', label: 'Cuti' },
  { value: 'pindahan', label: 'Pindahan' },
];

const INITIAL_FORM: MahasiswaFormData = {
  nim: '',
  nama: '',
  prodi: '',
  angkatanId: '',
  statusMahasiswa: 'aktif',
  isPindahan: false,
  konversiTotal: null,
};

/* ------------------------------------------------------------------ */
/*  Page component                                                     */
/* ------------------------------------------------------------------ */

export default function TambahMahasiswaPage() {
  const router = useRouter();
  const { user } = useAuth();

  /* ---- State ---- */
  const [formData, setFormData] = useState<MahasiswaFormData>(INITIAL_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [nimChecking, setNimChecking] = useState(false);
  const [nimAvailable, setNimAvailable] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [angkatanList, setAngkatanList] = useState<Angkatan[]>([]);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [prodiOptions, setProdiOptions] = useState<string[]>(PRODI_OPTIONS);
  const [showCustomProdi, setShowCustomProdi] = useState(false);
  const [customProdi, setCustomProdi] = useState('');

  /* ---- Fetch angkatan & prodi options ---- */
  useEffect(() => {
    getAngkatanList()
      .then(setAngkatanList)
      .catch(console.error);

    getMahasiswaList()
      .then((list) => {
        const dbProdis = list.map((m) => m.prodi).filter(Boolean);
        const uniqueProdis = Array.from(
          new Set([...PRODI_OPTIONS, ...dbProdis])
        )
          .map((p) => p.trim())
          .filter(Boolean)
          .sort();
        setProdiOptions(uniqueProdis);
      })
      .catch(console.error);
  }, []);

  /* ---- Prodi custom handlers ---- */
  function handleProdiDropdownChange(val: string) {
    if (val === '__LAINNYA__') {
      setShowCustomProdi(true);
      handleChange('prodi', customProdi);
    } else {
      setShowCustomProdi(false);
      handleChange('prodi', val);
    }
  }

  function handleCustomProdiChange(val: string) {
    setCustomProdi(val);
    handleChange('prodi', val);
  }

  /* ---- Field change handler ---- */
  function handleChange(
    field: keyof MahasiswaFormData,
    value: string | boolean | number | null
  ) {
    setFormData((prev) => {
      const next = { ...prev, [field]: value };

      // Auto-sync isPindahan when status changes to pindahan
      if (field === 'statusMahasiswa') {
        if (value === 'pindahan') {
          next.isPindahan = true;
        }
      }

      if (field === 'isPindahan' && !value) {
        next.konversiTotal = null;
      }

      return next;
    });

    // Clear field error
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  /* ---- NIM uniqueness check ---- */
  const checkNIM = useCallback(async (nim: string) => {
    if (!nim || nim.length < 3) {
      setNimAvailable(null);
      return;
    }
    setNimChecking(true);
    try {
      const existing = await getMahasiswaByNIM(nim);
      setNimAvailable(!existing);
      if (existing) {
        setErrors((prev) => ({ ...prev, nim: 'NIM sudah terdaftar' }));
      } else {
        setErrors((prev) => {
          const next = { ...prev };
          delete next.nim;
          return next;
        });
      }
    } catch {
      setNimAvailable(null);
    } finally {
      setNimChecking(false);
    }
  }, []);

  /* ---- Validation ---- */
  function validate(): boolean {
    const newErrors: Record<string, string> = {};

    if (!formData.nim.trim()) {
      newErrors.nim = 'NIM wajib diisi';
    }
    if (nimAvailable === false) {
      newErrors.nim = 'NIM sudah terdaftar';
    }
    if (!formData.nama.trim()) {
      newErrors.nama = 'Nama Lengkap wajib diisi';
    }
    if (!formData.prodi) {
      newErrors.prodi = 'Program Studi wajib dipilih';
    }
    if (!formData.angkatanId) {
      newErrors.angkatanId = 'Angkatan wajib dipilih';
    }
    if (formData.isPindahan && (!formData.konversiTotal || formData.konversiTotal <= 0)) {
      newErrors.konversiTotal = 'Jumlah SKS Konversi wajib diisi dan lebih dari 0';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  /* ---- Submit ---- */
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (!validate()) return;

    setSubmitting(true);
    try {
      await createMahasiswa(formData);
      setSuccessMessage('Data mahasiswa berhasil ditambahkan!');
      setTimeout(() => {
        router.push('/mahasiswa');
      }, 1500);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan data';
      setErrorMessage(message);
    } finally {
      setSubmitting(false);
    }
  }

  /* ---- Input class helper ---- */
  function inputClass(field: string) {
    const base =
      'w-full rounded-lg border px-4 py-2.5 text-sm outline-none transition-colors';
    const hasError = errors[field];
    return `${base} ${
      hasError
        ? 'border-red-300 focus:border-red-500 focus:ring-2 focus:ring-red-200'
        : 'border-gray-200 focus:border-primary focus:ring-2 focus:ring-primary/20'
    }`;
  }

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

      {/* ---- Page header ---- */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Tambah Mahasiswa</h1>
        <p className="text-sm text-muted mt-0.5">
          Tambahkan data mahasiswa baru ke sistem
        </p>
      </div>

      {/* ---- Success message ---- */}
      {successMessage && (
        <div className="flex items-center gap-3 rounded-lg bg-green-50 border border-green-200 px-4 py-3 animate-fade-in">
          <CheckCircle size={18} className="text-green-600 shrink-0" />
          <p className="text-sm font-medium text-green-800">{successMessage}</p>
        </div>
      )}

      {/* ---- Error message ---- */}
      {errorMessage && (
        <div className="flex items-center justify-between gap-3 rounded-lg bg-red-50 border border-red-200 px-4 py-3 animate-fade-in">
          <div className="flex items-center gap-3">
            <AlertCircle size={18} className="text-red-600 shrink-0" />
            <p className="text-sm font-medium text-red-800">{errorMessage}</p>
          </div>
          <button onClick={() => setErrorMessage('')} className="text-red-400 hover:text-red-600">
            <X size={16} />
          </button>
        </div>
      )}

      {/* ---- Form card ---- */}
      <form onSubmit={handleSubmit}>
        <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-100 border-t-4 border-t-[#1e3a5f] overflow-hidden">
          <div className="p-6 md:p-8">
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {/* NIM */}
              <div>
                <label htmlFor="nim" className="block text-sm font-medium text-gray-700 mb-1.5">
                  NIM <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    id="nim"
                    type="text"
                    value={formData.nim}
                    onChange={(e) => handleChange('nim', e.target.value)}
                    onBlur={() => checkNIM(formData.nim)}
                    placeholder="Masukkan NIM"
                    className={inputClass('nim')}
                    disabled={submitting}
                  />
                  {/* NIM status indicator */}
                  <div className="absolute right-3 top-1/2 -translate-y-1/2">
                    {nimChecking && (
                      <Loader2 size={16} className="animate-spin text-gray-400" />
                    )}
                    {!nimChecking && nimAvailable === true && (
                      <CheckCircle size={16} className="text-green-500" />
                    )}
                    {!nimChecking && nimAvailable === false && (
                      <AlertCircle size={16} className="text-red-500" />
                    )}
                  </div>
                </div>
                {errors.nim && (
                  <p className="text-red-500 text-xs mt-1">{errors.nim}</p>
                )}
                {!errors.nim && nimAvailable === true && (
                  <p className="text-green-600 text-xs mt-1">NIM tersedia</p>
                )}
              </div>

              {/* Nama Lengkap */}
              <div>
                <label htmlFor="nama" className="block text-sm font-medium text-gray-700 mb-1.5">
                  Nama Lengkap <span className="text-red-500">*</span>
                </label>
                <input
                  id="nama"
                  type="text"
                  value={formData.nama}
                  onChange={(e) => handleChange('nama', e.target.value)}
                  placeholder="Masukkan nama lengkap"
                  className={inputClass('nama')}
                  disabled={submitting}
                />
                {errors.nama && (
                  <p className="text-red-500 text-xs mt-1">{errors.nama}</p>
                )}
              </div>

              {/* Program Studi */}
              <div className="space-y-2">
                <label htmlFor="prodi" className="block text-sm font-medium text-gray-700 mb-1.5">
                  Program Studi <span className="text-red-500">*</span>
                </label>
                <select
                  id="prodi"
                  value={showCustomProdi ? '__LAINNYA__' : formData.prodi}
                  onChange={(e) => handleProdiDropdownChange(e.target.value)}
                  className={inputClass('prodi')}
                  disabled={submitting}
                >
                  <option value="">Pilih Program Studi</option>
                  {prodiOptions.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                  <option value="__LAINNYA__">Lainnya (Ketik Baru...)</option>
                </select>
                
                {showCustomProdi && (
                  <input
                    type="text"
                    placeholder="Masukkan nama Program Studi baru"
                    value={customProdi}
                    onChange={(e) => handleCustomProdiChange(e.target.value)}
                    className={inputClass('prodi')}
                    disabled={submitting}
                    autoFocus
                  />
                )}
                {errors.prodi && (
                  <p className="text-red-500 text-xs mt-1">{errors.prodi}</p>
                )}
              </div>

              {/* Angkatan */}
              <div>
                <label htmlFor="angkatanId" className="block text-sm font-medium text-gray-700 mb-1.5">
                  Angkatan <span className="text-red-500">*</span>
                </label>
                <select
                  id="angkatanId"
                  value={formData.angkatanId}
                  onChange={(e) => handleChange('angkatanId', e.target.value)}
                  className={inputClass('angkatanId')}
                  disabled={submitting}
                >
                  <option value="">Pilih Angkatan</option>
                  {angkatanList.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.namaAngkatan}
                    </option>
                  ))}
                </select>
                {errors.angkatanId && (
                  <p className="text-red-500 text-xs mt-1">{errors.angkatanId}</p>
                )}
              </div>

              {/* Status */}
              <div>
                <label htmlFor="statusMahasiswa" className="block text-sm font-medium text-gray-700 mb-1.5">
                  Status <span className="text-red-500">*</span>
                </label>
                <select
                  id="statusMahasiswa"
                  value={formData.statusMahasiswa}
                  onChange={(e) =>
                    handleChange('statusMahasiswa', e.target.value as StatusMahasiswa)
                  }
                  className={inputClass('statusMahasiswa')}
                  disabled={submitting}
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Mahasiswa Pindahan Toggle */}
              <div className="flex items-end">
                <label className="flex items-center gap-3 cursor-pointer select-none">
                  <div className="relative">
                    <input
                      type="checkbox"
                      checked={formData.isPindahan}
                      onChange={(e) => handleChange('isPindahan', e.target.checked)}
                      className="sr-only"
                      disabled={submitting}
                    />
                    <div
                      className={`
                        h-6 w-11 rounded-full transition-colors duration-200
                        ${formData.isPindahan ? 'bg-[#1e3a5f]' : 'bg-gray-300'}
                      `}
                    />
                    <div
                      className={`
                        absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm
                        transition-transform duration-200
                        ${formData.isPindahan ? 'translate-x-5' : 'translate-x-0'}
                      `}
                    />
                  </div>
                  <span className="text-sm font-medium text-gray-700">
                    Mahasiswa Pindahan
                  </span>
                </label>
              </div>

              {/* SKS Konversi (conditional) */}
              {formData.isPindahan && (
                <div className="md:col-span-2">
                  <div className="max-w-xs">
                    <label
                      htmlFor="konversiTotal"
                      className="block text-sm font-medium text-gray-700 mb-1.5"
                    >
                      Jumlah SKS Konversi <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="konversiTotal"
                      type="number"
                      min={1}
                      value={formData.konversiTotal ?? ''}
                      onChange={(e) =>
                        handleChange(
                          'konversiTotal',
                          e.target.value ? parseInt(e.target.value, 10) : null
                        )
                      }
                      placeholder="Masukkan jumlah SKS"
                      className={inputClass('konversiTotal')}
                      disabled={submitting}
                    />
                    {errors.konversiTotal && (
                      <p className="text-red-500 text-xs mt-1">{errors.konversiTotal}</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ---- Form actions ---- */}
          <div className="flex items-center justify-end gap-3 border-t border-gray-100 bg-gray-50/50 px-6 py-4 md:px-8">
            <Link
              href="/mahasiswa"
              className="
                inline-flex items-center gap-2 rounded-lg border border-gray-300
                px-5 py-2.5 text-sm font-medium text-gray-700
                hover:bg-gray-50 transition-colors
              "
            >
              Batal
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="
                inline-flex items-center gap-2 rounded-lg bg-[#1e3a5f] px-6 py-2.5
                text-sm font-medium text-white shadow-sm
                hover:bg-[#162d4a] active:scale-[0.98]
                disabled:opacity-60 disabled:cursor-not-allowed
                transition-all duration-200
              "
            >
              {submitting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Save size={16} />
              )}
              {submitting ? 'Menyimpan...' : 'Simpan Mahasiswa'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
