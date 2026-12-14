import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { SUN_BEARING_MAX, SUN_BEARING_MIN, SUN_HEIGHT_MAX, SUN_HEIGHT_MIN, type Lighting3d, type UiAction } from "@fm/editor";
import { FrameButton } from "./Frame";

export function LightingMenu({ lighting, send }: { lighting: Lighting3d; send(action: UiAction): void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent): void => {
      if (!(e.target instanceof Node) || !root.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  const key = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      root.current?.querySelector<HTMLButtonElement>("[data-testid=lighting-button]")?.focus();
    } else e.stopPropagation();
  };
  const angle = (label: string, value: number, min: number, max: number) => (
    <AngleField key={label} label={label} value={value} min={min} max={max} onCommit={(next) => send({ type: "set3dLighting", lighting: label === "Sun direction" ? { sunDirection: next } : { sunHeight: next } })} />
  );
  return (
    <div className="lighting-menu" ref={root} data-own-keys="" onKeyDown={key}>
      <FrameButton icon="sun" action="lighting" testId="lighting-button" title="Lighting" hasPopup expanded={open} onClick={() => setOpen((value) => !value)} />
      {open ? <div className="lighting-popover" role="group" aria-label="Lighting settings" data-testid="lighting-popover">
        <label><input type="checkbox" checked={lighting.shadows} onChange={(e) => send({ type: "set3dLighting", lighting: { shadows: e.currentTarget.checked } })} /> Shadows</label>
        <label><input type="checkbox" checked={lighting.roofShadows} onChange={(e) => send({ type: "set3dLighting", lighting: { roofShadows: e.currentTarget.checked } })} /> Roof casts shadows</label>
        {angle("Sun direction", lighting.sunDirection, SUN_BEARING_MIN, SUN_BEARING_MAX)}
        {angle("Sun height", lighting.sunHeight, SUN_HEIGHT_MIN, SUN_HEIGHT_MAX)}
      </div> : null}
    </div>
  );
}

function AngleField({ label, value, min, max, onCommit }: { label: string; value: number; min: number; max: number; onCommit(next: number): void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const current = draft ?? String(value);
  const commit = (): void => {
    if (draft === null) return;
    const next = Number(draft);
    if (draft.trim() !== "" && Number.isFinite(next) && next >= min && next <= max) onCommit(next);
    setDraft(null);
  };
  return (
    <div className="lighting-angle">
      <span className="lighting-angle-label">{label}</span>
      <span className="lighting-angle-value">{value}°</span>
      <input
        aria-label={label}
        type="text"
        inputMode="numeric"
        value={current}
        onFocus={(e) => { setDraft(String(value)); e.currentTarget.select(); }}
        onChange={(e) => setDraft(e.currentTarget.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); }
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            const base = Number(current);
            const next = (Number.isFinite(base) ? base : value) + (e.key === "ArrowUp" ? 1 : -1);
            if (next >= min && next <= max) setDraft(String(next));
          }
        }}
      />
      <input
        aria-label={label}
        aria-valuetext={`${value} degrees`}
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(e) => onCommit(Number(e.currentTarget.value))}
      />
    </div>
  );
}
