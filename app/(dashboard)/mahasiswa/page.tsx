'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Search,
  Plus,
  Eye,
  Pencil,
  Users,
  ChevronLeft,
  ChevronRight,
  X,
  Upload,
  AlertCircle,
  CheckCircle,
  GraduationCap,
} from 'lucide-react';
import { useAuth } from '@/lib/hooks/useAuth';
import { getMahasiswaList } from '@/lib/firebase/services/mahasiswa';
import { getAngkatanList } from '@/lib/firebase/services/angkatan';
import { getActiveSemester } from '@/lib/firebase/services/semester';
import { getStudentSemesterNumber } from '@/lib/utils/semester';
import StatusBadge from '@/components/ui/StatusBadge';
import { SkeletonTable } from '@/components/ui/LoadingSkeleton';
import AngkatanManagerModal from '@/components/mahasiswa/AngkatanManagerModal';
import { toast } from 'sonner';
import type { Mahasiswa, StatusMahasiswa, Angkatan } from '@/types';

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */

const STATUS_OPTIONS: { value: StatusMahasiswa; label: string }[] = [
  { value: 'aktif', label: 'Aktif' },
  { value: 'cuti', label: 'Cuti' },
  { value: 'lulus', label: 'Lulus' },
  { value: 'keluar', label: 'Keluar' },
  { value: 'pindahan', label: 'Pindahan' },
];

const PER_PAGE = 15;

/* ------------------------------------------------------------------ */
/*  Page component                                                     */
/* ------------------------------------------------------------------ */

export default function MahasiswaListPage() {
  const { user } = useAuth();

  /* ---- Data state ---- */
  const [mahasiswaList, setMahasiswaList] = useState<Mahasiswa[]>([]);
  const [angkatanList, setAngkatanList] = useState<Angkatan[]>([]);
  const [loading, setLoading] = useState(true);

  /* ---- CSV Import State ---- */
  const [importOpen, setImportOpen] = useState(false);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [parsedData, setParsedData] = useState<any[]>([]);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);

  /* ---- Filter / search state ---- */
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterAngkatan, setFilterAngkatan] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  /* ---- Debounce search ---- */
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const [activeSem, setActiveSem] = useState<any>(null);
  const [angkatanManagerOpen, setAngkatanManagerOpen] = useState(false);

  const refreshAngkatans = () => {
    getAngkatanList()
      .then(setAngkatanList)
      .catch(console.error);
  };

  /* ---- Fetch angkatan list & active semester ---- */
  useEffect(() => {
    refreshAngkatans();
    getActiveSemester()
      .then(setActiveSem)
      .catch(console.error);
  }, []);

  const [showListView, setShowListView] = useState(false);

  /* ---- Fetch mahasiswa list (ONCE, client-side caching) ---- */
  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      try {
        const data = await getMahasiswaList();
        setMahasiswaList(data);
      } catch (err) {
        console.error('Error fetching mahasiswa:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  /* ---- Client-side search, status, and angkatan filtering ---- */
  const filteredList = useMemo(() => {
    return mahasiswaList.filter((m) => {
      // Filter Angkatan
      if (filterAngkatan && m.angkatanId !== filterAngkatan) {
        return false;
      }
      // Filter Status
      if (filterStatus && m.statusMahasiswa !== filterStatus) {
        return false;
      }
      // Search query
      if (debouncedSearch) {
        const q = debouncedSearch.toLowerCase().trim();
        const matchName = m.nama.toLowerCase().includes(q);
        const matchNim = m.nim.toLowerCase().includes(q);
        if (!matchName && !matchNim) return false;
      }
      return true;
    });
  }, [mahasiswaList, filterAngkatan, filterStatus, debouncedSearch]);

  /* ---- Pagination ---- */
  const totalPages = Math.max(1, Math.ceil(filteredList.length / PER_PAGE));
  const paginatedList = useMemo(() => {
    const start = (currentPage - 1) * PER_PAGE;
    return filteredList.slice(start, start + PER_PAGE);
  }, [filteredList, currentPage]);

  /* ---- Reset page on filter change ---- */
  useEffect(() => {
    setCurrentPage(1);
  }, [filterAngkatan, filterStatus]);

  /* ---- Helpers ---- */
  const hasActiveFilters = filterAngkatan || filterStatus || debouncedSearch;
  const angkatanLabel = angkatanList.find((a) => a.id === filterAngkatan)?.namaAngkatan;
  const statusLabel = STATUS_OPTIONS.find((s) => s.value === filterStatus)?.label;

  function clearAllFilters() {
    setSearchQuery('');
    setFilterAngkatan('');
    setFilterStatus('');
  }

  /* ---- CSV Parse & Submit ---- */
  const handleCsvFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.endsWith('.csv')) {
      toast.error('File harus berupa berkas CSV (.csv)');
      return;
    }
    setCsvFile(file);

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      const lines = text.split('\n').map(line => line.trim()).filter(Boolean);
      if (lines.length < 2) {
        toast.error('File CSV kosong atau tidak memiliki baris data');
        return;
      }

      const headers = lines[0].toLowerCase().split(',').map(h => h.trim().replace(/^["']|["']$/g, ''));
      const nimIdx = headers.indexOf('nim');
      const namaIdx = headers.indexOf('nama');
      const prodiIdx = headers.indexOf('prodi');
      const angkatanIdx = headers.indexOf('angkatanid');
      const statusIdx = headers.indexOf('statusmahasiswa') !== -1 ? headers.indexOf('statusmahasiswa') : headers.indexOf('status');

      if (nimIdx === -1 || namaIdx === -1 || prodiIdx === -1 || angkatanIdx === -1) {
        toast.error('Header CSV harus memiliki kolom: nim, nama, prodi, angkatanid');
        return;
      }

      const rows: any[] = [];
      const errors: string[] = [];

      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',').map(c => c.trim().replace(/^["']|["']$/g, ''));
        if (cols.length < headers.length) {
          errors.push(`Baris ${i + 1}: Jumlah kolom kurang dari header.`);
          continue;
        }

        const nim = cols[nimIdx];
        const nama = cols[namaIdx];
        const prodi = cols[prodiIdx];
        const angkatanId = cols[angkatanIdx];
        const statusMahasiswa = statusIdx !== -1 ? cols[statusIdx].toLowerCase() : 'aktif';

        if (!nim) {
          errors.push(`Baris ${i + 1}: NIM wajib diisi.`);
          continue;
        }
        if (!nama) {
          errors.push(`Baris ${i + 1}: Nama Lengkap wajib diisi.`);
          continue;
        }
        const angkatanExists = angkatanList.some(a => a.id === angkatanId);
        if (!angkatanExists) {
          errors.push(`Baris ${i + 1}: Angkatan "${angkatanId}" tidak valid / belum terdaftar di pengaturan.`);
          continue;
        }
        const validStatuses = ['aktif', 'cuti', 'lulus', 'keluar', 'pindahan'];
        if (!validStatuses.includes(statusMahasiswa)) {
          errors.push(`Baris ${i + 1}: Status "${statusMahasiswa}" tidak valid (harus: aktif/cuti/lulus/keluar/pindahan).`);
          continue;
        }

        rows.push({
          nim,
          nama,
          prodi,
          angkatanId,
          statusMahasiswa,
          isPindahan: statusMahasiswa === 'pindahan',
          konversiTotal: null,
        });
      }

      setParsedData(rows);
      setImportErrors(errors);
    };
    reader.readAsText(file);
  };

  const handleImportSubmit = async () => {
    if (parsedData.length === 0) return;
    try {
      setImporting(true);
      toast.loading('Sedang mengimpor data mahasiswa...', { id: 'import-mhs' });

      const { createMahasiswa } = await import('@/lib/firebase/services/mahasiswa');
      
      for (const mhs of parsedData) {
        await createMahasiswa(mhs);
      }

      toast.success(`Berhasil mengimpor ${parsedData.length} data mahasiswa!`, { id: 'import-mhs' });
      setImportOpen(false);
      setCsvFile(null);
      setParsedData([]);
      window.location.reload();
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Gagal mengimpor data mahasiswa', { id: 'import-mhs' });
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 font-sans">Data Mahasiswa</h1>
          <p className="text-sm text-muted mt-0.5 font-sans">
            Kelola data mahasiswa terdaftar
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setAngkatanManagerOpen(true)}
            className="
              inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5
              text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50
              active:scale-[0.98] transition-all duration-200 cursor-pointer
            "
          >
            <GraduationCap size={18} />
            Kelola Angkatan
          </button>
          <button
            onClick={() => setImportOpen(true)}
            className="
              inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5
              text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50
              active:scale-[0.98] transition-all duration-200 cursor-pointer
            "
          >
            <Upload size={18} />
            Impor CSV
          </button>
          <Link
            href="/mahasiswa/tambah"
            className="
              inline-flex items-center gap-2 rounded-lg bg-[#1e3a5f] px-4 py-2.5
              text-sm font-medium text-white shadow-sm
              hover:bg-[#162d4a] active:scale-[0.98]
              transition-all duration-200
            "
          >
            <Plus size={18} />
            Tambah Mahasiswa
          </Link>
        </div>
      </div>

      {showListView ? (
        <>
          {/* Back button */}
          <button
            onClick={() => {
              setShowListView(false);
              setFilterAngkatan('');
            }}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1e3a5f] hover:text-[#162d4a] transition-colors"
          >
            <ChevronLeft size={16} />
            Kembali ke Daftar Angkatan
          </button>

          {/* ---- Search & Filters ---- */}
          <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100">
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
              {/* Search */}
              <div className="relative flex-1">
                <Search
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari berdasarkan nama atau NIM..."
                  className="
                    w-full rounded-lg border border-gray-200 py-2.5 pl-10 pr-4
                    text-sm placeholder:text-gray-400
                    focus:border-primary focus:ring-2 focus:ring-primary/20
                    outline-none transition-colors
                  "
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>

              {/* Filter: Angkatan */}
              <select
                value={filterAngkatan}
                onChange={(e) => setFilterAngkatan(e.target.value)}
                className="
                  rounded-lg border border-gray-200 px-3 py-2.5 text-sm
                  text-gray-700 bg-white
                  focus:border-primary focus:ring-2 focus:ring-primary/20
                  outline-none transition-colors min-w-[160px]
                "
              >
                <option value="">Semua Angkatan</option>
                {angkatanList.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.namaAngkatan}
                  </option>
                ))}
              </select>

              {/* Filter: Status */}
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="
                  rounded-lg border border-gray-200 px-3 py-2.5 text-sm
                  text-gray-700 bg-white
                  focus:border-primary focus:ring-2 focus:ring-primary/20
                  outline-none transition-colors min-w-[150px]
                "
              >
                <option value="">Semua Status</option>
                {STATUS_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Active filter chips */}
            {hasActiveFilters && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted">Filter aktif:</span>

                {debouncedSearch && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                    Pencarian: &quot;{debouncedSearch}&quot;
                    <button
                      onClick={() => setSearchQuery('')}
                      className="ml-0.5 hover:text-primary/70"
                    >
                      <X size={12} />
                    </button>
                  </span>
                )}

                {filterAngkatan && angkatanLabel && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
                    {angkatanLabel}
                    <button
                      onClick={() => setFilterAngkatan('')}
                      className="ml-0.5 hover:text-blue-500"
                    >
                      <X size={12} />
                    </button>
                  </span>
                )}

                {filterStatus && statusLabel && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-3 py-1 text-xs font-medium text-purple-700">
                    {statusLabel}
                    <button
                      onClick={() => setFilterStatus('')}
                      className="ml-0.5 hover:text-purple-500"
                    >
                      <X size={12} />
                    </button>
                  </span>
                )}

                <button
                  onClick={clearAllFilters}
                  className="text-xs text-muted hover:text-gray-700 underline underline-offset-2"
                >
                  Hapus semua
                </button>
              </div>
            )}
          </div>

          {/* ---- Total count ---- */}
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted">
              Total:{' '}
              <span className="font-semibold text-gray-900">
                {filteredList.length}
              </span>{' '}
              mahasiswa
            </p>
          </div>

          {/* ---- Table ---- */}
          {loading ? (
            <SkeletonTable rows={8} columns={6} />
          ) : filteredList.length === 0 ? (
            /* Empty state */
            <div className="rounded-xl bg-white p-12 shadow-sm ring-1 ring-gray-100">
              <div className="flex flex-col items-center justify-center text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gray-100 mb-4">
                  <Users size={28} className="text-gray-400" />
                </div>
                <h3 className="text-base font-semibold text-gray-900 mb-1">
                  Tidak ada data mahasiswa
                </h3>
                <p className="text-sm text-muted max-w-sm">
                  {hasActiveFilters
                    ? 'Tidak ada mahasiswa yang sesuai dengan filter pencarian Anda. Coba ubah kata kunci atau filter.'
                    : 'Belum ada data mahasiswa yang terdaftar. Klik tombol "Tambah Mahasiswa" untuk menambahkan data baru.'}
                </p>
                {hasActiveFilters && (
                  <button
                    onClick={clearAllFilters}
                    className="mt-4 text-sm font-medium text-primary hover:text-primary/80 underline underline-offset-2"
                  >
                    Hapus semua filter
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-100 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px]">
                  <thead>
                    <tr className="border-b border-gray-100 bg-gray-50/80">
                      <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        NIM
                      </th>
                      <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        Nama
                      </th>
                      <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        Prodi
                      </th>
                      <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        Angkatan
                      </th>
                      <th className="px-5 py-3.5 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-5 py-3.5 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedList.map((mhs) => (
                      <tr
                        key={mhs.id}
                        className="border-b border-gray-55 last:border-0 hover:bg-gray-50/50 transition-colors"
                      >
                        <td className="px-5 py-3.5 text-sm font-mono text-gray-900 whitespace-nowrap">
                          {mhs.nim}
                        </td>
                        <td className="px-5 py-3.5 text-sm font-medium text-gray-900">
                          {mhs.nama}
                        </td>
                        <td className="px-5 py-3.5 text-sm text-gray-600 whitespace-nowrap">
                          {mhs.prodi}
                        </td>
                        <td className="px-5 py-3.5 text-sm text-gray-600 whitespace-nowrap">
                          {angkatanList.find((a) => a.id === mhs.angkatanId)?.namaAngkatan ||
                            mhs.angkatanId}
                        </td>
                        <td className="px-5 py-3.5">
                          <StatusBadge status={mhs.statusMahasiswa} />
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-1">
                            <Link
                              href={`/mahasiswa/${mhs.id}`}
                              className="
                                inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5
                                text-xs font-medium text-secondary
                                hover:bg-blue-50 transition-colors
                              "
                            >
                              <Eye size={14} />
                              Lihat
                            </Link>
                            <Link
                              href={`/mahasiswa/${mhs.id}/edit`}
                              className="
                                inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5
                                text-xs font-medium text-gray-500
                                hover:bg-gray-100 hover:text-gray-700 transition-colors
                              "
                            >
                              <Pencil size={14} />
                              Edit
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-gray-100 px-5 py-3.5">
                  <p className="text-xs text-muted">
                    Menampilkan {(currentPage - 1) * PER_PAGE + 1} –{' '}
                    {Math.min(currentPage * PER_PAGE, filteredList.length)} dari{' '}
                    {filteredList.length}
                  </p>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="
                        flex h-8 w-8 items-center justify-center rounded-lg
                        text-gray-500 hover:bg-gray-100
                        disabled:opacity-40 disabled:cursor-not-allowed
                        transition-colors
                      "
                    >
                      <ChevronLeft size={16} />
                    </button>

                    {/* Page numbers */}
                    {Array.from({ length: totalPages }, (_, i) => i + 1)
                      .filter((p) => {
                        if (totalPages <= 7) return true;
                        if (p === 1 || p === totalPages) return true;
                        if (Math.abs(p - currentPage) <= 1) return true;
                        return false;
                      })
                      .map((p, idx, arr) => {
                        const showEllipsis = idx > 0 && p - arr[idx - 1] > 1;
                        return (
                          <span key={p} className="flex items-center">
                            {showEllipsis && (
                              <span className="px-1 text-xs text-gray-400">…</span>
                            )}
                            <button
                              onClick={() => setCurrentPage(p)}
                              className={`
                                flex h-8 w-8 items-center justify-center rounded-lg text-xs font-medium
                                transition-colors
                                ${
                                  p === currentPage
                                    ? 'bg-[#1e3a5f] text-white'
                                    : 'text-gray-600 hover:bg-gray-100'
                                }
                              `}
                            >
                              {p}
                            </button>
                          </span>
                        );
                      })}

                    <button
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      className="
                        flex h-8 w-8 items-center justify-center rounded-lg
                        text-gray-500 hover:bg-gray-100
                        disabled:opacity-40 disabled:cursor-not-allowed
                        transition-colors
                      "
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-6">
          <div className="bg-white rounded-xl p-5 shadow-sm ring-1 ring-gray-100/50">
            <h2 className="text-base font-semibold text-gray-900 mb-1">Pilih Angkatan</h2>
            <p className="text-xs text-muted">Klik pada salah satu angkatan untuk melihat daftar mahasiswa di dalamnya</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {/* Card: Semua Mahasiswa */}
            <button
              onClick={() => {
                setFilterAngkatan('');
                setShowListView(true);
              }}
              className="flex flex-col items-start p-5 rounded-xl border border-gray-200 bg-white hover:border-[#1e3a5f] hover:shadow-md hover:-translate-y-0.5 transition-all text-left group cursor-pointer"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-[#1e3a5f] mb-4 group-hover:bg-[#1e3a5f] group-hover:text-white transition-colors">
                <Users size={20} />
              </div>
              <h3 className="font-semibold text-gray-900 text-sm">Semua Mahasiswa</h3>
              <p className="text-xs text-muted mt-1">Lihat seluruh database mahasiswa terdaftar</p>
              <div className="mt-auto pt-4 flex items-baseline gap-1">
                <span className="text-2xl font-bold text-gray-900">{mahasiswaList.length}</span>
                <span className="text-xs text-[#6b7280] font-medium">Mahasiswa</span>
              </div>
            </button>

            {/* Cards for each batch */}
            {angkatanList.map((a) => {
              const count = mahasiswaList.filter((m) => m.angkatanId === a.id).length;
              const semNum = activeSem ? getStudentSemesterNumber(activeSem.id, a.id) : null;
              const semText = semNum && semNum > 0 && semNum <= 8 ? `(Semester ${semNum})` : '';
              return (
                <button
                  key={a.id}
                  onClick={() => {
                    setFilterAngkatan(a.id);
                    setShowListView(true);
                  }}
                  className="flex flex-col items-start p-5 rounded-xl border border-gray-200 bg-white hover:border-[#1e3a5f] hover:shadow-md hover:-translate-y-0.5 transition-all text-left group cursor-pointer"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-[#1e3a5f] mb-4 group-hover:bg-[#1e3a5f] group-hover:text-white transition-colors">
                    <GraduationCap size={20} />
                  </div>
                  <h3 className="font-semibold text-gray-900 text-sm">
                    {a.namaAngkatan} <span className="text-[#1e3a5f] text-xs font-bold block sm:inline mt-0.5 sm:mt-0">{semText}</span>
                  </h3>
                  <p className="text-xs text-muted mt-1">Tahun masuk: {a.tahunMasuk}</p>
                  <div className="mt-auto pt-4 flex items-baseline gap-1">
                    <span className="text-2xl font-bold text-gray-900">{count}</span>
                    <span className="text-xs text-[#6b7280] font-medium">Mahasiswa</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm animate-fade-in" onClick={() => setImportOpen(false)} />
          <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl animate-scale-in max-h-[90vh] flex flex-col z-10">
            <button
              onClick={() => setImportOpen(false)}
              className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors"
            >
              <X size={18} />
            </button>

            <div className="p-6 overflow-y-auto flex-1">
              <h2 className="text-lg font-bold text-gray-900 mb-2">Impor Data Mahasiswa via CSV</h2>
              <p className="text-xs text-muted mb-4 leading-relaxed">
                Format berkas CSV harus memiliki baris pertama (header) sebagai berikut:<br />
                <code className="bg-gray-100 px-1.5 py-0.5 rounded font-mono font-semibold text-danger">nim,nama,prodi,angkatanid,status</code>
              </p>

              {/* Upload file input */}
              <div className="rounded-xl border-2 border-dashed border-gray-200 hover:border-primary/40 p-6 text-center cursor-pointer transition-colors relative mb-4">
                <input
                  type="file"
                  accept=".csv"
                  onChange={handleCsvFileChange}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <Upload className="mx-auto text-gray-400 mb-2" size={24} />
                {csvFile ? (
                  <div>
                    <p className="text-sm font-semibold text-primary">{csvFile.name}</p>
                    <p className="text-xs text-green-600 mt-1">Berkas CSV terpilih</p>
                  </div>
                ) : (
                  <>
                    <p className="text-sm font-medium text-gray-600">Klik atau seret file CSV ke sini</p>
                    <p className="text-xs text-gray-400 mt-1">Format: .csv saja</p>
                  </>
                )}
              </div>

              {/* Import Errors list */}
              {importErrors.length > 0 && (
                <div className="rounded-lg bg-red-50 border border-red-200 p-4 mb-4">
                  <div className="flex gap-2 text-red-800 font-semibold text-xs mb-1.5 items-center">
                    <AlertCircle size={14} className="shrink-0" />
                    <span>Ditemukan beberapa error ({importErrors.length}):</span>
                  </div>
                  <ul className="text-[11px] text-red-700 list-disc pl-4 space-y-1 max-h-32 overflow-y-auto">
                    {importErrors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Parsed data preview */}
              {parsedData.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-gray-700 mb-2">
                    Pratinjau Data ({parsedData.length} baris valid siap diimpor):
                  </p>
                  <div className="border border-gray-150 rounded-lg overflow-hidden max-h-48 overflow-y-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-gray-50 border-b border-gray-150 sticky top-0">
                        <tr>
                          <th className="px-3 py-1.5 font-semibold text-gray-600">NIM</th>
                          <th className="px-3 py-1.5 font-semibold text-gray-600">Nama</th>
                          <th className="px-3 py-1.5 font-semibold text-gray-600">Prodi</th>
                          <th className="px-3 py-1.5 font-semibold text-gray-600">Angkatan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {parsedData.slice(0, 10).map((row, i) => (
                          <tr key={i}>
                            <td className="px-3 py-1.5 font-mono text-gray-900">{row.nim}</td>
                            <td className="px-3 py-1.5 text-gray-900 font-medium">{row.nama}</td>
                            <td className="px-3 py-1.5 text-gray-600">{row.prodi}</td>
                            <td className="px-3 py-1.5 text-gray-600">{row.angkatanId}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {parsedData.length > 10 && (
                      <div className="bg-gray-50/50 p-2 text-center text-[10px] text-muted border-t border-gray-150">
                        ...dan {parsedData.length - 10} baris data lainnya
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex gap-3 border-t border-gray-100 px-6 py-4 justify-end">
              <button
                onClick={() => {
                  setImportOpen(false);
                  setCsvFile(null);
                  setParsedData([]);
                  setImportErrors([]);
                }}
                className="rounded-lg border border-gray-300 px-4 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={handleImportSubmit}
                disabled={parsedData.length === 0 || importing}
                className="
                  inline-flex items-center gap-2 rounded-lg bg-[#1e3a5f] px-5 py-2
                  text-xs font-medium text-white shadow-sm hover:bg-[#162d4a]
                  disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer
                "
              >
                {importing ? 'Mengimpor...' : 'Mulai Impor'}
              </button>
            </div>
          </div>
        </div>
      )}

      <AngkatanManagerModal
        open={angkatanManagerOpen}
        onClose={() => setAngkatanManagerOpen(false)}
        mahasiswaList={mahasiswaList}
        onAngkatanChanged={refreshAngkatans}
      />
    </div>
  );
}
