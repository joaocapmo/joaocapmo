# Contributing

## Setup

1. Install Node 26. The version is in `.nvmrc`.
2. Run `npm ci`.
3. To change workflows, install the lockfile tool: `gh extension install github/gh-actions-lock`.

## Test-driven development

Every change starts with a test.

1. Write 1 test for the next small behaviour.
2. Run `npm test` and check that it fails for the reason you expect.
3. Write the least code that makes it pass.
4. Refactor while the tests stay green.

Coverage must stay at 100% for lines, branches, functions and statements. CI fails below that. Coverage escape comments (`v8 ignore`, `c8 ignore`, `istanbul ignore`) are not allowed. If code is hard to test, change the design: move the logic into a pure function and pass I/O in as a parameter.

## Checks

Run these before you open a pull request. CI runs the same ones.

```sh
npm run format:check
npm run lint
npm run typecheck
npm test
```

`npm run format` fixes formatting.

## Workflows and the Actions lockfile

`.github/workflows/actions.lock` records the exact commit of every action. After you add a workflow or change any `uses:` line, run `gh actions-lock` and commit the result. CI fails if the lockfile is out of date. Dependabot updates the lockfile in its own pull requests.

## Set up the token and environment

The stats workflow needs these once:

1. In your profile settings, turn on "Include private contributions on my profile".
2. Create a classic personal access token with only the `read:user` scope. Authorise it for Capmo's single sign-on.
3. Create the environment `stats`. Limit its deployment branches to `main`.
4. Add the token to that environment as the secret `STATS_TOKEN`:

   ```sh
   gh secret set STATS_TOKEN --env stats
   ```

## Create the `output` branch

The stats workflow reads `stats.json` from the `output` branch. Each run fails if a total is lower than in the last entry, so the history must start with totals you checked by hand. Otherwise a first run with a weak token would set a low baseline.

1. Get the all-time totals with the `STATS_TOKEN` token. `read -rs` keeps the token out of your shell history.

   ```sh
   read -rs GH_TOKEN && export GH_TOKEN
   Q='query($f:DateTime!,$t:DateTime!){viewer{contributionsCollection(from:$f,to:$t){
     pullRequests:totalPullRequestContributions
     reviews:totalPullRequestReviewContributions
     commits:totalCommitContributions}}}'
   for y in $(gh api graphql -f query='{viewer{contributionsCollection{contributionYears}}}' \
     --jq '.data.viewer.contributionsCollection.contributionYears[]'); do
     gh api graphql -F f="$y-01-01T00:00:00Z" -F t="$y-12-31T23:59:59Z" -f query="$Q" \
       --jq '.data.viewer.contributionsCollection'
   done | jq -s '[{
     pullRequests: (map(.pullRequests) | add),
     reviews: (map(.reviews) | add),
     commits: (map(.commits) | add)
   }]' > /tmp/stats-seed.json
   unset GH_TOKEN Q
   cat /tmp/stats-seed.json
   ```

2. Compare the totals with your profile's contribution graph. Every number must include your private work.
3. Create the branch with that file as the first entry:

   ```sh
   git switch --orphan output
   cp /tmp/stats-seed.json stats.json
   git add stats.json
   git commit --message "chore: start the stats history"
   git push --set-upstream origin output
   git switch main
   ```

4. Add a ruleset for `output` that blocks deletion and force pushes.
5. Run the stats workflow once, so the card exists: `gh workflow run stats.yml`.

## Commits, branches and pull requests

- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/), for example `feat: add weekday streak`.
- Branch names: `<type>-<author>-<description>`, for example `feat-joaocapmo-weekday-streak`.
- Keep pull requests small: 1 behaviour or 1 concern each.
- `main` requires a pull request with 1 approval, a passing `check` job from CI, a squash merge, linear history and signed commits. Repository admins can bypass these rules.
- `output` blocks deletion and force pushes. Only the stats workflow pushes to it.
