import { build } from 'esbuild';
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
await build({ entryPoints: ['src/index.ts', 'src/bin.ts'], outdir: 'dist', bundle: true, format: 'esm', platform: 'node', target: 'node20', splitting: true, sourcemap: false, external: ['cheerio', 'axe-core', 'playwright', 'lighthouse'], entryNames: '[name]' });
await cp('src/index.d.ts', 'dist/index.d.ts');
for (const file of await readdir('dist')) {
  if (!file.endsWith('.js')) continue;
  const full = path.join('dist', file); const source = await readFile(full, 'utf8');
  if (/from\s*['"]@yoginetwork\/|require\(['"]@yoginetwork\//.test(source)) throw new Error(`Private package import remains in ${file}`);
  if ((file === 'index.js' || file === 'bin.js') && /(?:from|require)\s*\(?['"]playwright['"]/.test(source)) throw new Error(`Static Playwright import remains in ${file}`);
}
const bin = await readFile('dist/bin.js', 'utf8');
await writeFile('dist/bin.js', `#!/usr/bin/env node\n${bin.replace(/^#!.*\n/, '')}`);
