import { describe, expect, it } from "vitest";
import { ev, evaluate, setTableResolver, template } from "../expr";

describe("engine/expr", () => {
  it("evaluates arithmetic, precedence, and power", () => {
    expect(evaluate("2 + 3 * 4", {})).toBe(14);
    expect(evaluate("(2 + 3) * 4", {})).toBe(20);
    expect(evaluate("2 ^ 3 ^ 2", {})).toBe(512);
    expect(evaluate("10 % 3", {})).toBe(1);
  });

  it("evaluates degree-based trigonometry and math helpers", () => {
    expect(evaluate("sin(30)", {})).toBeCloseTo(0.5, 6);
    expect(evaluate("cos(60)", {})).toBeCloseTo(0.5, 6);
    expect(evaluate("tan(45)", {})).toBeCloseTo(1, 6);
    expect(evaluate("clamp(15, 0, 10)", {})).toBe(10);
    expect(evaluate("nearest(19, [10, 16, 20, 25])", {})).toBe(20);
    expect(evaluate("between([10, 16, 20, 25], 12, 22)", {})).toEqual([16, 20]);
  });

  it("evaluates conditionals, arrays, indexing, and templates", () => {
    const scope = { d: 10, l: 40, arr: [5, 10, 15] };
    expect(evaluate("d > 8 ? l * 2 : l", scope)).toBe(80);
    expect(evaluate("arr[1]", scope)).toBe(10);
    expect(template("Болт M{d}×{l}", scope)).toBe("Болт M10×40");
  });

  it("resolves table lookups via tbl()", () => {
    setTableResolver((name) =>
      name === "demo"
        ? { cols: ["d", "P"], rows: { M10: [10, 1.5], M12: [12, 1.75] } }
        : undefined,
    );
    expect(evaluate("tbl('demo', 'M10', 'P')", {})).toBe(1.5);
    expect(ev(["d", "d * 2"], { d: 6 })).toEqual([6, 12]);
  });

  it("throws on invalid syntax", () => {
    expect(() => evaluate("2 + * 3", {})).toThrow();
  });
});

describe("expression resource limits", () => {
  it("keeps normal and fractional ranges deterministic", () => {
    expect(evaluate("range(1, 3)", {})).toEqual([1, 2, 3]);
    expect(evaluate("range(0, 0.3, 0.1)", {})).toEqual([0, 0.1, 0.2, 0.3]);
    expect(evaluate("range(3, 1)", {})).toEqual([]);
  });

  it.each(["range(0, 1, 0)", "range(0, 1, -1)", "range(0, 1/0)", "range(0, 1, 1e-100)", "range(0, 10000)"])(
    "rejects unsafe range: %s", (source) => expect(() => evaluate(source, {})).toThrow("range()"),
  );

  it("rejects unterminated strings and excessive expressions", () => {
    expect(() => evaluate("'unterminated", {})).toThrow("Незакрытая");
    expect(() => evaluate("1".repeat(4097), {})).toThrow("длинное");
    expect(() => evaluate("(".repeat(41) + "1" + ")".repeat(41), {})).toThrow("вложенное");
    expect(() => evaluate(Array(300).fill("1").join("+"), {})).toThrow("токенов");
  });
});
