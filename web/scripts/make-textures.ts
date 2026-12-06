/**
 * Bakes the texture files the page loads, so the browser does not generate
 * or resize anything at start-up. Run with `npm run textures`; needs ffmpeg
 * with libwebp on PATH. The outputs are committed.
 *
 * - public/textures/procedural/*.webp: the Sun and the six moons, from the
 *   noise generator in src/render/procedural.ts.
 * - public/textures/1k/*: half-size copies of the planet maps in
 *   ../assets/planets, loaded on devices whose screen has a short side of 720 px or less.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PROCEDURAL_SIZE, SURFACES, proceduralFile, surfacePixels } from "../src/render/procedural";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const ffmpeg = (args: string[], input?: Uint8ClampedArray) =>
  execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { input });
const kb = (file: string) => `${(statSync(file).size / 1024).toFixed(0)} kB`;

const procDir = here("../public/textures/procedural/");
mkdirSync(procDir, { recursive: true });
const { width, height } = PROCEDURAL_SIZE;
for (const [name, spec] of Object.entries(SURFACES)) {
  const out = procDir + proceduralFile(name);
  const raw = surfacePixels(spec, width, height);
  ffmpeg(["-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${width}x${height}`, "-i", "-", "-frames:v", "1", "-c:v", "libwebp", "-quality", "86", out], raw);
  console.log(`${proceduralFile(name)}  ${kb(out)}`);
}

const srcDir = here("../../assets/planets/");
const smallDir = here("../public/textures/1k/");
mkdirSync(smallDir, { recursive: true });
for (const file of readdirSync(srcDir).sort()) {
  const out = smallDir + file;
  const quality = file.endsWith(".jpg") ? ["-q:v", "3"] : [];
  ffmpeg(["-i", srcDir + file, "-vf", "scale=iw/2:ih/2:flags=lanczos", ...quality, out]);
  console.log(`1k/${file}  ${kb(out)}`);
}
