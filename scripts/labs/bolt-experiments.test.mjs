import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { experimentDefinition, factorialEffects, factors } from '../standards/bolt-experiments.mjs';
import { sha256 } from '../browser/source-guard.mjs';

const read = p => JSON.parse(readFileSync(p, 'utf8'));
const r = read('standards/conformance/bolt-pair-v1/observed-experiments.json');
const geometry = read('standards/conformance/bolt-pair-v1/observed-geometry.json');
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const original = { solids: [{ name: 'Головка', op: 'revolve', profile: [[0, 'k'], ['dw/2', 'k', 0.25], ['re', 'top'], ['re', 'bottom'], ['dw/2', 0], ['d/2', 0, 'r'], ['d/2', 'zn'], [0, 'zn']], clip: { sides: 6, af: 's', n: 16 } }, { name: 'Резьба', op: 'thread', z1: 'zt1' }], vars: { zn: '-2.2*r', zt1: 'zn', rmaj: 'd/2' } };
const options = { upperProfile: [[0, 6.4], [7.3, 6.4], [9.8, 5], [9.8, 2], [7.3, 0.6], [7.3, 0]], localDw: 14.6 };

test('factor plans clone original and touch only declared controls', () => {
  const before = structuredClone(original);
  for (let mask = 0; mask < 8; mask++) {
    const { definition: d, changes } = experimentDefinition(original, { ...options, mask });
    assert.equal(changes.length, mask.toString(2).replaceAll('0', '').length);
    assert.deepEqual(d.solids.slice(1), original.solids.slice(1));
    assert.deepEqual(d.solids[0].clip, original.solids[0].clip);
    assert.equal(d.vars.rmaj, original.vars.rmaj);
    if (mask === 0) assert.deepEqual(d, original);
    if (mask & 2) { assert.deepEqual(d.solids[0].profile.at(-1), [0, 0]); assert.equal(d.vars.zt1, '0'); assert.equal(d.vars.zn, '0'); }
    else assert.deepEqual(d.solids[0].profile.slice(-3), original.solids[0].profile.slice(-3));
    if (mask & 4) { assert.equal(Object.keys(d.vars)[0], 'dw'); assert.equal(d.vars.dw, 14.6); }
  }
  assert.deepEqual(original, before);
});
test('invalid masks and malformed profile/diameter inputs are refused', () => {
  for (const mask of [-1, 8, NaN, 1.5]) assert.throws(() => experimentDefinition(original, { ...options, mask }));
  assert.throws(() => experimentDefinition(original, { ...options, mask: 1, upperProfile: [[0, NaN]] }));
  assert.throws(() => experimentDefinition(original, { ...options, mask: 4, localDw: 0 }));
});
test('factorial decomposition preserves single, pair and three-way terms', () => {
  const coefficients = [0, 3, 5, 11, 7, 13, 17, 19];
  const cases = Array.from({ length: 8 }, (_, mask) => ({ mask, volumeMm3: 1000 + coefficients.reduce((s, c, sub) => s + (sub && (mask & sub) === sub ? c : 0), 0) }));
  const effects = factorialEffects(cases.reverse());
  assert.deepEqual(effects.terms.map(t => t.volumeMm3), coefficients.slice(1));
  for (const c of cases) near(effects.baselineMm3 + effects.terms.filter(t => (t.mask & c.mask) === t.mask).reduce((s, t) => s + t.volumeMm3, 0), c.volumeMm3);
});
test('incomplete, duplicate and nonfinite factorial cubes fail closed', () => {
  const cube = Array.from({ length: 8 }, (_, mask) => ({ mask, volumeMm3: 100 }));
  assert.throws(() => factorialEffects(cube.slice(1)));
  assert.throws(() => factorialEffects([...cube.slice(1), cube[1]]));
  assert.throws(() => factorialEffects(cube.map(c => c.mask === 3 ? { ...c, volumeMm3: Infinity } : c)));
});
test('recorded experiment inputs and inherited geometry inventory remain source-bound', () => {
  assert.equal(r.schema, 'labs.bolt-experiments-report/1');
  assert.equal(r.source.peerRevision, geometry.source.peerRevision);
  for (const [p, hash] of Object.entries(r.source.localInputs)) assert.equal(sha256(p), hash, `Real experiment replay required: ${p}`);
  for (const [p, hash] of Object.entries(geometry.source.localInputs)) assert.equal(r.source.localInputs[p], hash);
  for (const p of ['scripts/experiment-bolt-geometry.ts', 'scripts/standards/bolt-experiments.mjs', 'standards/conformance/bolt-pair-v1/observed-geometry.json']) assert.ok(r.source.localInputs[p]);
});
test('baseline reproduces native peer and every diagnostic build preserves density/accounting', () => {
  near(r.cases[0].volumeMm3, geometry.peer.volumeMm3);
  near(r.cases[0].massG, geometry.peer.massG);
  assert.deepEqual(r.factors, factors);
  assert.deepEqual(r.cases.map(c => c.mask), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.equal(new Set(r.cases.map(c => c.definitionSha256)).size, 8);
  for (const c of r.cases) {
    near(c.volumeMm3, c.bodies.reduce((s, b) => s + b.volumeMm3, 0));
    near(c.massG, c.volumeMm3 * 7850 / 1e6);
    assert.equal(c.scope.rmaj, 5); assert.equal(c.scope.rt, r.cases[0].scope.rt);
    assert.equal(c.scope.dw, c.mask & 4 ? 14.6 : 14.63);
    assert.equal(c.scope.zt1, c.mask & 2 ? 0 : -0.8800000000000001);
  }
});
test('transition exchanges neck for thread rather than attributing the full neck volume as a delta', () => {
  const [base, , transition] = r.cases;
  const headRemoved = base.bodies[0].volumeMm3 - transition.bodies[0].volumeMm3;
  const threadAdded = transition.bodies[2].volumeMm3 - base.bodies[2].volumeMm3;
  near(headRemoved, geometry.peer.headSpatialSplit.belowZ0Mm3);
  assert.ok(threadAdded > 0);
  near(transition.volumeMm3 - base.volumeMm3, threadAdded - headRemoved);
});
test('measured main effects plus interactions reconstruct all eight observations', () => {
  assert.deepEqual(r.effects, factorialEffects(r.cases));
  for (const c of r.cases) near(r.effects.baselineMm3 + r.effects.terms.filter(t => (t.mask & c.mask) === t.mask).reduce((s, t) => s + t.volumeMm3, 0), c.volumeMm3);
  assert.ok(Math.abs(r.effects.terms.find(t => t.mask === 5).volumeMm3) > 0.1, 'Diameter/head interaction must not be hidden in independent shares');
});
test('hybrid remains distinct from local fine and has no runtime/normative adoption claim', () => {
  near(r.reference.localVolumeMm3, geometry.local[2].volumeMm3);
  near(r.reference.hybridMinusLocalMm3, r.cases[7].volumeMm3 - r.reference.localVolumeMm3);
  near(r.reference.originalPeerMinusLocalMm3 + r.effects.combinedChangeMm3, r.reference.hybridMinusLocalMm3);
  assert.ok(r.reference.hybridMinusLocalMm3 > 50);
  assert.ok(r.limitations.some(l => l.includes('not native presets')));
  assert.ok(r.limitations.some(l => l.includes('No normative source verified')));
});
