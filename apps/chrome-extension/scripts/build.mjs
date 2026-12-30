// Bundles the extension for Chrome, or for Firefox with --firefox. Browsers cannot resolve bare package names,
// so every workspace package is inlined into the two entry points.
import { build } from 'esbuild';
import { cp, mkdir, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';
import { readFile, writeFile } from 'node:fs/promises';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const firefox = process.argv.includes('--firefox');
const dist = join(root, firefox ? 'dist-firefox' : 'dist');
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
  target: firefox ? 'firefox140' : 'chrome120',
  define: { 'process.env.NODE_ENV': '"production"' },
  minify: true,
  sourcemap: false,
  logLevel: 'info',
});

const manifest = JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8'));
if (firefox) {
  delete manifest.minimum_chrome_version;
  // Firefox runs the background as an event page, not a service worker.
  manifest.background = { scripts: [manifest.background.service_worker], type: 'module' };
  // Show the button in the toolbar instead of hiding it in the extensions menu.
  manifest.action.default_area = 'navbar';
  manifest.browser_specific_settings = {
    gecko: {
      id: 'local-business-auditor@yoginetwork.in',
      strict_min_version: '140.0',
      // The page address leaves the browser only for a PageSpeed test, and Firefox asks first.
      data_collection_permissions: { required: ['none'], optional: ['browsingActivity'] },
    },
  };
}
await writeFile(join(dist, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
await mkdir(join(dist, 'popup'), { recursive: true });

// Toolbar and store icons are prebuilt transparent PNGs; copied as-is to the paths the manifest names.
await cp(join(root, 'assets', 'icon', 'auditor-icons', 'extension'), join(dist, 'assets', 'icon', 'auditor-icons', 'extension'), { recursive: true });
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
