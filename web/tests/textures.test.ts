import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { showFlatColour, textureUrl } from "../src/render/textures";

describe("planet texture fallback", () => {
  it("replaces a material whose map failed to load with the planet's flat colour", () => {
    const failed = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
    let disposed = false;
    failed.addEventListener("dispose", () => (disposed = true));
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1), failed);
    showFlatColour(mesh, "#a26c52");
    const m = mesh.material as THREE.MeshStandardMaterial;
    expect(m).not.toBe(failed);
    expect(m.map).toBeNull();
    expect(m.color.getHexString()).toBe(new THREE.Color("#a26c52").getHexString());
    expect(disposed).toBe(true);
  });

  it("also replaces Earth's day-night shader", () => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1), new THREE.ShaderMaterial());
    showFlatColour(mesh, "#5c78a8");
    expect(mesh.material).toBeInstanceOf(THREE.MeshStandardMaterial);
  });
});

describe("texture size", () => {
  it("loads the 1k maps when the short side of the screen is under 720 px, phones in landscape included", () => {
    expect(textureUrl("mars.jpg", { width: 390, height: 844 }, "./")).toBe("./textures/1k/mars.jpg");
    expect(textureUrl("mars.jpg", { width: 844, height: 390 }, "./")).toBe("./textures/1k/mars.jpg");
    expect(textureUrl("mars.jpg", { width: 1440, height: 900 }, "./")).toBe("./textures/mars.jpg");
    expect(textureUrl("mars.jpg", { width: 768, height: 1024 }, "./")).toBe("./textures/mars.jpg");
    expect(textureUrl("mars.jpg", { width: 1280, height: 720 }, "./")).toBe("./textures/mars.jpg");
  });
});

/** Width of a JPEG (first SOF marker) or PNG (IHDR), from a base64 data URL. */
function imageWidth(dataUrl: string): number {
  const b = Uint8Array.from(atob(dataUrl.split(",")[1]!), (c) => c.charCodeAt(0));
  if (b[0] === 0x89) return (b[16]! << 24) | (b[17]! << 16) | (b[18]! << 8) | b[19]!;
  let i = 2;
  while (i < b.length) {
    const marker = b[i + 1]!;
    if (marker >= 0xc0 && marker <= 0xc3) return (b[i + 7]! << 8) | b[i + 8]!;
    i += 2 + ((b[i + 2]! << 8) | b[i + 3]!);
  }
  throw new Error("no SOF marker");
}

describe("1k copies of the planet maps", () => {
  // The bytes depend on the ffmpeg build, so this checks what can drift by hand: missing files and wrong sizes.
  const full = import.meta.glob<string>("../../assets/planets/*", { eager: true, query: "?inline", import: "default" });
  const small = import.meta.glob<string>("../public/textures/1k/*", { eager: true, query: "?inline", import: "default" });
  const byName = (files: Record<string, string>) => new Map(Object.entries(files).map(([p, data]) => [p.split("/").pop()!, data]));

  it("exist for every map in assets/planets, at half the width, and nothing else", () => {
    const f = byName(full);
    const s = byName(small);
    expect(f.size).toBe(11);
    expect([...s.keys()].sort()).toEqual([...f.keys()].sort());
    for (const [name, data] of f) expect(imageWidth(s.get(name)!), name).toBe(imageWidth(data) / 2);
  });
});
