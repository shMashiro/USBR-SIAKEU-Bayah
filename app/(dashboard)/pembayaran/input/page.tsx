'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Search,
  Check,
  User,
  Hash,
  GraduationCap,
  Calendar,
  ChevronRight,
  ChevronLeft,
  Receipt,
  Loader2,
  FileText,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';

import { useAuth } from '@/lib/hooks/useAuth';
import { SkeletonCard } from '@/components/ui/LoadingSkeleton';
import { formatRupiah } from '@/lib/utils/currency';
import { getMahasiswaList, getMahasiswaById } from '@/lib/firebase/services/mahasiswa';
import { getUnpaidTagihan, createPembayaran } from '@/lib/firebase/services/pembayaran';
import { saveOfflinePayment, isQuotaError } from '@/lib/firebase/services/offlinePayment';
import { getActiveSemester, getSemesterList } from '@/lib/firebase/services/semester';
import { filterVisibleTagihan } from '@/lib/utils/tagihan';
import type { Mahasiswa, Tagihan, PaymentWizardData, PaymentType } from '@/types';
import { PaymentType as PT, PaymentTypeLabels } from '@/types';

/* ------------------------------------------------------------------ */
/*  Stepper component                                                  */
/* ------------------------------------------------------------------ */

const STEPS = [
  { num: 1, label: 'Cari Mahasiswa' },
  { num: 2, label: 'Pilih Tagihan' },
  { num: 3, label: 'Konfirmasi' },
];

function StepIndicator({ current }: { current: number }) {
  return (
    <div className="flex items-center justify-center">
      {STEPS.map((step, idx) => (
        <React.Fragment key={step.num}>
          {/* Circle */}
          <div className="flex flex-col items-center">
            <div
              className={`
                flex h-10 w-10 items-center justify-center rounded-full
                text-sm font-bold transition-all duration-300
                ${
                  step.num < current
                    ? 'bg-green-500 text-white shadow-md shadow-green-200'
                    : step.num === current
                    ? 'bg-[#1e3a5f] text-white shadow-md shadow-[#1e3a5f]/30'
                    : 'bg-gray-200 text-gray-500'
                }
              `}
            >
              {step.num < current ? <Check size={18} /> : step.num}
            </div>
            <span
              className={`
                mt-2 text-xs font-medium hidden sm:block
                ${step.num === current ? 'text-[#1e3a5f]' : step.num < current ? 'text-green-600' : 'text-gray-400'}
              `}
            >
              {step.label}
            </span>
          </div>

          {/* Line */}
          {idx < STEPS.length - 1 && (
            <div
              className={`
                mx-2 h-0.5 w-12 sm:w-20 rounded-full transition-colors duration-300
                ${step.num < current ? 'bg-green-400' : 'bg-gray-200'}
              `}
            />
          )}
        </React.Fragment>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Selected items tracker                                             */
/* ------------------------------------------------------------------ */

interface SelectedItem {
  tagihanId: string;
  nominal: number;
}

/* ------------------------------------------------------------------ */
/*  Main wizard page                                                   */
/* ------------------------------------------------------------------ */

export default function InputPembayaranPage() {
  return (
    <Suspense fallback={
      <div className="space-y-6">
        <div className="h-4 w-48 rounded bg-gray-200 animate-pulse" />
        <SkeletonCard rows={5} />
      </div>
    }>
      <InputPembayaranContent />
    </Suspense>
  );
}

function InputPembayaranContent() {
  const { user, adminData } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const mahasiswaIdParam = searchParams.get('mahasiswaId');

  // Wizard state
  const [currentStep, setCurrentStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  // Step 1 state
  const [searchQuery, setSearchQuery] = useState('');
  const [mahasiswaList, setMahasiswaList] = useState<Mahasiswa[]>([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [selectedMahasiswa, setSelectedMahasiswa] = useState<Mahasiswa | null>(null);

  // Step 2 state
  const [tagihanList, setTagihanList] = useState<Tagihan[]>([]);
  const [loadingTagihan, setLoadingTagihan] = useState(false);
  const [selectedItems, setSelectedItems] = useState<Map<string, SelectedItem>>(new Map());
  const [customAmounts, setCustomAmounts] = useState<Map<string, number>>(new Map());
  const [customTotalInput, setCustomTotalInput] = useState<number | ''>('');

  // Step 3 state
  const [tanggalInput, setTanggalInput] = useState(() => {
    const now = new Date();
    return now.toISOString().split('T')[0];
  });
  const [catatan, setCatatan] = useState('');
  const [showQuotaModal, setShowQuotaModal] = useState(false);

  // Load student auto-direct if mahasiswaId parameter exists
  useEffect(() => {
    if (mahasiswaIdParam) {
      setLoadingTagihan(true);
      getMahasiswaById(mahasiswaIdParam)
        .then((mhs) => {
          if (mhs) {
            setSelectedMahasiswa(mhs);
            setCurrentStep(2);
          } else {
            toast.error('Mahasiswa tidak ditemukan');
          }
        })
        .catch((err) => {
          toast.error('Gagal memuat data mahasiswa');
          console.error(err);
        })
        .finally(() => setLoadingTagihan(false));
    }
  }, [mahasiswaIdParam]);

  /* ---- Step 1: Search mahasiswa ---- */
  const handleSearch = useCallback(async () => {
    if (!searchQuery.trim()) return;
    setSearching(true);
    setHasSearched(true);
    try {
      const results = await getMahasiswaList({ search: searchQuery.trim() });
      setMahasiswaList(results);
    } catch (err) {
      toast.error('Gagal mencari mahasiswa');
      console.error(err);
    } finally {
      setSearching(false);
    }
  }, [searchQuery]);

  const handleSelectMahasiswa = (mhs: Mahasiswa) => {
    setSelectedMahasiswa(mhs);
  };

  /* ---- Step 2: Fetch tagihan when mahasiswa selected ---- */
  useEffect(() => {
    if (currentStep === 2 && selectedMahasiswa) {
      setLoadingTagihan(true);
      Promise.all([
        getUnpaidTagihan(selectedMahasiswa.id),
        getActiveSemester(),
        getSemesterList(),
      ])
        .then(([data, activeSemester, semesterList]) => {
          // Filter tagihan: only show those for semesters up to the active one
          const visibleTagihan = filterVisibleTagihan(
            data,
            activeSemester?.id || null,
            semesterList
          );
          setTagihanList(visibleTagihan);
          setSelectedItems(new Map());
          setCustomAmounts(new Map());
          setCustomTotalInput('');
        })
        .catch((err) => {
          toast.error('Gagal memuat tagihan');
          console.error(err);
        })
        .finally(() => setLoadingTagihan(false));
    }
  }, [currentStep, selectedMahasiswa]);

  const toggleTagihan = (tagihan: Tagihan) => {
    const newMap = new Map(selectedItems);
    if (newMap.has(tagihan.id)) {
      newMap.delete(tagihan.id);
      const newAmounts = new Map(customAmounts);
      newAmounts.delete(tagihan.id);
      setCustomAmounts(newAmounts);
    } else {
      const remaining = tagihan.nominal - tagihan.totalDibayar;
      const isSPP = tagihan.jenisPembayaran === PT.SPP;
      newMap.set(tagihan.id, {
        tagihanId: tagihan.id,
        nominal: isSPP ? (customAmounts.get(tagihan.id) || remaining) : remaining,
      });
    }
    setSelectedItems(newMap);
  };

  const updateCustomAmount = (tagihanId: string, amount: number, maxAmount: number) => {
    const clamped = Math.max(0, Math.min(amount, maxAmount));
    const newAmounts = new Map(customAmounts);
    newAmounts.set(tagihanId, clamped);
    setCustomAmounts(newAmounts);

    if (selectedItems.has(tagihanId)) {
      const newItems = new Map(selectedItems);
      newItems.set(tagihanId, { tagihanId, nominal: clamped });
      setSelectedItems(newItems);
    }
  };

  const getAllocatedAmounts = useCallback(() => {
    const allocations = new Map<string, number>();
    if (customTotalInput === '' || customTotalInput <= 0) {
      // Use standard checked amounts
      for (const tagihan of tagihanList) {
        if (selectedItems.has(tagihan.id)) {
          const remaining = tagihan.nominal - tagihan.totalDibayar;
          if (tagihan.jenisPembayaran === PT.SPP) {
            allocations.set(tagihan.id, customAmounts.get(tagihan.id) ?? remaining);
          } else {
            allocations.set(tagihan.id, remaining);
          }
        }
      }
    } else {
      // Distribute total cash
      let tempCash = Number(customTotalInput);
      for (const tagihan of tagihanList) {
        if (selectedItems.has(tagihan.id)) {
          const remaining = tagihan.nominal - tagihan.totalDibayar;
          const allocated = Math.min(tempCash, remaining);
          allocations.set(tagihan.id, allocated);
          tempCash -= allocated;
        }
      }
    }
    return allocations;
  }, [customTotalInput, tagihanList, selectedItems, customAmounts]);

  const allocations = getAllocatedAmounts();
  const totalSelected = Array.from(selectedItems.keys()).reduce((sum, id) => sum + (allocations.get(id) || 0), 0);

  const totalCheckedRemaining = tagihanList
    .filter((t) => selectedItems.has(t.id))
    .reduce((sum, t) => sum + (t.nominal - t.totalDibayar), 0);

  const excessCash = (customTotalInput !== '' && customTotalInput > totalCheckedRemaining)
    ? customTotalInput - totalCheckedRemaining
    : 0;

  /* ---- Step 3: Submit ---- */
  const handleSubmit = async () => {
    if (!user || !adminData || !selectedMahasiswa) return;
    setSubmitting(true);

    const activeAllocations = getAllocatedAmounts();
    const selectedTagihanData = Array.from(selectedItems.keys())
      .map((id) => ({
        tagihanId: id,
        nominal: activeAllocations.get(id) || 0,
      }))
      .filter((item) => item.nominal > 0);

    const wizardData: PaymentWizardData = {
      mahasiswaId: selectedMahasiswa.id,
      mahasiswa: selectedMahasiswa,
      selectedTagihan: selectedTagihanData,
      tanggalInput: new Date(tanggalInput),
      catatan,
    };

    try {
      const newId = await createPembayaran(
        wizardData,
        { uid: user.uid, nama: adminData.nama },
        { nama: selectedMahasiswa.nama, nim: selectedMahasiswa.nim }
      );
      toast.success('Pembayaran berhasil disimpan');
      router.push(`/pembayaran/${newId}`);
    } catch (err) {
      if (isQuotaError(err)) {
        try {
          saveOfflinePayment({
            wizardData: {
              mahasiswaId: wizardData.mahasiswaId,
              selectedTagihan: wizardData.selectedTagihan,
              tanggalInput: wizardData.tanggalInput.toISOString(),
              catatan: wizardData.catatan,
            },
            admin: { uid: user.uid, nama: adminData.nama },
            mahasiswaData: { nama: selectedMahasiswa.nama, nim: selectedMahasiswa.nim }
          });
          setShowQuotaModal(true);
        } catch (localErr) {
          console.error('Failed to save offline payment:', localErr);
          toast.error('Gagal menyimpan offline. Browser cache mungkin tidak tersedia.');
        }
      } else {
        toast.error('Gagal menyimpan pembayaran');
        console.error(err);
      }
      setSubmitting(false);
    }
  };

  /* ---- Navigation ---- */
  const canGoNext = () => {
    if (currentStep === 1) return !!selectedMahasiswa;
    if (currentStep === 2) return selectedItems.size > 0 && totalSelected > 0;
    return true;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Link
          href="/pembayaran"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 hover:text-gray-700 transition-colors"
        >
          <ArrowLeft size={18} />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Input Pembayaran</h1>
          <p className="text-sm text-muted mt-0.5">Proses pencatatan pembayaran mahasiswa</p>
        </div>
      </div>

      {/* Stepper */}
      <div className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-gray-100">
        <StepIndicator current={currentStep} />
      </div>

      {/* Step content */}
      <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-100 overflow-hidden">
        {/* ---- STEP 1: Cari Mahasiswa ---- */}
        {currentStep === 1 && (
          <div className="p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-1">Cari Mahasiswa</h2>
            <p className="text-sm text-muted mb-5">Cari mahasiswa berdasarkan NIM atau nama</p>

            {/* Search bar */}
            <div className="flex gap-3 mb-6">
              <div className="relative flex-1">
                <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  placeholder="Cari berdasarkan NIM atau Nama..."
                  className="w-full rounded-lg border border-gray-300 py-2.5 pl-10 pr-4 text-sm focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]/20 transition-colors"
                />
              </div>
              <button
                onClick={handleSearch}
                disabled={searching || !searchQuery.trim()}
                className="flex items-center gap-2 rounded-lg bg-[#1e3a5f] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#162d4a] disabled:opacity-50 transition-colors"
              >
                {searching ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                Cari
              </button>
            </div>

            {/* Selected mahasiswa indicator */}
            {selectedMahasiswa && (
              <div className="mb-4 flex items-center gap-3 rounded-lg bg-green-50 border border-green-200 px-4 py-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-green-500 text-white">
                  <Check size={16} />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-semibold text-green-800">Mahasiswa terpilih: {selectedMahasiswa.nama}</p>
                  <p className="text-xs text-green-600">NIM: {selectedMahasiswa.nim}</p>
                </div>
                <button
                  onClick={() => setSelectedMahasiswa(null)}
                  className="text-xs text-green-700 hover:text-green-900 underline"
                >
                  Ubah
                </button>
              </div>
            )}

            {/* Search results */}
            {searching && (
              <div className="grid gap-3 sm:grid-cols-2">
                {[1, 2, 3, 4].map((i) => (
                  <SkeletonCard key={i} rows={2} />
                ))}
              </div>
            )}

            {!searching && hasSearched && mahasiswaList.length === 0 && (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <User size={40} className="text-gray-200 mb-3" />
                <p className="text-sm text-muted">Mahasiswa tidak ditemukan</p>
                <p className="text-xs text-gray-400 mt-1">Coba kata kunci lain</p>
              </div>
            )}

            {!searching && mahasiswaList.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {mahasiswaList.map((mhs) => (
                  <button
                    key={mhs.id}
                    onClick={() => handleSelectMahasiswa(mhs)}
                    className={`
                      group relative rounded-xl border-2 p-4 text-left transition-all duration-200
                      ${
                        selectedMahasiswa?.id === mhs.id
                          ? 'border-[#1e3a5f] bg-[#1e3a5f]/5 ring-2 ring-[#1e3a5f]/20'
                          : 'border-gray-200 hover:border-[#1e3a5f]/40 hover:shadow-sm'
                      }
                    `}
                  >
                    {selectedMahasiswa?.id === mhs.id && (
                      <div className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-[#1e3a5f] text-white">
                        <Check size={14} />
                      </div>
                    )}
                    <div className="flex items-center gap-3 mb-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-100 text-gray-500 group-hover:bg-[#1e3a5f]/10 group-hover:text-[#1e3a5f] transition-colors">
                        <User size={20} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-gray-900 truncate">{mhs.nama}</p>
                        <p className="text-xs text-muted font-mono">{mhs.nim}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-muted">
                      <span className="flex items-center gap-1">
                        <GraduationCap size={12} />
                        {mhs.prodi}
                      </span>
                      <span className="flex items-center gap-1">
                        <Calendar size={12} />
                        {mhs.angkatanId}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ---- STEP 2: Pilih Tagihan ---- */}
        {currentStep === 2 && selectedMahasiswa && (
          <div className="p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-1">Pilih Tagihan</h2>
            <p className="text-sm text-muted mb-5">Pilih tagihan yang akan dibayarkan</p>

            {/* Selected mahasiswa card */}
            <div className="flex items-center gap-3 rounded-lg bg-gray-50 border border-gray-200 px-4 py-3 mb-5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1e3a5f] text-white">
                <User size={18} />
              </div>
              <div>
                <p className="font-semibold text-gray-900 text-sm">{selectedMahasiswa.nama}</p>
                <p className="text-xs text-muted font-mono">{selectedMahasiswa.nim} · {selectedMahasiswa.prodi}</p>
              </div>
            </div>

            {/* Loading */}
            {loadingTagihan && (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <SkeletonCard key={i} rows={2} />
                ))}
              </div>
            )}

            {/* Empty */}
            {!loadingTagihan && tagihanList.length === 0 && (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <FileText size={40} className="text-gray-200 mb-3" />
                <p className="text-sm text-muted">Tidak ada tagihan yang belum dibayar</p>
              </div>
            )}

            {/* Tagihan list */}
            {!loadingTagihan && tagihanList.length > 0 && (
              <div className="space-y-4">
                {/* Custom Cash Input Box */}
                <div className="bg-[#1e3a5f]/5 border border-[#1e3a5f]/10 rounded-xl p-4">
                  <h3 className="text-sm font-semibold text-[#1e3a5f] mb-1">Pembayaran dengan Nominal Custom (Opsional)</h3>
                  <p className="text-xs text-muted mb-3">
                    Jika mahasiswa membawa uang dengan nominal tertentu (misal Rp 500.000), masukkan di bawah ini. Sistem akan otomatis melunasi tagihan yang diceklis secara berurutan.
                  </p>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="relative flex-1 max-w-xs">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500 font-medium font-mono">Rp</span>
                      <input
                        type="number"
                        value={customTotalInput || ''}
                        onChange={(e) => {
                          const val = e.target.value === '' ? '' : Math.max(0, Number(e.target.value));
                          setCustomTotalInput(val);
                        }}
                        placeholder="Contoh: 500000"
                        className="w-full rounded-lg border border-gray-300 py-2.5 pl-9 pr-4 text-sm focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]/20 font-mono"
                      />
                    </div>
                    {excessCash > 0 && (
                      <div className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex items-center gap-1.5">
                        <AlertCircle size={14} className="shrink-0" />
                        <span>Kelebihan pembayaran: <strong>{formatRupiah(excessCash)}</strong> (kembalian).</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  {tagihanList.map((tagihan) => {
                    const remaining = tagihan.nominal - tagihan.totalDibayar;
                    const isSPP = tagihan.jenisPembayaran === PT.SPP;
                    const isSelected = selectedItems.has(tagihan.id);
                    const customAmt = customAmounts.get(tagihan.id) ?? remaining;
                    const allocated = allocations.get(tagihan.id) || 0;
                    const sisaSetelahBayar = Math.max(0, remaining - allocated);

                    return (
                      <div
                        key={tagihan.id}
                        className={`
                          rounded-xl border-2 p-4 transition-all duration-200
                          ${isSelected ? 'border-[#1e3a5f] bg-[#1e3a5f]/5' : 'border-gray-200 hover:border-gray-300'}
                        `}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            id={`tagihan-chk-${tagihan.id}`}
                            onChange={() => toggleTagihan(tagihan)}
                            className="mt-1 h-4 w-4 rounded border-gray-300 text-[#1e3a5f] focus:ring-[#1e3a5f] cursor-pointer"
                          />
                          <label htmlFor={`tagihan-chk-${tagihan.id}`} className="flex-1 min-w-0 cursor-pointer">
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <p className="font-semibold text-gray-900 text-sm">{tagihan.label}</p>
                                <p className="text-xs text-muted mt-0.5">
                                  {PaymentTypeLabels[tagihan.jenisPembayaran]}
                                  {tagihan.status === 'cicilan' && ` · Cicilan ke-${tagihan.cicilanKe}/${tagihan.maxCicilan}`}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="text-xs text-muted">Total Tagihan</p>
                                <p className="text-sm font-semibold text-gray-900">{formatRupiah(tagihan.nominal)}</p>
                              </div>
                            </div>

                            <div className="flex items-center justify-between mt-2 pt-2 border-t border-gray-100">
                              <div>
                                <p className="text-xs text-muted">Sudah dibayar</p>
                                <p className="text-sm text-gray-700">{formatRupiah(tagihan.totalDibayar)}</p>
                              </div>
                              <div className="text-right">
                                <p className="text-xs text-muted">Sisa bayar</p>
                                <p className="text-sm font-semibold text-danger">{formatRupiah(remaining)}</p>
                              </div>
                            </div>

                            {/* SPP partial payment input (only visible when selected AND not using customTotalInput) */}
                            {isSPP && isSelected && (customTotalInput === '' || customTotalInput <= 0) && (
                              <div className="mt-3 pt-3 border-t border-gray-100" onClick={(e) => e.stopPropagation()}>
                                <label className="flex items-center gap-3">
                                  <span className="text-xs text-muted whitespace-nowrap">Nominal Bayar:</span>
                                  <div className="relative flex-1 max-w-[200px]">
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">Rp</span>
                                    <input
                                      type="number"
                                      value={customAmt || ''}
                                      onChange={(e) => updateCustomAmount(tagihan.id, Number(e.target.value), remaining)}
                                      min={1}
                                      max={remaining}
                                      className="w-full rounded-lg border border-gray-300 py-1.5 pl-8 pr-3 text-sm focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]/20 font-mono"
                                    />
                                  </div>
                                </label>
                                {customAmt > remaining && (
                                  <p className="text-xs text-danger mt-1 flex items-center gap-1">
                                    <AlertCircle size={12} />
                                    Nominal melebihi sisa tagihan
                                  </p>
                                )}
                              </div>
                            )}

                            {/* Allocation details (when selected) */}
                            {isSelected && (
                              <div className="mt-3 pt-3 border-t border-gray-100 flex flex-wrap gap-4 justify-between items-center bg-[#1e3a5f]/5 p-2.5 rounded-lg">
                                <div>
                                  <span className="text-xs text-muted">Akan dibayar:</span>
                                  <p className="text-sm font-bold text-green-700 font-mono">{formatRupiah(allocated)}</p>
                                </div>
                                <div className="text-right">
                                  <span className="text-xs text-muted">Sisa setelah bayar:</span>
                                  <p className={`text-sm font-bold font-mono ${sisaSetelahBayar === 0 ? 'text-green-700' : 'text-danger'}`}>
                                    {sisaSetelahBayar === 0 ? 'LUNAS' : formatRupiah(sisaSetelahBayar)}
                                  </p>
                                </div>
                              </div>
                            )}
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Total */}
                <div className="flex items-center justify-between rounded-xl bg-[#1e3a5f] px-5 py-4 text-white">
                  <div>
                    <p className="text-sm font-medium text-white/80">Total Pembayaran</p>
                    <p className="text-xs text-white/60">{selectedItems.size} item dipilih</p>
                  </div>
                  <p className="text-xl font-bold font-mono">{formatRupiah(totalSelected)}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ---- STEP 3: Konfirmasi ---- */}
        {currentStep === 3 && selectedMahasiswa && (
          <div className="p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-1">Konfirmasi Pembayaran</h2>
            <p className="text-sm text-muted mb-5">Periksa kembali data pembayaran sebelum disimpan</p>

            {/* Mahasiswa info */}
            <div className="rounded-xl bg-gray-50 border border-gray-200 p-4 mb-5">
              <h3 className="text-xs font-semibold text-muted uppercase tracking-wide mb-3">Data Mahasiswa</h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs text-muted">NIM</p>
                  <p className="text-sm font-semibold font-mono text-gray-900">{selectedMahasiswa.nim}</p>
                </div>
                <div>
                  <p className="text-xs text-muted">Nama</p>
                  <p className="text-sm font-semibold text-gray-900">{selectedMahasiswa.nama}</p>
                </div>
                <div>
                  <p className="text-xs text-muted">Program Studi</p>
                  <p className="text-sm text-gray-700">{selectedMahasiswa.prodi}</p>
                </div>
                <div>
                  <p className="text-xs text-muted">Angkatan</p>
                  <p className="text-sm text-gray-700">{selectedMahasiswa.angkatanId}</p>
                </div>
              </div>
            </div>

            {/* Selected items */}
            <div className="rounded-xl border border-gray-200 overflow-hidden mb-5">
              <div className="bg-gray-50 px-4 py-3 border-b border-gray-200">
                <h3 className="text-xs font-semibold text-muted uppercase tracking-wide">Detail Pembayaran</h3>
              </div>
              <div className="divide-y divide-gray-100">
                {tagihanList
                  .filter((t) => selectedItems.has(t.id))
                  .map((tagihan, idx) => (
                    <div key={tagihan.id} className="flex items-center justify-between px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-xs font-medium text-gray-500">
                          {idx + 1}
                        </span>
                        <div>
                          <p className="text-sm font-medium text-gray-900">{tagihan.label}</p>
                          <p className="text-xs text-muted">{PaymentTypeLabels[tagihan.jenisPembayaran]}</p>
                        </div>
                      </div>
                      <p className="text-sm font-semibold text-gray-900 font-mono">
                        {formatRupiah(allocations.get(tagihan.id) || 0)}
                      </p>
                    </div>
                  ))}
              </div>
              <div className="flex items-center justify-between bg-[#1e3a5f] px-4 py-3 text-white">
                <p className="text-sm font-medium">Total</p>
                <p className="text-lg font-bold font-mono">{formatRupiah(totalSelected)}</p>
              </div>
            </div>

            {/* Date and notes */}
            <div className="grid gap-4 sm:grid-cols-2 mb-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Tanggal Input</label>
                <div className="relative">
                  <Calendar size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="date"
                    value={tanggalInput}
                    onChange={(e) => setTanggalInput(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 py-2.5 pl-10 pr-4 text-sm focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]/20 transition-colors"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Catatan (Opsional)</label>
                <textarea
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Tambahkan catatan jika diperlukan..."
                  rows={3}
                  className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]/20 transition-colors resize-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* ---- Navigation buttons ---- */}
        <div className="flex items-center justify-between border-t border-gray-100 px-6 py-4">
          <div>
            {currentStep > 1 && (
              <button
                onClick={() => setCurrentStep((s) => s - 1)}
                disabled={submitting}
                className="flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                <ChevronLeft size={16} />
                Kembali
              </button>
            )}
          </div>

          <div>
            {currentStep < 3 && (
              <button
                onClick={() => setCurrentStep((s) => s + 1)}
                disabled={!canGoNext()}
                className="flex items-center gap-2 rounded-lg bg-[#1e3a5f] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#162d4a] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Selanjutnya
                <ChevronRight size={16} />
              </button>
            )}

            {currentStep === 3 && (
              <button
                onClick={handleSubmit}
                disabled={submitting || !canGoNext()}
                className="flex items-center gap-2 rounded-lg bg-[#1e3a5f] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#162d4a] transition-colors disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  <>
                    <Receipt size={16} />
                    Simpan Pembayaran
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {showQuotaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl animate-scale-up">
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 bg-amber-50 rounded-full flex items-center justify-center mb-4">
                <AlertCircle className="w-6 h-6 text-amber-600" />
              </div>
              <h3 className="text-lg font-bold text-gray-900 mb-2">
                Kuota Harian Firebase Habis
              </h3>
              <p className="text-sm text-gray-600 mb-4 leading-relaxed">
                Pembayaran ini berhasil disimpan sementara secara <strong>OFFLINE</strong> di browser perangkat Anda.
              </p>
              
              <div className="bg-amber-50 border border-amber-100 rounded-lg p-4 mb-5 text-left text-xs text-amber-800 space-y-2">
                <p className="font-semibold">⚠️ PANDUAN PENTING UNTUK KASIR:</p>
                <ul className="list-disc list-inside space-y-1">
                  <li><strong>Jangan menghapus cache / riwayat browser</strong> Anda agar data offline ini tidak terhapus.</li>
                  <li>Lakukan pencatatan fisik (tulis tangan / screenshot) <strong>sebanyak 2 kali</strong> sebagai arsip fisik ganda.</li>
                  <li>Anda dapat melakukan sinkronisasi data setelah kuota di-reset (besok atau di atas pukul 14:01 WIB).</li>
                </ul>
              </div>

              <button
                onClick={() => {
                  setShowQuotaModal(false);
                  router.push('/pembayaran');
                }}
                className="w-full inline-flex items-center justify-center rounded-lg bg-gray-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-gray-800 transition-colors shadow-sm cursor-pointer"
              >
                Saya Mengerti & Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
