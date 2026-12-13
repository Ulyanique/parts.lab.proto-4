import { describe, expect, it } from "vitest";
import { proposeExplicitBoltHash } from "../boltRecovery";
import { boltPairLinks, inspectPeerBoltLink } from "../boltPair";
import observations from "../boltObservations.json";
import browser from "../../../standards/conformance/bolt-pair-v1/observed-browser.json";
import geometry from "../../../standards/conformance/bolt-pair-v1/observed-geometry.json";
import profile from "../../../standards/conformance/bolt-pair-v1/profile.json";

const short = "#iso4017?size=M10&l=40";
describe("explicit short-link text proposal, never an implicit default reader", () => {
  it.each([short, `  ${short}  `, "#iso4017?l=40&size=M10", `https://example.com/project/${short}`])("proposes only canonical explicit hash for %s", text => {
    expect(proposeExplicitBoltHash(text)).toBe(boltPairLinks.peer);
    expect(() => inspectPeerBoltLink(text)).toThrow(); // strict importer remains strict
    expect(inspectPeerBoltLink(proposeExplicitBoltHash(text)!).values.l).toBe(40);
  });
  it.each([
    "#iso4017?size=M12&l=40", "#iso4017?size=M10&l=60", "#iso4014?size=M10&l=40",
    `${short}&grade=10.9`, `${short}&finish=a2`, `${short}&finish=zinc`, `${short}&unknown=1`,
    `${short}&size=M10`, `${short}&__proto__=x`, `${short}&m_main=zinc_clear`,
    `https://user:secret@example.com/${short}`, `https://example.com/?part=iso7089${short}`,
    `javascript:alert(1)${short}`, `file:///tmp/${short}`, "#%ZZ?size=M10&l=40", "x".repeat(16385), boltPairLinks.peer,
  ])("never repairs unsupported, unsafe or already explicit input %s", text => {
    expect(proposeExplicitBoltHash(text)).toBeNull();
  });
});
describe("small historical UI snapshot, no audit-report dependency in production", () => {
  it("keeps profile, revision and labels explicit", () => {
    expect(observations.schema).toBe("labs.bolt-ui-observations/1");
    expect(observations.profile).toBe(profile.id);
    expect(observations.peerRevision).toBe(browser.source.peerRevision);
    expect(observations.measurements.map(row => row.id)).toEqual(["peer-default", "local-draft", "local-fine"]);
    expect(observations.measurements.map(row => row.label).join(" ")).toMatch(/исходное качество.*draft.*fine/);
  });
  it("matches actual browser and original-engine observations, not invented parity", () => {
    const [peer, draft, fine] = observations.measurements;
    expect(peer.massG).toBeCloseTo(browser.peer.massG, 9);
    expect(draft.massG).toBeCloseTo(browser.local.massG, 9);
    expect(fine.massG).toBeCloseTo(geometry.local[2].massG, 9);
    expect(peer.massG).toBeGreaterThan(fine.massG);
    expect(fine.massG).toBeGreaterThan(draft.massG);
  });
});
