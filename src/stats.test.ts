import { describe, expect, it, vi } from "vitest";
import {
  type Card,
  checkNoDecrease,
  type Fetch,
  fetchData,
  main,
  type MainDeps,
  PublicError,
  publicMessage,
  render,
  streaks,
  summarize,
  type YearData,
} from "./stats.ts";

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

const year = (overrides: Partial<YearData>): YearData => ({
  year: 2026,
  commits: 0,
  reviews: 0,
  pullRequests: 0,
  days: [],
  ...overrides,
});

describe("summarize", () => {
  it("sums commits, reviews and PRs over all years", () => {
    const years = [
      year({ year: 2025, commits: 10, reviews: 4, pullRequests: 2 }),
      year({ commits: 5, reviews: 1, pullRequests: 3 }),
    ];
    expect(summarize(years)).toMatchObject({ commits: 15, reviews: 5, pullRequests: 5 });
  });

  it("computes the streak over the days of all years", () => {
    const years = [
      year({ year: 2025, days: [day("2025-12-31", 1)] }),
      year({ days: [day("2026-01-01", 1), day("2026-01-02", 1)] }),
    ];
    expect(summarize(years).streak).toEqual({ current: 3, longest: 3 });
  });
});

const card: Card = {
  pullRequests: 1234,
  reviews: 2345,
  commits: 5678,
  streak: { current: 12, longest: 45 },
  updatedAt: "2026-12-24T06:17:00Z",
};

describe("checkNoDecrease", () => {
  it("accepts equal or higher totals", () => {
    const previous = { pullRequests: 1234, reviews: 2000, commits: 5678 };
    expect(() => checkNoDecrease(previous, card)).not.toThrow();
  });

  it.each(["pullRequests", "reviews", "commits"] as const)("rejects lower %s", (field) => {
    const previous = { ...card, [field]: card[field] + 1 };
    expect(() => checkNoDecrease(previous, card)).toThrow(
      `Total ${field} went down since the last run, so the token may have lost access`,
    );
  });

  it.each([
    ["is missing", undefined],
    ["is not an object", "x"],
    ["lacks a total", { pullRequests: 1, reviews: 1 }],
  ])(
    "rejects a last entry that %s, so a first run never becomes its own baseline",
    (_name, previous) => {
      expect(() => checkNoDecrease(previous, card)).toThrow(
        "out/stats.json needs a last entry with pullRequests, reviews and commits",
      );
    },
  );
});

describe("render", () => {
  it("shows every number with thousands separators", () => {
    const svg = render(card, "light");
    for (const text of ["1,234", "2,345", "5,678", ">12<", "best 45"]) {
      expect(svg).toContain(text);
    }
  });

  it("labels each number", () => {
    const svg = render(card, "light");
    for (const label of ["PRs opened", "reviews", "commits", "weekday streak"]) {
      expect(svg).toContain(label);
    }
  });

  it("shows the update date in British format", () => {
    expect(render(card, "light")).toContain("Updated 24 December 2026");
  });

  it("returns a standalone SVG document", () => {
    expect(render(card, "light")).toMatch(
      /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]*>[\s\S]*<\/svg>\n$/,
    );
  });

  it("uses a dark background for the dark theme", () => {
    expect(render(card, "light")).toContain('fill="#ffffff"');
    expect(render(card, "dark")).toContain('fill="#0d1117"');
  });
});

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

/** Reads `variables` from a GraphQL request without trusting its shape. */
const variablesOf = (init?: RequestInit): unknown => {
  const parsed: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
  return typeof parsed === "object" && parsed !== null
    ? Reflect.get(parsed, "variables")
    : undefined;
};

const yearCollection = (commits: number, days: { date: string; contributionCount: number }[]) => ({
  totalCommitContributions: commits,
  totalPullRequestReviewContributions: commits * 2,
  totalPullRequestContributions: commits * 3,
  contributionCalendar: { weeks: [{ contributionDays: days }] },
});

const overview = (contributionYears: unknown) => ({
  data: { viewer: { contributionsCollection: { contributionYears } } },
});

/** Fake GitHub GraphQL endpoint: answers the overview query and 1 query per year. */
const fakeGitHub = (commits2026: unknown = 4) =>
  vi.fn<Fetch>(async (_url, init) => {
    const variables = variablesOf(init);
    if (variables === undefined) return jsonResponse(overview([2026, 2025]));
    const from: unknown =
      typeof variables === "object" && variables !== null ? Reflect.get(variables, "from") : "";
    const collection = String(from).startsWith("2025")
      ? yearCollection(3, [day("2025-12-31", 1)])
      : { ...yearCollection(4, [day("2026-01-01", 2)]), totalCommitContributions: commits2026 };
    return jsonResponse({ data: { viewer: { contributionsCollection: collection } } });
  });

const errorOf = async (promise: Promise<unknown>) =>
  String(await promise.catch((caught: unknown) => caught));

describe("fetchData", () => {
  const now = new Date("2026-12-24T06:17:00Z");

  it("collects per-year data", async () => {
    expect(await fetchData("token", fakeGitHub(), now)).toEqual([
      { year: 2025, commits: 3, reviews: 6, pullRequests: 9, days: [day("2025-12-31", 1)] },
      { year: 2026, commits: 4, reviews: 8, pullRequests: 12, days: [day("2026-01-01", 2)] },
    ]);
  });

  it("sends the token and limits each year query to 1 year, ending the current year now", async () => {
    const fetchFake = fakeGitHub();
    await fetchData("secret-token", fetchFake, now);
    const calls = fetchFake.mock.calls.map(([url, init]) => ({
      url,
      auth: new Headers(init?.headers).get("authorization"),
      variables: variablesOf(init),
    }));
    expect(calls).toEqual([
      { url: "https://api.github.com/graphql", auth: "Bearer secret-token", variables: undefined },
      {
        url: "https://api.github.com/graphql",
        auth: "Bearer secret-token",
        variables: { from: "2025-01-01T00:00:00.000Z", to: "2025-12-31T23:59:59.999Z" },
      },
      {
        url: "https://api.github.com/graphql",
        auth: "Bearer secret-token",
        variables: { from: "2026-01-01T00:00:00.000Z", to: "2026-12-24T06:17:00.000Z" },
      },
    ]);
  });

  it("reports an HTTP error by status only", async () => {
    const fetchFake = vi.fn<Fetch>(async () =>
      jsonResponse({ message: "secret-org/private-repo" }, 401),
    );
    const error = await errorOf(fetchData("token", fetchFake, now));
    expect(error).toContain("HTTP 401");
    expect(error).not.toContain("private-repo");
  });

  it("reports GraphQL errors by type only", async () => {
    const fetchFake = vi.fn<Fetch>(async () =>
      jsonResponse({
        errors: [
          { type: "FORBIDDEN", message: "secret-org/private-repo", path: ["secret-org"] },
          { message: "x" },
          "x",
          { type: "secret-org/private-repo not found" },
        ],
      }),
    );
    const error = await errorOf(fetchData("token", fetchFake, now));
    expect(error).toContain("GitHub API returned errors: FORBIDDEN, UNTYPED, UNTYPED, UNTYPED");
    expect(error).not.toContain("secret-org");
  });

  it.each([
    ["a non-object body", null],
    ["a body without data", {}],
    ["years that are not a list", overview("2026")],
    ["a year that is not a number", overview(["2026"])],
  ])("rejects %s", async (_name, body) => {
    const fetchFake = vi.fn<Fetch>(async () => jsonResponse(body));
    expect(await errorOf(fetchData("token", fetchFake, now))).toContain("unexpected shape");
  });

  it("rejects a count that is not a number", async () => {
    expect(await errorOf(fetchData("token", fakeGitHub("4"), now))).toContain("unexpected shape");
  });

  it("rejects a date that is not a string", async () => {
    const badDay = { date: 20_260_101, contributionCount: 1 };
    const collection = {
      ...yearCollection(1, []),
      contributionCalendar: { weeks: [{ contributionDays: [badDay] }] },
    };
    const fetchFake = vi.fn<Fetch>(async (_url, init) =>
      jsonResponse(
        variablesOf(init) === undefined
          ? overview([2026])
          : { data: { viewer: { contributionsCollection: collection } } },
      ),
    );
    expect(await errorOf(fetchData("token", fetchFake, now))).toContain("unexpected shape");
  });

  it("reports a body that is not JSON without quoting it", async () => {
    const fetchFake = vi.fn<Fetch>(async () => new Response("secret-org/private-repo"));
    const error = await errorOf(fetchData("token", fetchFake, now));
    expect(error).toContain("unexpected shape");
    expect(error).not.toContain("secret-org");
  });
});

/** A history whose last entry is below the fake GitHub's totals. */
const seeded = JSON.stringify([{ pullRequests: 0, reviews: 0, commits: 0 }]);

/** In-memory files plus fake GitHub, clock and env for `main`. */
const fakeDeps = (files: Record<string, string>, env: Record<string, string> = {}) => {
  const written = new Map<string, string>();
  const deps: MainDeps = {
    fetch: fakeGitHub(),
    env: { STATS_TOKEN: "token", ...env },
    now: () => Date.parse("2026-12-24T06:17:00Z"),
    readFile: async (path) => {
      const content = files[path];
      if (content === undefined) throw new Error(`ENOENT: ${path}`);
      return content;
    },
    writeFile: async (path, data) => {
      written.set(path, data);
    },
  };
  return { deps, written };
};

describe("main", () => {
  const previous = { updatedAt: "2026-12-23T06:17:00Z", pullRequests: 20, reviews: 14, commits: 7 };

  it("writes both cards and appends 1 history entry", async () => {
    const { deps, written } = fakeDeps({ "out/stats.json": JSON.stringify([previous]) });
    await main(deps);

    expect([...written.keys()].toSorted()).toEqual([
      "out/stats-dark.svg",
      "out/stats-light.svg",
      "out/stats.json",
    ]);
    expect(written.get("out/stats-light.svg")).toContain("Updated 24 December 2026");
    expect(written.get("out/stats-dark.svg")).toContain("#0d1117");

    const history: unknown = JSON.parse(written.get("out/stats.json") ?? "");
    expect(history).toEqual([
      previous,
      {
        pullRequests: 21,
        reviews: 14,
        commits: 7,
        streak: { current: 2, longest: 2 },
        updatedAt: "2026-12-24T06:17:00.000Z",
        years: [
          { year: 2025, commits: 3, reviews: 6, pullRequests: 9 },
          { year: 2026, commits: 4, reviews: 8, pullRequests: 12 },
        ],
      },
    ]);
  });

  it("fails without writing when a total went down", async () => {
    const { deps, written } = fakeDeps({
      "out/stats.json": JSON.stringify([{ ...previous, commits: 8 }]),
    });
    await expect(main(deps)).rejects.toThrow("Total commits went down since the last run");
    expect(written.size).toBe(0);
  });

  it("fails without writing when the token is missing", async () => {
    const { deps, written } = fakeDeps({ "out/stats.json": seeded }, { STATS_TOKEN: "" });
    await expect(main(deps)).rejects.toThrow(new PublicError("STATS_TOKEN is not set"));
    expect(written.size).toBe(0);
  });

  it.each([
    ["missing", {}, "out/stats.json cannot be read"],
    [
      "not JSON",
      { "out/stats.json": "secret-org/private-repo" },
      "out/stats.json is not valid JSON",
    ],
    ["not a JSON array", { "out/stats.json": "{}" }, "out/stats.json is not a JSON array"],
    ["empty", { "out/stats.json": "[]" }, "out/stats.json needs a last entry"],
  ])("fails without writing when the history is %s", async (_name, files, message) => {
    const { deps, written } = fakeDeps(files);
    const error = await errorOf(main(deps));
    expect(error).toContain(message);
    expect(error).not.toContain("secret-org");
    expect(written.size).toBe(0);
  });
});

describe("error obfuscation", () => {
  const now = new Date("2026-12-24T06:17:00Z");

  it("reports a network failure without its original message", async () => {
    const fetchFake = vi.fn<Fetch>(async () => {
      throw new TypeError("getaddrinfo failed for secret-org/private-repo");
    });
    const error = await errorOf(fetchData("token", fetchFake, now));
    expect(error).toContain("GitHub API request failed: network error");
    expect(error).not.toContain("secret-org");
  });

  it("replaces any unexpected error in main with a generic one and drops the original", async () => {
    const { deps } = fakeDeps({ "out/stats.json": seeded });
    deps.writeFile = async () => {
      throw new Error("EACCES: secret-org/private-repo");
    };
    const error: unknown = await main(deps).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(PublicError);
    expect(String(error)).toContain("Unexpected error");
    expect(String(error)).not.toContain("secret-org");
    expect(error).not.toHaveProperty("cause");
  });

  it("treats non-Error throws as unexpected", () => {
    expect(publicMessage("secret-org/private-repo")).not.toContain("secret-org");
  });
});
