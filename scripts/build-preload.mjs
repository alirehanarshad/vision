import esbuild from 'esbuild';
import path from 'node:path';

await esbuild.build({
  entryPoints: [path.resolve(process.cwd(), 'src/preload/index.ts')],
  outfile: path.resolve(process.cwd(), 'dist/preload/index.js'),
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  external: ['electron'],
  sourcemap: true,
});

console.log('[OK] Bundled single-file sandbox-safe preload: dist/preload/index.js');
