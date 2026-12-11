import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import observed from "../../../standards/conformance/bolt-pair-v1/observed-browser.json";
import source from "../../../standards/conformance/bolt-pair-v1/browser-source.json";
import profile from "../../../standards/conformance/bolt-pair-v1/profile.json";

// Offline historical evidence guard, not execution of the peer build or browsers during npm test.
describe("two production-app bolt browser evidence", () => {
  it("binds recorded observations to this exact local source and harness", () => {
    for (const [path, hash] of Object.entries(observed.source.localInputs)) {
      expect(createHash("sha256").update(readFileSync(path)).digest("hex"), path).toBe(hash);
    }
  });
  it("does not silently miss newly added source files", () => {
    const paths: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = `${dir}/${entry.name}`;
        if (entry.isDirectory()) walk(path); else paths.push(path);
      }
    };
    walk("src");
    expect(Object.keys(observed.source.localInputs).filter(p => p.startsWith("src/")).sort()).toEqual(paths.sort());
  });
  it("pins the complete reviewed peer browser source inventory", () => {
    expect(observed.source.peerRevision).toBe(source.revision);
    expect(observed.source.peerSourceFiles).toBe(Object.keys(source.files).length);
    expect(source.files["package-lock.json"]).toMatch(/^[a-f0-9]{64}$/);
    expect(source.files["src/app/store/urlState.ts"]).toMatch(/^[a-f0-9]{64}$/);
  });
  it("records the cross-app flow without pretending the native short URL is explicit", () => {
    expect(Object.values(observed.checks).every(Boolean)).toBe(true);
    expect(observed.peer.params).toEqual(profile.peer.params);
    expect(observed.peer.dimensionsMm).toEqual(profile.dimensionsMm);
    expect(observed.peer.nativeCopiedHash).toBe("#iso4017?size=M10&l=40");
    expect(observed.refusal).toMatch(/Proto-3 сократил.*grade.*finish/);
    expect(observed.local.acceptedHash).toContain("m_main=zinc_clear");
    expect(observed.errors).toEqual([]);
  });
  it("records both masses and checks density without asserting mass equality", () => {
    for (const result of [observed.local, observed.peer]) {
      expect(result.massG).toBeGreaterThan(0);
      expect(result.volumeMm3).toBeGreaterThan(0);
      expect(result.massG / result.volumeMm3 * 1e6).toBeCloseTo(profile.densityKgM3, 6);
    }
    expect(observed.difference.massG).toBeCloseTo(observed.peer.massG - observed.local.massG, 10);
    expect(observed.difference.volumeMm3).toBeCloseTo(observed.peer.volumeMm3 - observed.local.volumeMm3, 10);
    expect(observed.limitations.join(" ")).toMatch(/not independent peer adoption/);
    expect(observed.local.quality).not.toBe(observed.peer.quality);
  });
});
