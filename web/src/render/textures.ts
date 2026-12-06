import * as THREE from "three";

/** Screens this narrow get the 1k maps: half the download and a quarter of the GPU memory of the 2k ones. */
export const SMALL_SCREEN_PX = 720;

export function textureUrl(name: string, viewportWidth: number, base: string): string {
  return viewportWidth <= SMALL_SCREEN_PX ? `${base}textures/1k/${name}` : `${base}textures/${name}`;
}

/** A map that failed to load would leave the planet black; draw it in its flat colour instead. */
export function showFlatColour(mesh: THREE.Mesh, color: string): void {
  const failed = mesh.material as THREE.Material;
  mesh.material = new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0 });
  failed.dispose();
}
