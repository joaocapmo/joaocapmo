import { createHmac } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

/**
 * An error whose message is fixed text and safe to print in public logs.
 * Every other error is replaced at the entry points, because its message can contain private data.
 */
export class PublicError extends Error {
  override name = "PublicError";
}

const UNEXPECTED = "Unexpected error. Details are hidden to protect private data.";

export function publicMessage(error: unknown): string {
  return error instanceof PublicError ? error.message : UNEXPECTED;
}

/** Runs an entry point so that only `PublicError` messages can reach the output. The original error is dropped. */
export async function obfuscateErrors(task: () => Promise<void>): Promise<void> {
  try {
    await task();
  } catch (error: unknown) {
    throw new PublicError(publicMessage(error));
  }
}

/** Share of finished PRs that were merged. Open PRs are not counted. */
export function mergeRate(merged: number, closedUnmerged: number): number {
  const finished = merged + closedUnmerged;
  return finished === 0 ? 0 : merged / finished;
}

export interface ContributionDay {
  date: string;
  contributionCount: number;
}

export interface Streaks {
  current: number;
  longest: number;
}

const isWeekday = (date: string) => {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return weekday !== 0 && weekday !== 6;
};

/**
 * Weekday contribution streaks. Weekends neither extend nor break a streak.
 * The last day in `days` is today; a today without contributions yet does not end the current streak.
 */
export function streaks(days: ContributionDay[]): Streaks {
  // Year queries overlap on their boundary day, so the same date can arrive twice.
  // Keep the highest count: the query whose range covers less of that day reports fewer.
  const counts = new Map<string, number>();
  for (const { date, contributionCount } of days) {
    counts.set(date, Math.max(counts.get(date) ?? 0, contributionCount));
  }
  const byDate = [...counts];
  byDate.sort(([a], [b]) => a.localeCompare(b));
  const weekdays = byDate.filter(([date]) => isWeekday(date));
  const lastWeekday = weekdays.at(-1);
  if (lastWeekday && lastWeekday === byDate.at(-1) && lastWeekday[1] === 0) weekdays.pop();

  let longest = 0;
  let run = 0;
  for (const [, count] of weekdays) {
    run = count > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  return { current: run, longest };
}

/** Contribution data for 1 calendar year, as fetched from GitHub. */
export interface YearData {
  year: number;
  commits: number;
  reviews: number;
  /** Contributions the token cannot read. */
  restricted: number;
  repositoryIds: string[];
  days: ContributionDay[];
}

export interface Summary {
  commits: number;
  reviews: number;
  repositories: number;
  streak: Streaks;
}

export function summarize(years: YearData[]): Summary {
  return {
    commits: years.reduce((sum, y) => sum + y.commits, 0),
    reviews: years.reduce((sum, y) => sum + y.reviews, 0),
    repositories: new Set(years.flatMap((y) => y.repositoryIds)).size,
    streak: streaks(years.flatMap((y) => y.days)),
  };
}

/**
 * Allowed `restrictedContributionsCount` per year: private work the token legitimately
 * cannot read, such as repositories the account lost access to. Set from the token spike.
 */
export const RESTRICTED_BASELINE: Readonly<Record<number, number>> = {};

/** Throws when the token sees less private work than expected, so a run never publishes low numbers. */
export function checkAccess(
  years: YearData[],
  baseline: Readonly<Record<number, number>> = RESTRICTED_BASELINE,
): void {
  for (const { year, restricted } of years) {
    if (restricted > (baseline[year] ?? 0)) {
      throw new PublicError(`Token cannot read all private contributions for ${year}`);
    }
  }
}

/** Stable, anonymous repository identifier. Only someone with the secret can link it to a repository. */
export function repoKey(secret: string, repositoryId: string): string {
  return createHmac("sha256", secret).update(repositoryId).digest("hex").slice(0, 12);
}

/** Everything the card shows. */
export interface Card {
  prsOpened: number;
  prsMerged: number;
  /** 0 to 1. */
  mergeRate: number;
  reviews: number;
  commits: number;
  repositories: number;
  streak: Streaks;
  /** ISO 8601 UTC. */
  updatedAt: string;
}

export type Theme = "light" | "dark";

// GitHub Primer colours, so the card matches the profile page.
const palettes = {
  light: {
    background: "#ffffff",
    border: "#d0d7de",
    accent: "#0969da",
    text: "#1f2328",
    muted: "#59636e",
  },
  dark: {
    background: "#0d1117",
    border: "#30363d",
    accent: "#4493f8",
    text: "#e6edf3",
    muted: "#9198a1",
  },
} as const;

const numberFormat = new Intl.NumberFormat("en-GB");
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const formatNumber = (value: number) => numberFormat.format(value);

export function render(card: Card, theme: Theme): string {
  const colours = palettes[theme];
  const cells = [
    [formatNumber(card.prsOpened), "PRs opened"],
    [formatNumber(card.prsMerged), `PRs · ${Math.round(card.mergeRate * 100)}% merged`],
    [formatNumber(card.reviews), "reviews"],
    [formatNumber(card.commits), "commits"],
    [formatNumber(card.repositories), "repositories"],
    [
      formatNumber(card.streak.current),
      `weekday streak · best ${formatNumber(card.streak.longest)}`,
    ],
  ];
  const stats = cells
    .map(([value, label], index) => {
      const x = 90 + (index % 3) * 180;
      const y = 62 + Math.floor(index / 3) * 70;
      return (
        `  <text x="${x}" y="${y}" class="value">${value}</text>\n` +
        `  <text x="${x}" y="${y + 20}" class="label">${label}</text>\n`
      );
    })
    .join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="200" viewBox="0 0 540 200" role="img" aria-label="GitHub stats">\n` +
    `  <style>text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;text-anchor:middle}` +
    `.value{font-size:28px;font-weight:600;fill:${colours.accent}}.label{font-size:12px;fill:${colours.text}}` +
    `.footer{font-size:10px;fill:${colours.muted}}</style>\n` +
    `  <rect x="0.5" y="0.5" width="539" height="199" rx="6" fill="${colours.background}" stroke="${colours.border}"/>\n` +
    stats +
    `  <text x="270" y="186" class="footer">Updated ${dateFormat.format(new Date(card.updatedAt))}</text>\n` +
    `</svg>\n`
  );
}

export type Fetch = typeof fetch;

export interface FetchedData {
  prsOpened: number;
  prsMerged: number;
  /** Closed without being merged. */
  prsClosed: number;
  years: YearData[];
}

const OVERVIEW_QUERY = `query {
  viewer {
    opened: pullRequests { totalCount }
    merged: pullRequests(states: MERGED) { totalCount }
    closed: pullRequests(states: CLOSED) { totalCount }
    contributionsCollection { contributionYears }
  }
}`;

// Selects repository IDs only: names of private repositories must never reach this process.
const YEAR_QUERY = `query ($from: DateTime!, $to: DateTime!) {
  viewer {
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions
      totalPullRequestReviewContributions
      restrictedContributionsCount
      commitContributionsByRepository(maxRepositories: 100) { repository { id } }
      pullRequestContributionsByRepository(maxRepositories: 100) { repository { id } }
      pullRequestReviewContributionsByRepository(maxRepositories: 100) { repository { id } }
      issueContributionsByRepository(maxRepositories: 100) { repository { id } }
      contributionCalendar { weeks { contributionDays { date contributionCount } } }
    }
  }
}`;

const shapeError = () => new PublicError("GitHub API response has an unexpected shape");

/** Walks `path` into an untyped value, so a changed API fails loudly instead of producing wrong numbers. */
function at(value: unknown, ...path: string[]): unknown {
  return path.reduce<unknown>((current, key) => {
    if (typeof current !== "object" || current === null || !(key in current)) throw shapeError();
    return Reflect.get(current, key);
  }, value);
}

function numberAt(value: unknown, ...path: string[]): number {
  const found = at(value, ...path);
  if (typeof found !== "number") throw shapeError();
  return found;
}

function stringAt(value: unknown, ...path: string[]): string {
  const found = at(value, ...path);
  if (typeof found !== "string") throw shapeError();
  return found;
}

function arrayAt(value: unknown, ...path: string[]): unknown[] {
  const found = at(value, ...path);
  if (!Array.isArray(found)) throw shapeError();
  return found;
}

/** Errors carry only the HTTP status or GraphQL error types: messages and paths can name private repositories. */
async function graphql(
  fetchFn: Fetch,
  token: string,
  query: string,
  variables?: object,
): Promise<unknown> {
  const response = await fetchFn("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "user-agent": "joaocapmo-stats",
    },
    body: JSON.stringify({ query, variables }),
  }).catch(() => {
    throw new PublicError("GitHub API request failed: network error");
  });
  if (!response.ok) throw new PublicError(`GitHub API request failed: HTTP ${response.status}`);
  // A JSON parse error quotes part of the body, so replace it with fixed text.
  const body: unknown = await response.json().catch(() => {
    throw shapeError();
  });
  const errors =
    typeof body === "object" && body !== null ? Reflect.get(body, "errors") : undefined;
  if (Array.isArray(errors)) {
    const types = errors.map((error: unknown) => {
      const type =
        typeof error === "object" && error !== null ? Reflect.get(error, "type") : undefined;
      // GitHub error types are fixed codes such as FORBIDDEN; anything else could carry private text.
      return typeof type === "string" && /^[A-Z_]+$/.test(type) ? type : "UNTYPED";
    });
    throw new PublicError(`GitHub API returned errors: ${types.join(", ")}`);
  }
  return at(body, "data", "viewer");
}

const BY_REPOSITORY = [
  "commitContributionsByRepository",
  "pullRequestContributionsByRepository",
  "pullRequestReviewContributionsByRepository",
  "issueContributionsByRepository",
];

/** Matches `maxRepositories` in `YEAR_QUERY`. */
const MAX_REPOSITORIES = 100;

function parseYear(year: number, collection: unknown): YearData {
  return {
    year,
    commits: numberAt(collection, "totalCommitContributions"),
    reviews: numberAt(collection, "totalPullRequestReviewContributions"),
    restricted: numberAt(collection, "restrictedContributionsCount"),
    repositoryIds: BY_REPOSITORY.flatMap((field) => {
      const entries = arrayAt(collection, field);
      // A full list can be cut off, so the repository count would be too low.
      if (entries.length >= MAX_REPOSITORIES) {
        throw new PublicError(`GitHub API returned ${MAX_REPOSITORIES} repositories for ${year}`);
      }
      return entries.map((entry) => stringAt(entry, "repository", "id"));
    }),
    days: arrayAt(collection, "contributionCalendar", "weeks").flatMap((week) =>
      arrayAt(week, "contributionDays").map((day) => ({
        date: stringAt(day, "date"),
        contributionCount: numberAt(day, "contributionCount"),
      })),
    ),
  };
}

export async function fetchData(token: string, fetchFn: Fetch, now: Date): Promise<FetchedData> {
  const viewer = await graphql(fetchFn, token, OVERVIEW_QUERY);
  const yearNumbers = arrayAt(viewer, "contributionsCollection", "contributionYears")
    .map((year) => numberAt({ year }, "year"))
    .toSorted((a, b) => a - b);
  const years: YearData[] = [];
  for (const year of yearNumbers) {
    const end = new Date(Date.UTC(year + 1, 0, 1) - 1);
    const variables = {
      from: new Date(Date.UTC(year, 0, 1)).toISOString(),
      to: (end < now ? end : now).toISOString(),
    };
    const yearViewer = await graphql(fetchFn, token, YEAR_QUERY, variables);
    years.push(parseYear(year, at(yearViewer, "contributionsCollection")));
  }
  return {
    prsOpened: numberAt(viewer, "opened", "totalCount"),
    prsMerged: numberAt(viewer, "merged", "totalCount"),
    prsClosed: numberAt(viewer, "closed", "totalCount"),
    years,
  };
}

/** I/O for `main`. Tests pass fakes; the defaults are the real thing. */
export interface MainDeps {
  fetch: Fetch;
  env: Record<string, string | undefined>;
  /** Milliseconds since the epoch. */
  now: () => number;
  readFile: (path: string, encoding: "utf8") => Promise<string>;
  writeFile: (path: string, data: string) => Promise<void>;
}

// Plain references, not wrappers: wrappers would be functions no test can run.
const realDeps: MainDeps = { fetch, env: process.env, now: Date.now, readFile, writeFile };

const HISTORY_PATH = "out/stats.json";

export function requireEnv(env: MainDeps["env"], name: string): string {
  const value = env[name];
  if (!value) throw new PublicError(`${name} is not set`);
  return value;
}

/** Writes both cards and appends 1 entry to the history. Writes nothing if any step fails. */
export async function main(deps: MainDeps = realDeps): Promise<void> {
  await obfuscateErrors(() => update(deps));
}

async function update(deps: MainDeps): Promise<void> {
  const token = requireEnv(deps.env, "STATS_TOKEN");
  const hashKey = requireEnv(deps.env, "STATS_HASH_KEY");
  const text = await deps.readFile(HISTORY_PATH, "utf8").catch(() => {
    throw new PublicError(`${HISTORY_PATH} cannot be read`);
  });
  let history: unknown;
  try {
    history = JSON.parse(text);
  } catch {
    throw new PublicError(`${HISTORY_PATH} is not valid JSON`);
  }
  if (!Array.isArray(history)) throw new PublicError(`${HISTORY_PATH} is not a JSON array`);

  const now = new Date(deps.now());
  const data = await fetchData(token, deps.fetch, now);
  checkAccess(data.years);
  const summary = summarize(data.years);
  const card: Card = {
    prsOpened: data.prsOpened,
    prsMerged: data.prsMerged,
    mergeRate: mergeRate(data.prsMerged, data.prsClosed),
    ...summary,
    updatedAt: now.toISOString(),
  };
  const entry = {
    ...card,
    years: data.years.map(({ year, commits, reviews, restricted, repositoryIds }) => ({
      year,
      commits,
      reviews,
      restricted,
      repositories: [...new Set(repositoryIds)].map((id) => repoKey(hashKey, id)).toSorted(),
    })),
  };

  await deps.writeFile("out/stats-light.svg", render(card, "light"));
  await deps.writeFile("out/stats-dark.svg", render(card, "dark"));
  await deps.writeFile(HISTORY_PATH, `${JSON.stringify([...history, entry], null, 2)}\n`);
}
