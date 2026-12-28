// Bundles the extension for Chrome. Browsers cannot resolve bare package names,
// so every workspace package is inlined into the two entry points.
import { build } from 'esbuild';
import { existsSync } from 'node:fs';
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

// Storefront icon: the SVG source is shown in the popup header; PNG sizes drive the toolbar icon.
// PNGs are made once from the SVG (see the ImageMagick commands in the chat) and must exist before building.
await mkdir(join(dist, 'icons'), { recursive: true });
await cp(join(root, 'icon-source', 'local-business.svg'), join(dist, 'icons', 'local-business.svg'));
for (const size of [16, 48, 128]) {
  const source = join(root, 'icon-source', `icon-${size}.png`);
  if (!existsSync(source)) {
    throw new Error(`Missing ${source}. Convert icon-source/local-business.svg to icon-${size}.png first.`);
  }
  await cp(source, join(dist, 'icons', `icon-${size}.png`));
}
await cp(join(root, 'src/popup/popup.html'), join(dist, 'popup/popup.html'));
await cp(join(root, 'src/popup/popup.css'), join(dist, 'popup/popup.css'));

// axe-core ships its browser build next to its main entry; copied, never edited.
const axeMain = require.resolve('axe-core');
await mkdir(join(dist, 'vendor'), { recursive: true });
await cp(join(dirname(axeMain), 'axe.min.js'), join(dist, 'vendor/axe.min.js'));

console.log(`Extension built at ${dist}`);
