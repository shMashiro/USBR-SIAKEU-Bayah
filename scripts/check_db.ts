import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing Supabase credentials');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function check() {
  console.log('--- Checking Semesters ---');
  const { data: semesters, error: errSem } = await supabase.from('semester').select('*');
  console.log(semesters || errSem);

  console.log('--- Checking Angkatan ---');
  const { data: angkatan, error: errAng } = await supabase.from('angkatan').select('*');
  console.log(angkatan || errAng);

  console.log('--- Checking Mahasiswa ---');
  const { data: mahasiswa, error: errMhs, count: mhsCount } = await supabase.from('mahasiswa').select('*', { count: 'exact' });
  console.log(`Total Mahasiswa: ${mhsCount}`);
  console.log(mahasiswa?.slice(0, 5));

  console.log('--- Checking Tagihan ---');
  const { data: tagihan, error: errTag, count: tagCount } = await supabase.from('tagihan').select('*', { count: 'exact' });
  console.log(`Total Tagihan: ${tagCount}`);

  console.log('--- Checking Transaksi ---');
  const { data: transaksi, error: errTrx, count: trxCount } = await supabase.from('pembayaran').select('*', { count: 'exact' });
  console.log(`Total Transaksi (Pembayaran): ${trxCount}`);
}

check();
