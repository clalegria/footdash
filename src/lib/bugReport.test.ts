import { describe, expect, it } from "vitest";
import { bugDetails, bugReportUrl } from "./bugReport.js";

describe("bugDetails", () => {
  it("writes the page, the snapshot time and the language on one line", () => {
    expect(bugDetails({ page: "/about", checkedUtc: "2026-11-29T14:33Z", lang: "pt" })).toBe(
      "Page: /about · Snapshot checked: 2026-11-29T14:33Z · Language: pt",
    );
  });

  it("leaves out the snapshot time when it is unknown", () => {
    expect(bugDetails({ page: "/about", checkedUtc: null, lang: "en" })).toBe(
      "Page: /about · Language: en",
    );
  });
});

describe("bugReportUrl", () => {
  it("opens the form with the details written into its question", () => {
    const url = new URL(bugReportUrl("Page: /about · Language: pt") ?? "");
    expect(url.pathname).toMatch(/\/viewform$/);
    expect(url.searchParams.get("usp")).toBe("pp_url");
    expect(url.searchParams.get("entry.946321236")).toBe("Page: /about · Language: pt");
  });

  it("opens the bare form when there are no details", () => {
    expect(bugReportUrl(null)).not.toContain("?");
  });
});
