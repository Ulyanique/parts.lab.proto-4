import Ajv from 'ajv';
import schema from '../../standards/schemas/material.schema.json';
import suite from '../../standards/conformance/material-v1/suite.json';
import { parseMaterialPackage, unpackPartsMaterial } from '../../src/interop/material';

export type Verdict = { schema: boolean; archive4: boolean; native4: boolean; import3: boolean };
export type Case = { id: string; text?: string; recipe?: string; expected: Verdict; scope: string; note: string };
export const cases: Case[] = suite.cases;
const validate = new Ajv({ strict: false }).compile(schema);
const passes = (fn: () => unknown) => { try { return Boolean(fn()); } catch { return false; } };

/** Recipes keep oversized text out of Git; no evaluation/fetching from fixtures. */
export function caseText(c: Case): string {
  if (c.text !== undefined) return c.text;
  const pkg = { schema: 'lab.material/1', id: 'budget', name: 'Budget', source: { project: 'conformance' },
    native: { dialect: 'procmat/graph', version: 1, document: {} as Record<string, unknown> } };
  if (c.recipe === 'bytes') return ' '.repeat(500_001) + JSON.stringify(pkg);
  if (c.recipe === 'utf8') pkg.native.document.text = '界'.repeat(170_000);
  else if (c.recipe === 'items') pkg.native.document.values = Array(50_001).fill(0);
  else if (c.recipe === 'depth') {
    let value: unknown = 0;
    for (let i = 0; i < 49; i++) value = { child: value };
    pkg.native.document.nested = value;
  } else throw new Error(`Unknown conformance recipe ${c.recipe}`);
  return JSON.stringify(pkg);
}

export function observeLocal(text: string): Omit<Verdict, 'import3'> {
  return {
    schema: passes(() => validate(JSON.parse(text))),
    archive4: passes(() => parseMaterialPackage(text)),
    native4: passes(() => unpackPartsMaterial(text)),
  };
}
