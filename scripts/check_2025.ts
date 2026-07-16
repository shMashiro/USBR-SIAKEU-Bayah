import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

async function check() {
  const { data, count } = await supabase.from('mahasiswa').select('*', { count: 'exact' }).eq('angkatan_id', '2025');
  console.log(`Angkatan 2025 count: ${count}`);
  console.log(data?.slice(0, 5));
}
check();
