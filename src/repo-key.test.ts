import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { repoKeyCli } from "./repo-key.ts";
import { repoKey } from "./stats.ts";

const run = async (input: string, env: Record<string, string> = { STATS_HASH_KEY: "test-key" }) => {
  let output = "";
  await repoKeyCli({
    stdin: Readable.from([input]),
    stdout: {
      write: (chunk: string) => {
        output += chunk;
        return true;
      },
    },
    env,
  });
  return output;
};

describe("repoKeyCli", () => {
  it("prints the key next to each repository name", async () => {
    const output = await run("R_a capmo/alpha\nR_b capmo/beta\n");
    expect(output).toBe(
      `${repoKey("test-key", "R_a")} capmo/alpha\n${repoKey("test-key", "R_b")} capmo/beta\n`,
    );
  });

  it("skips blank lines", async () => {
    expect(await run("\n  \nR_a capmo/alpha")).toBe(`${repoKey("test-key", "R_a")} capmo/alpha\n`);
  });

  it("fails when the hash key is missing", async () => {
    await expect(run("R_a capmo/alpha", {})).rejects.toThrow("STATS_HASH_KEY is not set");
  });

  it("replaces an unexpected error with a generic one", async () => {
    const error: unknown = await repoKeyCli({
      stdin: Readable.from(["R_a capmo/alpha"]),
      stdout: {
        write: () => {
          throw new Error("EPIPE capmo/alpha");
        },
      },
      env: { STATS_HASH_KEY: "test-key" },
    }).catch((caught: unknown) => caught);
    expect(String(error)).toContain("Unexpected error");
    expect(String(error)).not.toContain("capmo/alpha");
  });
});
