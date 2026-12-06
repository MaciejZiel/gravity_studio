import * as THREE from "three";

/** Devices whose screen (not window) has a short side this small get the 1k maps: a fifth of the download and a quarter of the GPU memory of the 2k ones. */
export const SMALL_SCREEN_PX = 720;

export function isSmallScreen(viewport: { width: number; height: number }): boolean {
  return Math.min(viewport.width, viewport.height) <= SMALL_SCREEN_PX;
}

export function textureUrl(name: string, viewport: { width: number; height: number }, base: string): string {
  return isSmallScreen(viewport) ? `${base}textures/1k/${name}` : `${base}textures/${name}`;
}

/** A map that failed to load would leave the planet black; draw it in its flat colour instead. */
export function showFlatColour(mesh: THREE.Mesh, color: string): void {
  const failed = mesh.material as THREE.Material;
  mesh.material = new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0 });
  failed.dispose();
}

/** Radial glow used behind the Sun. */
export function renderGlow(size = 256): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,226,150,1)");
  g.addColorStop(0.18, "rgba(255,190,90,0.55)");
  g.addColorStop(0.5, "rgba(255,150,50,0.12)");
  g.addColorStop(1, "rgba(255,120,30,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}
