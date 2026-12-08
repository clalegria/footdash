/**
 * Pure half of the news and podcast feeds: bytes to text by charset, an RSS 2.0 or Atom
 * document to items, RFC 822 dates, itunes durations. No network here; see providers/.
 * An item without a title, link or valid date is dropped; a document that is neither an
 * RSS nor an Atom feed is an error.
 */
import { z } from "zod";
import { decodeXml } from "../ingest/providers/youtube/parse.js";
import type { Parsed } from "../ingest/types.js";

/** One item as read from a feed, before filtering; `categories` is for the filters only. */
export type RawItem = {
  title: string;
  url: string;
  publishedUtc: string;
  imageUrl?: string;
  durationSeconds?: number;
  categories: string[];
};

/**
 * Bytes to text. The charset comes from the content-type, else the XML declaration, else
 * UTF-8 (Record is ISO-8859-1). An unknown charset name falls back to UTF-8.
 */
export function decodeBytes(bytes: Uint8Array, contentType: string | null): string {
  let charset = /charset\s*=\s*"?([\w-]+)/i.exec(contentType ?? "")?.[1];
  if (charset === undefined) {
    // The declaration is plain ASCII, so reading the start as Latin-1 is safe.
    const head = new TextDecoder("latin1").decode(bytes.subarray(0, 200));
    charset = /<\?xml[^>]*encoding\s*=\s*["']([\w-]+)["']/i.exec(head)?.[1];
  }
  try {
    return new TextDecoder(charset ?? "utf-8").decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

const CDATA = /<!\[CDATA\[([\s\S]*?)\]\]>/g;

/** Text of an element: CDATA kept as is, the rest entity-decoded. */
function decodeOutsideCdata(text: string): string {
  let result = "";
  let last = 0;
  for (const match of text.matchAll(CDATA)) {
    result += decodeXml(text.slice(last, match.index));
    result += match[1] ?? "";
    last = match.index + match[0].length;
  }
  return result + decodeXml(text.slice(last));
}

/**
 * Element text to a clean line. CDATA is unwrapped, entities decoded, then CDATA unwrapped
 * again: Record writes `&lt;![CDATA[ Título ]]&gt;`, which only shows after decoding. A last
 * decode catches entities inside CDATA (Football365 writes `&#8216;` there).
 */
export function cleanText(raw: string): string {
  const decoded = decodeOutsideCdata(raw);
  return decodeXml(decoded.replace(CDATA, "$1")).replace(/\s+/g, " ").trim();
}

/** The cleaned text of the first <tag>…</tag> of a block, or "" when absent. */
function textOf(block: string, tag: string): string {
  const found = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(block);
  return found?.[1] === undefined ? "" : cleanText(found[1]);
}

/** The cleaned texts of every <tag>…</tag> of a block. */
function allTextsOf(block: string, tag: string): string[] {
  const pattern = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "g");
  return [...block.matchAll(pattern)].map((m) => cleanText(m[1] ?? "")).filter((t) => t !== "");
}

/** Every opening/self-closing <tag …> of a block, as the raw tag text. */
function tagsOf(block: string, tag: string): string[] {
  return [...block.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?/?>`, "g"))].map((m) => m[0]);
}

/** An attribute of a raw tag, entity-decoded; "" when absent. */
function attrOf(rawTag: string, name: string): string {
  const found = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(rawTag);
  return decodeXml((found?.[1] ?? found?.[2] ?? "").trim());
}

/** "Tue, 08 Dec 2026 01:10:00 Z" or an ISO date → "2026-12-08T01:10:00Z"; "" when not a date. */
export function toUtcIso(raw: string): string {
  // RFC 822 allows a bare "Z" zone, which not every JS engine reads.
  const time = Date.parse(raw.trim().replace(/\sZ$/, " GMT"));
  if (Number.isNaN(time)) return "";
  return new Date(time).toISOString().replace(".000Z", "Z");
}

/** itunes:duration: seconds, "MM:SS" or "HH:MM:SS". undefined when it is none of those. */
export function parseItunesDuration(raw: string): number | undefined {
  const text = raw.trim();
  if (!/^\d+(:\d{1,2}){0,2}$/.test(text)) return undefined;
  const parts = text.split(":").map(Number);
  let seconds = 0;
  for (const part of parts) seconds = seconds * 60 + part;
  return seconds > 0 ? seconds : undefined;
}

/** The first usable picture of an item: media:content, media:thumbnail, image enclosure, itunes:image. */
function imageOf(block: string): string | undefined {
  // media:content may be a video or hold several sizes; take the widest image.
  let best = "";
  let bestWidth = -1;
  for (const tag of tagsOf(block, "media:content")) {
    const url = attrOf(tag, "url");
    const medium = attrOf(tag, "medium");
    const type = attrOf(tag, "type");
    const isImage =
      medium === "image" || type.startsWith("image/") || (medium === "" && type === "");
    if (url === "" || !isImage) continue;
    const width = Number(attrOf(tag, "width")) || 0;
    if (width > bestWidth) {
      best = url;
      bestWidth = width;
    }
  }
  if (best !== "") return best;
  for (const tag of tagsOf(block, "media:thumbnail")) {
    const url = attrOf(tag, "url");
    if (url !== "") return url;
  }
  for (const tag of tagsOf(block, "enclosure")) {
    const url = attrOf(tag, "url");
    if (url !== "" && attrOf(tag, "type").startsWith("image/")) return url;
  }
  for (const tag of tagsOf(block, "itunes:image")) {
    const url = attrOf(tag, "href");
    if (url !== "") return url;
  }
  return undefined;
}

/** An Atom entry's page link: the alternate (or untyped) <link href>. */
function atomLink(block: string): string {
  for (const tag of tagsOf(block, "link")) {
    const rel = attrOf(tag, "rel");
    if (rel === "" || rel === "alternate") return attrOf(tag, "href");
  }
  return "";
}

const rawItemSchema = z.object({
  title: z.string().min(1),
  url: z.string().regex(/^https?:\/\/\S+$/),
  publishedUtc: z.iso.datetime(),
  imageUrl: z
    .string()
    .regex(/^https?:\/\/\S+$/)
    .optional(),
  durationSeconds: z.number().int().positive().optional(),
  categories: z.array(z.string()),
});

/** One <item> or <entry> block to a validated item, or null when it does not validate. */
function readItem(block: string, atom: boolean): RawItem | null {
  const imageUrl = imageOf(block);
  const durationSeconds = parseItunesDuration(textOf(block, "itunes:duration"));
  const candidate = {
    title: textOf(block, "title"),
    url: atom ? atomLink(block) : textOf(block, "link"),
    publishedUtc: toUtcIso(
      atom ? textOf(block, "published") || textOf(block, "updated") : textOf(block, "pubDate"),
    ),
    ...(imageUrl === undefined ? {} : { imageUrl }),
    ...(durationSeconds === undefined ? {} : { durationSeconds }),
    categories: allTextsOf(block, "category"),
  };
  const checked = rawItemSchema.safeParse(candidate);
  return checked.success ? (checked.data as RawItem) : null;
}

/** Reads every item of an RSS 2.0 or Atom document, in feed order. */
export function parseNewsFeed(xml: string): Parsed<RawItem[]> {
  const isRss = /<rss[\s>]/.test(xml);
  const isAtom = /<feed[\s>]/.test(xml);
  if (!isRss && !isAtom) return { ok: false, error: "response is not an RSS or Atom feed" };
  const blocks = isRss
    ? [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)]
    : [...xml.matchAll(/<entry[\s>][\s\S]*?<\/entry>/g)];
  const items: RawItem[] = [];
  for (const block of blocks) {
    const item = readItem(block[0], !isRss);
    if (item !== null) items.push(item);
  }
  return { ok: true, data: items };
}
