import { describe, expect, it } from "vitest";
import { cn } from "../cn";

describe("utils/cn", () => {
  it("merges conditional classes and resolves Tailwind conflicts", () => {
    expect(cn("px-2", false && "px-4", "py-1")).toBe("px-2 py-1");
    expect(cn("px-2", "px-4")).toBe("px-4");
  });
});
