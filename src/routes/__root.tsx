import { createRootRoute, Link, Outlet } from "@tanstack/react-router";

/** The layout every page renders inside: the top nav and the page itself. */
export const Route = createRootRoute({ component: RootLayout });

function RootLayout() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col">
      <header className="flex items-baseline gap-4 border-b border-border bg-card-header px-4 py-3">
        <span className="font-bold tracking-tight">footdash</span>
        <nav className="flex gap-3 text-sm text-muted-foreground">
          <Link to="/" className="[&.active]:text-foreground">
            This week
          </Link>
        </nav>
      </header>
      <main className="flex-1 px-4 py-4">
        <Outlet />
      </main>
    </div>
  );
}
