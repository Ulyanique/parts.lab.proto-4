import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';

export const sha256 = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const topFiles = ['index.html', 'vite.config.ts', 'tsconfig.json', 'package.json', 'package-lock.json', 'LICENSE'];

/** Explicitly supplied snapshot only. Reject missing, extra or symlinked source before foreign build execution. */
export function verifyBrowserSource(root, manifest) {
  assert.equal(manifest.schema, 'labs.browser-source/1');
  const base = resolve(root);
  assert.ok(lstatSync(base).isDirectory() && !lstatSync(base).isSymbolicLink(), 'Peer root must be a real directory');
  const actual = [];
  function visit(relative) {
    const path = join(base, relative), stat = lstatSync(path);
    assert.ok(!stat.isSymbolicLink(), `Peer symlink refused: ${relative}`);
    if (stat.isDirectory()) {
      for (const name of readdirSync(path).sort()) visit(`${relative}/${name}`);
    } else { assert.ok(stat.isFile(), `Not a regular source file: ${relative}`); actual.push(relative); }
  }
  for (const file of topFiles) visit(file);
  visit('src');
  if (readdirSync(base).includes('public')) visit('public');
  assert.deepEqual(actual.sort(), Object.keys(manifest.files).sort(), 'Peer source inventory drift');
  for (const path of actual) assert.equal(sha256(join(base, path)), manifest.files[path], `Peer source drift: ${path}`);
  return actual.length;
}
