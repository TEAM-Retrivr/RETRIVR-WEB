import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const discover = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap(
  (entry) => entry.isDirectory()
    ? discover(join(dir, entry.name))
    : entry.name.endsWith('.test.ts') ? [join(dir, entry.name)] : [],
);
const files = discover('src/features/guest');
if (!files.length) throw Error('No renewal tests found');
const temp = mkdtempSync(join(tmpdir(), 'retrivr-renewal-'));
const run = (command, args) => {
  const result = spawnSync(command, args, { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(`Command failed: ${command} (${result.status})`);
};
try {
  run(resolve('node_modules/.bin/esbuild'), [
    ...files, '--bundle', '--platform=node', '--format=cjs', '--outbase=src',
    '--out-extension:.js=.cjs', `--outdir=${temp}`, '--define:import.meta.env={}',
  ]);
  run(process.execPath, ['--test', ...files.map(file => join(temp, relative('src', file).replace(/\.ts$/, '.cjs')))]);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
