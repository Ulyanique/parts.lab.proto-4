import { describe, expect, it } from "vitest";
import { buildShareUrl, readUrlState } from "../urlState";

describe("utils/urlState", () => {
  it("parses part, typed params, and material slots from query string", () => {
    const state = readUrlState("?part=gear_spur&p.z=30&p.beta=20.5&p.flag=true&p.mode=helical&m.main=steel_black");
    expect(state.partId).toBe("gear_spur");
    expect(state.values["gear_spur"]).toEqual({
      z: 30,
      beta: 20.5,
      flag: true,
      mode: "helical",
    });
    expect(state.slots["gear_spur"]).toEqual({ main: "steel_black" });
  });

  it("falls back to default part when query is empty", () => {
    const state = readUrlState("", "iso4017");
    expect(state.partId).toBe("iso4017");
    expect(state.values).toEqual({});
    expect(state.slots).toEqual({});
  });

  it("round-trips share URL cleanly", () => {
    const url = buildShareUrl("https://example.com/app?old=1", "iso4017", { size: "M10", l: 40 }, { main: "zinc_clear" });
    const parsed = readUrlState(new URL(url).search);
    expect(parsed.partId).toBe("iso4017");
    expect(parsed.values["iso4017"]).toEqual({ size: "M10", l: 40 });
    expect(parsed.slots["iso4017"]).toEqual({ main: "zinc_clear" });
  });
  it("does not serialize non-finite or structured values as apparently valid form state", () => {
    const url = new URL(buildShareUrl("https://example.com/#old", "iso4017",
      { nil: null, missing: undefined, invalid: Infinity, nested: { bad: true }, flag: false, zero: 0 }, {}));
    expect([...url.searchParams.keys()]).toEqual(["part", "p.flag", "p.zero"]);
    expect(url.hash).toBe("");
  });
});
