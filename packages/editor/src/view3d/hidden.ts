import { wallFrame, wallRoomSides, type Document } from "@fm/domain";
import { toCamera, type Camera3d } from "./camera3d";

/**
 * Shell walls hidden from `seen`, like a dollhouse (heights.19, real3d.05, camera3d.10, .22): a wall with a room on one
 * side only is hidden while its outer face looks toward the camera. Seen from a yaw, or by an orthographic camera, that
 * is the outer normal's dot with the yaw's plan direction above a hair, at every tilt; by a perspective camera, the eye
 * lying on the outer side of the outer face's plane by more than a hair. A wall seen edge on stays either way. Dividers
 * and free walls are always drawn.
 */
export function hiddenWalls(doc: Document, seen: number | Camera3d): ReadonlySet<string> {
  const eye = typeof seen === "number" ? null : seen.eye;
  const d = toCamera(typeof seen === "number" ? seen : seen.view.yaw);
  const out = new Set<string>();
  for (const id of Object.keys(doc.walls)) {
    const s = wallRoomSides(doc, id);
    if (!s || s.left === s.right) continue;
    const outer = s.left ? { x: -s.normal.x, y: -s.normal.y } : s.normal;
    if (eye === null) {
      if (outer.x * d.x + outer.y * d.y > 1e-9) out.add(id);
      continue;
    }
    const f = wallFrame(doc, id);
    if (!f) continue;
    // A point on the outer face: the wall's start, out by half its thickness.
    const face = { x: f.a.x + outer.x * f.half, y: f.a.y + outer.y * f.half };
    if ((eye.x - face.x) * outer.x + (eye.y - face.y) * outer.y > 1e-9) out.add(id);
  }
  return out;
}
