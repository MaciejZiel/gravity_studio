import { describe, expect, it } from "vitest";
import { clusterOf, placeLabels, type LabelRequest } from "../src/render/labels";

const bounds = { left: 0, top: 0, right: 800, bottom: 600 };
const req = (id: string, x: number, y: number, priority: number, w = 60, h = 20, offset = 6): LabelRequest => ({ id, x, y, w, h, offset, priority });

describe("label placement", () => {
  it("puts a lone label to the right of its body", () => {
    const p = placeLabels([req("Mars", 400, 300, 2)], bounds).get("Mars")!;
    expect(p.side).toBe("right");
    expect(p.left).toBeGreaterThan(400);
    expect(p.top + 10).toBeCloseTo(300, 6);
  });

  it("moves the lower-priority label to a free side instead of overlapping", () => {
    const placed = placeLabels([req("Moon", 400, 302, 3), req("Earth", 400, 300, 2)], bounds);
    expect(placed.get("Earth")!.side).toBe("right");
    expect(placed.get("Moon")!.side).not.toBe("right");
    const a = placed.get("Earth")!;
    const b = placed.get("Moon")!;
    const overlap = a.left < b.left + 60 && b.left < a.left + 60 && a.top < b.top + 20 && b.top < a.top + 20;
    expect(overlap).toBe(false);
  });

  it("hides a label that has no free position", () => {
    // Only the right side fits in this strip, and the Sun's label takes it first.
    const strip = { left: 390, top: 280, right: 520, bottom: 330 };
    const placed = placeLabels([req("Mercury", 400, 300, 2), req("Sun", 400, 300, 1)], strip);
    expect(placed.get("Sun")!.side).toBe("right");
    expect(placed.get("Mercury")).toBeNull();
  });

  it("keeps labels inside the free area of the screen", () => {
    const p = placeLabels([req("Neptune", 790, 300, 2)], bounds).get("Neptune")!;
    expect(p.side).not.toBe("right");
    expect(p.left + 60).toBeLessThanOrEqual(800);
    expect(placeLabels([req("Pluto", 400, 55, 2, 60, 20, 0)], { ...bounds, top: 50 }).get("Pluto")!.top).toBeGreaterThanOrEqual(50);
  });
});

describe("inner-planet cluster", () => {
  it("groups points that sit within the spread into one anchor", () => {
    const c = clusterOf([{ x: 100, y: 100 }, { x: 130, y: 110 }, { x: 150, y: 90 }, { x: 120, y: 140 }], 90)!;
    expect(c.x).toBeCloseTo(125, 6);
    expect(c.y).toBeCloseTo(110, 6);
    expect(c.radius).toBeGreaterThan(25);
  });
  it("leaves points apart once any pair is farther than the spread", () => {
    expect(clusterOf([{ x: 100, y: 100 }, { x: 300, y: 100 }], 90)).toBeNull();
  });
});

describe("labels and the interface", () => {
  it("does not place a label under a panel that covers the view", () => {
    const plate = { left: 0, top: 0, right: 300, bottom: 200 };
    const p = placeLabels([req("Mars", 290, 100, 2)], bounds, [plate]).get("Mars")!;
    expect(p.left).toBeGreaterThanOrEqual(300);
    expect(placeLabels([req("Venus", 100, 100, 2)], bounds, [plate]).get("Venus")).toBeNull();
  });
});
