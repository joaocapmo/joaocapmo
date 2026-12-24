/** Share of finished PRs that were merged. Open PRs are not counted. */
export function mergeRate(merged: number, closedUnmerged: number): number {
  const finished = merged + closedUnmerged;
  return finished === 0 ? 0 : merged / finished;
}
