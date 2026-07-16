import { supabase } from '@/lib/supabase/client';
import { getActiveSemester, getSemesterList } from './semester';
import { countMahasiswaAktif } from './mahasiswa';
import type { Pembayaran, Tagihan } from '@/types';
import { PaymentTypeLabels } from '@/types';
import { safeToDate } from '@/lib/utils/date';
import { filterVisibleTagihan } from '@/lib/utils/tagihan';

export interface DashboardStats {
  totalTunggakan: number;
  pemasukanBulanIni: number;
  potensiPendapatan: number;
  mahasiswaAktif: number;
  activeSemesterLabel: string;
  pembayaran6Bulan: { bulan: string; nominal: number }[];
  tunggakanPerJenis: { name: string; value: number }[];
  recentActivity: Pembayaran[];
  lastUpdated: string | null;
}

export async function getDashboardStats(): Promise<DashboardStats> {
  return updateDashboardStats();
}

export async function updateDashboardStats(): Promise<DashboardStats> {
  const [activeSemester, semesterList] = await Promise.all([
    getActiveSemester(),
    getSemesterList(),
  ]);
  const mhsAktif = await countMahasiswaAktif();
  const activeSemesterId = activeSemester?.id || null;

  // 1. Get all tagihans
  const { data: tagihanData, error: tagihanError } = await supabase
    .from('tagihan')
    .select('*');

  if (tagihanError) throw tagihanError;

  const allTagihan = tagihanData.map((d: any) => ({
    id: d.id,
    mahasiswaId: d.mahasiswa_id,
    semesterId: d.semester_id,
    jenisPembayaran: d.jenis_pembayaran,
    label: d.label,
    nominal: d.nominal,
    sksJumlah: d.sks_jumlah,
    status: d.status,
    totalDibayar: d.total_dibayar,
    cicilanKe: d.cicilan_ke,
    maxCicilan: d.max_cicilan,
    jenisBiayaId: d.jenis_biaya_id,
    createdAt: { seconds: new Date(d.created_at).getTime() / 1000 },
    updatedAt: { seconds: new Date(d.updated_at).getTime() / 1000 },
  })) as unknown as Tagihan[];

  const visibleTagihan = filterVisibleTagihan(allTagihan, activeSemesterId, semesterList);

  let totalTunggakan = 0;
  let totalPotensi = 0;
  const tunggakanMap: Record<string, number> = {};

  visibleTagihan.forEach((data) => {
    const sisa = data.nominal - data.totalDibayar;
    totalPotensi += data.nominal;

    if (data.status !== 'lunas') {
      totalTunggakan += sisa;
      const jenis = data.jenisPembayaran || 'Lainnya';
      const label = (PaymentTypeLabels as Record<string, string>)[jenis] ?? jenis;
      tunggakanMap[label] = (tunggakanMap[label] || 0) + sisa;
    }
  });

  const tunggakanPerJenis = Object.entries(tunggakanMap).map(([name, value]) => ({
    name,
    value,
  }));

  // 2. Get Pemasukan Bulan Ini
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  
  const { data: pemBulanIni, error: pemBulanIniError } = await supabase
    .from('pembayaran')
    .select('total_nominal')
    .eq('status', 'aktif')
    .gte('tanggal_input', startOfMonth);

  if (pemBulanIniError) throw pemBulanIniError;

  const pemasukanBulanIni = pemBulanIni.reduce((sum, p) => sum + (p.total_nominal || 0), 0);

  // 3. Pemasukan 6 Bulan Terakhir
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
  sixMonthsAgo.setDate(1);
  sixMonthsAgo.setHours(0, 0, 0, 0);

  const { data: pem6Bulan, error: pem6BulanError } = await supabase
    .from('pembayaran')
    .select('total_nominal, tanggal_input')
    .eq('status', 'aktif')
    .gte('tanggal_input', sixMonthsAgo.toISOString())
    .order('tanggal_input', { ascending: true });

  if (pem6BulanError) throw pem6BulanError;

  const monthlyData: Record<string, number> = {};
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const label = `${monthNames[d.getMonth()]} ${d.getFullYear().toString().slice(-2)}`;
    monthlyData[label] = 0;
  }

  pem6Bulan.forEach((data) => {
    const date = new Date(data.tanggal_input);
    const label = `${monthNames[date.getMonth()]} ${date.getFullYear().toString().slice(-2)}`;
    if (monthlyData[label] !== undefined) {
      monthlyData[label] += data.total_nominal || 0;
    }
  });

  const pembayaran6Bulan = Object.entries(monthlyData).map(([bulan, nominal]) => ({
    bulan,
    nominal,
  }));

  // 4. Recent Activity
  const { data: recent, error: recentError } = await supabase
    .from('pembayaran')
    .select(`
      *,
      pembayaran_item (*)
    `)
    .order('created_at', { ascending: false })
    .limit(5);

  if (recentError) throw recentError;

  const recentActivity = recent.map((d: any) => ({
    id: d.id,
    notaId: d.nota_id,
    mahasiswaId: d.mahasiswa_id,
    mahasiswaNama: d.mahasiswa_nama,
    mahasiswaNIM: d.mahasiswa_nim,
    semesterId: d.semester_id,
    adminId: d.admin_id,
    adminNama: d.admin_nama,
    tanggalInput: { seconds: new Date(d.tanggal_input).getTime() / 1000 },
    items: d.pembayaran_item.map((i: any) => ({
      tagihanId: i.tagihan_id,
      jenisPembayaran: i.jenis_pembayaran,
      label: i.label,
      nominal: i.nominal,
    })),
    totalNominal: d.total_nominal,
    catatan: d.catatan,
    status: d.status,
    alasanPembatalan: d.alasan_pembatalan,
    dibatalkanPada: d.dibatalkan_pada ? { seconds: new Date(d.dibatalkan_pada).getTime() / 1000 } : null,
    dibatalkanOleh: d.dibatalkan_oleh,
    createdAt: { seconds: new Date(d.created_at).getTime() / 1000 },
  })) as unknown as Pembayaran[];

  return {
    totalTunggakan,
    pemasukanBulanIni,
    potensiPendapatan: totalPotensi,
    mahasiswaAktif: mhsAktif,
    activeSemesterLabel: activeSemester ? activeSemester.label : 'Belum Dikonfigurasi',
    pembayaran6Bulan,
    tunggakanPerJenis,
    recentActivity,
    lastUpdated: new Date().toISOString(),
  };
}
