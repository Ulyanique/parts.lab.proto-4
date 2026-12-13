import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { cases, caseText, observeLocal } from './standards/material-conformance';
import provenance from '../standards/conformance/material-v1/provenance.json';

async function main() {
  const { values } = parseArgs({ options: { 'peer-dir': { type: 'string' } } });
  const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
  assert.equal(hash(provenance.localSchema), provenance.files['standards/schemas/lab-material.schema.json'], 'Local/peer schema byte identity drift');
  let parsePeer: ((text: string) => { ok: boolean }) | undefined;
  if (values['peer-dir']) {
    // Explicit opt-in executes reviewed pinned peer code, never a URL from a fixture.
    for (const [path, expected] of Object.entries(provenance.files)) assert.equal(hash(resolve(values['peer-dir'], path)), expected, `Peer source drift: ${path}`);
    const source = resolve(values['peer-dir'], 'src/catalog/labMaterial.ts');
    const requirePeer = createRequire(source);
    assert.equal(requirePeer('zod/package.json').version, provenance.peerDependency.version, 'Peer dependency drift');
    const peer = await import(pathToFileURL(source).href);
    const materials = JSON.parse(readFileSync(resolve(values['peer-dir'], 'src/catalog/materials.json'), 'utf8'));
    assert.deepEqual(peer.toLabMaterial('zinc', materials.zinc, provenance.revision),
      JSON.parse(readFileSync('standards/conformance/material-v1/parts3-zinc.json', 'utf8')), 'Peer fixture regeneration drift');
    parsePeer = peer.parseLabMaterial;
    assert.equal(typeof parsePeer, 'function');
  }
  const results = cases.map(c => {
    const text = caseText(c), actual: Record<string, boolean> = observeLocal(text);
    if (parsePeer) actual.import3 = parsePeer(text).ok;
    const expected = c.expected as unknown as Record<string, boolean>;
    const mismatches = Object.keys(actual).filter(k => actual[k] !== expected[k]);
    return { id: c.id, scope: c.scope, actual, expected: c.expected, mismatches };
  });
  const failed = results.filter(c => c.mismatches.length);
  console.log(JSON.stringify({ schema: 'labs.material-conformance-report/1',
    inputs: { suiteSha256: hash('standards/conformance/material-v1/suite.json'), localParserSha256: hash('src/interop/material.ts'), schemaSha256: hash(provenance.localSchema) },
    local: 'parts-4 current checkout', peer: { revision: provenance.revision, executed: Boolean(parsePeer) },
    cases: results.length, failed: failed.length, knownDivergences: results.filter(c => c.scope === 'divergence').map(c => c.id),
    meaning: 'PASS means matches explicit stage expectations, including known gaps; not full compatibility/adoption.', results }, null, 2));
  if (failed.length) process.exitCode = 1;
}
main().catch(error => { console.error(error); process.exitCode = 1; });
