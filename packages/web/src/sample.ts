import type { Event } from "@fm/editor";
import { isRecord, parseStoredDocument, type StoredDocument } from "@fm/protocol";

// A sample by link (spec: collaboration, local mode): `?sample=<slug>` opens `samples/<slug>.json` beside the app.
// The editor checks the drawing (openStarting); here only the file is read. No DOM, so the web tests run it.

export type OpenStarting = Extract<Event, { type: "openStarting" }>;

const SLUG = /^[a-z0-9-]{1,64}$/;

/** The `sample` param as given, or null; a malformed one is the loader's to refuse, so the visitor gets the toast. */
export function sampleFrom(search: string): string | null {
  return new URLSearchParams(search).get("sample");
}

/** The sample's name and stored document; on any failure the slug alone, which the editor turns into its toast. */
export async function loadSample(fetchFn: (url: string) => Promise<Response>, base: string, slug: string): Promise<OpenStarting> {
  const failed: OpenStarting = { type: "openStarting", name: slug, stored: null };
  if (!SLUG.test(slug)) return failed;
  try {
    const response = await fetchFn(`${base}samples/${slug}.json`);
    if (!response.ok) return failed;
    const read = readDrawing(await response.text());
    return read === null || read.name === null ? failed : { type: "openStarting", name: read.name, stored: read.stored };
  } catch {
    return failed; // the network
  }
}

/**
 * A drawing file's text, a sample's or one saved with Save (`{ name, doc }`): its stored document and its name, null
 * when it has none; null when the text isn't such a file. The editor checks the drawing itself.
 */
export function readDrawing(text: string): { name: string | null; stored: StoredDocument } | null {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(body)) return null;
  // A file saved before roof windows or dormers has no such table: it opens with none; any other missing table is still
  // refused, so a cut-off file isn't read as an empty drawing (roofwin.20, dormers.05).
  const stored = parseStoredDocument(isRecord(body.doc) ? { roofWindows: {}, dormers: {}, ...body.doc } : body.doc);
  if (stored === null) return null;
  return { name: typeof body.name === "string" && body.name !== "" ? body.name : null, stored };
}
