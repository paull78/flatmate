// The demo build (spec demo): `VITE_DEMO=1` at build time, read only by the composition root. A normal build folds it to
// false, so the demo line and the analytics are left out of its bundle.
export const isDemo: boolean = import.meta.env.VITE_DEMO === "1";
