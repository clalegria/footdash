/*
 * Self-hosted fonts, as in alt-hist-race-sim: a static build makes no external
 * request for its type. Latin subsets only; importing a package root would ship
 * every script's cut. Fira is not variable, so each weight needs its file; Fira
 * Mono has no 600, so a 600 in the CSS renders as its 700.
 */
import "@fontsource/fira-sans/latin-400.css";
import "@fontsource/fira-sans/latin-500.css";
import "@fontsource/fira-sans/latin-600.css";
import "@fontsource/fira-sans/latin-700.css";
import "@fontsource/fira-mono/latin-400.css";
import "@fontsource/fira-mono/latin-500.css";
import "@fontsource/fira-mono/latin-700.css";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { createAppRouter } from "./router.js";

const root = document.getElementById("root");
if (root === null) {
  throw new Error("index.html is missing its #root element");
}

createRoot(root).render(
  <StrictMode>
    <RouterProvider router={createAppRouter()} />
  </StrictMode>,
);
