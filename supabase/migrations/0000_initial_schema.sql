-- Supabase Schema Migration

CREATE TYPE admin_status AS ENUM ('waiting', 'active', 'inactive');
CREATE TYPE semester_tipe AS ENUM ('ganjil', 'genap');
CREATE TYPE status_mahasiswa AS ENUM ('aktif', 'cuti', 'lulus', 'keluar', 'pindahan');
CREATE TYPE tagihan_status AS ENUM ('belum_bayar', 'cicilan', 'lunas');
CREATE TYPE pembayaran_status AS ENUM ('aktif', 'dibatalkan');
CREATE TYPE notifikasi_tipe AS ENUM ('waiting_list', 'pembayaran_baru', 'pembatalan');
CREATE TYPE acc_kemahasiswaan_status AS ENUM ('menunggu', 'disetujui');
CREATE TYPE payment_type AS ENUM ('SPP', 'REG', 'PMB', 'PKK', 'DSP', 'BKM', 'PPL', 'SKB', 'BIM', 'SDG', 'WSD', 'KNV', 'SMP', 'MUL');
CREATE TYPE kategori_biaya AS ENUM ('one_time_awal', 'one_time_akhir', 'per_semester', 'per_unit');
CREATE TYPE kms_hold_status AS ENUM ('open', 'released');
CREATE TYPE backup_type AS ENUM ('manual', 'otomatis');
CREATE TYPE backup_status AS ENUM ('berhasil', 'gagal');

CREATE TABLE admins (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nama TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  status admin_status NOT NULL DEFAULT 'waiting',
  photo_url TEXT,
  qr_code_url TEXT,
  notifikasi_settings JSONB NOT NULL DEFAULT '{"waitingList": true, "pembayaranBaru": true, "pembatalanPembayaran": true}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_at TIMESTAMPTZ
);

CREATE TABLE angkatan (
  id TEXT PRIMARY KEY,
  nama_angkatan TEXT NOT NULL,
  tahun_masuk TEXT NOT NULL,
  biaya JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE semester (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  tahun_ajar TEXT NOT NULL,
  tipe semester_tipe NOT NULL,
  start_date TIMESTAMPTZ NOT NULL,
  end_date TIMESTAMPTZ NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE mahasiswa (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nim TEXT NOT NULL UNIQUE,
  nama TEXT NOT NULL,
  prodi TEXT NOT NULL,
  angkatan_id TEXT NOT NULL REFERENCES angkatan(id),
  status_mahasiswa status_mahasiswa NOT NULL DEFAULT 'aktif',
  is_pindahan BOOLEAN NOT NULL DEFAULT FALSE,
  konversi_total INTEGER,
  konversi_dibayar INTEGER,
  jurusan_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE jenis_biaya (
  id TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  kategori kategori_biaya NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE tarif_biaya (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  jenis_biaya_id TEXT NOT NULL REFERENCES jenis_biaya(id),
  angkatan_id TEXT NOT NULL REFERENCES angkatan(id),
  jurusan_id TEXT,
  nominal INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE tagihan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mahasiswa_id UUID NOT NULL REFERENCES mahasiswa(id) ON DELETE CASCADE,
  semester_id TEXT REFERENCES semester(id),
  jenis_pembayaran payment_type NOT NULL,
  label TEXT NOT NULL,
  nominal INTEGER NOT NULL,
  sks_jumlah INTEGER,
  status tagihan_status NOT NULL DEFAULT 'belum_bayar',
  total_dibayar INTEGER NOT NULL DEFAULT 0,
  cicilan_ke INTEGER NOT NULL DEFAULT 0,
  max_cicilan INTEGER NOT NULL DEFAULT 1,
  jenis_biaya_id TEXT REFERENCES jenis_biaya(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE pembayaran (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nota_id TEXT NOT NULL UNIQUE,
  mahasiswa_id UUID NOT NULL REFERENCES mahasiswa(id),
  mahasiswa_nama TEXT NOT NULL,
  mahasiswa_nim TEXT NOT NULL,
  semester_id TEXT REFERENCES semester(id),
  admin_id UUID NOT NULL REFERENCES admins(id),
  admin_nama TEXT NOT NULL,
  tanggal_input TIMESTAMPTZ NOT NULL,
  total_nominal INTEGER NOT NULL,
  catatan TEXT,
  status pembayaran_status NOT NULL DEFAULT 'aktif',
  alasan_pembatalan TEXT,
  dibatalkan_pada TIMESTAMPTZ,
  dibatalkan_oleh UUID REFERENCES admins(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE pembayaran_item (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pembayaran_id UUID NOT NULL REFERENCES pembayaran(id) ON DELETE CASCADE,
  tagihan_id UUID NOT NULL REFERENCES tagihan(id),
  jenis_pembayaran payment_type NOT NULL,
  label TEXT NOT NULL,
  nominal INTEGER NOT NULL
);

CREATE TABLE nota_counter (
  id INTEGER PRIMARY KEY DEFAULT 1,
  count INTEGER NOT NULL DEFAULT 0
);
INSERT INTO nota_counter (id, count) VALUES (1, 0);

CREATE TABLE backup_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID NOT NULL REFERENCES admins(id),
  created_by_nama TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_name TEXT NOT NULL,
  type backup_type NOT NULL,
  ukuran_file TEXT NOT NULL,
  collections JSONB NOT NULL,
  status backup_status NOT NULL,
  error_message TEXT
);

CREATE TABLE notifikasi (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id TEXT NOT NULL,
  judul TEXT NOT NULL,
  pesan TEXT NOT NULL,
  tipe notifikasi_tipe NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  related_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE acc_kemahasiswaan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mahasiswa_id UUID NOT NULL REFERENCES mahasiswa(id) ON DELETE CASCADE,
  mahasiswa_nama TEXT NOT NULL,
  mahasiswa_nim TEXT NOT NULL,
  semester_id TEXT NOT NULL REFERENCES semester(id),
  semester_label TEXT NOT NULL,
  tagihan_id UUID NOT NULL REFERENCES tagihan(id) ON DELETE CASCADE,
  pembayaran_id UUID NOT NULL REFERENCES pembayaran(id),
  status acc_kemahasiswaan_status NOT NULL DEFAULT 'menunggu',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  disetujui_pada TIMESTAMPTZ,
  disetujui_oleh UUID REFERENCES admins(id)
);

CREATE TABLE kms_hold (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mahasiswa_id UUID NOT NULL REFERENCES mahasiswa(id) ON DELETE CASCADE,
  semester_id TEXT NOT NULL REFERENCES semester(id),
  status kms_hold_status NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  released_at TIMESTAMPTZ,
  released_by UUID REFERENCES admins(id)
);

CREATE TABLE tagihan_payment_item (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tagihan_id UUID NOT NULL REFERENCES tagihan(id) ON DELETE CASCADE,
  pembayaran_id UUID NOT NULL REFERENCES pembayaran(id) ON DELETE CASCADE,
  nominal INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
