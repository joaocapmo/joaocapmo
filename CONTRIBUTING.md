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

## Identify a repository in `stats.json`

`stats.json` stores each repository as a 12-character key, not a name. To match keys to names, run this locally with the hash key:

```sh
gh api graphql --paginate -f query='
  query($endCursor: String) {
    viewer {
      repositories(first: 100, after: $endCursor, affiliations: [OWNER, COLLABORATOR, ORGANIZATION_MEMBER]) {
        pageInfo { hasNextPage endCursor }
        nodes { id nameWithOwner }
      }
    }
  }' --jq '.data.viewer.repositories.nodes[] | "\(.id) \(.nameWithOwner)"' \
  | STATS_HASH_KEY=<key> npm run -s repo-key
```

The output contains private repository names. Keep it on your machine.

## Commits, branches and pull requests

- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/), for example `feat: add weekday streak`.
- Branch names: `<type>-<author>-<description>`, for example `feat-joaocapmo-weekday-streak`.
- Keep pull requests small: 1 behaviour or 1 concern each.
- `main` requires a pull request, linear history and signed commits.
