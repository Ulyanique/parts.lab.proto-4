import assert from 'node:assert/strict';

export function validateSection(profile, pitch) {
  assert.ok(Number.isFinite(pitch) && pitch > 0, 'Positive finite pitch required');
  assert.ok(Array.isArray(profile) && profile.length >= 2, 'At least two section points required');
  let previous = -Infinity;
  for (const point of profile) {
    assert.ok(Array.isArray(point) && point.length === 2, 'Expected [phase, radius]');
    const [u, r] = point;
    assert.ok(Number.isFinite(u) && u >= 0 && u < pitch && u > previous, 'Strictly increasing phase in [0,pitch) required');
    assert.ok(Number.isFinite(r) && r > 0, 'Positive finite radius required');
    previous = u;
  }
}

/** Exact integral for the periodic piecewise-linear meridian, not a smooth arc or normative ideal. */
export function sectionMoments(profile, pitch) {
  validateSection(profile, pitch);
  let integralR = 0, integralR2 = 0;
  for (let i = 0; i < profile.length; i++) {
    const [u, a] = profile[i];
    const [next, b] = profile[(i + 1) % profile.length];
    const width = next + (i === profile.length - 1 ? pitch : 0) - u;
    integralR += width * (a + b) / 2;
    integralR2 += width * (a * a + a * b + b * b) / 3;
  }
  return { meanRadiusMm: integralR / pitch, meanRadiusSquaredMm2: integralR2 / pitch, meanAreaMm2: Math.PI * integralR2 / pitch };
}

/** Recover theta=0 from an actual un-clipped, one-pitch local API mesh; never copy its private formula. */
export function extractSection(mesh, pitch) {
  const points = [];
  let endRadius;
  for (let i = 0; i < mesh.pos.length; i += 3) {
    const [x, y, z] = mesh.pos.slice(i, i + 3);
    if (y !== 0 || x <= 0) continue; // first column only, excluding cap centers
    if (Math.abs(z - pitch / 2) < 1e-10) { endRadius = x; continue; }
    if (z >= -pitch / 2 && z < pitch / 2) points.push([z + pitch / 2, x]);
  }
  points.sort((a, b) => a[0] - b[0]);
  validateSection(points, pitch);
  assert.equal(points[0][0], 0, 'Missing first meridian endpoint');
  assert.ok(Math.abs(endRadius - points[0][1]) < 1e-10, 'Section must close periodically');
  return points;
}

/** Evaluation for independently checking extracted profile against all original API mesh vertices. */
export function sectionRadius(profile, pitch, phase) {
  validateSection(profile, pitch);
  let u = ((phase % pitch) + pitch) % pitch;
  if (u < profile[0][0]) u += pitch;
  for (let i = 0; i < profile.length; i++) {
    const [a, r] = profile[i], [b0, s] = profile[(i + 1) % profile.length];
    const b = b0 + (i === profile.length - 1 ? pitch : 0);
    if (u <= b) return r + (s - r) * (u - a) / (b - a);
  }
  throw new Error('Periodic section interpolation failed');
}
