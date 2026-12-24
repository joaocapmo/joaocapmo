# AGENTS.md

This repository builds the stats card on the `joaocapmo` GitHub profile. Read `ARCHITECTURE.md` for the design and `CONTRIBUTING.md` for the process.

## Commands

- Install: `npm ci`
- Test with coverage: `npm test`
- Type-check: `npm run typecheck`
- Lint: `npm run lint`
- Format: `npm run format` (CI runs `npm run format:check`)
- After any change to a `uses:` line in `.github/workflows/`: `gh actions-lock`

Run all 4 checks before you report a change as done.

## Rules

- Work test-first. Write 1 failing test, run it and see it fail, write the least code that passes, then refactor.
- Keep coverage at 100% for lines, branches, functions and statements. CI fails below 100%.
- Never add `v8 ignore`, `c8 ignore` or `istanbul ignore` comments. CI rejects them.
- Keep logic in pure functions. Pass I/O (`fetch`, `env`, clock, files, stdout) as a parameter with a real default, so tests can pass fakes.
- Add no runtime dependencies. The stats workflow runs without `npm ci`.
- Use only TypeScript syntax that Node can strip: no enums, no namespaces, no parameter properties. Import local files with the `.ts` extension.

## Privacy

The repository and its Actions logs are public. Most of the data comes from private Capmo repositories.

- Fetch only contribution totals and the contribution calendar. Never query repository data: names, IDs or lists.
- Throw only `PublicError`, with fixed text plus at most an HTTP status, a GraphQL error `type`, the name of an environment variable or a total, or a file path under `out/`. Never include a response body, error `message` or `path`.
- Wrap every entry point in `obfuscateErrors`. It replaces any other error with a generic message and drops the original, including its `cause`.
- Never print or commit the token.
