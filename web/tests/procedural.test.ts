import { describe, expect, it } from "vitest";
import { SURFACES, fbm, proceduralFile, rng, surfacePixels, valueNoise3 } from "../src/render/procedural";

describe("procedural noise", () => {
  it("is deterministic and bounded", () => {
    expect(valueNoise3(1.3, 2.7, 3.1, 5)).toBe(valueNoise3(1.3, 2.7, 3.1, 5));
    for (let i = 0; i < 200; i++) {
      const v = fbm(i * 0.37, i * 0.11, i * 0.23, 5, 3);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
  it("differs between seeds", () => {
    expect(valueNoise3(1.5, 1.5, 1.5, 1)).not.toBe(valueNoise3(1.5, 1.5, 1.5, 2));
  });
  it("seeded rng repeats", () => {
    const a = rng(9);
    const b = rng(9);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});

describe("baked procedural textures", () => {
  it("has a committed WebP for every procedural surface", () => {
    const baked = Object.keys(import.meta.glob("../public/textures/procedural/*.webp")).map((p) => p.split("/").pop());
    for (const name of Object.keys(SURFACES)) expect(baked, `${name}: run npm run textures`).toContain(proceduralFile(name));
  });
  it("generates opaque, repeatable pixels", () => {
    const a = surfacePixels(SURFACES.Io!, 32, 16);
    expect(a.length).toBe(32 * 16 * 4);
    expect(Array.from(a.filter((_, i) => i % 4 === 3)).every((v) => v === 255)).toBe(true);
    expect(surfacePixels(SURFACES.Io!, 32, 16)).toEqual(a);
  });
});
