/**
 * Greedy label placement for the chart annotations. Labels are placed in
 * priority order (focus, Sun, planets, moons, missions); each one tries four
 * positions around its body and takes the first that overlaps no label
 * placed before it. A label with no free position is hidden: the body list
 * still names it.
 */

export type Side = "right" | "left" | "above" | "below";

export interface LabelRequest {
  id: string;
  /** Screen position of the body, CSS px. */
  x: number;
  y: number;
  /** Distance from the body centre to the label, usually its on-screen radius. */
  offset: number;
  w: number;
  h: number;
  /** Lower is placed first. */
  priority: number;
}

export interface Placement {
  left: number;
  top: number;
  side: Side;
}

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Room between the body's edge and the label, leaving space for the leader line. */
const GAP = 12;
const SIDES: Side[] = ["right", "left", "above", "below"];

function candidate(r: LabelRequest, side: Side): Placement {
  switch (side) {
    case "right":
      return { side, left: r.x + r.offset + GAP, top: r.y - r.h / 2 };
    case "left":
      return { side, left: r.x - r.offset - GAP - r.w, top: r.y - r.h / 2 };
    case "above":
      return { side, left: r.x - r.w / 2, top: r.y - r.offset - 4 - r.h };
    case "below":
      return { side, left: r.x - r.w / 2, top: r.y + r.offset + 4 };
  }
}

/** `obstacles` are panels drawn over the view (the info plate, the body index); no label goes under them. */
export function placeLabels(requests: LabelRequest[], bounds: Bounds, obstacles: Bounds[] = []): Map<string, Placement | null> {
  const out = new Map<string, Placement | null>();
  const taken: Bounds[] = [...obstacles];
  const pad = 2;
  for (const r of [...requests].sort((a, b) => a.priority - b.priority)) {
    let chosen: Placement | null = null;
    for (const side of SIDES) {
      const c = candidate(r, side);
      const box = { left: c.left - pad, top: c.top - pad, right: c.left + r.w + pad, bottom: c.top + r.h + pad };
      const inside = c.left >= bounds.left && c.top >= bounds.top && c.left + r.w <= bounds.right && c.top + r.h <= bounds.bottom;
      if (!inside) continue;
      if (taken.some((t) => box.left < t.right && t.left < box.right && box.top < t.bottom && t.top < box.bottom)) continue;
      chosen = c;
      taken.push(box);
      break;
    }
    out.set(r.id, chosen);
  }
  return out;
}

/**
 * When all points lie within `spread` px of each other, returns their centroid
 * and the radius that encloses them; otherwise null. Used to replace the four
 * inner-planet labels with one when the system is seen from far away.
 */
export function clusterOf(points: { x: number; y: number }[], spread: number): { x: number; y: number; radius: number } | null {
  if (points.length < 2) return null;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (Math.hypot(points[i]!.x - points[j]!.x, points[i]!.y - points[j]!.y) > spread) return null;
    }
  }
  const x = points.reduce((s, p) => s + p.x, 0) / points.length;
  const y = points.reduce((s, p) => s + p.y, 0) / points.length;
  const radius = Math.max(...points.map((p) => Math.hypot(p.x - x, p.y - y)));
  return { x, y, radius };
}
