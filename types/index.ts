import { Timestamp } from 'firebase/firestore';

// ============================================================
// Payment Type Enum
// ============================================================

export enum PaymentType {
  SPP = 'SPP',   // SPP (Sumbangan Pembinaan Pendidikan)
  REG = 'REG',   // Registrasi & Kemahasiswaan
  PMB = 'PMB',   // Penerimaan Mahasiswa Baru
  PKK = 'PKK',   // PKKMB
  DSP = 'DSP',   // Dana Sumbangan Pendidikan
  BKM = 'BKM',   // Bakti Karya Mahasiswa / KKN
  PPL = 'PPL',   // PPLK / Kerja Praktik
  SKB = 'SKB',   // SK Bimbingan
  BIM = 'BIM',   // Bimbingan 1 & 2
  SDG = 'SDG',   // Sidang
  WSD = 'WSD',   // Wisuda
  KNV = 'KNV',   // Konversi (Mahasiswa Pindahan)
  SMP = 'SMP',   // Semester Pendek
  MUL = 'MUL',   // Gabungan (Multiple items in one transaction)
}

// Human-readable labels for payment types
export const PaymentTypeLabels: Record<PaymentType, string> = {
  [PaymentType.SPP]: 'SPP (Sumbangan Pembinaan Pendidikan)',
  [PaymentType.REG]: 'Registrasi & Kemahasiswaan',
  [PaymentType.PMB]: 'Penerimaan Mahasiswa Baru',
  [PaymentType.PKK]: 'PKKMB',
  [PaymentType.DSP]: 'Dana Sumbangan Pendidikan',
  [PaymentType.BKM]: 'Bakti Karya Mahasiswa / KKN',
  [PaymentType.PPL]: 'PPLK / Kerja Praktik',
  [PaymentType.SKB]: 'SK Bimbingan',
  [PaymentType.BIM]: 'Bimbingan 1 & 2',
  [PaymentType.SDG]: 'Sidang',
  [PaymentType.WSD]: 'Wisuda',
  [PaymentType.KNV]: 'Konversi (Mahasiswa Pindahan)',
  [PaymentType.SMP]: 'Semester Pendek',
  [PaymentType.MUL]: 'Gabungan',
};

// ============================================================
// Status Types
// ============================================================

export type AdminStatus = 'waiting' | 'active' | 'inactive';
export type SemesterTipe = 'ganjil' | 'genap';
export type StatusMahasiswa = 'aktif' | 'cuti' | 'lulus' | 'keluar' | 'pindahan';
export type TagihanStatus = 'belum_rilis' | 'belum_bayar' | 'cicilan' | 'lunas';
export type PembayaranStatus = 'aktif' | 'dibatalkan';
export type BackupType = 'manual' | 'otomatis';
export type BackupStatus = 'berhasil' | 'gagal';
export type NotifikasiTipe = 'waiting_list' | 'pembayaran_baru' | 'pembatalan';

// ============================================================
// Firestore Collection Interfaces
// ============================================================

/** Collection: admins — Dokumen admin/petugas keuangan */
export interface Admin {
  uid: string;                  // Firebase Auth UID (document ID)
  nama: string;
  email: string;
  status: AdminStatus;
  photoURL?: string | null;    // Firebase Storage URL for profile photo
  qrCodeUrl: string | null;    // Firebase Storage URL for signature QR
  notifikasiSettings: {
    waitingList: boolean;
    pembayaranBaru: boolean;
    pembatalanPembayaran: boolean;
  };
  createdAt: Timestamp;
  approvedAt: Timestamp | null;
}

/** Collection: angkatan — Data angkatan dan struktur biaya */
export interface BiayaAngkatan {
  pmb: number;
  pkkmb: number;
  dsp: number;
  reg_kms: number;              // Registrasi & Kemahasiswaan, fixed per semester
  spp_per_jurusan: Record<string, number>;  // map nama prodi → nominal SPP flat
  bkm: number;
  pplk: number;
  sk_bim: number;
  bimbingan: number;
  sidang: number;
  wisuda: number;
  semester_pendek_per_sks: number;
}

export interface Angkatan {
  id: string;                   // document ID = tahun e.g. "2025"
  namaAngkatan: string;         // e.g. "Angkatan 2025"
  tahunMasuk: string;
  biaya: BiayaAngkatan;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/** Collection: semester — Data semester akademik */
export interface Semester {
  id: string;                   // e.g. "2025_2026-ganjil"
  label: string;                // e.g. "2025/2026 Ganjil"
  tahunAjar: string;            // e.g. "2025/2026"
  tipe: SemesterTipe;
  startDate: Timestamp;
  endDate: Timestamp;
  isActive: boolean;            // only ONE semester can be active at a time
  createdAt: Timestamp;
}

/** Collection: mahasiswa — Data mahasiswa */
export interface Mahasiswa {
  id: string;                   // auto-generated document ID
  nim: string;                  // unique
  nama: string;
  prodi: string;
  angkatanId: string;           // ref to angkatan
  statusMahasiswa: StatusMahasiswa;
  isPindahan: boolean;
  konversiTotal: number | null;   // total SKS to pay for pindahan
  konversiDibayar: number | null; // how much already paid
  jurusanId?: string | null;      // ref to jurusan
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/** Collection: tagihan — Tagihan pembayaran mahasiswa */
export interface Tagihan {
  id: string;
  mahasiswaId: string;
  semesterId: string | null;       // null for one-time payments
  jenisPembayaran: PaymentType;
  label: string;                   // human-readable e.g. "SPP 2025/2026 Ganjil"
  nominal: number;                 // total required
  sksJumlah: number | null;        // only for SPP & SMP
  status: TagihanStatus;           // 'belum_rilis' | 'belum_bayar' | 'cicilan' | 'lunas'
  totalDibayar: number;            // running total paid
  cicilanKe: number;               // current installment count (for SPP)
  maxCicilan: number;              // max installments (SPP=5, others=1)
  jenisBiayaId?: string | null;    // ref to jenis_biaya
  semesterKe?: number | null;      // relative semester number (1-8), null for one-time fees
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/** Sub-document: item pembayaran dalam satu transaksi */
export interface PembayaranItem {
  tagihanId: string;
  jenisPembayaran: PaymentType;
  label: string;
  nominal: number;               // amount paid in THIS transaction for this item
}

/** Collection: pembayaran — Transaksi pembayaran */
export interface Pembayaran {
  id: string;
  notaId: string;                // formatted: xxx_dd/mm/yy_000000
  mahasiswaId: string;
  mahasiswaNama: string;         // denormalized for fast queries
  mahasiswaNIM: string;          // denormalized
  semesterId: string | null;
  adminId: string;
  adminNama: string;             // denormalized
  tanggalInput: Timestamp;
  items: PembayaranItem[];
  totalNominal: number;
  catatan: string | null;
  status: PembayaranStatus;
  alasanPembatalan: string | null;
  dibatalkanPada: Timestamp | null;
  dibatalkanOleh: string | null;  // adminId
  createdAt: Timestamp;
}

/** Collection: nota_counter — Global auto-increment counter */
export interface NotaCounter {
  count: number;                 // global auto-increment, NEVER reset
}

/** Collection: backup_logs — Log backup dan restore */
export interface BackupLog {
  id: string;
  createdAt: Timestamp;
  createdBy: string;             // adminId
  createdByNama: string;
  fileUrl: string;               // Firebase Storage URL
  fileName: string;
  type: BackupType;
  ukuranFile: string;            // human-readable e.g. "2.4 MB"
  collections: string[];         // which collections were backed up
  status: BackupStatus;
  errorMessage: string | null;
}

/** Collection: notifikasi — Notifikasi in-app */
export interface Notifikasi {
  id: string;
  adminId: string;               // recipient (or "all" for broadcast)
  judul: string;
  pesan: string;
  tipe: NotifikasiTipe;
  isRead: boolean;
  relatedId: string | null;     // e.g. pembayaranId or adminId
  createdAt: Timestamp;
}

// ============================================================
// Utility / Form Types
// ============================================================

/** Form data for creating a new mahasiswa (no Timestamps) */
export interface MahasiswaFormData {
  nim: string;
  nama: string;
  prodi: string;
  angkatanId: string;
  statusMahasiswa: StatusMahasiswa;
  isPindahan: boolean;
  konversiTotal: number | null;
  jurusanId?: string | null;
}

/** Form data for creating angkatan */
export interface AngkatanFormData {
  id: string;
  namaAngkatan: string;
  tahunMasuk: string;
  biaya: BiayaAngkatan;
}

/** Form data for creating semester */
export interface SemesterFormData {
  tahunAjar: string;
  tipe: SemesterTipe;
  startDate: Date;
  endDate: Date;
}

/** Data structure for payment wizard */
export interface PaymentWizardData {
  mahasiswaId: string;
  mahasiswa: Mahasiswa | null;
  selectedTagihan: {
    tagihanId: string;
    nominal: number;   // amount being paid
  }[];
  tanggalInput: Date;
  catatan: string;
}

/** CSV/Excel import row for bulk mahasiswa import */
export interface MahasiswaImportRow {
  nim: string;
  nama: string;
  prodi: string;
  angkatanId: string;
  statusMahasiswa: StatusMahasiswa;
  isPindahan: boolean;
  konversiTotal: number | null;
}

/** Dashboard summary data */
export interface DashboardSummary {
  totalTunggakan: number;
  pemasukanBulanIni: number;
  potensiPendapatan: number;
  jumlahMahasiswaAktif: number;
}

/** Monthly income data for chart */
export interface MonthlyIncome {
  bulan: string;        // e.g. "Jan 2025"
  total: number;
}

/** Tunggakan breakdown for pie chart */
export interface TunggakanBreakdown {
  jenis: PaymentType;
  label: string;
  total: number;
}

/** Recent activity item */
export interface RecentActivity {
  id: string;
  notaId: string;
  mahasiswaNama: string;
  totalNominal: number;
  tanggalInput: Timestamp;
  adminNama: string;
  status: PembayaranStatus;
}

// ============================================================
// One-time payment types (for business rules)
// ============================================================

export const ONE_TIME_MAHASISWA_BARU: PaymentType[] = [
  PaymentType.PMB,
  PaymentType.PKK,
  PaymentType.DSP,
];

export const ONE_TIME_MAHASISWA_AKHIR: PaymentType[] = [
  PaymentType.BKM,
  PaymentType.PPL,
  PaymentType.SKB,
  PaymentType.BIM,
  PaymentType.SDG,
  PaymentType.WSD,
];

export const PER_SEMESTER_TYPES: PaymentType[] = [
  PaymentType.REG,
  PaymentType.SPP,
];

// ============================================================
// ACC Kemahasiswaan Types
// ============================================================

export type AccKemahasiswaanStatus = 'menunggu' | 'disetujui';

export interface AccKemahasiswaan {
  id: string;
  mahasiswaId: string;
  mahasiswaNama: string;
  mahasiswaNIM: string;
  semesterId: string;
  semesterLabel: string;
  tagihanId: string;
  pembayaranId: string;
  status: AccKemahasiswaanStatus;
  createdAt: Timestamp;
  disetujuiPada: Timestamp | null;
  disetujuiOleh: string | null;
}

// ============================================================
// New Billing & Firestore Models
// ============================================================

export type KategoriBiaya = 'one_time_awal' | 'one_time_akhir' | 'per_semester' | 'per_unit';

export interface JenisBiaya {
  id: string;                    // e.g. "SPP", "REG", "BKM", "BIM_1", "BIM_2", etc.
  nama: string;
  kategori: KategoriBiaya;
  createdAt: Timestamp;
}

export interface TarifBiaya {
  id: string;
  jenisBiayaId: string;
  angkatanId: string;
  jurusanId: string | null;      // null means global default for this angkatan
  nominal: number;
  createdAt: Timestamp;
}

export interface KmsHold {
  id: string;
  mahasiswaId: string;
  semesterId: string;
  status: 'open' | 'released';
  createdAt: Timestamp;
  releasedAt: Timestamp | null;
  releasedBy: string | null;     // adminId
}

export interface TagihanPaymentItem {
  id: string;
  tagihanId: string;
  pembayaranId: string;
  nominal: number;
  createdAt: Timestamp;
}

