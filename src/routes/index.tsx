import { createFileRoute } from "@tanstack/react-router";

/** Home, "This week": last 7 days' results and next 7 days' fixtures (phase 1). */
export const Route = createFileRoute("/")({ component: ThisWeek });

function ThisWeek() {
  return (
    <section>
      <h1 className="text-lg font-bold">This week</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        No data yet. Run <code className="font-mono">pnpm ingest</code> to fill{" "}
        <code className="font-mono">public/data/</code>.
      </p>
    </section>
  );
}
