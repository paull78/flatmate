// The site's Vercel Web Analytics rule (spec demo), the same as flatmate-site's build.mjs so a browser marked on the
// site is also unmarked here (one origin, one `fm-me`): counted only on the live address, not in a browser that has
// opened a page with ?me (?notme undoes it), and not when storage can't be read.

export const ANALYTICS_SCRIPT = "/_vercel/insights/script.js";
const SITE_HOST = "flatmate.ottana.net";
const FLAG = "fm-me";

export type FlagStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** `storeOf` is a getter: reading `localStorage` itself throws where the browser blocks storage. */
export function analyticsWanted(loc: { hostname: string; search: string }, storeOf: () => FlagStore): boolean {
  try {
    const store = storeOf();
    if (/[?&]me\b/.test(loc.search)) store.setItem(FLAG, "1");
    if (/[?&]notme\b/.test(loc.search)) store.removeItem(FLAG);
    return loc.hostname === SITE_HOST && store.getItem(FLAG) === null;
  } catch {
    return false;
  }
}

/** Adds the deferred analytics script to the page, with the queue the site's snippet sets up. */
export function loadAnalytics(win: Window & { va?: (...args: unknown[]) => void; vaq?: unknown[][] }, doc: Document): void {
  win.va = win.va ?? ((...args: unknown[]) => { (win.vaq = win.vaq ?? []).push(args); });
  const s = doc.createElement("script");
  s.defer = true;
  s.src = ANALYTICS_SCRIPT;
  doc.head.appendChild(s);
}
