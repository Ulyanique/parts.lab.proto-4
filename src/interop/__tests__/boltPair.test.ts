import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { catalog } from "../../catalog";
import { resolve } from "../../engine/build";
import { boltPair, boltPairIssues, boltPairLinks, inspectPeerBoltLink } from "../boltPair";
import { readPartLink } from "../partLink";
import observed from "../../../standards/conformance/bolt-pair-v1/observed-proto3.json";
import provenance from "../../../standards/conformance/bolt-pair-v1/provenance.json";

const def = catalog.parts.iso4017;
const resolved = () => resolve(def, catalog, boltPair.local.values, boltPair.local.slots);

describe("one explicit bolt pair, not a global material alias", () => {
  it("validates the unmodified local catalog preset and selected PBR/density fields", () => {
    expect(boltPairIssues(def, resolved(), catalog, false, false)).toEqual([]);
  });
  it("projects one configuration to two explicitly native links", () => {
    const link = readPartLink({ hash: boltPairLinks.local, search: "" }, catalog)!;
    expect(link.values.iso4017).toEqual(boltPair.local.values);
    expect(link.slots.iso4017).toEqual(boltPair.local.slots);
    const result = inspectPeerBoltLink(boltPairLinks.peer);
    expect(result.values).toEqual(boltPair.local.values);
    expect(result.slots.main).toBe("zinc_clear");
    expect(result.densityKgM3).toBe(7850);
  });
  it("does not globally guess finish=zinc from a plain peer URL", () => {
    expect(readPartLink({ hash: boltPairLinks.peer, search: "" }, catalog)?.slots).toEqual({});
  });
  it("extracts only fragment from an HTTP(S) URL, without fetching it", () => {
    expect(inspectPeerBoltLink(`https://example.com/project/${boltPairLinks.peer}`).localHash).toBe(boltPairLinks.local);
  });
  it.each([
    ["other part", boltPairLinks.peer.replace("iso4017", "iso4014")],
    ["other size", boltPairLinks.peer.replace("M10", "M12")],
    ["other length", boltPairLinks.peer.replace("l=40", "l=41")],
    ["other grade", boltPairLinks.peer.replace("8.8", "10.9")],
    ["other finish", boltPairLinks.peer.replace("finish=zinc", "finish=a2")],
    ["missing defaults", "#iso4017?size=M10&l=40"],
    ["duplicate", `${boltPairLinks.peer}&finish=zinc`],
    ["extra slot", `${boltPairLinks.peer}&m_main=zinc_clear`],
    ["extra unknown", `${boltPairLinks.peer}&unknown=1`],
    ["unsafe", `${boltPairLinks.peer}&__proto__=x`],
    ["query conflict", `https://example.com/?part=iso7089${boltPairLinks.peer}`],
    ["credentials", `https://user:secret@example.com/${boltPairLinks.peer}`],
    ["protocol", `javascript:alert(1)${boltPairLinks.peer}`],
    ["malformed ID", boltPairLinks.peer.replace("iso4017", "%ZZ")],
    ["budget", "x".repeat(16385)],
  ])("rejects unsupported or ambiguous input: %s", (_name, text) => {
    expect(() => inspectPeerBoltLink(text)).toThrow();
  });
  it("explains native writer default omission without silently filling missing material or grade", () => {
    expect(() => inspectPeerBoltLink("https://example.com/#iso4017?size=M10&l=40")).toThrow(/Proto-3 сократил.*grade.*finish/);
    expect(() => inspectPeerBoltLink("#iso4017?size=M10&l=60")).not.toThrow(/Proto-3 сократил/);
    expect(() => inspectPeerBoltLink("#iso4017?size=M10&l=40&grade=10.9")).not.toThrow(/Proto-3 сократил/);
  });
  it("requires a fresh check after changed text; every inspection creates fresh mapped values", () => {
    const first = inspectPeerBoltLink(boltPairLinks.peer);
    first.values.l = 99;
    expect(inspectPeerBoltLink(boltPairLinks.peer).values.l).toBe(40);
  });
  it("blocks exporting local changes instead of quietly coercing them", () => {
    const changed = resolve(def, catalog, { ...boltPair.local.values, l: 60, hand: -1, std: "DIN" }, { main: "stainless_a2" });
    expect(boltPairIssues(def, changed, catalog, false, false).length).toBeGreaterThan(3);
    expect(boltPairIssues(def, resolved(), catalog, true, false).join(" ")).toMatch(/JSON/);
    expect(boltPairIssues(def, resolved(), catalog, false, true).join(" ")).toMatch(/appearance/);
  });
  it("fails closed on density, appearance and dimension drift", () => {
    const mat = { ...catalog.materials.zinc_clear, density: 7900, roughness: 0.8 };
    const cat = { ...catalog, materials: { ...catalog.materials, zinc_clear: mat } };
    const r = resolved(); r.scope.d = 12;
    const issues = boltPairIssues(def, r, cat, false, false).join(" ");
    expect(issues).toMatch(/Плотность/); expect(issues).toMatch(/roughness/); expect(issues).toMatch(/размер d/);
  });
  it("binds recorded real peer CPU observations to input files (does not execute peer here)", () => {
    for (const [path, expected] of Object.entries(observed.inputs)) {
      expect(createHash("sha256").update(readFileSync(path)).digest("hex"), path).toBe(expected);
    }
    expect(observed.peer).toEqual({ revision: provenance.revision, executed: true });
    expect(observed.local.dimensionsMm).toEqual(boltPair.dimensionsMm);
    expect(observed.peerResult.params).toEqual(boltPair.peer.params);
    expect(observed.peerResult.dimensionsMm).toEqual(boltPair.dimensionsMm);
    expect(observed.peerResult.densityKgM3).toBe(observed.local.densityKgM3);
    expect(observed.peerResult.nativeWriterRoundTrip).toBe(true);
    // The original writer drops grade/finish defaults; that is not a version-independent pair contract.
    expect(() => inspectPeerBoltLink(observed.peerResult.nativeWriterHash)).toThrow();
  });
});
