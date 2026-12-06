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
  it("loads the 1k maps on screens 720 px wide or narrower and the 2k maps elsewhere", () => {
    expect(textureUrl("mars.jpg", 390, "./")).toBe("./textures/1k/mars.jpg");
    expect(textureUrl("mars.jpg", 720, "./")).toBe("./textures/1k/mars.jpg");
    expect(textureUrl("mars.jpg", 1440, "./")).toBe("./textures/mars.jpg");
  });
});
