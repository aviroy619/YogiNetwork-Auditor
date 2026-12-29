import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
const packageJson = JSON.parse(await readFile('package.json', 'utf8'));
const result = await build({ entryPoints: ['src/index.ts', 'src/bin.ts'], outdir: 'dist', bundle: true, metafile: true, format: 'esm', platform: 'node', target: 'node20', splitting: true, sourcemap: false, external: ['cheerio', 'axe-core', 'playwright', 'lighthouse'], entryNames: '[name]', define: { __PACKAGE_VERSION__: JSON.stringify(packageJson.version) } });
const outputs = Object.keys(result.metafile?.outputs ?? {});
const sourceFor = (file) => result.metafile?.outputs[file]?.inputs ?? {};
for (const output of outputs) {
  const inputs = Object.keys(sourceFor(output));
  const source = await readFile(output, 'utf8');
  if (inputs.some((input) => input.includes('@yoginetwork/')) || /from\s*['"]@yoginetwork\//.test(source)) throw new Error(`Private package import remains in ${output}`);
  if ((output.endsWith('/index.js') || output.endsWith('/bin.js') || output.includes('chunk-')) && /(?:from|require)\s*\(?['"]playwright['"]/.test(source)) throw new Error(`Static Playwright import remains in ${output}`);
}
await cp('types/index.d.ts', 'dist/index.d.ts');
const bin = await readFile('dist/bin.js', 'utf8');
const shebang = `#!/usr/bin/env node\n${bin.replace(/^#!.*\n/, '')}`;
if (!shebang.startsWith('#!/usr/bin/env node')) throw new Error('dist/bin.js is missing its shebang.');
await writeFile('dist/bin.js', shebang);
