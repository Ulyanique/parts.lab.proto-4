import { describe, expect, it } from "vitest";
import { catalog } from "../index";
import { parsePartJson } from "../validate";

const base = () => structuredClone(catalog.parts.iso7089);
const parse = (value: unknown) => parsePartJson(JSON.stringify(value), catalog, "iso7089");

describe("catalog sandbox validation", () => {
  it("accepts every resolved catalog definition", () => {
    for (const def of Object.values(catalog.parts)) {
      expect(parsePartJson(JSON.stringify(def), catalog, def.id)).toEqual(def);
    }
  });

  it.each([null, [], { id: "iso7089" }, { ...base(), name: {} }, { ...base(), bodies: [{}] }])(
    "rejects malformed definitions without applying them: %j", (value) => expect(() => parse(value)).toThrow(),
  );

  it("rejects identity changes and broken references with field context", () => {
    expect(() => parse({ ...base(), id: "new_id" })).toThrow("/id");
    expect(() => parse({ ...base(), table: { ref: "missing", key: "size" } })).toThrow("/table/ref");
    const def = base();
    def.bodies![0].material = "missing";
    expect(() => parse(def)).toThrow("/bodies/0/material");
    expect(() => parse({ ...base(), kind: "assembly", components: [{ name: "bad", ref: "missing" }] })).toThrow("/components/0/ref");
  });

  it("rejects prototype keys, non-finite numbers and excessive nesting/size", () => {
    expect(() => parsePartJson('{"__proto__":{}}', catalog, "iso7089")).toThrow("запрещённый ключ");
    expect(() => parsePartJson('{"x":1e999}', catalog, "iso7089")).toThrow("конечное число");
    let nested: unknown = 0;
    for (let i = 0; i < 42; i++) nested = [nested];
    expect(() => parse({ ...base(), extra: nested })).toThrow("слишком сложный");
    expect(() => parsePartJson(" ".repeat(500001), catalog, "iso7089")).toThrow("лимит");
  });

  it("rejects unknown solids, missing node inputs, and malformed UI options", () => {
    for (const solid of [{ type: "unknown" }, { type: "revolve" }, { type: "pattern", child: { type: "revolve", profile: [] } }]) {
      const def = base();
      def.bodies![0].solid = solid;
      expect(() => parse(def)).toThrow();
    }
    expect(() => parse({ ...base(), params: { size: { options: [{}] } } })).toThrow("/params");
  });
});
