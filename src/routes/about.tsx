import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { About } from "../components/About.js";
import { Footer } from "../components/Footer.js";
import { Header } from "../components/Header.js";
import { useLang } from "../components/LangProvider.js";
import { aboutSearch } from "../lib/aboutTabs.js";
import { bugDetails, bugReportUrl } from "../lib/bugReport.js";
import { loadSnapshot } from "../lib/snapshot.js";
import { RELEASES } from "../lib/whatsNew.js";

/** `/about?tab=whats-new`: who made this, what's new, known issues, and where to report a bug. */
export const Route = createFileRoute("/about")({
  validateSearch: aboutSearch,
  component: AboutPage,
});

function AboutPage() {
  const { tab } = Route.useSearch();
  const { lang } = useLang();
  // Only for the bug report: when the data was last checked, if the snapshot loads.
  const [checkedUtc, setCheckedUtc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadSnapshot().then(
      (snapshot) => {
        if (!cancelled) setCheckedUtc(snapshot.checkedUtc ?? snapshot.generatedUtc);
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const bugReport = bugReportUrl(bugDetails({ page: "/about", checkedUtc, lang }));
  return (
    <div className="app settings-page">
      <Header />
      <main className="settings">
        <About tab={tab ?? "about"} releases={RELEASES} bugReport={bugReport} />
      </main>
      <Footer />
    </div>
  );
}
