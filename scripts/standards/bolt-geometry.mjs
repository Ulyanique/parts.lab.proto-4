import assert from 'node:assert/strict';

/** Signed peer-minus-local deltas. mm³ × kg/m³ / 1e6 = grams. */
export function compareVolumes(peerMm3, localMm3, densityKgM3) {
  for (const value of [peerMm3, localMm3, densityKgM3]) assert.ok(Number.isFinite(value) && value > 0, 'Positive finite volume/density required');
  const volumeMm3 = peerMm3 - localMm3;
  return { volumeMm3, massG: volumeMm3 * densityKgM3 / 1e6, percentOfPeer: 100 * volumeMm3 / peerMm3 };
}

/** Confirm that the original whole build is explained by its measured bodies. */
export function assertAdditive(totalMm3, bodies) {
  assert.ok(Number.isFinite(totalMm3) && totalMm3 > 0, 'Positive finite total required');
  assert.ok(bodies.length > 0, 'Bodies required');
  for (const body of bodies) assert.ok(Number.isFinite(body.volumeMm3) && body.volumeMm3 >= 0, 'Invalid body volume');
  const sum = bodies.reduce((s, b) => s + b.volumeMm3, 0);
  assert.ok(Math.abs(sum - totalMm3) <= 1e-6, `Body accounting mismatch: ${sum} vs ${totalMm3}`);
}
