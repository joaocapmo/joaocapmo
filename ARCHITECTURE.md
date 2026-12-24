# Architecture

## Overview

A scheduled GitHub Actions workflow runs a TypeScript script every weekday. The script reads the account's contribution data from the GitHub GraphQL API and computes all-time totals. It writes 2 SVG cards (light and dark) and appends 1 entry to `stats.json`. The workflow commits these files to the `output` branch. `README.md` on `main` shows the card from that branch.

`main` holds only code and docs. The bot never pushes to `main`.

## Code map

- `src/stats.ts`: data fetching, calculations, SVG rendering and history updates.
- `src/stats.test.ts`: tests for `src/stats.ts`.
- `.github/workflows/ci.yml`: checks every pull request and every push to `main`.
- `.github/workflows/stats.yml`: the weekday run that updates the `output` branch.
- `.github/workflows/actions.lock`: the commit each action resolves to.
- `.github/dependabot.yml`: weekly updates for npm packages and actions, for releases at least 30 days old.
- `.github/PULL_REQUEST_TEMPLATE.md`: the pull request description template.
- `package.json`, `tsconfig.json`, `vitest.config.ts`, `.oxlintrc.json`, `.oxfmtrc.json`, `.nvmrc`: scripts and tool settings.
- `.npmrc`: npm installs only package versions released at least 30 days ago.

Update this list when you add a file.

## Invariants

- **Pure core, thin I/O shell.** Calculations and rendering are pure functions. Entry functions take their I/O as parameters with real defaults. npm scripts call entry functions directly, so there is no untested entry file.
- **100% coverage.** Every file under `src/` counts, whether a test imports it or not.
- **No repository data at all.** The script fetches only contribution totals and the daily contribution calendar. It never asks for repository names, IDs or lists.
- **No runtime dependencies.** Node runs the `.ts` files directly. The stats workflow skips `npm ci`, so no package code runs next to the secrets.
- **Only safe errors reach the output.** Known failures throw `PublicError` with fixed text. Entry points replace any other error with a generic message, because the Actions logs are public.
- **History is append-only.** If `stats.json` is missing or invalid, the run fails and writes nothing.
- **Totals never go down.** All-time totals only grow, so the run fails if any total is lower than in the last history entry. This is the only sign that the token lost access: GitHub then returns lower numbers without an error. The history starts with totals checked by hand, so a first run cannot set a low baseline.

## Cross-cutting concerns

- **Token:** a classic token with only the `read:user` scope, authorised for Capmo's single sign-on. It can read profile data, including private contribution counts, and cannot read or change any repository. It lives in the `stats` environment, which only `main` can use.
- **Profile setting:** "Include private contributions on my profile" must stay on. Without it, the contribution calendar leaves out private work and the streak drops.
- **A genuine drop:** if a total really goes down, for example after GitHub removes contributions, edit the last entry of `stats.json` on the `output` branch to the new totals.
- **Schedule:** weekdays at 06h17min UTC. GitHub turns off scheduled workflows in public repositories after 60 days without activity, so each run re-enables its own workflow.
- **Actions lockfile:** every action resolves to the commit recorded in `actions.lock`. CI verifies it.
