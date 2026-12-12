import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { validateSection, sectionMoments, extractSection, sectionRadius } from '../standards/thread-section.mjs';
import { sha256 } from '../browser/source-guard.mjs';
const read = p => JSON.parse(readFileSync(p, 'utf8'));
const r = read('standards/conformance/bolt-pair-v1/observed-thread.json');
const experiments = read('standards/conformance/bolt-pair-v1/observed-experiments.json');
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('constant section gives exact cylinder area, independent of pitch', () => {
  for (const p of [0.5, 1.5, 4]) near(sectionMoments([[0, 3], [p / 2, 3]], p).meanAreaMm2, Math.PI * 9, 1e-12);
});
test('periodic linear ramps use exact squared-radius integral, not square of mean radius', () => {
  const m = sectionMoments([[0, 1], [0.5, 2]], 1);
  near(m.meanRadiusMm, 1.5, 1e-12);
  near(m.meanRadiusSquaredMm2, 7 / 3, 1e-12);
  assert.notEqual(m.meanRadiusSquaredMm2, m.meanRadiusMm ** 2);
  near(sectionRadius([[0, 1], [0.5, 2]], 1, -0.25), 1.5, 1e-12);
});
test('phase rotation and uniform radius shift obey independent integral identities', () => {
  const p = [[0.1, 2], [0.4, 3], [0.8, 2.5]], pitch = 1, delta = 0.02;
  const base = sectionMoments(p, pitch);
  const rotated = p.map(([u, v]) => [(u + 0.3) % pitch, v]).sort((a, b) => a[0] - b[0]);
  near(sectionMoments(rotated, pitch).meanAreaMm2, base.meanAreaMm2, 1e-12);
  const shifted = sectionMoments(p.map(([u, v]) => [u, v - delta]), pitch);
  near(shifted.meanRadiusSquaredMm2, base.meanRadiusSquaredMm2 - 2 * delta * base.meanRadiusMm + delta ** 2, 1e-12);
});
test('invalid pitch, nonpositive radii and duplicate/unordered phases fail closed', () => {
  for (const pitch of [0, -1, NaN, Infinity]) assert.throws(() => validateSection([[0, 1], [0.5, 2]], pitch));
  for (const p of [[], [[0, 1]], [[0, 1], [0, 2]], [[0.5, 1], [0.1, 1]], [[0, 0], [0.5, 1]], [[0, 1], [1, 1]], [[0, 1], [0.5, NaN]]]) assert.throws(() => validateSection(p, 1));
});
test('API mesh extraction excludes caps/opposite columns and requires periodic closure', () => {
  const mesh = { pos: Float64Array.from([1, 0, -0.5, 2, 0, 0, 1, 0, 0.5, 0, 0, -0.5, -2, 0, 0, 0, 2, 0]) };
  assert.deepEqual(extractSection(mesh, 1), [[0, 1], [0.5, 2]]);
  const bad = { pos: mesh.pos.slice() }; bad.pos[6] = 1.1;
  assert.throws(() => extractSection(bad, 1));
});
test('thread evidence is input-bound and inherits the entire experiment baseline', () => {
  assert.equal(r.schema, 'labs.bolt-thread-report/1');
  assert.equal(r.source.peerRevision, experiments.source.peerRevision);
  for (const [p, hash] of Object.entries(r.source.localInputs)) assert.equal(sha256(p), hash, `Real thread replay required: ${p}`);
  for (const [p, hash] of Object.entries(experiments.source.localInputs)) assert.equal(r.source.localInputs[p], hash);
  for (const p of ['scripts/audit-bolt-thread.ts', 'scripts/standards/thread-section.mjs', 'standards/conformance/bolt-pair-v1/observed-experiments.json']) assert.ok(r.source.localInputs[p]);
});
test('all four controlled sections preserve exact integral and documented radius shift', () => {
  assert.equal(r.sections.length, 4);
  for (const s of r.sections) {
    assert.deepEqual(s.moments, sectionMoments(s.profile, r.control.pitchMm));
    near(s.idealVolumeMm3, s.moments.meanAreaMm2 * r.control.lengthMm);
    near(s.radiusShiftMm, s.allowance ? r.control.allowanceMm : 0);
  }
});
test('resolution sweeps reduce measured errors without asserting a convergence proof', () => {
  assert.deepEqual(r.control.resolutions, [24, 48, 64, 96, 192]);
  for (const s of r.sections) {
    assert.deepEqual(s.samples.map(v => v.nTheta), r.control.resolutions);
    for (let i = 0; i < s.samples.length; i++) {
      const v = s.samples[i];
      near(v.peerErrorMm3, v.peerVolumeMm3 - s.idealVolumeMm3);
      if (i) assert.ok(Math.abs(v.peerErrorMm3) < Math.abs(s.samples[i - 1].peerErrorMm3));
      if (s.family === 'local-rounded-polyline') {
        near(v.localErrorMm3, v.localVolumeMm3 - s.idealVolumeMm3);
        if (i) assert.ok(Math.abs(v.localErrorMm3) < Math.abs(s.samples[i - 1].localErrorMm3));
      } else assert.equal(v.localVolumeMm3, null);
    }
  }
});
test('radius and profile effects include their interaction instead of treating all differences as mesh error', () => {
  const [p0, p1, l0, l1] = r.sections, e = r.effects;
  near(e.radiusEffectMm3, p1.idealVolumeMm3 - p0.idealVolumeMm3);
  near(e.profileEffectMm3, l0.idealVolumeMm3 - p0.idealVolumeMm3);
  near(e.radiusEffectMm3 + e.profileEffectMm3 + e.interactionMm3, e.combinedMm3);
  near(e.combinedMm3, l1.idealVolumeMm3 - p0.idealVolumeMm3);
  const es = r.control.allowanceMm, expected = Math.PI * r.control.lengthMm * (-2 * es * p0.moments.meanRadiusMm + es ** 2);
  near(e.radiusEffectMm3, expected);
});
test('original-tip paired controls and default resolution reproduce historical hybrid/fine threads', () => {
  const ends = r.pairedEnds;
  near(ends.peer.tippedMm3, experiments.cases[7].bodies.find(b => b.name === 'Резьба').volumeMm3);
  near(ends.local.tippedMm3, read('standards/conformance/bolt-pair-v1/observed-geometry.json').local[2].bodies.find(b => b.name === 'Резьба').volumeMm3);
  assert.equal(r.nativeEndPolicies.peerTheta, 64); assert.equal(r.nativeEndPolicies.localTheta, 96);
  near(ends.peer.bareMm3, r.sections[0].samples.find(s => s.nTheta === 64).peerVolumeMm3);
  near(ends.local.bareMm3, r.sections[3].samples.find(s => s.nTheta === 96).localVolumeMm3);
});
test('residual bridge accounts for section, mesh, tip and head without unexplained remainder', () => {
  const b = r.bridge, e = r.pairedEnds;
  near(b.meshCorrectionMm3, e.peer.bareMm3 - r.sections[0].idealVolumeMm3 - (e.local.bareMm3 - r.sections[3].idealVolumeMm3));
  near(b.endCorrectionMm3, (e.peer.tippedMm3 - e.peer.bareMm3) - (e.local.tippedMm3 - e.local.bareMm3));
  near(b.headDeltaMm3 + b.bareSectionDeltaMm3 + b.meshCorrectionMm3 + b.endCorrectionMm3, b.reconstructedMm3);
  near(b.reconstructedMm3, experiments.reference.hybridMinusLocalMm3);
  assert.ok(r.limitations.some(l => l.includes('not a smooth arc')));
  assert.ok(r.limitations.some(l => l.includes('No accuracy ranking')));
});
