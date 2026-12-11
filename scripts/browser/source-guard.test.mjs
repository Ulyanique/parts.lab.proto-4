import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { sha256, verifyBrowserSource } from './source-guard.mjs';

function fixture(run) {
  const root = mkdtempSync(join(tmpdir(), 'labs-browser-source-'));
  try {
    mkdirSync(`${root}/src`);
    const paths = ['index.html', 'vite.config.ts', 'tsconfig.json', 'package.json', 'package-lock.json', 'LICENSE', 'src/main.ts'];
    for (const path of paths) writeFileSync(`${root}/${path}`, path);
    const manifest = { schema: 'labs.browser-source/1', files: Object.fromEntries(paths.map(p => [p, sha256(`${root}/${p}`)])) };
    run(root, manifest);
  } finally { rmSync(root, { recursive: true, force: true }); }
}

test('original source is accepted without requiring ignored build/dependency artifacts', () => fixture((root, manifest) => {
  mkdirSync(`${root}/dist`); writeFileSync(`${root}/dist/index.html`, 'ignored prior build');
  mkdirSync(`${root}/node_modules`);
  assert.equal(verifyBrowserSource(root, manifest), 7);
}));
test('modified source is refused', () => fixture((root, manifest) => {
  writeFileSync(`${root}/src/main.ts`, 'changed');
  assert.throws(() => verifyBrowserSource(root, manifest), /Peer source drift/);
}));
test('changed build script is refused before execution', () => fixture((root, manifest) => {
  writeFileSync(`${root}/package.json`, '{"scripts":{"build":"changed"}}');
  assert.throws(() => verifyBrowserSource(root, manifest), /Peer source drift/);
}));
test('extra source cannot bypass the pinned inventory', () => fixture((root, manifest) => {
  writeFileSync(`${root}/src/extra.ts`, 'extra');
  assert.throws(() => verifyBrowserSource(root, manifest), /inventory drift/);
}));
test('missing source cannot pass', () => fixture((root, manifest) => {
  rmSync(`${root}/src/main.ts`);
  assert.throws(() => verifyBrowserSource(root, manifest), /inventory drift/);
}));
test('new public assets are refused', () => fixture((root, manifest) => {
  mkdirSync(`${root}/public`); writeFileSync(`${root}/public/extra.js`, 'extra');
  assert.throws(() => verifyBrowserSource(root, manifest), /inventory drift/);
}));
test('source symlinks are refused even when their target bytes match', () => fixture((root, manifest) => {
  rmSync(`${root}/src/main.ts`); symlinkSync(`${root}/LICENSE`, `${root}/src/main.ts`);
  assert.throws(() => verifyBrowserSource(root, manifest), /symlink refused/);
}));
test('unknown manifest version is refused', () => fixture((root, manifest) => {
  assert.throws(() => verifyBrowserSource(root, { ...manifest, schema: 'other' }));
}));
