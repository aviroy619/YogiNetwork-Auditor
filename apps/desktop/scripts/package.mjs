import { Arch, build, Platform } from 'electron-builder';
import { cp, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Builds the installers from a small staging folder, so that only what the app needs at run time is shipped
 * and pnpm's linked workspace packages stay out of the way.
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stage = path.join(root, 'release', 'app');
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
// The setup file can only be made on Windows. The portable file can be made anywhere.
const portableOnly = process.argv.includes('--portable') || process.platform !== 'win32';
const runtime = ['playwright-core', 'axe-core'];

await rm(path.join(root, 'release'), { recursive: true, force: true });
await mkdir(path.join(stage, 'node_modules'), { recursive: true });
await cp(path.join(root, 'dist'), path.join(stage, 'dist'), { recursive: true });
const dependencies = {};
for (const name of runtime) {
  const source = await realpath(path.join(root, 'node_modules', name));
  await cp(source, path.join(stage, 'node_modules', name), { recursive: true, filter: (file) => path.relative(source, file).split(path.sep)[0] !== 'node_modules' });
  dependencies[name] = JSON.parse(await readFile(path.join(source, 'package.json'), 'utf8')).version;
}
const { name, version, description, author, homepage, license, type, main } = pkg;
await writeFile(path.join(stage, 'package.json'), JSON.stringify({ name: 'yogi-network-auditor', productName: 'Yogi Network Auditor', version, description, author, homepage, license, type, main, dependencies }, null, 2));

await build({
  targets: Platform.WINDOWS.createTarget(portableOnly ? ['portable'] : ['nsis', 'portable'], Arch.x64),
  publish: 'never',
  projectDir: stage,
  config: {
    appId: 'in.yoginetwork.auditor',
    productName: 'Yogi Network Auditor',
    copyright: 'Copyright © 2026 Yogi Network',
    electronVersion: pkg.devDependencies.electron,
    npmRebuild: false,
    asar: true,
    compression: 'maximum',
    electronLanguages: ['en-US', 'en-GB'],
    directories: { output: path.join(root, 'release'), buildResources: path.join(root, 'build') },
    files: ['dist/**', 'node_modules/**', 'package.json'],
    win: { icon: path.join(root, 'build', 'icon.ico') },
    nsis: { oneClick: true, perMachine: false, artifactName: 'Yogi-Network-Auditor-Setup-${version}.${ext}' },
    portable: { artifactName: 'Yogi-Network-Auditor-Portable-${version}.${ext}' },
  },
});
console.log(`Installers for ${name} ${version} are in ${path.join(root, 'release')}`);
