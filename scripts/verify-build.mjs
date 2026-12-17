import fs from 'node:fs';
import path from 'node:path';

const requiredFiles = [
  'dist/main/index.js',
  'dist/preload/index.js',
  'dist/renderer/index.html',
  'dist/renderer/worklets/pcm-capture-processor.js',
];

let missing = 0;
for (const rel of requiredFiles) {
  const full = path.resolve(process.cwd(), rel);
  if (!fs.existsSync(full)) {
    console.error(`[MISSING] ${rel}`);
    missing += 1;
  } else {
    console.log(`[OK] ${rel}`);
  }
}

if (missing > 0) {
  process.exit(1);
}
console.log('All required production build artifacts verified.');
