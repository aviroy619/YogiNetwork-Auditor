// Bundles the extension for Chrome. Browsers cannot resolve bare package names,
// so every workspace package is inlined into the two entry points.
import { build } from 'esbuild';
import { cp, mkdir, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const require = createRequire(import.meta.url);

await rm(dist, { recursive: true, force: true });

await build({
  entryPoints: {
    'background/service-worker': join(root, 'src/background/service-worker.ts'),
    'popup/popup': join(root, 'src/popup/popup.ts'),
  },
  outdir: dist,
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'chrome120',
  sourcemap: true,
  logLevel: 'info',
});

await cp(join(root, 'manifest.json'), join(dist, 'manifest.json'));
await mkdir(join(dist, 'popup'), { recursive: true });

// Brand logo from the repository's assets folder, copied unchanged (the guide forbids recoloring it).
await mkdir(join(dist, 'icons'), { recursive: true });
await cp(join(root, '..', '..', 'assets', 'Yogi Network logo (1).png'), join(dist, 'icons', 'icon.png'));
await cp(join(root, 'src/popup/popup.html'), join(dist, 'popup/popup.html'));
await cp(join(root, 'src/popup/popup.css'), join(dist, 'popup/popup.css'));

// axe-core ships its browser build next to its main entry; copied, never edited.
const axeMain = require.resolve('axe-core');
await mkdir(join(dist, 'vendor'), { recursive: true });
await cp(join(dirname(axeMain), 'axe.min.js'), join(dist, 'vendor/axe.min.js'));

console.log(`Extension built at ${dist}`);
