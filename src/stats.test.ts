import { describe, expect, it, vi } from "vitest";
import {
  type Card,
  checkAccess,
  fetchData,
  main,
  type MainDeps,
  PublicError,
  publicMessage,
  mergeRate,
  render,
  repoKey,
  streaks,
  summarize,
  type Fetch,
  type YearData,
} from "./stats.ts";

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

const year = (overrides: Partial<YearData>): YearData => ({
  year: 2026,
  commits: 0,
  reviews: 0,
  restricted: 0,
  repositoryIds: [],
  days: [],
  ...overrides,
});

describe("summarize", () => {
  it("sums commits and reviews over all years", () => {
    const years = [year({ year: 2025, commits: 10, reviews: 4 }), year({ commits: 5, reviews: 1 })];
    expect(summarize(years)).toMatchObject({ commits: 15, reviews: 5 });
  });

  it("counts each repository once across years", () => {
    const years = [
      year({ year: 2025, repositoryIds: ["R_a", "R_b"] }),
      year({ repositoryIds: ["R_b", "R_c"] }),
    ];
    expect(summarize(years).repositories).toBe(3);
  });

  it("computes the streak over the days of all years", () => {
    const years = [
      year({ year: 2025, days: [day("2025-12-31", 1)] }),
      year({ days: [day("2026-01-01", 1), day("2026-01-02", 1)] }),
    ];
    expect(summarize(years).streak).toEqual({ current: 3, longest: 3 });
  });
});

describe("checkAccess", () => {
  it("accepts years with no restricted contributions", () => {
    expect(() => checkAccess([year({ restricted: 0 })], {})).not.toThrow();
  });

  it("accepts a restricted count within the year's baseline", () => {
    expect(() => checkAccess([year({ year: 2024, restricted: 3 })], { 2024: 3 })).not.toThrow();
  });

  it("rejects a restricted count above the year's baseline", () => {
    expect(() => checkAccess([year({ year: 2024, restricted: 4 })], { 2024: 3 })).toThrow(
      "Token cannot read all private contributions for 2024",
    );
  });

  it("treats a year without a baseline as 0 allowed", () => {
    expect(() => checkAccess([year({ restricted: 1 })], { 2024: 5 })).toThrow("for 2026");
  });
});

describe("repoKey", () => {
  it("returns the first 12 hex characters of the HMAC-SHA256 of the repository ID", () => {
    expect(repoKey("test-key", "R_kgDOabc")).toBe("06db7709f7c7");
  });

  it("gives different keys for different secrets", () => {
    expect(repoKey("other-key", "R_kgDOabc")).not.toBe(repoKey("test-key", "R_kgDOabc"));
  });
});

describe("render", () => {
  const card: Card = {
    prsOpened: 1234,
    prsMerged: 1100,
    mergeRate: 0.9567,
    reviews: 2345,
    commits: 5678,
    repositories: 42,
    streak: { current: 12, longest: 45 },
    updatedAt: "2026-12-24T06:17:00Z",
  };

  it("shows every number with thousands separators", () => {
    const svg = render(card, "light");
    for (const text of ["1,234", "1,100", "2,345", "5,678", ">42<", ">12<", "best 45"]) {
      expect(svg).toContain(text);
    }
  });

  it("shows the merge rate as a whole percentage", () => {
    expect(render(card, "light")).toContain("96% merged");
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
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Reads `variables` from a GraphQL request without trusting its shape. */
const variablesOf = (init?: RequestInit): unknown => {
  const parsed: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
  return typeof parsed === "object" && parsed !== null
    ? Reflect.get(parsed, "variables")
    : undefined;
};

const repo = (id: unknown) => ({ repository: { id } });

const yearCollection = (
  commits: number,
  ids: unknown[],
  days: { date: string; contributionCount: number }[],
) => ({
  totalCommitContributions: commits,
  totalPullRequestReviewContributions: commits * 2,
  restrictedContributionsCount: 0,
  commitContributionsByRepository: ids.map(repo),
  pullRequestContributionsByRepository: [],
  pullRequestReviewContributionsByRepository: ids.slice(0, 1).map(repo),
  issueContributionsByRepository: [],
  contributionCalendar: { weeks: [{ contributionDays: days }] },
});

const overview = (contributionYears: unknown) => ({
  data: {
    viewer: {
      opened: { totalCount: 10 },
      merged: { totalCount: 8 },
      closed: { totalCount: 1 },
      contributionsCollection: { contributionYears },
    },
  },
});

/** Fake GitHub GraphQL endpoint: answers the overview query and 1 query per year. */
const fakeGitHub = (repositoryIds2026: unknown[] = ["R_a", "R_b"]) =>
  vi.fn<Fetch>(async (_url, init) => {
    const variables = variablesOf(init);
    if (variables === undefined) return jsonResponse(overview([2026, 2025]));
    const from: unknown =
      typeof variables === "object" && variables !== null ? Reflect.get(variables, "from") : "";
    const collection = String(from).startsWith("2025")
      ? yearCollection(3, ["R_a"], [day("2025-12-31", 1)])
      : yearCollection(4, repositoryIds2026, [day("2026-01-01", 2)]);
    return jsonResponse({ data: { viewer: { contributionsCollection: collection } } });
  });

const errorOf = async (promise: Promise<unknown>) =>
  String(await promise.catch((caught: unknown) => caught));

describe("fetchData", () => {
  const now = new Date("2026-12-24T06:17:00Z");

  it("collects PR counts and per-year data", async () => {
    const data = await fetchData("token", fakeGitHub(), now);
    expect(data).toEqual({
      prsOpened: 10,
      prsMerged: 8,
      prsClosed: 1,
      years: [
        {
          year: 2025,
          commits: 3,
          reviews: 6,
          restricted: 0,
          repositoryIds: ["R_a", "R_a"],
          days: [day("2025-12-31", 1)],
        },
        {
          year: 2026,
          commits: 4,
          reviews: 8,
          restricted: 0,
          repositoryIds: ["R_a", "R_b", "R_a"],
          days: [day("2026-01-01", 2)],
        },
      ],
    });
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

  it("rejects a repository ID that is not a string", async () => {
    expect(await errorOf(fetchData("token", fakeGitHub([42]), now))).toContain("unexpected shape");
  });

  it("reports a body that is not JSON without quoting it", async () => {
    const fetchFake = vi.fn<Fetch>(async () => new Response("secret-org/private-repo"));
    const error = await errorOf(fetchData("token", fetchFake, now));
    expect(error).toContain("unexpected shape");
    expect(error).not.toContain("secret-org");
  });

  it("rejects a full repository list, because it can be cut off", async () => {
    const ids = Array.from({ length: 100 }, (_, index) => `R_${index}`);
    expect(await errorOf(fetchData("token", fakeGitHub(ids), now))).toContain(
      "GitHub API returned 100 repositories for 2026",
    );
  });
});

/** In-memory files plus fake GitHub, clock and env for `main`. */
const fakeDeps = (files: Record<string, string>, env: Record<string, string> = {}) => {
  const written = new Map<string, string>();
  const deps: MainDeps = {
    fetch: fakeGitHub(),
    env: { STATS_TOKEN: "token", STATS_HASH_KEY: "test-key", ...env },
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
  const previous = { updatedAt: "2026-12-23T06:17:00Z" };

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
        prsOpened: 10,
        prsMerged: 8,
        mergeRate: 8 / 9,
        reviews: 14,
        commits: 7,
        repositories: 2,
        streak: { current: 2, longest: 2 },
        updatedAt: "2026-12-24T06:17:00.000Z",
        years: [
          {
            year: 2025,
            commits: 3,
            reviews: 6,
            restricted: 0,
            repositories: [repoKey("test-key", "R_a")],
          },
          {
            year: 2026,
            commits: 4,
            reviews: 8,
            restricted: 0,
            repositories: [repoKey("test-key", "R_a"), repoKey("test-key", "R_b")].toSorted(),
          },
        ],
      },
    ]);
  });

  it("never writes repository IDs to the history", async () => {
    const { deps, written } = fakeDeps({ "out/stats.json": "[]" });
    await main(deps);
    expect(written.get("out/stats.json")).not.toMatch(/R_a|R_b/);
  });

  it.each([
    ["the token is missing", { STATS_TOKEN: "" }, "STATS_TOKEN is not set"],
    ["the hash key is missing", { STATS_HASH_KEY: "" }, "STATS_HASH_KEY is not set"],
  ])("fails without writing when %s", async (_name, env, message) => {
    const { deps, written } = fakeDeps({ "out/stats.json": "[]" }, env);
    await expect(main(deps)).rejects.toThrow(message);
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
  ])("fails without writing when the history is %s", async (_name, files, message) => {
    const { deps, written } = fakeDeps(files);
    const error = await errorOf(main(deps));
    expect(error).toContain(message);
    expect(error).not.toContain("secret-org");
    expect(written.size).toBe(0);
  });

  it("fails without writing when the token cannot read all private contributions", async () => {
    const { deps, written } = fakeDeps({ "out/stats.json": "[]" });
    deps.fetch = vi.fn<Fetch>(async (url, init) => {
      const response = await fakeGitHub()(url, init);
      const body: unknown = await response.json();
      const text = JSON.stringify(body).replace(
        '"restrictedContributionsCount":0',
        '"restrictedContributionsCount":1',
      );
      return new Response(text, { status: 200 });
    });
    await expect(main(deps)).rejects.toThrow("Token cannot read all private contributions");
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
    const { deps } = fakeDeps({ "out/stats.json": "[]" });
    deps.writeFile = async () => {
      throw new Error("EACCES: secret-org/private-repo");
    };
    const error: unknown = await main(deps).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(PublicError);
    expect(String(error)).toContain("Unexpected error");
    expect(String(error)).not.toContain("secret-org");
    expect(error).not.toHaveProperty("cause");
  });

  it("keeps known safe messages", async () => {
    const { deps } = fakeDeps({ "out/stats.json": "[]" }, { STATS_TOKEN: "" });
    await expect(main(deps)).rejects.toThrow(new PublicError("STATS_TOKEN is not set"));
  });

  it("treats non-Error throws as unexpected", () => {
    expect(publicMessage("secret-org/private-repo")).not.toContain("secret-org");
  });
});
