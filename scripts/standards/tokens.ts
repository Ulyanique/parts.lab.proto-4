import tokens from "../../standards/ui.tokens.json";

/** Deterministic, portable CSS: no Tailwind/React dependency. */
export function tokenCss(): string {
  const palette = (name: keyof typeof tokens.themes) => Object.entries(tokens.themes[name]).map(([key, value]) => `  --lab-color-${key}: ${value};`).join("\n");
  const metrics = [
    `  --lab-font-sans: ${tokens.font.sans};`, `  --lab-font-mono: ${tokens.font.mono};`,
    ...Object.entries(tokens.layout).map(([key, value]) => `  --lab-${key.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()).replace(/-px$/, "")}: ${value}px;`),
    ...Object.entries(tokens.size).map(([key, value]) => `  --lab-${key.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()).replace(/-px$/, "")}: ${value}px;`),
    ...tokens.spacePx.map((value, i) => `  --lab-space-${i + 1}: ${value}px;`),
  ].join("\n");
  return `/* Generated from ui.tokens.json by npm run standards:tokens; do not edit. */\n:root {\n${metrics}\n${palette("light")}\n}\n:root[data-lab-theme="dark"] {\n${palette("dark")}\n}\n`;
}
