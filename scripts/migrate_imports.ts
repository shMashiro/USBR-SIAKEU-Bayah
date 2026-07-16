import * as fs from 'fs';
import * as path from 'path';

function walkDir(dir: string, callback: (filePath: string) => void) {
  fs.readdirSync(dir).forEach((f) => {
    const dirPath = path.join(dir, f);
    const isDirectory = fs.statSync(dirPath).isDirectory();
    if (isDirectory) {
      if (f !== 'node_modules' && f !== '.next' && f !== '.git') {
        walkDir(dirPath, callback);
      }
    } else {
      if (f.endsWith('.ts') || f.endsWith('.tsx')) {
        callback(dirPath);
      }
    }
  });
}

const rootDir = process.cwd();
console.log('Starting import migration in:', rootDir);

walkDir(rootDir, (filePath) => {
  let content = fs.readFileSync(filePath, 'utf8');
  let changed = false;

  if (content.includes('@/lib/supabase/services/')) {
    content = content.replace(/@\/lib\/firebase\/services\//g, '@/lib/supabase/services/');
    changed = true;
  }
  
  if (content.includes('@/lib/supabase/client')) {
    content = content.replace(/@\/lib\/firebase\/client/g, '@/lib/supabase/client');
    changed = true;
  }

  // Also replace any imports from @/lib/supabase/server if they exist
  if (content.includes('@/lib/supabase/server')) {
    content = content.replace(/@\/lib\/firebase\/admin/g, '@/lib/supabase/server');
    changed = true;
  }

  if (changed) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`Migrated imports in: ${path.relative(rootDir, filePath)}`);
  }
});

console.log('Import migration complete!');
