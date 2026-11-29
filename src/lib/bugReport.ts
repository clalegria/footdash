/**
 * The bug report: a Google Form, the owner's, opened with what the reader saw already
 * written into it. The app itself sends nothing: the reader does, by submitting the form.
 */

/**
 * The form's "viewform" address. null until the form exists: then the Submit bug tab says
 * the form isn't set up yet. The owner gives the value.
 */
const FORM: string | null =
  "https://docs.google.com/forms/d/e/1FAIpQLSdjGLN5eotYJq-ormnfGTCrer4-kL8ASLI74OMvOB7YG0b7Cg/viewform";

/**
 * The form's pre-fill id for its details question, like "entry.1234567890" (from the form's
 * "Get pre-filled link"). null until the owner gives it: the form then opens empty.
 */
const DETAILS_FIELD: string | null = "entry.946321236";

/** The form's address, with `details` written in when both it and the field id are known. */
export function bugReportUrl(details: string | null): string | null {
  if (FORM === null) return null;
  if (details === null || DETAILS_FIELD === null) return FORM;
  const query = new URLSearchParams({ usp: "pp_url", [DETAILS_FIELD]: details });
  return `${FORM}?${query.toString()}`;
}

/** What the reader saw, in one line: "Page: /about · Snapshot checked: 2026-11-29T14:33Z · Language: pt". */
export function bugDetails({
  page,
  checkedUtc,
  lang,
}: {
  page: string;
  checkedUtc: string | null;
  lang: string;
}): string {
  const parts = [`Page: ${page}`];
  if (checkedUtc !== null) parts.push(`Snapshot checked: ${checkedUtc}`);
  parts.push(`Language: ${lang}`);
  return parts.join(" · ");
}
