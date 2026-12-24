# Architecture

## Overview

A scheduled GitHub Actions workflow runs a TypeScript script every weekday. The script reads the account's contribution data from the GitHub GraphQL API and computes all-time totals. It writes 2 SVG cards (light and dark) and appends 1 entry to `stats.json`. The workflow commits these files to the `output` branch. `README.md` on `main` shows the card from that branch.

`main` holds only code and docs. The bot never pushes to `main`.

## Code map

- `src/stats.ts`: data fetching, calculations, SVG rendering and history updates.
- `src/stats.test.ts`: tests for `src/stats.ts`.
- `src/repo-key.ts`: local tool that maps repository keys back to names.
- `src/repo-key.test.ts`: tests for `src/repo-key.ts`.
- `.github/workflows/ci.yml`: checks every pull request and every push to `main`.
- `.github/workflows/stats.yml`: the weekday run that updates the `output` branch.
- `.github/workflows/actions.lock`: the commit each action resolves to.

Update this list when you add a file.

## Invariants

- **Pure core, thin I/O shell.** Calculations and rendering are pure functions. Entry functions take their I/O as parameters with real defaults. npm scripts call entry functions directly, so there is no untested entry file.
- **100% coverage.** Every file under `src/` counts, whether a test imports it or not.
- **No repository names leave the script.** The API query selects only repository IDs. `stats.json` stores repository keys: an HMAC of the repository ID with a secret key.
- **No runtime dependencies.** Node runs the `.ts` files directly. The stats workflow skips `npm ci`, so no package code runs next to the secrets.
- **Only safe errors reach the output.** Known failures throw `PublicError` with fixed text. Entry points replace any other error with a generic message, because the Actions logs are public.
- **History is append-only.** If `stats.json` is missing or invalid, the run fails and writes nothing.

## Cross-cutting concerns

- **Token:** a read-only, fine-grained token for the Capmo organisation. It lives in the `stats` environment, which only `main` can use.
- **Access check:** if the token cannot read some private work, GitHub reports it in `restrictedContributionsCount`. The run fails when that count is above the allowed baseline for any year. GitHub reports a count above 0 only when the profile setting "Include private contributions on my profile" is on. Keep it on: with it off, the check always passes.
- **Schedule:** weekdays at 06h17min UTC. GitHub turns off scheduled workflows in public repositories after 60 days without activity, so each run re-enables its own workflow.
- **Actions lockfile:** every action resolves to the commit recorded in `actions.lock`. CI verifies it.
