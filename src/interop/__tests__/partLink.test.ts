import { describe, expect, it } from "vitest";
import { catalog } from "../../catalog";
import { readPartLink } from "../partLink";
import { buildShareUrl, LINK_LIMITS, parsePartLink } from "../../utils/urlState";
import suite from "../../../standards/conformance/part-link-v1/suite.json";
import { resolve, type Catalog, type PartDef } from "../../engine/build";

const read = (hash: string, search = "") => readPartLink({ hash, search }, catalog);

describe("parts link migration fixtures (local catalog semantics)", () => {
  it.each(suite.cases)("$id", c => {
    expect(read(c.hash, c.search), c.note).toEqual(c.expected);
  });
  it.each([
    ["character budget", `#iso4017?x=${"x".repeat(LINK_LIMITS.characters)}`],
    ["pair budget", `#iso4017?${Array.from({ length: LINK_LIMITS.pairs + 1 }, (_, i) => `a${i}=1`).join("&")}`],
    ["key budget", `#iso4017?${"k".repeat(LINK_LIMITS.key + 1)}=1`],
    ["value budget", `#iso4017?x=${"x".repeat(LINK_LIMITS.value + 1)}`],
  ])("fails closed: %s", (_name, hash) => expect(read(hash)).toBeNull());
  it("does not mutate prototypes", () => {
    const before = Object.getOwnPropertyNames(Object.prototype);
    read("#iso4017?__proto__=x&constructor=x&m___proto__=x");
    expect(Object.getOwnPropertyNames(Object.prototype)).toEqual(before);
    expect(read("#toString")).toBeNull();
  });
  it("does not mix hash values with query slots", () => {
    expect(parsePartLink("#iso4017?l=60", "?part=iso7089&m.main=brass")?.slots.size).toBe(0);
  });
  it("round-trips copied query links after reading hash links, with stale hash removed", () => {
    const state = read("#iso4017?size=M12&l=60&m_main=black_oxide")!;
    const url = new URL(buildShareUrl("https://example.com/app?old=1#iso7089", state.partId,
      state.values[state.partId], state.slots[state.partId]));
    expect(url.hash).toBe("");
    expect(url.pathname).toBe("/app");
    expect(url.searchParams.has("old")).toBe(false);
    expect(read(url.hash, url.search)).toEqual(state);
  });
  it("round-trips each catalog default through the established writer", () => {
    for (const id of Object.keys(catalog.parts)) {
      const resolved = resolve(catalog.parts[id], catalog, {}, {});
      expect(resolved.error, id).toBeUndefined();
      const url = new URL(buildShareUrl("https://example.com/", id, resolved.values, resolved.slotVals));
      const state = read(url.hash, url.search);
      expect(state?.partId, id).toBe(id);
      expect(state?.values[id] ?? {}, id).toEqual(resolved.values);
      expect(state?.slots[id] ?? {}, id).toEqual(resolved.slotVals);
    }
  });
});

const part: PartDef = { id: "link-demo", kind: "part", category: "test", name: { ru: "test", en: "test" }, designations: [],
  params: {
    amount: { type: "number", default: 5, min: 1, max: 10, step: 0.5 },
    enabled: { type: "boolean", default: true },
    code: { type: "select", default: "001", options: ["001", "002"] },
    kind: { type: "select", default: "first", options: ["first", "second"] },
    choice: { type: "select", default: "a", values: "kind == 'second' ? ['b'] : ['a']" },
  },
  slots: { a: { label: "A", options: ["steel", "brass"], default: "steel" }, b: { label: "B", options: ["steel"], default: "steel" } },
};
const synthetic: Catalog = { parts: { [part.id]: part }, tables: {}, lists: {}, categories: [], materials: {
  steel: { name: "Steel", color: "#aaa", metalness: 1, roughness: 0.5, density: 7850 },
  brass: { name: "Brass", color: "#bb0", metalness: 1, roughness: 0.5, density: 8500 },
} };
const demo = (hash: string) => readPartLink({ hash: `#link-demo?${hash}`, search: "" }, synthetic);
describe("form validation and conservative slots", () => {
  it("clamps and steps finite number input with the same resolver as the form", () => {
    expect(demo("amount=999")?.values[part.id]).toEqual({ amount: 10 });
    expect(demo("amount=3.3")?.values[part.id]).toEqual({ amount: 3.5 });
  });
  it("does not coerce boolean false to true or accept arbitrary strings", () => {
    expect(demo("enabled=false")?.values[part.id]).toEqual({ enabled: false });
    expect(demo("enabled=no")?.values).toEqual({});
  });
  it("preserves numeric-looking string option identity", () => {
    expect(demo("code=002")?.values[part.id]).toEqual({ code: "002" });
  });
  it("rejects empty, non-finite and whitespace numbers", () => {
    for (const raw of ["", "NaN", "Infinity", "-Infinity", "1e999", "%20%20"]) expect(demo(`amount=${raw}`)?.values).toEqual({});
  });
  it("does not guess a target when a legacy material meets multiple slots", () => {
    expect(demo("material=brass")?.slots).toEqual({});
    expect(demo("m_a=brass&m_b=brass")?.slots[part.id]).toEqual({ a: "brass" });
  });
  it("ignores invalid explicit material without falling through to a weaker alias", () => {
    expect(read("#iso4017?m_main=bad&material=black_oxide")?.slots).toEqual({});
  });
  it("validates dependent string options in form order, not URL order", () => {
    expect(demo("choice=b&kind=second")?.values[part.id]).toEqual({ kind: "second", choice: "b" });
  });
  it("does not mutate catalog data or the location-like argument", () => {
    const before = JSON.stringify(synthetic), location = Object.freeze({ hash: "#link-demo?amount=9", search: "" });
    readPartLink(location, synthetic);
    expect(JSON.stringify(synthetic)).toBe(before);
  });
});
