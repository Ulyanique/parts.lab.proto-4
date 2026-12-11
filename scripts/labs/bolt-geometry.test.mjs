import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { compareVolumes, assertAdditive } from '../standards/bolt-geometry.mjs';
import { sha256 } from '../browser/source-guard.mjs';

const read = p => JSON.parse(readFileSync(p, 'utf8'));
const report = read('standards/conformance/bolt-pair-v1/observed-geometry.json');
const browser = read('standards/conformance/bolt-pair-v1/observed-browser.json');
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('volume deltas retain sign and convert mm³ × kg/m³ into grams', () => {
  assert.deepEqual(compareVolumes(200, 100, 7850), { volumeMm3: 100, massG: 0.785, percentOfPeer: 50 });
  assert.equal(compareVolumes(100, 200, 7850).massG, -0.785);
});
test('invalid dimensions and missing/non-additive bodies fail closed', () => {
  for (const v of [0, -1, NaN, Infinity]) {
    for (let i = 0; i < 3; i++) { const args = [100, 100, 7850]; args[i] = v; assert.throws(() => compareVolumes(...args)); }
  }
  assert.throws(() => assertAdditive(1, []));
  assert.throws(() => assertAdditive(1, [{ volumeMm3: NaN }]));
  assert.throws(() => assertAdditive(1, [{ volumeMm3: 2 }]));
  assertAdditive(1, [{ volumeMm3: 0 }, { volumeMm3: 1 }]);
});
test('recorded geometry evidence is input-bound with complete engine/catalog inventories', () => {
  assert.equal(report.schema, 'labs.bolt-geometry-report/1');
  for (const [path, expected] of Object.entries(report.source.localInputs)) assert.equal(sha256(path), expected, `Rerun original geometry audit after drift: ${path}`);
  const paths = [];
  const walk = dir => { for (const e of readdirSync(dir, { withFileTypes: true })) { const p = `${dir}/${e.name}`; if (e.isDirectory()) walk(p); else paths.push(p); } };
  walk('src/engine'); walk('src/catalog');
  assert.deepEqual(Object.keys(report.source.localInputs).filter(p => p.startsWith('src/')).sort(), paths.sort());
  assert.equal(report.source.peerRevision, browser.source.peerRevision);
});
test('original CPU builds reproduce the recorded browser masses/volumes', () => {
  // Read runtime structure explicitly: changed report shape must not silently skip comparison.
  near(report.peer.massG, browser.peer.massG);
  near(report.peer.volumeMm3, browser.peer.volumeMm3);
  near(report.local[0].massG, browser.local.massG);
  near(report.local[0].volumeMm3, browser.local.volumeMm3);
});
test('whole/body and spatial partitions account for all observed deltas', () => {
  assertAdditive(report.peer.volumeMm3, report.peer.bodies);
  const split = report.peer.headSpatialSplit;
  near(split.aboveZ0Mm3 + split.belowZ0Mm3, report.peer.bodies[0].volumeMm3, 1e-4);
  assert.deepEqual(report.local.map(l => l.quality), ['draft', 'standard', 'fine']);
  for (const local of report.local) {
    assertAdditive(local.volumeMm3, local.bodies);
    const d = local.peerMinusLocal;
    near(d.headMm3 + d.threadMm3, d.volumeMm3);
    near(d.aboveZ0Mm3 + d.belowZ0Mm3, d.volumeMm3, 1e-4);
    near(d.massG, report.peer.massG - local.massG);
    near(local.massG, local.volumeMm3 * 7850 / 1e6);
  }
});
test('quality sensitivity does not imply mass convergence or normative equivalence', () => {
  const [draft, , fine] = report.local;
  assert.ok(draft.peerMinusLocal.massG > fine.peerMinusLocal.massG);
  assert.ok(fine.peerMinusLocal.volumeMm3 > 100);
  assert.ok(fine.peerMinusLocal.threadMm3 < 0, 'Thread bucket sign changes; do not equate unlike boundaries');
  assert.ok(report.limitations.some(l => l.includes('not disjoint')));
  assert.ok(report.limitations.some(l => l.includes('not a matched resolution')));
});
