/**
 * The probe's only network code: a GET that never throws. Every failure (HTTP
 * error, timeout, bad JSON) comes back as a value, so one broken source shows up
 * as ✗ in the report instead of stopping the run.
 */

export type HttpResult =
  | { ok: true; status: number; body: string; headers: Headers }
  | { ok: false; status: number; error: string };

const TIMEOUT_MS = 20_000;

export async function httpGet(
  url: string,
  headers: Record<string, string> = {},
): Promise<HttpResult> {
  try {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const body = await response.text();
    if (!response.ok) {
      return { ok: false, status: response.status, error: body.slice(0, 200) };
    }
    return { ok: true, status: response.status, body, headers: response.headers };
  } catch (error) {
    return { ok: false, status: 0, error: error instanceof Error ? error.message : String(error) };
  }
}

/** Parses a successful response as JSON; a parse failure becomes an error result. */
export function parseJson(
  result: HttpResult,
): { ok: true; json: unknown } | { ok: false; error: string } {
  if (!result.ok) {
    return { ok: false, error: `HTTP ${result.status}: ${result.error}` };
  }
  try {
    return { ok: true, json: JSON.parse(result.body) };
  } catch {
    return { ok: false, error: "response is not JSON" };
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
