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
