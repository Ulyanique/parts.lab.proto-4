import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve as pathResolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { tsImport } from 'tsx/esm/api';
import { buildCatalog, resolve } from '../src/engine/build';
import { createEvaluator, type Scope } from '../src/engine/expr';
import { verifyBrowserSource, sha256 } from './browser/source-guard.mjs';
import { experimentDefinition, factorialEffects, factors } from './standards/bolt-experiments.mjs';
import profile from '../standards/conformance/bolt-pair-v1/profile.json';
import manifest from '../standards/conformance/bolt-pair-v1/browser-source.json';
import geometry from '../standards/conformance/bolt-pair-v1/observed-geometry.json';

const json = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const selected = (o: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.map(k => [k, o[k]]));
async function main() {
  const { values } = parseArgs({ options: { 'peer-dir': { type: 'string' } } });
  assert.ok(values['peer-dir'], 'Explicit --peer-dir required; diagnostic foreign engine execution, no download/install.');
  // Historical local reference must still match current inputs before using its fine volume.
  for (const [p, hash] of Object.entries(geometry.source.localInputs)) assert.equal(sha256(p), hash, `Geometry baseline drift: ${p}`);
  const root = pathResolve(values['peer-dir']);
  verifyBrowserSource(root, manifest);
  for (const name of ['three', 'manifold-3d', 'jsep']) assert.equal(json(`${root}/node_modules/${name}/package.json`).version, json(`${root}/package-lock.json`).packages[`node_modules/${name}`].version, `Peer dependency drift: ${name}`);
  const imp = (p: string) => tsImport(pathToFileURL(`${root}/${p}`).href, { parentURL: import.meta.url, tsconfig: `${root}/tsconfig.json` });
  const { resolveExtends } = await imp('src/catalog/extend.ts');
  const engine = await imp('src/engine/index.ts');
  const parts = resolveExtends(Object.fromEntries(['iso4014', 'iso4017'].map(id => [id, json(`${root}/src/catalog/parts/${id}.json`)])));
  const original = parts.iso4017;
  const originalJson = JSON.stringify(original);
  const peerCat = { parts, tables: json(`${root}/src/catalog/tables.json`), materials: json(`${root}/src/catalog/materials.json`), groups: {} };
  const kernel = await engine.createManifoldKernel();
  const build = (def: any) => engine.buildPart(def, profile.peer.params, peerCat, { boolean: kernel });
  const baseScope = engine.buildScope(original, profile.peer.params, peerCat);
  const dirJson = (dir: string) => readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => json(`${dir}/${f}`));
  const cat = buildCatalog({ parts: dirJson('src/catalog/parts'), tables: dirJson('src/catalog/tables'), materials: json('src/catalog/materials.json'), lists: json('src/catalog/lists.json'), categories: json('src/catalog/categories.json') });
  const local = cat.parts[profile.partId];
  const localScope = resolve(local, cat, profile.local.values, profile.local.slots).scope;
  const expr = createEvaluator({ tables: cat.tables });
  const meridian = local.bodies!.find(b => b.name === 'Головка').solid.children.find((c: any) => c.type === 'revolve').profile;
  const cases = Array.from({ length: 8 }, (_, mask) => {
    // D stays independent of H: evaluate the actual local meridian at the selected dw.
    const scope: Scope = { ...localScope, dw: mask & 4 ? localScope.dw : baseScope.dw };
    for (const [k, expression] of Object.entries(local.derive!)) scope[k] = expr.ev(expression, scope);
    const upperProfile = (expr.ev(meridian, scope) as number[][]).slice().reverse().slice(0, -1);
    const { definition, changes } = experimentDefinition(original, { mask, upperProfile, localDw: localScope.dw });
    const result = build(definition);
    const changedScope = engine.buildScope(definition, profile.peer.params, peerCat);
    // Non-factor controls must remain identical, including the entire thread profile.
    for (const key of ['d', 'P', 'l', 's', 'k', 'r', 'rmaj', 'rt', 'rtip', 'x1', 'renv', 'ch']) assert.equal(changedScope[key], baseScope[key], `Control changed: ${key}`);
    assert.deepEqual(definition.solids.slice(1), original.solids.slice(1));
    const bodies = definition.solids.map((solid: any) => {
      const b = build({ ...definition, solids: [solid] });
      return { name: solid.name, volumeMm3: b.volume, massG: b.mass };
    });
    near(bodies.reduce((s: number, b: any) => s + b.volumeMm3, 0), result.volume);
    near(result.mass, result.volume * profile.densityKgM3 / 1e6);
    return { mask, enabled: factors.filter((_: string, i: number) => mask & (1 << i)), changes,
      definitionSha256: createHash('sha256').update(JSON.stringify(definition)).digest('hex'),
      headProfile: definition.solids[0].profile, scope: selected(changedScope, ['dw', 'zn', 'zt1', 'rmaj', 'rt', 'ch']),
      volumeMm3: result.volume, massG: result.mass, triangles: result.triangles, bodies };
  });
  near(cases[0].volumeMm3, geometry.peer.volumeMm3);
  near(cases[0].massG, geometry.peer.massG);
  assert.equal(JSON.stringify(original), originalJson, 'Original resolved definition must remain unchanged');
  assert.equal(kernel.live, 0);
  verifyBrowserSource(root, manifest);
  const extra = ['scripts/experiment-bolt-geometry.ts', 'scripts/standards/bolt-experiments.mjs', 'standards/conformance/bolt-pair-v1/observed-geometry.json'];
  const report = { schema: 'labs.bolt-experiments-report/1', profile: profile.id,
    source: { peerRevision: manifest.revision, localInputs: { ...geometry.source.localInputs, ...Object.fromEntries(extra.map(p => [p, sha256(p)])) } },
    factors, sign: 'Counterfactual minus original peer; negative means reduced volume/mass, not increased accuracy.',
    cases, effects: factorialEffects(cases),
    reference: { localQuality: 'fine', localVolumeMm3: geometry.local[2].volumeMm3,
      originalPeerMinusLocalMm3: geometry.peer.volumeMm3 - geometry.local[2].volumeMm3,
      hybridMinusLocalMm3: cases[7].volumeMm3 - geometry.local[2].volumeMm3 },
    limitations: ['Diagnostic hybrid definitions in memory, not native presets or proposed catalog corrections.',
      'Head factor swaps an entire upper meridian family, not one scalar; transition factor removes neck AND extends original thread to avoid a gap.',
      'Effects are conditional on this pinned peer engine and these factor levels; interactions are not independent causal shares.',
      'Peer thread profile/radii and engine defaults remain original; hybrid is not proto-4 geometry.',
      'No normative source verified, accuracy ranking, mesh equivalence or independent adoption.'] };
  console.log(JSON.stringify(report, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
