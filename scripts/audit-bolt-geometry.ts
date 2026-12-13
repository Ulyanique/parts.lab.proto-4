import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve as pathResolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { tsImport } from 'tsx/esm/api';
import { buildCatalog, buildEntry, resolve, type Quality } from '../src/engine/build';
import { createManifoldKernel } from '../src/engine/boolean/manifold';
import { verifyBrowserSource, sha256 } from './browser/source-guard.mjs';
import { compareVolumes, assertAdditive } from './standards/bolt-geometry.mjs';
import profile from '../standards/conformance/bolt-pair-v1/profile.json';
import manifest from '../standards/conformance/bolt-pair-v1/browser-source.json';

const json = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const selected = (obj: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.map(k => [k, obj[k]]));
async function main() {
  const { values } = parseArgs({ options: { 'peer-dir': { type: 'string' } } });
  assert.ok(values['peer-dir'], 'Explicit --peer-dir required: executes pinned foreign engine code; no download/install.');
  const peer = pathResolve(values['peer-dir']);
  verifyBrowserSource(peer, manifest);
  for (const name of ['three', 'manifold-3d', 'jsep']) {
    const lock = json(`${peer}/package-lock.json`).packages[`node_modules/${name}`];
    assert.equal(json(`${peer}/node_modules/${name}/package.json`).version, lock.version, `Peer dependency drift: ${name}`);
  }
  const imp = (p: string) => tsImport(pathToFileURL(`${peer}/${p}`).href, { parentURL: import.meta.url, tsconfig: `${peer}/tsconfig.json` });
  const { resolveExtends } = await imp('src/catalog/extend.ts');
  const engine = await imp('src/engine/index.ts');
  const parts = resolveExtends(Object.fromEntries(['iso4014', 'iso4017'].map(id => [id, json(`${peer}/src/catalog/parts/${id}.json`)])));
  const peerCat = { parts, tables: json(`${peer}/src/catalog/tables.json`), materials: json(`${peer}/src/catalog/materials.json`), groups: {} };
  const peerKernel = await engine.createManifoldKernel();
  const peerBuild = (def: any) => engine.buildPart(def, profile.peer.params, peerCat, { boolean: peerKernel });
  const peerFull = peerBuild(parts.iso4017);
  // Counterfactual definitions exist only in memory: isolate original top-level bodies,
  // preserving original scope/inheritance and original engine. No peer files are patched.
  const peerBodies = parts.iso4017.solids.map((solid: any) => {
    const result = peerBuild({ ...parts.iso4017, solids: [solid] });
    return { name: solid.name, volumeMm3: result.volume, massG: result.mass, triangles: result.triangles };
  });
  assertAdditive(peerFull.volume, peerBodies);
  assert.deepEqual(peerBodies.map((b: any) => b.name), ['Головка', 'Гладкий стержень', 'Резьба']);
  assert.equal(peerBodies[1].volumeMm3, 0, 'This spatial partition assumes no smooth shaft');
  for (const node of peerFull.scene.children) {
    if (!node.mesh) continue;
    const pos = node.mesh.position;
    for (let i = 0; i < pos.length; i++) {
      assert.ok(Math.abs(pos[i]) < 50, 'Diagnostic slice boxes must enclose all original vertices');
      if (node.name === 'Резьба' && i % 3 === 2) assert.ok(pos[i] <= 1e-6, 'Peer thread must be below z=0');
    }
  }
  const headSolid = parts.iso4017.solids.find((s: any) => s.name === 'Головка');
  const splitHead = (z: number) => peerBuild({ ...parts.iso4017, solids: [{ name: 'Head spatial slice', op: 'csg', mode: 'intersect', material: '$finish', a: headSolid, b: { op: 'box', size: [100, 100, 100], pos: [0, 0, z] } }] }).volume;
  const peerHeadSplit = { aboveZ0Mm3: splitHead(50), belowZ0Mm3: splitHead(-50) };
  assert.ok(Math.abs(peerHeadSplit.aboveZ0Mm3 + peerHeadSplit.belowZ0Mm3 - peerBodies[0].volumeMm3) < 1e-4, 'Spatial head split must preserve volume');
  const dirJson = (dir: string) => readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => json(`${dir}/${f}`));
  const cat = buildCatalog({ parts: dirJson('src/catalog/parts'), tables: dirJson('src/catalog/tables'), materials: json('src/catalog/materials.json'), lists: json('src/catalog/lists.json'), categories: json('src/catalog/categories.json') });
  const def = cat.parts[profile.partId];
  const localKernel = await createManifoldKernel();
  const localScope = resolve(def, cat, profile.local.values, profile.local.slots).scope;
  const peerScope = engine.buildScope(parts.iso4017, profile.peer.params, peerCat);
  const local = (['draft', 'standard', 'fine'] as Quality[]).map(quality => {
    const result = buildEntry(def, cat, profile.local.values, profile.local.slots, quality, localKernel);
    const bodies = result.instances.flatMap(i => i.part.bodies.map(b => ({ name: b.name, volumeMm3: b.volume, massG: b.mass, triangles: b.mesh.idx.length / 3 })));
    assertAdditive(result.volume, bodies);
    const head = bodies.find(b => b.name === 'Головка')!;
    const thread = bodies.find(b => b.name === 'Резьба')!;
    const peerHead = peerBodies.find((b: any) => b.name === 'Головка');
    const peerThread = peerBodies.find((b: any) => b.name === 'Резьба');
    const delta = compareVolumes(peerFull.volume, result.volume, profile.densityKgM3);
    // The local full-thread preset has head at z>=0 and thread at z<=0.
    // Check this before comparing spatial buckets rather than unlike body labels.
    for (const b of result.instances[0].part.bodies) {
      for (let i = 2; i < b.mesh.pos.length; i += 3) assert.ok(b.name === 'Головка' ? b.mesh.pos[i] >= -1e-6 : b.mesh.pos[i] <= 1e-6, 'Unexpected local z extent');
    }
    const contributions = { headMm3: peerHead.volumeMm3 - head.volumeMm3, threadMm3: peerThread.volumeMm3 - thread.volumeMm3,
      aboveZ0Mm3: peerHeadSplit.aboveZ0Mm3 - head.volumeMm3, belowZ0Mm3: peerHeadSplit.belowZ0Mm3 + peerThread.volumeMm3 - thread.volumeMm3 };
    assert.ok(Math.abs(contributions.headMm3 + contributions.threadMm3 - delta.volumeMm3) < 1e-6);
    return { quality, volumeMm3: result.volume, massG: result.mass, triangles: result.triangles, bodies, peerMinusLocal: { ...delta, ...contributions } };
  });
  assert.equal(peerKernel.live, 0, 'Original peer kernel must release all WASM objects');
  verifyBrowserSource(peer, manifest);
  const paths = ['scripts/audit-bolt-geometry.ts', 'scripts/standards/bolt-geometry.mjs', 'scripts/browser/source-guard.mjs', 'standards/conformance/bolt-pair-v1/profile.json', 'standards/conformance/bolt-pair-v1/browser-source.json', 'package.json', 'package-lock.json'];
  const walk = (dir: string) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const p = `${dir}/${e.name}`; if (e.isDirectory()) walk(p); else paths.push(p); } };
  walk('src/engine'); walk('src/catalog');
  const report = { schema: 'labs.bolt-geometry-report/1', profile: profile.id,
    source: { peerRevision: manifest.revision, localInputs: Object.fromEntries(paths.sort().map(p => [p, sha256(p)])) },
    peer: { volumeMm3: peerFull.volume, massG: peerFull.mass, triangles: peerFull.triangles, bodies: peerBodies, headSpatialSplit: peerHeadSplit, scope: selected(peerScope, ['d', 'P', 'l', 's', 'k', 'dw', 'r', 'zn', 'zt1', 'rmaj', 'rt', 'rtip']) },
    localScope: selected(localScope, ['d', 'P', 'l', 's', 'k', 'dw', 'c', 'es', 'R', 'rb', 'rend', 'ls']), local,
    limitations: ['Top-level bodies are additive accounting buckets, not disjoint regions with equal boundaries across engines.', 'Peer head includes under-head neck; local full-thread head does not. Head/thread deltas cannot be interpreted as single-feature causes.', 'Quality names belong only to proto-4; peer uses its original defaults, not a matched resolution.', 'Not a tolerance/normative audit, mesh equivalence, accuracy ranking or independent peer adoption.'] };
  console.log(JSON.stringify(report, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
