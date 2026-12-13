import assert from 'node:assert/strict';

export const factors = ['headMeridian', 'transition', 'bearingDiameter'];

/** Diagnostic in-memory definitions only. No catalog/source writes or runtime adapter. */
export function experimentDefinition(original, { mask, upperProfile, localDw }) {
  assert.ok(Number.isInteger(mask) && mask >= 0 && mask < 8, 'Expected three-factor mask 0..7');
  const def = structuredClone(original);
  const head = def.solids.find(s => s.name === 'Головка');
  assert.equal(head?.op, 'revolve');
  assert.equal(head.profile.length, 8, 'Pinned head structure changed');
  const changes = [];
  if (mask & 1) {
    assert.ok(upperProfile.length >= 3 && upperProfile.every(p => p.length === 2 && p.every(Number.isFinite)), 'Finite evaluated upper meridian required');
    // The local meridian arrives top-to-bottom without its final axis closure.
    assert.equal(upperProfile[0][0], 0);
    assert.equal(upperProfile.at(-1)[1], 0);
    head.profile = [...structuredClone(upperProfile), ...head.profile.slice(5)];
    changes.push('head.profile: local upper meridian; original peer neck retained unless transition enabled');
  }
  if (mask & 2) {
    // A coherent transition family: remove head neck AND extend original peer thread.
    // Removing only the neck would leave a gap; extending only the thread overlaps bodies.
    head.profile = [...head.profile.slice(0, -3), [0, 0]];
    def.vars.zn = '0';
    def.vars.zt1 = '0';
    changes.push('head.profile: close at z=0; vars.zn=0; vars.zt1=0 (peer thread extends to z=0)');
  }
  if (mask & 4) {
    assert.ok(Number.isFinite(localDw) && localDw > 0, 'Finite positive bearing diameter required');
    def.vars = { dw: localDw, ...def.vars };
    changes.push('vars.dw: local bearing diameter, before original derived variables');
  }
  return { definition: def, changes };
}

/** Baseline-anchored full-factorial inclusion/exclusion, not independent causal shares. */
export function factorialEffects(cases) {
  assert.equal(cases.length, 8, 'Complete three-factor cube required');
  const byMask = new Map();
  for (const c of cases) {
    assert.ok(Number.isInteger(c.mask) && c.mask >= 0 && c.mask < 8 && !byMask.has(c.mask), 'Duplicate/invalid factor mask');
    assert.ok(Number.isFinite(c.volumeMm3) && c.volumeMm3 > 0, 'Positive finite measured volume required');
    byMask.set(c.mask, c.volumeMm3);
  }
  const baseline = byMask.get(0);
  const terms = [];
  for (let mask = 1; mask < 8; mask++) {
    let volumeMm3 = 0;
    for (let sub = mask; ; sub = (sub - 1) & mask) {
      const parity = (mask ^ sub).toString(2).replaceAll('0', '').length;
      volumeMm3 += (parity % 2 ? -1 : 1) * byMask.get(sub);
      if (sub === 0) break;
    }
    terms.push({ mask, factors: factors.filter((_, i) => mask & (1 << i)), volumeMm3 });
  }
  const combinedChangeMm3 = byMask.get(7) - baseline;
  assert.ok(Math.abs(terms.reduce((s, t) => s + t.volumeMm3, 0) - combinedChangeMm3) < 1e-6, 'Factorial reconstruction failed');
  return { baselineMm3: baseline, combinedChangeMm3, terms };
}
