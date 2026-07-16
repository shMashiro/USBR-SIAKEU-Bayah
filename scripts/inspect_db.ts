import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error('Missing Supabase URL or Service Role Key');
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function inspect() {
  console.log('Inspecting Supabase database tables...');
  
  const { data: angkatan } = await supabase.from('angkatan').select('*');
  console.log('Angkatan count:', angkatan?.length || 0);
  if (angkatan && angkatan.length > 0) {
    console.log('Sample angkatan:', angkatan[0]);
  }

  const { data: mahasiswa } = await supabase.from('mahasiswa').select('id, nim, nama, status_mahasiswa').limit(5);
  console.log('Mahasiswa count:', (await supabase.from('mahasiswa').select('*', { count: 'exact', head: true })).count);
  console.log('Sample mahasiswa:', mahasiswa);

  const { data: semesters } = await supabase.from('semester').select('*');
  console.log('Semesters:', semesters);

  const { data: jenisBiaya } = await supabase.from('jenis_biaya').select('*');
  console.log('Jenis Biaya count:', jenisBiaya?.length || 0);
  console.log('Jenis Biaya:', jenisBiaya);

  const { data: tarifBiaya } = await supabase.from('tarif_biaya').select('*');
  console.log('Tarif Biaya count:', tarifBiaya?.length || 0);
}

inspect().catch(console.error);
