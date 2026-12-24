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

## Replace the token

The stats workflow reads `STATS_TOKEN` from the `stats` environment. Replace it before it expires, or when a run fails with "went down since the last run".

1. Create a classic personal access token with only the `read:user` scope.
2. Authorise it for Capmo's single sign-on. Without this, the token sees only public work and the next run fails.
3. Store it:

   ```sh
   gh secret set STATS_TOKEN --env stats
   ```

4. Run the stats workflow to check it: `gh workflow run stats.yml`.

## Commits, branches and pull requests

- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/), for example `feat: add weekday streak`.
- Branch names: `<type>-<author>-<description>`, for example `feat-joaocapmo-weekday-streak`.
- Keep pull requests small: 1 behaviour or 1 concern each.
- `main` requires a pull request with 1 approval, a passing `check` job from CI, a squash merge, linear history and signed commits. Repository admins can bypass these rules.
- `output` blocks deletion and force pushes. Only the stats workflow pushes to it.
