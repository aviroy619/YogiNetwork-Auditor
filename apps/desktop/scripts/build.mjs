import { build } from 'esbuild';
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = (file) => path.join(root, 'src', file);
const out = path.join(root, 'dist');

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const shared = { bundle: true, logLevel: 'warning', legalComments: 'none', metafile: true };
const inputs = new Set();
const bundle = async (options) => {
  const result = await build({ ...shared, ...options });
  for (const file of Object.keys(result.metafile.inputs)) inputs.add(path.resolve(file));
};

await bundle({ entryPoints: [src('main/index.ts')], outfile: path.join(out, 'main.mjs'), platform: 'node', format: 'esm', target: 'node24', external: ['electron'] });
await bundle({ entryPoints: [src('main/preload.ts')], outfile: path.join(out, 'preload.cjs'), platform: 'node', format: 'cjs', target: 'node24', external: ['electron'] });
await bundle({
  entryPoints: [src('worker/index.ts')],
  outfile: path.join(out, 'worker.mjs'),
  platform: 'node',
  format: 'esm',
  target: 'node24',
  // These two load their own files at run time, so they stay as real packages.
  external: ['playwright-core', 'axe-core'],
  alias: { playwright: src('worker/playwright-shim.ts') },
  banner: { js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);" },
});
await bundle({ entryPoints: [src('renderer/main.tsx')], outfile: path.join(out, 'renderer.js'), platform: 'browser', format: 'iife', target: 'chrome140', jsx: 'automatic', minify: true, define: { 'process.env.NODE_ENV': '"production"' } });
await bundle({ entryPoints: [src('renderer/styles.css')], outfile: path.join(out, 'styles.css'), minify: true });
await cp(src('renderer/index.html'), path.join(out, 'index.html'));
await cp(path.join(root, 'build', 'icon.png'), path.join(out, 'icon.png'));

// Every bundled open source package keeps its licence text with the app.
const folders = new Map();
for (const file of inputs) {
  const match = /^(.*[\\/]node_modules[\\/]((?:@[^\\/]+[\\/])?[^\\/]+))[\\/]/.exec(file);
  if (match) folders.set(match[2].replace(/\\/g, '/'), match[1]);
}
const notices = [];
for (const [name, folder] of [...folders].sort(([a], [b]) => a.localeCompare(b))) {
  const licence = (await readdir(folder)).find((file) => /^licen[cs]e/i.test(file));
  const { version, license } = JSON.parse(await readFile(path.join(folder, 'package.json'), 'utf8'));
  notices.push(`${name} ${version} (${license})\n\n${licence ? (await readFile(path.join(folder, licence), 'utf8')).trim() : 'See the package on npm.'}\n`);
}
await writeFile(path.join(out, 'THIRD-PARTY-LICENSES.txt'), notices.join(`\n${'-'.repeat(70)}\n\n`));
