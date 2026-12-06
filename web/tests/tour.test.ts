import { describe, expect, it } from "vitest";
import { TOURS } from "../src/data/tours";
import { TourRunner } from "../src/tour";

describe("TourRunner", () => {
  it("walks every step of the grand tour and exits", () => {
    const entered: string[] = [];
    let exited = 0;
    const r = new TourRunner({ enter: (s) => entered.push(s.key), exit: () => exited++ });
    const tour = TOURS[0]!;
    r.start(tour);
    for (let i = 0; i < 200 && r.active; i++) r.update(0.5);
    expect(entered).toEqual(tour.steps.map((s) => s.key));
    expect(exited).toBe(1);
    expect(r.active).toBeNull();
  });
  it("supports back and stop", () => {
    const entered: string[] = [];
    const r = new TourRunner({ enter: (s) => entered.push(s.key), exit: () => {} });
    r.start(TOURS[1]!);
    r.next();
    r.next();
    r.prev();
    expect(entered).toEqual(["apollo", "voyager", "equinox", "voyager"]);
    r.stop();
    expect(r.step).toBeNull();
  });
  it("reports progress within a step", () => {
    const r = new TourRunner({ enter: () => {}, exit: () => {} });
    r.start(TOURS[0]!);
    r.update(2.5);
    expect(r.progress).toBeCloseTo(0.5, 6);
  });
  it("stops advancing when paused, and Next or Back carries on", () => {
    const entered: string[] = [];
    const r = new TourRunner({ enter: (s) => entered.push(s.key), exit: () => {} });
    r.start(TOURS[0]!);
    r.update(1);
    r.pause();
    r.update(100);
    expect(r.paused).toBe(true);
    expect(entered).toEqual(["opening"]);
    expect(r.progress).toBeCloseTo(1 / TOURS[0]!.steps[0]!.duration, 6);
    r.next();
    expect(r.paused).toBe(false);
    r.update(100);
    expect(entered.slice(0, 3)).toEqual(["opening", "inner", "earth"]);
  });
  it("ignores pause when no tour runs and starts a new tour unpaused", () => {
    const r = new TourRunner({ enter: () => {}, exit: () => {} });
    r.pause();
    expect(r.paused).toBe(false);
    r.start(TOURS[0]!);
    r.pause();
    r.start(TOURS[1]!);
    expect(r.paused).toBe(false);
  });
});
