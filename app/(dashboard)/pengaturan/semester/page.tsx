'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  X,
  Calendar,
  Power,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';

import { useAuth } from '@/lib/hooks/useAuth';
import { safeToDate } from '@/lib/utils/date';
import { SkeletonTable } from '@/components/ui/LoadingSkeleton';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import StatusBadge from '@/components/ui/StatusBadge';
import {
  getSemesterList,
  createSemester,
  updateSemester,
  setActiveSemester,
  deleteSemester,
} from '@/lib/firebase/services/semester';
import { generateTahunAjarList } from '@/lib/utils/semester';
import type { Semester, SemesterFormData, SemesterTipe } from '@/types';

/* ------------------------------------------------------------------ */
/*  Constants                                                         */
/* ------------------------------------------------------------------ */

const TAHUN_AJAR_OPTIONS = generateTahunAjarList(2020, 2030);

/* ------------------------------------------------------------------ */
/*  Modal form                                                        */
/* ------------------------------------------------------------------ */

interface SemesterModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (data: SemesterFormData) => Promise<void>;
  editData?: Semester | null;
}

function SemesterModal({ open, onClose, onSave, editData }: SemesterModalProps) {
  const isEdit = !!editData;
  const [saving, setSaving] = useState(false);
  const [tahunAjar, setTahunAjar] = useState(editData?.tahunAjar || TAHUN_AJAR_OPTIONS[5]);
  const [tipe, setTipe] = useState<SemesterTipe>(editData?.tipe || 'ganjil');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Reset form when dialog opens
  useEffect(() => {
    if (open) {
      setTahunAjar(editData?.tahunAjar || TAHUN_AJAR_OPTIONS[5]);
      setTipe(editData?.tipe || 'ganjil');
      if (editData) {
        const sd = safeToDate(editData.startDate);
        const ed = safeToDate(editData.endDate);
        setStartDate(sd ? format(sd, 'yyyy-MM-dd') : '');
        setEndDate(ed ? format(ed, 'yyyy-MM-dd') : '');
      } else {
        setStartDate('');
        setEndDate('');
      }
    }
  }, [open, editData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tahunAjar || !tipe || !startDate || !endDate) {
      toast.error('Mohon lengkapi semua field');
      return;
    }
    if (new Date(endDate) <= new Date(startDate)) {
      toast.error('Tanggal selesai harus setelah tanggal mulai');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        tahunAjar,
        tipe,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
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
      <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl animate-scale-in">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1e3a5f]/10">
              <Calendar size={18} className="text-[#1e3a5f]" />
            </div>
            <h2 className="text-lg font-semibold text-gray-900">
              {isEdit ? 'Edit Semester' : 'Tambah Semester'}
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

        {/* Form */}
        <form onSubmit={handleSubmit}>
          <div className="px-6 py-5 space-y-4">
            {/* Tahun Ajar */}
            <div>
              <label htmlFor="semester-tahun-ajar" className="block text-xs font-medium text-gray-700 mb-1.5">
                Tahun Ajar <span className="text-red-500">*</span>
              </label>
              <select
                id="semester-tahun-ajar"
                value={tahunAjar}
                onChange={(e) => setTahunAjar(e.target.value)}
                className="
                  w-full rounded-lg border border-gray-300 px-3 py-2 text-sm
                  focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]/20
                  transition-colors bg-white
                "
              >
                {TAHUN_AJAR_OPTIONS.map((ta) => (
                  <option key={ta} value={ta}>
                    {ta}
                  </option>
                ))}
              </select>
            </div>

            {/* Tipe */}
            <div>
              <label htmlFor="semester-tipe" className="block text-xs font-medium text-gray-700 mb-1.5">
                Tipe Semester <span className="text-red-500">*</span>
              </label>
              <select
                id="semester-tipe"
                value={tipe}
                onChange={(e) => setTipe(e.target.value as SemesterTipe)}
                className="
                  w-full rounded-lg border border-gray-300 px-3 py-2 text-sm
                  focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]/20
                  transition-colors bg-white
                "
              >
                <option value="ganjil">Ganjil</option>
                <option value="genap">Genap</option>
              </select>
            </div>

            {/* Dates row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="semester-start" className="block text-xs font-medium text-gray-700 mb-1.5">
                  Tanggal Mulai <span className="text-red-500">*</span>
                </label>
                <input
                  id="semester-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="
                    w-full rounded-lg border border-gray-300 px-3 py-2 text-sm
                    focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]/20
                    transition-colors
                  "
                />
              </div>
              <div>
                <label htmlFor="semester-end" className="block text-xs font-medium text-gray-700 mb-1.5">
                  Tanggal Selesai <span className="text-red-500">*</span>
                </label>
                <input
                  id="semester-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="
                    w-full rounded-lg border border-gray-300 px-3 py-2 text-sm
                    focus:border-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]/20
                    transition-colors
                  "
                />
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 border-t border-gray-100 px-6 py-4">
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
              {isEdit ? 'Simpan Perubahan' : 'Tambah Semester'}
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

export default function SemesterPage() {
  const { loading: authLoading } = useAuth();
  const [semesterList, setSemesterList] = useState<Semester[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Semester | null>(null);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<Semester | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Activate loading
  const [activatingId, setActivatingId] = useState<string | null>(null);

  /* Fetch data */
  const fetchData = useCallback(async () => {
    try {
      const list = await getSemesterList();
      setSemesterList(list);
    } catch (err) {
      toast.error('Gagal memuat data semester');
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

  const handleOpenEdit = (semester: Semester) => {
    setEditTarget(semester);
    setModalOpen(true);
  };

  const handleSave = async (data: SemesterFormData) => {
    if (editTarget) {
      await updateSemester(editTarget.id, data);
      toast.success('Semester berhasil diperbarui');
    } else {
      await createSemester(data);
      toast.success('Semester berhasil ditambahkan');
    }
    await fetchData();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      await deleteSemester(deleteTarget.id);
      toast.success(`Semester "${deleteTarget.label}" berhasil dihapus`);
      setDeleteTarget(null);
      await fetchData();
    } catch (err) {
      toast.error('Gagal menghapus semester');
      console.error(err);
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleActivate = async (semester: Semester) => {
    setActivatingId(semester.id);
    try {
      await setActiveSemester(semester.id);
      toast.success(`Semester "${semester.label}" berhasil diaktifkan`);
      await fetchData();
    } catch (err) {
      toast.error('Gagal mengaktifkan semester');
      console.error(err);
    } finally {
      setActivatingId(null);
    }
  };

  const formatDate = (timestamp: any) => {
    try {
      const d = safeToDate(timestamp);
      return d ? format(d, 'd MMMM yyyy', { locale: idLocale }) : '—';
    } catch {
      return '—';
    }
  };

  /* Render */
  const isLoading = authLoading || loading;

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Kelola Semester</h1>
          <p className="text-sm text-muted mt-0.5">
            Atur semester akademik dan pilih semester aktif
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
          Tambah Semester
        </button>
      </div>

      {/* Table card */}
      <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-100 overflow-hidden">
        {isLoading ? (
          <SkeletonTable rows={5} columns={6} />
        ) : semesterList.length === 0 ? (
          /* Empty state */
          <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gray-100 mb-4">
              <Calendar size={24} className="text-gray-400" />
            </div>
            <h3 className="text-sm font-semibold text-gray-900 mb-1">
              Belum ada data semester
            </h3>
            <p className="text-xs text-muted mb-4 max-w-xs">
              Mulai dengan menambahkan semester pertama untuk tahun ajaran saat ini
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
              Tambah Semester
            </button>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50/50">
                    <th className="px-5 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">
                      Label
                    </th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">
                      Tahun Ajar
                    </th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">
                      Tipe
                    </th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">
                      Tanggal Mulai
                    </th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">
                      Tanggal Selesai
                    </th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-5 py-3 text-right text-xs font-semibold text-muted uppercase tracking-wider">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {semesterList.map((s) => (
                    <tr
                      key={s.id}
                      className={`
                        border-b border-gray-100 last:border-0 transition-colors
                        ${
                          s.isActive
                            ? 'bg-green-50/40 hover:bg-green-50/60 ring-inset ring-1 ring-green-200/50'
                            : 'hover:bg-gray-50'
                        }
                      `}
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          {s.isActive && (
                            <CheckCircle2 size={14} className="text-green-600 shrink-0" />
                          )}
                          <span className="font-medium text-gray-900">{s.label}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-gray-600">{s.tahunAjar}</td>
                      <td className="px-5 py-4">
                        <span className={`
                          inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium
                          ${s.tipe === 'ganjil' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'}
                        `}>
                          {s.tipe === 'ganjil' ? 'Ganjil' : 'Genap'}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-gray-600 text-xs">
                        {formatDate(s.startDate)}
                      </td>
                      <td className="px-5 py-4 text-gray-600 text-xs">
                        {formatDate(s.endDate)}
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge status={s.isActive ? 'aktif' : 'inactive'} />
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1">
                          {!s.isActive && (
                            <button
                              onClick={() => handleActivate(s)}
                              disabled={activatingId === s.id}
                              className="
                                flex items-center gap-1.5 rounded-lg px-2.5 py-1.5
                                text-xs font-medium text-green-700
                                hover:bg-green-100 transition-colors
                                disabled:opacity-50
                              "
                              title="Aktifkan semester ini"
                            >
                              {activatingId === s.id ? (
                                <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-green-300 border-t-green-700" />
                              ) : (
                                <Power size={13} />
                              )}
                              Aktifkan
                            </button>
                          )}
                          <button
                            onClick={() => handleOpenEdit(s)}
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
                            onClick={() => setDeleteTarget(s)}
                            disabled={s.isActive}
                            className="
                              flex h-8 w-8 items-center justify-center rounded-lg
                              text-gray-400 hover:bg-red-50 hover:text-red-600
                              transition-colors disabled:opacity-30 disabled:cursor-not-allowed
                            "
                            title={s.isActive ? 'Tidak bisa menghapus semester aktif' : 'Hapus'}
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
            <div className="lg:hidden divide-y divide-gray-100">
              {semesterList.map((s) => (
                <div
                  key={s.id}
                  className={`
                    p-4 space-y-3
                    ${s.isActive ? 'bg-green-50/40' : ''}
                  `}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {s.isActive && <CheckCircle2 size={14} className="text-green-600" />}
                      <span className="font-medium text-gray-900 text-sm">{s.label}</span>
                    </div>
                    <StatusBadge status={s.isActive ? 'aktif' : 'inactive'} />
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-gray-50 px-3 py-2">
                      <p className="text-muted">Tipe</p>
                      <p className="font-medium text-gray-900 capitalize">{s.tipe}</p>
                    </div>
                    <div className="rounded-lg bg-gray-50 px-3 py-2">
                      <p className="text-muted">Tahun Ajar</p>
                      <p className="font-medium text-gray-900">{s.tahunAjar}</p>
                    </div>
                    <div className="rounded-lg bg-gray-50 px-3 py-2">
                      <p className="text-muted">Mulai</p>
                      <p className="font-medium text-gray-900">{formatDate(s.startDate)}</p>
                    </div>
                    <div className="rounded-lg bg-gray-50 px-3 py-2">
                      <p className="text-muted">Selesai</p>
                      <p className="font-medium text-gray-900">{formatDate(s.endDate)}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    {!s.isActive && (
                      <button
                        onClick={() => handleActivate(s)}
                        disabled={activatingId === s.id}
                        className="
                          flex items-center gap-1.5 rounded-lg px-3 py-1.5
                          text-xs font-medium text-green-700 bg-green-100
                          hover:bg-green-200 transition-colors disabled:opacity-50
                        "
                      >
                        <Power size={12} />
                        Aktifkan
                      </button>
                    )}
                    <button
                      onClick={() => handleOpenEdit(s)}
                      className="
                        flex items-center gap-1.5 rounded-lg px-3 py-1.5
                        text-xs font-medium text-gray-600 bg-gray-100
                        hover:bg-gray-200 transition-colors
                      "
                    >
                      <Pencil size={12} />
                      Edit
                    </button>
                    <button
                      onClick={() => setDeleteTarget(s)}
                      disabled={s.isActive}
                      className="
                        flex items-center gap-1.5 rounded-lg px-3 py-1.5
                        text-xs font-medium text-red-600 bg-red-50
                        hover:bg-red-100 transition-colors
                        disabled:opacity-30 disabled:cursor-not-allowed
                      "
                    >
                      <Trash2 size={12} />
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Create / Edit Modal */}
      <SemesterModal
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
        title="Hapus Semester"
        message={`Anda yakin ingin menghapus semester "${deleteTarget?.label}"? Data ini tidak dapat dikembalikan.`}
        confirmText="Ya, Hapus"
        requireTyping={deleteTarget?.label}
        loading={deleteLoading}
      />
    </div>
  );
}
