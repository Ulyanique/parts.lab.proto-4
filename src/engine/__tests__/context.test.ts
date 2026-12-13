import { describe, expect, it } from "vitest";
import { buildCatalog, buildEntry, resolve, type PartDef } from "../build";
import { compile, createEvaluator, evaluate } from "../expr";
import { serializeBuildResult, deserializeBuildResult } from "../serialize";

const lookup = "tbl('sizes', 'one', 'd')";
function catalog(d: number) {
  const part: PartDef = {
    id: "test", kind: "part", category: "test", name: { ru: "Тест", en: "Test" }, designations: [],
    derive: { dimension: lookup }, designation: `Ø{${lookup}}`,
    bodies: [{ name: "Body", material: "steel_plain", if: `${lookup} > 0`, solid: {
      type: "pattern", linear: { count: 2, step: [`${lookup} * 2`, 0, 0] },
      child: { type: "extrude", z0: 0, z1: lookup, shape: { type: "path", pts: [[0, 0], [lookup, 0], [lookup, lookup], [0, lookup]] } },
    } }],
  };
  return buildCatalog({
    parts: [part], tables: [{ id: "sizes", cols: ["d"], rows: { one: [d] } }],
    materials: { steel_plain: { name: "Steel", color: "#888888", metalness: 1, roughness: 0.4, density: 7850 } },
    lists: {}, categories: [],
  });
}

describe("catalog-scoped expressions", () => {
  it("reuses compiled programs without retaining the last evaluator/catalog", () => {
    const a = catalog(2), b = catalog(7);
    const program = compile(lookup);
    expect(compile(lookup)).toBe(program);
    const first = createEvaluator({ tables: a.tables }), second = createEvaluator({ tables: b.tables });
    for (let i = 0; i < 3; i++) {
      expect(first.evaluate(lookup, {})).toBe(2);
      expect(second.evaluate(lookup, {})).toBe(7);
      expect(program({}, { tables: a.tables })).toBe(2);
    }
    expect(() => evaluate(lookup, {})).toThrow(/таблицы не подключены/);
  });

  it("propagates context through nested operators, functions, arrays and templates", () => {
    const expr = createEvaluator({ tables: catalog(3).tables });
    expect(expr.evaluate(`true && (${lookup} > 0) ? max(2, ${lookup})^2 + [${lookup}][0] : 0`, {})).toBe(12);
    expect(expr.ev([lookup, `-${lookup}`, `!(${lookup} < 0)`], {})).toEqual([3, -3, true]);
    expect(expr.evNum(lookup, {})).toBe(3);
    expect(expr.template(`d={${lookup}}`, {})).toBe("d=3");
    expect(expr.evaluate(`false && tbl('missing', 'one', 'd')`, {})).toBe(false);
    expect(expr.evaluate(`true || tbl('missing', 'one', 'd')`, {})).toBe(true);
  });

  it("isolates alternating builds including patterns and path evaluation", () => {
    const a = catalog(2), b = catalog(7);
    for (const [cat, d] of [[a, 2], [b, 7], [a, 2]] as const) {
      const resolved = resolve(cat.parts.test, cat, {}, {});
      expect(resolved.error).toBeUndefined();
      expect(resolved.scope.dimension).toBe(d);
      expect(resolved.designation).toBe(`Ø${d}`);
      const result = buildEntry(cat.parts.test, cat, {}, {}, "draft");
      expect(result.volume).toBeCloseTo(2 * d ** 3, 5);
      expect(result.bbox?.max).toEqual([3 * d, d, d]);
      const cloned = structuredClone(serializeBuildResult(result).payload);
      const restored = deserializeBuildResult(cloned);
      expect(restored.resolved.scope).toEqual(result.resolved.scope);
      expect(restored.instances[0].matrix.elements).toEqual(result.instances[0].matrix.elements);
    }
  });

  it("uses the parent catalog for assembly transforms and the same catalog for children", () => {
    const a = catalog(2), b = catalog(7);
    for (const [cat, d] of [[a, 2], [b, 7], [a, 2]] as const) {
      const assembly: PartDef = { id: "assembly", kind: "assembly", category: "test", name: { ru: "Сборка", en: "Assembly" }, designations: [],
        components: [{ id: "component", ref: "test", at: [lookup, 0, 0] }] };
      const result = buildEntry(assembly, cat, {}, {}, "draft");
      expect(result.instances[0].matrix.elements[12]).toBe(d);
      expect(result.volume).toBeCloseTo(2 * d ** 3, 5);
    }
  });

  it("rejects inherited table, row and variable properties", () => {
    const context = { tables: catalog(2).tables };
    expect(() => evaluate("tbl('constructor', 'one', 'd')", {}, context)).toThrow(/нет таблицы/);
    expect(() => evaluate("tbl('sizes', 'constructor', 'd')", {}, context)).toThrow(/нет строки/);
    expect(() => evaluate("constructor", {})).toThrow(/Неизвестная переменная/);
  });
});
