// Bundles the extension for Chrome. Browsers cannot resolve bare package names,
// so every workspace package is inlined into the two entry points.
import { build } from 'esbuild';
import { cp, mkdir, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';
import { readFile, writeFile } from 'node:fs/promises';
import { Resvg } from '@resvg/resvg-js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const require = createRequire(import.meta.url);

await rm(dist, { recursive: true, force: true });

await build({
  entryPoints: {
    'background/service-worker': join(root, 'src/background/service-worker.ts'),
    'popup/popup': join(root, 'src/popup/popup.tsx'),
  },
  outdir: dist,
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'chrome120',
  define: { 'process.env.NODE_ENV': '"production"' },
  minify: true,
  sourcemap: false,
  logLevel: 'info',
});

await cp(join(root, 'manifest.json'), join(dist, 'manifest.json'));
await mkdir(join(dist, 'popup'), { recursive: true });

// Render toolbar icons from the same transparent SVG used by the popup.
await mkdir(join(dist, 'icons'), { recursive: true });
await cp(join(root, 'icon-source', 'local-business.svg'), join(dist, 'icons', 'local-business.svg'));
const iconSvg = await readFile(join(root, 'icon-source', 'local-business.svg'));
for (const size of [16, 48, 128]) {
  const source = join(root, 'icon-source', `icon-${size}.png`);
  const png = new Resvg(iconSvg, { fitTo: { mode: 'width', value: size } }).render().asPng();
  await writeFile(source, png);
  await cp(source, join(dist, 'icons', `icon-${size}.png`));
}
await cp(join(root, 'src/popup/popup.html'), join(dist, 'popup/popup.html'));
const css = await readFile(join(root, 'src/popup/popup.css'), 'utf8');
const compiledCss = await postcss([tailwindcss()]).process(css, { from: join(root, 'src/popup/popup.css') });
await writeFile(join(dist, 'popup/popup.css'), compiledCss.css);
for (const artifact of ['popup/popup.js', 'background/service-worker.js']) {
  const bundled = await readFile(join(dist, artifact), 'utf8');
  if (bundled.includes('GOOGLE_PSI_API_KEY') || bundled.includes('AIza')) {
    throw new Error(`Potential Google API key found in ${artifact}`);
  }
}

// axe-core ships its browser build next to its main entry; copied, never edited.
const axeMain = require.resolve('axe-core');
await mkdir(join(dist, 'vendor'), { recursive: true });
await cp(join(dirname(axeMain), 'axe.min.js'), join(dist, 'vendor/axe.min.js'));

console.log(`Extension built at ${dist}`);
