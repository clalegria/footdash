import { createRootRoute, Outlet } from "@tanstack/react-router";
import { LangProvider } from "../components/LangProvider.js";

/** The layout every page renders inside: just the language context; the page draws its own header. */
export const Route = createRootRoute({ component: RootLayout });

function RootLayout() {
  return (
    <LangProvider>
      <Outlet />
    </LangProvider>
  );
}
