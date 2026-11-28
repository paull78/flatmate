import type { Event } from "@fm/editor";
import { readDrawing } from "../sample";

// Open… in local mode (spec: collaboration): a hidden file input picks a drawing file, read as a sample's file is,
// and handed to the editor as `openDrawing`, which checks it, opens it or asks first.

/** `choose` opens the file picker; it must run inside the click or key that asked, for its user activation. */
export function createDrawingFilePicker(dispatch: (event: Event) => void): { choose(): void } {
  let input: HTMLInputElement | null = null;
  return {
    choose() {
      if (input === null) {
        const el = document.createElement("input");
        el.type = "file";
        el.accept = ".json,application/json";
        el.hidden = true;
        el.dataset["testid"] = "drawing-file-input";
        el.addEventListener("change", () => {
          const file = el.files?.[0];
          el.value = ""; // so choosing the same file again fires change
          if (file === undefined) return;
          void file.text().then(
            (text) => dispatch({ type: "openDrawing", fileName: file.name, ...(readDrawing(text) ?? { name: null, stored: null }) }),
            () => dispatch({ type: "openDrawing", fileName: file.name, name: null, stored: null }),
          );
        });
        document.body.append(el);
        input = el;
      }
      input.click();
    },
  };
}
