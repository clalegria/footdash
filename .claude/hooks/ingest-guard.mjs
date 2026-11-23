// PreToolUse hook for Bash and PowerShell: any ingest that calls a provider
// (`pnpm ingest` without `--local`, or the script run directly) asks the owner
// first, in every permission mode. `pnpm ingest --local` reads no network and
// passes. The owner's rule: no network ingest unless they asked for it.

let raw = "";
for await (const chunk of process.stdin) raw += chunk;
const command = JSON.parse(raw).tool_input?.command ?? "";

const ingest = /\bpnpm\s+(?:run\s+)?ingest\b|scripts[\\/]ingest[\\/]index\.ts/;

// Each command in a chain on its own, so `pnpm ingest --local; pnpm ingest` still asks.
const networkIngest = command
  .split(/[;&|\n]/)
  .some((part) => ingest.test(part) && !/\s--local\b/.test(part));

if (networkIngest) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "ask",
        permissionDecisionReason:
          "This ingest calls ESPN. Only run it if the owner asked for a fetch; " +
          "a config-only change uses `pnpm ingest --local`.",
      },
    }),
  );
}
