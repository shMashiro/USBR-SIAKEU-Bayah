import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';

// Load .env.local
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error('Missing Supabase URL or Service Role Key');
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function seedAdmin() {
  console.log('Seeding initial admin user...');
  
  const email = 'admin@bayah.ac.id';
  const password = 'AdminBayah123!';
  const nama = 'Administrator Utama';

  // 1. Create auth user
  const { data: authData, error: authError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (authError) {
    if (authError.message.includes('already been registered') || authError.code === 'email_exists') {
      console.log('Admin user already exists in auth. Proceeding to insert/update in admins table.');
    } else {
      console.error('Error creating auth user:', authError);
      return;
    }
  }

  // Get user by email to ensure we have the ID
  const { data: users, error: listError } = await supabase.auth.admin.listUsers();
  const user = users?.users.find(u => u.email === email);
  
  if (!user) {
      console.error('Could not find user after creation');
      return;
  }

  // 2. Upsert into admins table
  const { error: dbError } = await supabase
    .from('admins')
    .upsert({
      id: user.id,
      nama,
      email,
      status: 'active', // Bypass waiting
      approved_at: new Date().toISOString(),
    });

  if (dbError) {
    console.error('Error inserting admin record:', dbError);
  } else {
    console.log(`Admin seeded successfully!
Email: ${email}
Password: ${password}`);
  }
}

seedAdmin().catch(console.error);
