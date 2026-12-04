import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { cases, caseText, observeLocal } from '../../../scripts/standards/material-conformance';
import observed from '../../../standards/conformance/material-v1/observed-proto3.json';
import provenance from '../../../standards/conformance/material-v1/provenance.json';
import { parseMaterialPackage, unpackPartsMaterial } from '../material';
import { inspectAppearance } from '../appearanceBridge';

const peerNative = () => readFileSync('standards/conformance/material-v1/parts3-zinc.json', 'utf8');

describe('shared material-v1 stage conformance (not blanket compatibility)', () => {
  it.each(cases)('$id', c => {
    const { import3: _peerOnly, ...expected } = c.expected;
    expect(observeLocal(caseText(c)), c.note).toEqual(expected);
  });
  it('uses the byte-identical pinned peer schema, not a private edited fork', () => {
    const bytes = readFileSync(provenance.localSchema);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(provenance.files['standards/schemas/lab-material.schema.json']);
    expect(new Set(cases.map(c => c.id)).size).toBe(cases.length);
  });
  it('ties recorded peer observations to exact suite, schema and parser hashes (does not rerun the peer)', () => {
    const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
    expect(hash('standards/conformance/material-v1/suite.json')).toBe(observed.inputs.suiteSha256);
    expect(hash('src/interop/material.ts')).toBe(observed.inputs.localParserSha256);
    expect(hash(provenance.localSchema)).toBe(observed.inputs.schemaSha256);
    expect(observed.peer).toEqual({ revision: provenance.revision, executed: true });
    expect(observed.failed).toBe(0);
    expect(observed.results.map(r => ({ id: r.id, expected: r.expected }))).toEqual(cases.map(c => ({ id: c.id, expected: c.expected })));
    expect(observed.results.every(r => r.actual.import3 === r.expected.import3 && !r.mismatches.length)).toBe(true);
  });
  it('archives actual foreign native bytes logically unchanged without adapting or changing its density', () => {
    const text = peerNative();
    const pkg = parseMaterialPackage(text);
    expect(pkg).toEqual(JSON.parse(text));
    expect(pkg.native?.dialect).toBe('parts-lab.proto-3/material');
    expect(pkg.engineering?.densityKgM3).toBe(7850);
    expect(() => unpackPartsMaterial(text)).toThrow(/adapter required/);
    // The graph bridge must not start treating a foreign material as a graph or applying it implicitly.
    expect(() => inspectAppearance(text)).toThrow(/matgen\/graph/);
  });
  it('keeps ordered film checks and bounded opaque foreign documents', () => {
    const pkg = JSON.parse(peerNative());
    pkg.appearance.iridescenceThicknessNm = [420, 300];
    expect(() => parseMaterialPackage(JSON.stringify(pkg))).toThrow(/reversed film/);
    const withUnsafe = peerNative().replace('"document": {', '"document": {"__proto__": {},');
    expect(() => parseMaterialPackage(withUnsafe)).toThrow(/unsafe key/);
  });
});
