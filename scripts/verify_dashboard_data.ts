import * as dotenv from 'dotenv';
import * as path from 'path';

// Load env first
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

async function verify() {
  console.log('--- VERIFYING DASHBOARD STATS ---');
  try {
    // Dynamic import to prevent hoisting of env vars dependency
    const { getDashboardStats } = await import('../lib/supabase/services/dashboard');
    const stats = await getDashboardStats();
    console.log('Dashboard Stats Result:');
    console.log('-------------------------');
    console.log(`Mahasiswa Aktif      : ${stats.mahasiswaAktif}`);
    console.log(`Active Semester      : ${stats.activeSemesterLabel}`);
    console.log(`Total Potensi        : Rp ${stats.potensiPendapatan.toLocaleString('id-ID')}`);
    console.log(`Total Tunggakan      : Rp ${stats.totalTunggakan.toLocaleString('id-ID')}`);
    console.log(`Pemasukan Bulan Ini  : Rp ${stats.pemasukanBulanIni.toLocaleString('id-ID')}`);
    console.log('\nTunggakan Per Jenis:');
    console.log(stats.tunggakanPerJenis);
    console.log('\nPembayaran 6 Bulan terakhir:');
    console.log(stats.pembayaran6Bulan);
    console.log('\nRiwayat Aktivitas Terakhir (count):', stats.recentActivity.length);
    if (stats.recentActivity.length > 0) {
      console.log('Sample Recent Activity (Nota ID):', stats.recentActivity[0].notaId);
    }
  } catch (err) {
    console.error('Error fetching dashboard stats:', err);
  }
}

verify().catch(console.error);
