import { describe, expect, it } from "vitest";
import Ajv from "ajv";
import { existsSync, readFileSync } from "node:fs";
import tokens from "../../../standards/ui.tokens.json";
import registry from "../../../standards/ecosystem.json";
import manifestSchema from "../../../standards/schemas/ecosystem.schema.json";
import { tokenCss } from "../../../scripts/standards/tokens";
import { COMPACT_LAYOUT } from "../../ui/layout/useMediaQuery";

const luminance = (hex: string) => {
  const rgb = hex.slice(1).match(/../g)!.map((c) => parseInt(c, 16) / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
};
const contrast = (a: string, b: string) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

describe("candidate ecosystem registry", () => {
  const validate = new Ajv({ strict: false }).compile(manifestSchema);
  it("declares six projects, local-only capabilities and evidence without universal adoption claims", () => {
    expect(validate(registry)).toBe(true);
    expect(registry.status).toBe("candidate");
    expect(new Set(registry.projects.map((p) => p.id)).size).toBe(6);
    expect(registry.projects.filter((p) => p.role === "materials")).toHaveLength(2);
    expect(registry.local.project).toBe("parts-4");
    for (const p of registry.local.profiles) for (const path of p.evidence) expect(existsSync(path), path).toBe(true);
    expect(registry.local.profiles.find((p) => p.id === "lab.ui")!.status).toBe("partial");
    expect(registry.local.profiles.find((p) => p.id === "lab.graph.adapter")!.status).toBe("planned");
  });
  it("rejects invalid versions, status and missing evidence in manifests", () => {
    const a = structuredClone(registry) as Record<string, unknown>;
    a.standardVersion = "99"; expect(validate(a)).toBe(false);
    const b = structuredClone(registry); b.local.profiles[0].status = "fully-compatible"; expect(validate(b)).toBe(false);
    b.local.profiles[0].status = "implemented"; b.local.profiles[0].evidence = []; expect(validate(b)).toBe(false);
  });
});

describe("portable UI token contract", () => {
  it("generates the committed CSS deterministically and uses shared metrics at runtime", () => {
    expect(readFileSync("standards/ui.tokens.css", "utf8")).toBe(tokenCss());
    expect(COMPACT_LAYOUT).toBe(`(width < ${tokens.layout.compactBelowPx}px)`);
    expect(tokens.layout.touchMinPx).toBeGreaterThanOrEqual(44);
    const css = readFileSync("src/ui/layout/responsive.css", "utf8");
    expect(css).toContain("var(--lab-touch-min)");
    expect(css).toContain("var(--lab-color-focus)");
    expect(readFileSync("src/index.css", "utf8")).toContain('"../standards/ui.tokens.css"');
  });
  it("keeps the same semantic roles across light/dark reference palettes", () => {
    expect(Object.keys(tokens.themes.light).sort()).toEqual(Object.keys(tokens.themes.dark).sort());
    expect(tokens.spacePx).toEqual([4, 8, 12, 16, 24, 32]);
    for (const theme of Object.values(tokens.themes)) for (const color of Object.values(theme)) expect(color).toMatch(/^#[0-9a-f]{6}$/i);
  });
  it.each(Object.entries(tokens.themes))("%s reference palette: text/status >=4.5 and focus >=3 (not a full rendered UI audit)", (_, theme) => {
    for (const background of [theme.background, theme.surface]) {
      for (const color of [theme.text, theme.muted, theme.error, theme.warning, theme.success]) expect(contrast(color, background)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme.focus, background)).toBeGreaterThanOrEqual(3);
    }
    expect(contrast(theme["on-accent"], theme.accent)).toBeGreaterThanOrEqual(4.5);
  });
});
