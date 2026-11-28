// The demo's one line over the app (spec demo, AC-04). Both links open a new tab, so the drawing in this one stays.
export const GET_FLATMATE_URL = "https://github.com/paull78/flatmate#run-it";
export const SOURCE_URL = "https://github.com/paull78/flatmate";

export function DemoLine() {
  return (
    <div className="demo-line" data-testid="demo-line">
      <span>This drawing stays in this tab until you save it</span>
      <span aria-hidden="true">·</span>
      <a href={GET_FLATMATE_URL} target="_blank" rel="noopener">Get Flatmate</a>
      <span aria-hidden="true">·</span>
      <a href={SOURCE_URL} target="_blank" rel="noopener">Source</a>
    </div>
  );
}
