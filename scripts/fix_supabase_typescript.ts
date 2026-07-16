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
console.log('Fixing Supabase TypeScript errors (Pass 3) in:', rootDir);

walkDir(rootDir, (filePath) => {
  let content = fs.readFileSync(filePath, 'utf8');
  let changed = false;

  // Robust regex replacements
  // 1. user?.id or user.id
  if (/user\??\.uid/.test(content)) {
    content = content.replace(/user(\??)\.uid/g, 'user$1.id');
    changed = true;
  }

  // 2. user?.user_metadata?.full_name or user.user_metadata?.full_name
  if (/user\??\.displayName/.test(content)) {
    content = content.replace(/user(\??)\.displayName/g, 'user$1.user_metadata?.full_name');
    changed = true;
  }

  // 3. user?.user_metadata?.avatar_url or user.user_metadata?.avatar_url
  if (/user\??\.photoURL/.test(content)) {
    content = content.replace(/user(\??)\.photoURL/g, 'user$1.user_metadata?.avatar_url');
    changed = true;
  }

  // 4. Remove firebase/firestore imports
  if (content.includes("from 'firebase/firestore'")) {
    content = content.replace(/import\s+\{\s*Timestamp\s*\}\s*from\s*'firebase\/firestore';?/g, '');
    content = content.replace(/import\s+type\s+\{\s*Timestamp\s*\}\s*from\s*'firebase\/firestore';?/g, '');
    changed = true;
  }

  if (changed) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`Fixed: ${path.relative(rootDir, filePath)}`);
  }
});

console.log('TS fixes complete!');
