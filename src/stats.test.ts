import { describe, expect, it } from "vitest";
import { mergeRate } from "./stats.ts";

describe("mergeRate", () => {
  it("divides merged PRs by merged plus closed-unmerged PRs", () => {
    expect(mergeRate(3, 1)).toBe(0.75);
  });

  it("returns 0 when no PRs have been merged or closed", () => {
    expect(mergeRate(0, 0)).toBe(0);
  });
});
