import { supabase } from '@/lib/supabase/client';

export interface BackupHistoryItem {
  id: string;
  createdAt: any;
  fileName: string;
  ukuranFile: string;
  type: 'manual' | 'otomatis';
  status: 'berhasil' | 'gagal';
}

export async function createManualBackup(adminName: string, selectedCollections?: string[]): Promise<{ fileName: string; fileContent: string }> {
  const allTables = [
    'admins',
    'angkatan',
    'semester',
    'mahasiswa',
    'tagihan',
    'pembayaran',
    'pembayaran_item',
    'notifikasi',
    'jenis_biaya',
    'tarif_biaya',
    'kms_hold',
    'tagihan_payment_item',
  ];

  const targetTables = selectedCollections && selectedCollections.length > 0
    ? allTables.filter(c => selectedCollections.includes(c))
    : allTables;

  const backupData: Record<string, any[]> = {};

  try {
    for (const table of targetTables) {
      const { data, error } = await supabase.from(table).select('*');
      if (error) throw error;
      backupData[table] = data || [];
    }

    const jsonStr = JSON.stringify(backupData, null, 2);
    const byteLength = new TextEncoder().encode(jsonStr).length;

    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const timeStr = now.toTimeString().slice(0, 8).replace(/:/g, '');
    const fileName = `backup_${dateStr}_${timeStr}.json`;

    // Log in backup_logs
    await supabase.from('backup_logs').insert({
      file_name: fileName,
      file_url: '',
      ukuran_file: `${(byteLength / 1024).toFixed(2)} KB`,
      type: 'manual',
      status: 'berhasil',
      created_by_nama: adminName,
      collections: targetTables,
      created_by: (await supabase.auth.getUser()).data.user?.id || null,
    });

    return { fileName, fileContent: jsonStr };
  } catch (error: any) {
    console.error('Manual backup failed:', error);
    try {
      await supabase.from('backup_logs').insert({
        file_name: `backup_failed_${new Date().toISOString().replace(/[:.]/g, '-')}.json`,
        file_url: '',
        ukuran_file: '0 KB',
        type: 'manual',
        status: 'gagal',
        created_by_nama: adminName,
        collections: targetTables,
        created_by: (await supabase.auth.getUser()).data.user?.id || null,
      });
    } catch (logErr) {
      console.error('Failed to log backup failure:', logErr);
    }
    throw error;
  }
}

export async function getBackupHistory(): Promise<BackupHistoryItem[]> {
  const { data, error } = await supabase
    .from('backup_logs')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;

  return data.map((d: any) => ({
    id: d.id,
    createdAt: { seconds: new Date(d.created_at).getTime() / 1000 },
    fileName: d.file_name,
    ukuranFile: d.ukuran_file,
    type: d.type,
    status: d.status,
  })) as unknown as BackupHistoryItem[];
}

export interface DuplicateItem {
  collection: string;
  id: string;
  existingData: any;
  backupData: any;
}

export async function detectDuplicates(backupData: any): Promise<DuplicateItem[]> {
  const tables = [
    'admins',
    'angkatan',
    'semester',
    'mahasiswa',
    'tagihan',
    'pembayaran',
    'pembayaran_item',
    'notifikasi',
    'jenis_biaya',
    'tarif_biaya',
    'kms_hold',
    'tagihan_payment_item',
  ];

  const duplicates: DuplicateItem[] = [];

  for (const table of tables) {
    const backupRows = backupData[table];
    if (!backupRows || !Array.isArray(backupRows)) {
      continue;
    }

    const { data: existingRows } = await supabase.from(table).select('*');
    if (!existingRows) continue;
    const existingMap = new Map(existingRows.map(r => [r.id, r]));

    for (const item of backupRows) {
      const id = item.id;
      if (existingMap.has(id)) {
        duplicates.push({
          collection: table,
          id,
          existingData: existingMap.get(id),
          backupData: item,
        });
      }
    }
  }

  return duplicates;
}

export async function restoreFromBackup(
  backupData: any,
  currentAdminUid?: string,
  resolutions: Record<string, 'replace' | 'skip'> = {} // Not really used if wiping, but kept for signature compatibility
): Promise<void> {
  const tables = [
    'tagihan_payment_item',
    'pembayaran_item',
    'kms_hold',
    'notifikasi',
    'pembayaran',
    'tagihan',
    'mahasiswa',
    'tarif_biaya',
    'jenis_biaya',
    'semester',
    'angkatan',
    'admins',
  ];

  for (const table of tables) {
    let rows = backupData[table];
    if (!rows) {
      rows = [];
    }
    if (!Array.isArray(rows)) {
      throw new Error(`Format file backup tidak valid: data "${table}" tidak berbentuk array.`);
    }
  }

  // Wipe data first (in reverse dependency order to avoid FK errors if we had strict FKs)
  for (const table of tables) {
    try {
      if (table === 'admins' && currentAdminUid) {
        // Delete all except current admin
        await supabase.from(table).delete().neq('id', currentAdminUid);
      } else {
        // Delete all
        await supabase.from(table).delete().neq('id', 'wipe-all-dummy-id');
      }
    } catch (err) {
      console.warn(`Failed to wipe table ${table}`, err);
    }
  }

  // Now insert data from backup (in correct dependency order, so reverse the tables array)
  const insertOrderTables = [...tables].reverse();

  for (const table of insertOrderTables) {
    const rows = backupData[table];
    if (!rows || rows.length === 0) continue;

    for (const item of rows) {
      const id = item.id;
      if (table === 'admins' && currentAdminUid && id === currentAdminUid) {
        // Skip inserting the current admin if it already exists, or just upsert it
        await supabase.from(table).upsert(item);
        continue;
      }
      const { error } = await supabase.from(table).insert(item);
      if (error) {
         // Fallback to upsert if insert fails
         await supabase.from(table).upsert(item);
      }
    }
  }
}
