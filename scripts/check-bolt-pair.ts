import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve as pathResolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { tsImport } from 'tsx/esm/api';
import { buildCatalog, resolve } from '../src/engine/build';
import { boltPair, boltPairIssues, boltPairLinks, inspectPeerBoltLink } from '../src/interop/boltPair';
import { readPartLink } from '../src/interop/partLink';
import provenance from '../standards/conformance/bolt-pair-v1/provenance.json';

const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
const selected = (obj: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.map(k => [k, obj[k]]));
async function main() {
  const { values } = parseArgs({ options: { 'peer-dir': { type: 'string' } } });
  const dirJson = (dir: string) => readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => json(`${dir}/${f}`));
  const cat = buildCatalog({ parts: dirJson('src/catalog/parts'), tables: dirJson('src/catalog/tables'),
    materials: json('src/catalog/materials.json'), lists: json('src/catalog/lists.json'), categories: json('src/catalog/categories.json') });
  const incoming = inspectPeerBoltLink(boltPairLinks.peer);
  const state = readPartLink({ hash: incoming.localHash, search: '' }, cat)!;
  const local = resolve(cat.parts[state.partId], cat, state.values[state.partId], state.slots[state.partId]);
  assert.deepEqual(boltPairIssues(cat.parts[state.partId], local, cat, false, false), []);
  const localResult = { values: local.values, slots: local.slotVals,
    dimensionsMm: selected(local.scope, Object.keys(boltPair.dimensionsMm)), densityKgM3: cat.materials[local.slotVals.main].density };
  let peerResult: unknown = null;
  if (values['peer-dir']) {
    const root = pathResolve(values['peer-dir']);
    for (const [path, expected] of Object.entries(provenance.files)) assert.equal(hash(pathResolve(root, path)), expected, `Peer source drift: ${path}`);
    const source = pathResolve(root, 'src/app/store/urlState.ts');
    for (const [name, version] of Object.entries(provenance.dependencies)) {
      let dir = dirname(source);
      while (!existsSync(`${dir}/node_modules/${name}/package.json`)) {
        const parent = dirname(dir); assert.notEqual(parent, dir, `Dependency not found: ${name}`); dir = parent;
      }
      assert.equal(json(`${dir}/node_modules/${name}/package.json`).version, version, `Peer dependency drift: ${name}`);
    }
    // Original peer aliases and original public engine entry point; no patched source/shim.
    const imp = (path: string) => tsImport(pathToFileURL(pathResolve(root, path)).href,
      { parentURL: import.meta.url, tsconfig: pathResolve(root, 'tsconfig.json') });
    const { readLink, buildHash } = await imp('src/app/store/urlState.ts');
    const { resolveExtends } = await imp('src/catalog/extend.ts');
    const { resolveParams, buildScope } = await imp('src/engine/index.ts');
    const parts = resolveExtends(Object.fromEntries(['iso4014', 'iso4017'].map(id => [id, json(`${root}/src/catalog/parts/${id}.json`)])));
    const peerCat = { parts, tables: json(`${root}/src/catalog/tables.json`), materials: json(`${root}/src/catalog/materials.json`), groups: {} };
    const link = readLink(boltPairLinks.peer, '', peerCat);
    assert.equal(link.partId, boltPair.partId);
    const params = resolveParams(parts.iso4017, link.params, peerCat);
    assert.deepEqual(params, boltPair.peer.params);
    const scope = buildScope(parts.iso4017, params, peerCat);
    const dims = selected(scope, Object.keys(boltPair.dimensionsMm));
    assert.deepEqual(dims, boltPair.dimensionsMm);
    assert.equal(peerCat.materials[params.finish].density, boltPair.densityKgM3);
    assert.deepEqual(selected(peerCat.materials[params.finish], Object.keys(boltPair.appearance)), boltPair.appearance);
    const generated = buildHash(parts.iso4017, params, peerCat);
    const back = readLink(generated, '', peerCat);
    assert.deepEqual(resolveParams(parts.iso4017, back.params, peerCat), params);
    peerResult = { params, dimensionsMm: dims, densityKgM3: peerCat.materials[params.finish].density,
      nativeWriterHash: generated, nativeWriterRoundTrip: true,
      warning: 'Native writer omits defaults (grade/finish); dedicated pair inspector deliberately requires them explicit.' };
  }
  const paths = ['scripts/check-bolt-pair.ts', 'standards/conformance/bolt-pair-v1/provenance.json', 'standards/conformance/bolt-pair-v1/profile.json', 'src/interop/boltPair.ts', 'src/interop/partLink.ts',
    'src/utils/urlState.ts', 'src/engine/build.ts', ...readdirSync('src/catalog/parts').filter(f => f.endsWith('.json')).map(f => `src/catalog/parts/${f}`),
    ...readdirSync('src/catalog/tables').filter(f => f.endsWith('.json')).map(f => `src/catalog/tables/${f}`), 'src/catalog/materials.json', 'src/catalog/lists.json'];
  console.log(JSON.stringify({ schema: 'labs.bolt-pair-report/1', profile: boltPair.id,
    inputs: Object.fromEntries(paths.map(p => [p, hash(p)])), peer: { revision: provenance.revision, executed: Boolean(peerResult) },
    links: boltPairLinks, local: localResult, peerResult, limitations: boltPair.limitations }, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
