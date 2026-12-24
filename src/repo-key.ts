import { text } from "node:stream/consumers";
import { obfuscateErrors, repoKey, requireEnv } from "./stats.ts";

/** I/O for `repoKeyCli`. Tests pass fakes; the defaults are the real thing. */
export interface RepoKeyDeps {
  stdin: AsyncIterable<unknown>;
  stdout: { write: (chunk: string) => unknown };
  env: Record<string, string | undefined>;
}

const realDeps: RepoKeyDeps = { stdin: process.stdin, stdout: process.stdout, env: process.env };

/**
 * Reads `<repository node ID> <name>` lines and prints `<key> <name>`, to match the keys in
 * `stats.json` to repositories. Run locally only: the output contains private repository names.
 */
export async function repoKeyCli(deps: RepoKeyDeps = realDeps): Promise<void> {
  await obfuscateErrors(() => printKeys(deps));
}

async function printKeys(deps: RepoKeyDeps): Promise<void> {
  const hashKey = requireEnv(deps.env, "STATS_HASH_KEY");
  for (const line of (await text(deps.stdin)).split("\n")) {
    const [id, ...name] = line.trim().split(/\s+/);
    if (id) deps.stdout.write(`${repoKey(hashKey, id)} ${name.join(" ")}\n`);
  }
}
