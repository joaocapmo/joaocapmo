import { describe, expect, it } from "vitest";
import { mergeRate, streaks } from "./stats.ts";

describe("mergeRate", () => {
  it("divides merged PRs by merged plus closed-unmerged PRs", () => {
    expect(mergeRate(3, 1)).toBe(0.75);
  });

  it("returns 0 when no PRs have been merged or closed", () => {
    expect(mergeRate(0, 0)).toBe(0);
  });
});

const day = (date: string, contributionCount: number) => ({ date, contributionCount });

describe("streaks", () => {
  it("returns 0 for an empty history", () => {
    expect(streaks([])).toEqual({ current: 0, longest: 0 });
  });

  it("skips weekends, so Friday and Monday are consecutive", () => {
    const days = [
      day("2026-12-25", 1), // Friday
      day("2026-12-26", 0),
      day("2026-12-27", 0),
      day("2026-12-28", 2), // Monday, today
    ];
    expect(streaks(days)).toEqual({ current: 2, longest: 2 });
  });

  it("does not let weekend work extend a streak", () => {
    const days = [
      day("2026-12-25", 0),
      day("2026-12-26", 5),
      day("2026-12-27", 5),
      day("2026-12-28", 1),
    ];
    expect(streaks(days)).toEqual({ current: 1, longest: 1 });
  });

  it("keeps the current streak when today has no contributions yet", () => {
    const days = [day("2026-12-21", 1), day("2026-12-22", 1), day("2026-12-23", 0)];
    expect(streaks(days)).toEqual({ current: 2, longest: 2 });
  });

  it("ends the current streak at a past weekday with no contributions", () => {
    const days = [
      day("2026-12-21", 1),
      day("2026-12-22", 0),
      day("2026-12-23", 1),
      day("2026-12-24", 0),
    ];
    expect(streaks(days)).toEqual({ current: 1, longest: 1 });
  });

  it("ends the current streak at Friday when today is a weekend day and Friday had none", () => {
    const days = [day("2026-12-24", 1), day("2026-12-25", 0), day("2026-12-26", 0)];
    expect(streaks(days)).toEqual({ current: 0, longest: 1 });
  });

  it("counts a streak across a year boundary and ignores a duplicate boundary date", () => {
    const days = [
      day("2026-01-01", 1),
      day("2025-12-31", 1),
      day("2026-01-01", 1),
      day("2026-01-02", 1),
      day("2026-01-05", 0),
      day("2026-01-06", 1),
    ];
    expect(streaks(days)).toEqual({ current: 1, longest: 3 });
  });

  it("keeps the higher count when a duplicate date disagrees", () => {
    const days = [day("2025-12-31", 1), day("2025-12-31", 0), day("2026-01-01", 1)];
    expect(streaks(days)).toEqual({ current: 2, longest: 2 });
  });
});
