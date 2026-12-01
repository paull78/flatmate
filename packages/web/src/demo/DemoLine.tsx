// The demo's one line over the app (spec demo, AC-04). Its links open a new tab, so the drawing in this one stays.
export const GET_FLATMATE_URL = "https://github.com/paull78/flatmate#run-it";
export const SOURCE_URL = "https://github.com/paull78/flatmate";

/** A build-time variable, or undefined when unset or empty. */
const env = (v: unknown): string | undefined => (typeof v === "string" && v !== "" ? v : undefined);

/** The demo's version and its link, set by scripts/demo-build.sh (siteversion.03); a dev server has neither. */
const BUILT_VERSION = env(import.meta.env.VITE_FM_VERSION);
const BUILT_URL = env(import.meta.env.VITE_FM_VERSION_URL);

/** The version reads "v0.1.5", or "dev" when there is none, linked to its release or the main branch. */
export function DemoLine({ version = BUILT_VERSION, url = BUILT_URL }: { version?: string; url?: string }) {
  const shown = version === undefined || version === "dev" ? "dev" : `v${version}`;
  return (
    <div className="demo-line" data-testid="demo-line">
      <span>This drawing stays in this tab until you save it</span>
      <span aria-hidden="true">·</span>
      <a href={GET_FLATMATE_URL} target="_blank" rel="noopener">Get Flatmate</a>
      <span aria-hidden="true">·</span>
      <a href={SOURCE_URL} target="_blank" rel="noopener">Source</a>
      <span aria-hidden="true">·</span>
      <a href={url ?? `${SOURCE_URL}/tree/main`} target="_blank" rel="noopener" data-testid="demo-version">{shown}</a>
    </div>
  );
}
