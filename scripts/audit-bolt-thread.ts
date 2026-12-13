import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve as pathResolve } from 'node:path';
import { buildCatalog, buildEntry } from '../src/engine/build';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { tsImport } from 'tsx/esm/api';
import { buildThread } from '../src/engine/thread';
import { signedVolume, triCount } from '../src/engine/mesh';
import { sha256, verifyBrowserSource } from './browser/source-guard.mjs';
import { extractSection, sectionMoments, sectionRadius } from './standards/thread-section.mjs';
import manifest from '../standards/conformance/bolt-pair-v1/browser-source.json';
import profile from '../standards/conformance/bolt-pair-v1/profile.json';
import geometry from '../standards/conformance/bolt-pair-v1/observed-geometry.json';
import experiments from '../standards/conformance/bolt-pair-v1/observed-experiments.json';

const json = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
async function main() {
  const { values } = parseArgs({ options: { 'peer-dir': { type: 'string' } } });
  assert.ok(values['peer-dir'], 'Explicit --peer-dir required; foreign engine execution, no automatic download/install.');
  for (const [p, expected] of Object.entries(experiments.source.localInputs)) assert.equal(sha256(p), expected, `Experiment baseline drift: ${p}`);
  const root = pathResolve(values['peer-dir']);
  verifyBrowserSource(root, manifest);
  for (const name of ['three', 'manifold-3d', 'jsep']) assert.equal(json(`${root}/node_modules/${name}/package.json`).version, json(`${root}/package-lock.json`).packages[`node_modules/${name}`].version, `Peer dependency drift: ${name}`);
  const imp = (p: string) => tsImport(pathToFileURL(`${root}/${p}`).href, { parentURL: import.meta.url, tsconfig: `${root}/tsconfig.json` });
  const engine = await imp('src/engine/index.ts');
  const peerGeometry = await imp('src/engine/geometry/index.ts');
  const { resolveExtends } = await imp('src/catalog/extend.ts');
  const parts = resolveExtends(Object.fromEntries(['iso4014', 'iso4017'].map(id => [id, json(`${root}/src/catalog/parts/${id}.json`)])));
  const cat = { parts, tables: json(`${root}/src/catalog/tables.json`), materials: json(`${root}/src/catalog/materials.json`), groups: {} };
  const scope = engine.buildScope(parts.iso4017, profile.peer.params, cat);
  const P = geometry.localScope.P, length = geometry.localScope.l;
  const allowanceMm = scope.rmaj - geometry.localScope.R;
  const peerSection = engine.ev(parts.iso4017.solids.find((s: any) => s.name === 'Резьба').a.profile, scope) as [number, number][];
  const localSpec = (radius: number, steps: number, z0: number, z1: number) => ({ major: radius * 2, pitch: P, steps, z0, z1, internal: false, hand: 1 });
  const nominalMesh = buildThread(localSpec(scope.rmaj, 36, -P / 2, P / 2));
  const localSection = extractSection(nominalMesh, P) as [number, number][];
  // Verify recovered meridian against every vertex (not just the sampled theta=0 column).
  for (let i = 0; i < nominalMesh.pos.length; i += 3) {
    const [x, y, z] = nominalMesh.pos.slice(i, i + 3);
    const radius = Math.hypot(x, y);
    if (radius < 1e-10) continue;
    const angle = (Math.atan2(y, x) + Math.PI * 2) % (Math.PI * 2);
    const expected = sectionRadius(localSection, P, z - P * angle / (Math.PI * 2) + P / 2);
    assert.ok(Math.abs(radius - expected) < 1e-9, 'Extracted meridian differs from original API mesh');
  }
  const kernel = await engine.createManifoldKernel();
  const clipBox = peerGeometry.boxGeometry(100, 100, length).translate(0, 0, -length / 2);
  const resolutions = [24, 48, 64, 96, 192];
  const sections = [];
  for (const [family, original] of [['peer-flat-root', peerSection], ['local-rounded-polyline', localSection]] as const) {
    for (const allowance of [false, true]) {
      const radiusShift = allowance ? allowanceMm : 0;
      const section = original.map(([u, r]) => [u, r - radiusShift]) as [number, number][];
      const moments = sectionMoments(section, P);
      const idealVolumeMm3 = length * moments.meanAreaMm2;
      const samples = resolutions.map(nTheta => {
        // Original peer primitive has overshoot end caps; intersect with a common flat slab.
        const raw = peerGeometry.threadGeometry({ profile: section, pitch: P, z0: -length, z1: 0, nTheta });
        let clipped;
        try {
          clipped = kernel.intersect(raw, [clipBox]);
          const peerVolumeMm3 = peerGeometry.signedVolume(clipped);
          const local = family === 'local-rounded-polyline' ? buildThread(localSpec(scope.rmaj - radiusShift, nTheta, -length, 0)) : null;
          const localVolumeMm3 = local ? signedVolume(local) : null;
          assert.ok(peerVolumeMm3 > 0 && Number.isFinite(peerVolumeMm3));
          return { nTheta, peerVolumeMm3, peerErrorMm3: peerVolumeMm3 - idealVolumeMm3, peerTriangles: clipped.index.count / 3,
            localVolumeMm3, localErrorMm3: localVolumeMm3 === null ? null : localVolumeMm3 - idealVolumeMm3,
            localTriangles: local ? triCount(local) : null };
        } finally { raw.dispose(); clipped?.dispose(); }
      });
      sections.push({ family, allowance, radiusShiftMm: radiusShift, profile: section, moments, idealVolumeMm3, samples });
    }
  }
  clipBox.dispose();
  // Paired original-tip/no-tip controls, keeping each engine's actual resolution policy.
  const threadSpec = parts.iso4017.solids.find((s: any) => s.name === 'Резьба');
  const peerTipDef = { ...parts.iso4017, vars: { dw: geometry.localScope.dw, ...parts.iso4017.vars, zn: '0', zt1: '0' }, solids: [structuredClone(threadSpec)] };
  const peerBareDef = structuredClone(peerTipDef);
  peerBareDef.solids[0].b.profile = [[0, '-l'], ['renv', '-l'], ['renv', 'zt1'], [0, 'zt1']];
  const peerTip = engine.buildPart(peerTipDef, profile.peer.params, cat, { boolean: kernel });
  const peerBare = engine.buildPart(peerBareDef, profile.peer.params, cat, { boolean: kernel });
  const dirJson = (dir: string) => readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => json(`${dir}/${f}`));
  const localCat = buildCatalog({ parts: dirJson('src/catalog/parts'), tables: dirJson('src/catalog/tables'), materials: json('src/catalog/materials.json'), lists: json('src/catalog/lists.json'), categories: json('src/catalog/categories.json') });
  const localDef = localCat.parts[profile.partId];
  const localTipBody = structuredClone(localDef.bodies!.find((b: any) => b.name === 'Резьба'));
  const localBareBody = structuredClone(localTipBody); delete localBareBody.solid.clip;
  const localBuild = (body: any) => buildEntry({ ...localDef, bodies: [body] }, localCat, profile.local.values, profile.local.slots, 'fine');
  const localTip = localBuild(localTipBody), localBare = localBuild(localBareBody);
  const hybridThread = experiments.cases[7].bodies.find(b => b.name === 'Резьба')!;
  const fineThread = geometry.local[2].bodies.find(b => b.name === 'Резьба')!;
  assert.ok(Math.abs(peerTip.volume - hybridThread.volumeMm3) < 1e-6, 'Peer tipped control must reproduce prior hybrid thread');
  assert.ok(Math.abs(localTip.volume - fineThread.volumeMm3) < 1e-6, 'Local tipped control must reproduce actual fine thread');
  const pairedEnds = { peer: { tippedMm3: peerTip.volume, bareMm3: peerBare.volume }, local: { tippedMm3: localTip.volume, bareMm3: localBare.volume } };
  assert.equal(kernel.live, 0);
  verifyBrowserSource(root, manifest);
  const [peerNominal, peerAllowance, localNominal, localAllowance] = sections;
  const peerNativeTheta = peerGeometry.autoSeg(scope.rmaj, 0.02, 64, 112);
  assert.ok(Math.abs(peerBare.volume - peerNominal.samples.find(s => s.nTheta === peerNativeTheta)!.peerVolumeMm3) < 1e-6, 'Peer default/slab control mismatch');
  assert.ok(Math.abs(localBare.volume - localAllowance.samples.find(s => s.nTheta === 96)!.localVolumeMm3!) < 1e-9, 'Local fine/direct-API control mismatch');
  const radiusEffectMm3 = peerAllowance.idealVolumeMm3 - peerNominal.idealVolumeMm3;
  const profileEffectMm3 = localNominal.idealVolumeMm3 - peerNominal.idealVolumeMm3;
  const interactionMm3 = localAllowance.idealVolumeMm3 - localNominal.idealVolumeMm3 - radiusEffectMm3;
  const headDeltaMm3 = experiments.cases[7].bodies[0].volumeMm3 - geometry.local[2].bodies[0].volumeMm3;
  const bareSectionDeltaMm3 = peerNominal.idealVolumeMm3 - localAllowance.idealVolumeMm3;
  const meshCorrectionMm3 = (peerBare.volume - peerNominal.idealVolumeMm3) - (localBare.volume - localAllowance.idealVolumeMm3);
  const endCorrectionMm3 = (peerTip.volume - peerBare.volume) - (localTip.volume - localBare.volume);
  const reconstructedMm3 = headDeltaMm3 + bareSectionDeltaMm3 + meshCorrectionMm3 + endCorrectionMm3;
  assert.ok(Math.abs(reconstructedMm3 - experiments.reference.hybridMinusLocalMm3) < 1e-6, 'Residual bridge must reproduce prior hybrid difference');
  const bridge = { sign: 'Prior H/T/D hybrid minus local fine; this is accounting, not a normative accuracy ranking.', headDeltaMm3, bareSectionDeltaMm3, meshCorrectionMm3, endCorrectionMm3, reconstructedMm3,
    observedMm3: experiments.reference.hybridMinusLocalMm3 };
  const extra = ['scripts/audit-bolt-thread.ts', 'scripts/standards/thread-section.mjs', 'standards/conformance/bolt-pair-v1/observed-experiments.json'];
  console.log(JSON.stringify({ schema: 'labs.bolt-thread-report/1', profile: profile.id,
    source: { peerRevision: manifest.revision, localInputs: { ...experiments.source.localInputs, ...Object.fromEntries(extra.map(p => [p, sha256(p)])) } },
    control: { pitchMm: P, lengthMm: length, resolutions, densityKgM3: profile.densityKgM3, allowanceMm,
      phase: 'Sections aligned with root at phase zero; integrated volume independent of phase. Local native builder retains its own phase.',
      envelope: 'Common flat ends, no tip chamfer or neck; peer primitive clipped by a 100×100×length mm slab.' },
    nativeEndPolicies: { peerTheta: peerNativeTheta, peer: 'Original default autoSeg and original CSG envelope; bare control replaces only envelope profile.', localTheta: 96, local: 'Original fine buildEntry policy; bare control removes only solid.clip; validated against direct API.' },
    sections, pairedEnds, bridge, effects: { sign: 'Counterfactual minus peer nominal, continuous piecewise-linear sections only.', radiusEffectMm3, profileEffectMm3, interactionMm3,
      combinedMm3: localAllowance.idealVolumeMm3 - peerNominal.idealVolumeMm3 },
    limitations: ['Exact integral of implemented piecewise-linear meridians, not a smooth arc or normative ideal.',
      'Bare-thread integral alone excludes tip chamfers, transition and head; only the paired-end bridge accounts for the prior hybrid residual.',
      'Finite-resolution mesh differences include triangulation, phase, Float32 and Boolean clipping; equal nTheta does not ensure equal meshes.',
      'Profile extracted through original public local buildThread API; no copied private profile formula or foreign source patch.',
      'No accuracy ranking, normative verification, runtime correction or independent adoption.'] }, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
