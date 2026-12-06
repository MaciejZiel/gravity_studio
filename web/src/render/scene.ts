import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { MOONS, PLANETS, SUN, type MoonData, type PlanetData } from "../data/bodies";
import { MISSIONS, type MissionData } from "../data/missions";
import type { SceneMode } from "../data/tours";
import { orbitOutline } from "../astro/ephemeris";
import { heldAtBody, missionCurve, missionMarkerAt, missionPathVisible } from "../astro/missionpath";
import {
  SUN_VISUAL_RADIUS,
  type DistanceMode,
  equatorRotationX,
  moonSceneOffset,
  moonSceneOrbitPoint,
  planetScenePosition,
  spinAngle,
  toScene,
  visualRadius,
} from "../astro/layout";
import { J2000_MS, MS_PER_DAY } from "../astro/time";
import { atmosphereMaterial, earthMaterial } from "./earth";
import { proceduralFile, rng } from "./procedural";
import { isSmallScreen, renderGlow, showFlatColour, textureUrl } from "./textures";
import { clusterOf, placeLabels, type Bounds, type LabelRequest } from "./labels";

export type FocusId = string; // "Sun", planet, moon, or "mission:<name>"

interface PlanetNode {
  data: PlanetData;
  radius: number;
  group: THREE.Group; // positioned at the planet
  mesh: THREE.Mesh;
  orbit: THREE.Line;
  label: HTMLElement;
}

interface MoonNode {
  data: MoonData;
  radius: number;
  parent: PlanetNode;
  mesh: THREE.Mesh;
  ring: THREE.Line;
  label: HTMLElement;
}

interface MissionNode {
  data: MissionData;
  line: THREE.Line;
  curve: THREE.CatmullRomCurve3 | null;
  marker: THREE.Mesh;
  label: HTMLElement;
  /** Earth-local paths live in this group, which follows Earth. */
  holder: THREE.Object3D;
  position: THREE.Vector3;
  visible: boolean;
}

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  labels: HTMLElement;
  onPick?: (id: FocusId) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

const BASE = import.meta.env.BASE_URL;

export class SolarScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private readonly scene = new THREE.Scene();
  private readonly planets: PlanetNode[] = [];
  private readonly moons: MoonNode[] = [];
  private readonly missions: MissionNode[] = [];
  private sun!: THREE.Mesh;
  private sunLabel!: HTMLElement;
  /** Stands in for the four inner-planet labels when they would sit on top of each other. */
  private innerLabel!: HTMLElement;
  private readonly labelSizes = new Map<HTMLElement, { w: number; h: number }>();
  private readonly labelsRoot: HTMLElement;
  private mode: DistanceMode = "compressed";
  private ms = Date.now();
  private orbitsBuiltFor = NaN;
  private showOrbits = true;
  private showLabels = true;
  private showMissions = true;

  private focusId: FocusId = "Sun";
  private focusPos = new THREE.Vector3();
  private focusRadius = SUN_VISUAL_RADIUS;
  private goalDistance: number | null = null;
  private goalDir: THREE.Vector3 | null = null;
  private transitioning = false;
  private reducedMotion = false;
  private spinFrozen = false;
  private readonly tmp = new THREE.Vector3();
  private readonly tmp2 = new THREE.Vector3();
  /** Frames actually drawn. Idle frames (nothing changed) are skipped. */
  frames = 0;
  private dirty = true;
  /** The clock moved; drawn when `timeInterval` ms have passed since the last frame. */
  private timeDirty = false;
  private timeInterval = 0;
  private lastDrawAt = -Infinity;
  private drawnMs = NaN;
  private contextLost = false;
  private insets = { top: 0, bottom: 0 };
  private panels: Bounds[] = [];

  constructor(private readonly opts: SceneOptions) {
    this.labelsRoot = opts.labels;
    this.renderer = new THREE.WebGLRenderer({ canvas: opts.canvas, antialias: true });
    this.applyPixelRatio();
    this.renderer.setClearColor(0x03050a, 1);
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.01, 4000);
    this.camera.position.set(0, 7, 11);
    this.controls = new OrbitControls(this.camera, opts.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.7;
    this.controls.zoomSpeed = 0.9;
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
    this.controls.addEventListener("change", () => this.invalidate());
    opts.canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.contextLost = true;
      opts.onContextLost?.();
    });
    opts.canvas.addEventListener("webglcontextrestored", () => {
      this.contextLost = false;
      this.invalidate();
      opts.onContextRestored?.();
    });
    this.controls.addEventListener("start", () => {
      this.goalDir = null;
      this.goalDistance = null;
    });

    this.buildLights();
    this.buildStars();
    this.buildSun();
    this.buildPlanets();
    this.buildMoons();
    this.buildMissions();
    this.setTime(this.ms);
    this.focus("Sun", { distance: this.overviewDistance(), direction: new THREE.Vector3(0, 0.55, 0.83), instant: true });
    this.bindPicking();
    this.resize();
  }

  // ---- construction ----

  /** Loads a planet map (1k or 2k by screen width) or, with `procedural`, a baked map for the Sun or a moon. */
  private texture(name: string, onError?: () => void, procedural = false): THREE.Texture {
    const url = procedural ? `${BASE}textures/procedural/${proceduralFile(name)}` : textureUrl(name, window.screen, BASE);
    const tex = new THREE.TextureLoader().load(
      url,
      () => this.invalidate(),
      undefined,
      () => {
        console.warn(`Texture ${name} did not load; drawing a fallback.`);
        onError?.();
        this.invalidate();
      },
    );
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    return tex;
  }

  private canvasTexture(c: HTMLCanvasElement): THREE.CanvasTexture {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  private makeLabel(text: string, cls = ""): HTMLElement {
    const el = document.createElement("div");
    el.className = `body-label ${cls}`.trim();
    el.textContent = text;
    this.labelsRoot.appendChild(el);
    return el;
  }

  private buildLights(): void {
    const sunLight = new THREE.PointLight(0xffffff, 4.6, 0, 0);
    this.scene.add(sunLight);
    this.scene.add(new THREE.AmbientLight(0x8fa0c0, 0.22));
  }

  private buildStars(): void {
    const rand = rng(7);
    const n = 3500;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const z = rand() * 2 - 1;
      const t = rand() * Math.PI * 2;
      const s = Math.sqrt(1 - z * z);
      const R = 1800;
      pos.set([R * s * Math.cos(t), R * z, R * s * Math.sin(t)], i * 3);
      const b = 0.35 + Math.pow(rand(), 3) * 0.65;
      const warm = rand();
      col.set([b * (0.85 + 0.15 * warm), b * 0.92, b * (1 - 0.2 * warm)], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const m = new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false, fog: false });
    const stars = new THREE.Points(g, m);
    stars.frustumCulled = false;
    this.scene.add(stars);
  }

  private buildSun(): void {
    const mat: THREE.MeshBasicMaterial = new THREE.MeshBasicMaterial({
      map: this.texture(SUN.name, () => {
        mat.map = null;
        mat.color.set(SUN.color);
        mat.needsUpdate = true;
      }, true),
      toneMapped: false,
    });
    this.sun = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), mat);
    this.sun.scale.setScalar(SUN_VISUAL_RADIUS);
    this.scene.add(this.sun);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.canvasTexture(renderGlow()), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
    );
    this.sun.add(glow);
    glow.scale.setScalar(7);
    this.sunLabel = this.makeLabel(SUN.name);
    this.innerLabel = this.makeLabel("Mercury\u2013Mars");
    // Label widths change when the web fonts arrive.
    document.fonts?.addEventListener?.("loadingdone", () => {
      this.labelSizes.clear();
      this.invalidate();
    });
  }

  private buildPlanets(): void {
    const sphere = new THREE.SphereGeometry(1, 96, 48);
    for (const data of PLANETS) {
      const radius = visualRadius(data.radiusKm);
      const group = new THREE.Group();
      const tilt = new THREE.Group();
      tilt.rotation.x = equatorRotationX(data.axialTiltDeg);
      group.add(tilt);

      const mesh = new THREE.Mesh(sphere);
      const flat = () => showFlatColour(mesh, data.color);
      mesh.material =
        data.name === "Earth"
          ? earthMaterial(this.texture("earth.jpg", flat), this.texture("earth_night.jpg"))
          : new THREE.MeshStandardMaterial({ map: this.texture(data.texture!, flat), roughness: 1, metalness: 0 });
      mesh.scale.setScalar(radius);
      tilt.add(mesh);

      if (data.name === "Earth") {
        const clouds = new THREE.Mesh(sphere);
        clouds.material = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          alphaMap: this.texture("earth_clouds.jpg", () => (clouds.visible = false)),
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          roughness: 1,
        });
        clouds.scale.setScalar(radius * 1.012);
        clouds.name = "clouds";
        tilt.add(clouds);
        const atmo = new THREE.Mesh(sphere, atmosphereMaterial(new THREE.Color(0x5f9cff)));
        atmo.scale.setScalar(radius * 1.07);
        group.add(atmo);
      }
      if (data.rings) tilt.add(this.buildRings(radius));

      const orbit = new THREE.Line(
        new THREE.BufferGeometry(),
        new THREE.LineBasicMaterial({ color: new THREE.Color(data.accent), transparent: true, opacity: 0.38 }),
      );
      orbit.frustumCulled = false;
      this.scene.add(orbit);
      this.scene.add(group);
      this.planets.push({ data, radius, group, mesh, orbit, label: this.makeLabel(data.name) });
    }
  }

  private buildRings(radius: number): THREE.Mesh {
    const inner = radius * 1.24;
    const outer = radius * 2.27;
    const geo = new THREE.RingGeometry(inner, outer, 128, 1);
    const pos = geo.attributes.position!;
    const uv = geo.attributes.uv!;
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getY(i));
      uv.setXY(i, (r - inner) / (outer - inner), 0.5);
    }
    // Unlit on purpose: the Sun is nearly edge-on to the ring plane, so a lit ring would render almost black.
    const mat: THREE.MeshBasicMaterial = new THREE.MeshBasicMaterial({
      map: this.texture("saturn_ring_alpha.png", () => {
        // Without the mask the ring would render as an opaque black band; a faint plain ring is closer.
        mat.map = null;
        mat.opacity = 0.45;
        mat.needsUpdate = true;
      }),
      color: 0xd6cdb8,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(geo, mat);
    ring.rotation.x = -Math.PI / 2;
    return ring;
  }

  private buildMoons(): void {
    const sphere = new THREE.SphereGeometry(1, 40, 20);
    for (const data of MOONS) {
      const parent = this.planets.find((p) => p.data.name === data.parent)!;
      const mesh = new THREE.Mesh(sphere);
      mesh.material = new THREE.MeshStandardMaterial({ map: this.texture(data.name, () => showFlatColour(mesh, data.color), true), roughness: 1, metalness: 0 });
      const radius = Math.max(visualRadius(data.radiusKm), 0.006);
      mesh.scale.setScalar(radius);
      parent.group.add(mesh);

      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 96; i++) pts.push(new THREE.Vector3(...moonSceneOrbitPoint(data, parent.data, (i / 96) * Math.PI * 2)));
      const ring = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: new THREE.Color(data.accent), transparent: true, opacity: 0.3 }),
      );
      parent.group.add(ring);
      this.moons.push({ data, radius, parent, mesh, ring, label: this.makeLabel(data.name, "moon") });
    }
  }

  private buildMissions(): void {
    const sphere = new THREE.SphereGeometry(1, 12, 8);
    for (const data of MISSIONS) {
      const line = new THREE.Line(
        new THREE.BufferGeometry(),
        new THREE.LineDashedMaterial({ color: new THREE.Color(data.color), dashSize: 0.06, gapSize: 0.04, transparent: true, opacity: 0.75 }),
      );
      line.frustumCulled = false;
      const marker = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: new THREE.Color(data.color) }));
      const holder = new THREE.Group();
      holder.add(line);
      this.scene.add(holder);
      this.scene.add(marker);
      this.missions.push({ data, line, curve: null, marker, label: this.makeLabel(data.label, "mission"), holder, position: new THREE.Vector3(), visible: false });
    }
    this.rebuildMissions();
  }

  private rebuildMissions(): void {
    for (const m of this.missions) {
      m.curve = missionCurve(m.data, this.mode);
      const sampled = m.curve.getSpacedPoints(160);
      m.line.geometry.dispose();
      m.line.geometry = new THREE.BufferGeometry().setFromPoints(sampled);
      m.line.computeLineDistances();
      const mat = m.line.material as THREE.LineDashedMaterial;
      const len = m.curve.getLength();
      mat.dashSize = Math.max(0.01, len / 90);
      mat.gapSize = mat.dashSize * 0.7;
    }
  }

  private rebuildOrbits(): void {
    for (const p of this.planets) {
      const pts = orbitOutline(p.data.name, this.ms, 360).map((v) => new THREE.Vector3(...toScene(v, this.mode)));
      p.orbit.geometry.dispose();
      p.orbit.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    }
    this.orbitsBuiltFor = this.ms;
  }

  // ---- state setters ----

  /** Ask for a redraw on the next update. */
  invalidate(): void {
    this.dirty = true;
  }

  /** Full resolution on desktop, at most 1.5x on phones where the extra pixels cost more than they show. */
  private applyPixelRatio(): void {
    const cap = isSmallScreen(window.screen) ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  }

  /** Shortest gap between frames that only the clock asks for (see timeRedrawInterval). */
  setTimeRedrawInterval(ms: number): void {
    this.timeInterval = ms;
  }

  setTime(ms: number): void {
    if (ms !== this.ms) this.timeDirty = true;
    // A jump (bookmark, slider, Live) is drawn at once, not on the next slow tick.
    if (!(Math.abs(ms - this.drawnMs) <= 60_000)) this.dirty = true;
    this.ms = ms;
    if (!(Math.abs(ms - this.orbitsBuiltFor) < 20 * 365.25 * 86_400_000)) this.rebuildOrbits();
    for (const p of this.planets) {
      const [x, y, z] = planetScenePosition(p.data.name, ms, this.mode);
      p.group.position.set(x, y, z);
      const sunDir: [number, number] = [-x / Math.hypot(x, z), -z / Math.hypot(x, z)];
      // Frozen spin keeps Earth's sunlit side facing the Sun (12:00 UTC phase) and gives other bodies a fixed angle.
      const spinMs = this.spinFrozen ? (p.data.name === "Earth" ? Math.floor(ms / MS_PER_DAY) * MS_PER_DAY + MS_PER_DAY / 2 : J2000_MS) : ms;
      p.mesh.rotation.y = spinAngle(p.data.name, p.data.rotationHours, spinMs, sunDir);
      const clouds = p.group.getObjectByName("clouds");
      if (clouds) clouds.rotation.y = p.mesh.rotation.y * 1.0 + (this.spinFrozen ? 0 : ((ms / 86_400_000) % 1000) * 0.0008);
    }
    for (const m of this.moons) {
      const [x, y, z] = moonSceneOffset(m.data, m.parent.data, ms);
      m.mesh.position.set(x, y, z);
    }
    this.sun.rotation.y = this.spinFrozen ? 0 : (ms / 86_400_000) * 0.1;
    this.updateMissionMarkers();
  }

  private updateMissionMarkers(): void {
    const earth = this.planets.find((p) => p.data.name === "Earth")!;
    for (const m of this.missions) {
      if (!m.curve) continue;
      const local = m.data.frame === "earth_local";
      if (local) m.holder.position.copy(earth.group.position);
      const p = missionMarkerAt(m.data, m.curve, this.ms, this.mode, this.tmp2);
      if (p) {
        if (local) p.add(earth.group.position);
        m.marker.position.copy(p);
        m.position.copy(p);
      }
      // In the Earth close-up only JWST and the Earth-local paths are relevant; a spacecraft
      // held at a planet would sit inside it in that planet's close-up.
      const inView = (local ? this.focusId === "Earth" : this.focusId !== "Earth" || m.data.name === "JWST") && heldAtBody(m.data, this.ms) !== this.focusId;
      m.visible = this.showMissions && inView && p !== null;
      m.line.visible = this.showMissions && missionPathVisible(m.data, this.ms) && (!local || this.focusId === "Earth");
    }
  }

  /** Reduced motion: no camera easing or damping, so camera moves are instant. */
  setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
    this.controls.enableDamping = !on;
    this.invalidate();
  }

  /** Stop planets and the Sun from spinning with the simulated clock (it would strobe at high speeds). */
  setSpinFrozen(frozen: boolean): void {
    if (frozen === this.spinFrozen) return;
    this.spinFrozen = frozen;
    this.invalidate();
    this.setTime(this.ms);
  }

  setDistanceMode(mode: DistanceMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.invalidate();
    this.rebuildOrbits();
    this.rebuildMissions();
    this.setTime(this.ms);
    if (this.focusId === "Sun" && this.goalDistance === null) this.goalDistance = this.overviewDistance();
  }

  getDistanceMode(): DistanceMode {
    return this.mode;
  }

  setVisibility(v: { orbits?: boolean; labels?: boolean; missions?: boolean }): void {
    this.invalidate();
    if (v.orbits !== undefined) this.showOrbits = v.orbits;
    if (v.labels !== undefined) this.showLabels = v.labels;
    if (v.missions !== undefined) this.showMissions = v.missions;
    for (const p of this.planets) p.orbit.visible = this.showOrbits;
    for (const m of this.moons) m.ring.visible = this.showOrbits;
    this.updateMissionMarkers();
  }

  // ---- focus ----

  private overviewDistance(): number {
    return this.mode === "compressed" ? 13 : 75;
  }

  sceneModeDistance(scene: SceneMode): number {
    const compressed = this.mode === "compressed";
    switch (scene) {
      case "inner_worlds": return compressed ? 3.4 : 5;
      case "gas_giants": return compressed ? 9 : 30;
      case "outer_worlds": return compressed ? 12 : 62;
      default: return this.overviewDistance();
    }
  }

  getFocus(): FocusId {
    return this.focusId;
  }

  private resolve(id: FocusId): { pos: THREE.Vector3; radius: number } | null {
    if (id === "Sun") return { pos: new THREE.Vector3(), radius: SUN_VISUAL_RADIUS };
    const p = this.planets.find((n) => n.data.name === id);
    if (p) return { pos: p.group.position.clone(), radius: p.radius };
    const m = this.moons.find((n) => n.data.name === id);
    if (m) return { pos: m.mesh.getWorldPosition(new THREE.Vector3()), radius: m.radius };
    const ms = this.missions.find((n) => `mission:${n.data.name}` === id);
    if (ms) return { pos: ms.position.clone(), radius: 0.05 };
    return null;
  }

  focus(id: FocusId, o: { distance?: number; direction?: THREE.Vector3; instant?: boolean } = {}): void {
    const r = this.resolve(id);
    if (!r) return;
    this.focusId = id;
    this.focusRadius = r.radius;
    this.invalidate();
    const isBody = id !== "Sun" && !id.startsWith("mission:");
    const portrait = this.camera.aspect < 0.8 ? 1.45 : 1;
    const distance = (o.distance ?? (id === "Sun" ? this.overviewDistance() : id.startsWith("mission:") ? this.missionDistance() : Math.max(r.radius * 6, 0.12))) * (o.distance === undefined && isBody ? portrait : 1);
    let dir = o.direction;
    if (!dir) {
      if (isBody) {
        // Look at the sunlit side from slightly above the ecliptic.
        const toSun = r.pos.clone().multiplyScalar(-1);
        if (toSun.lengthSq() < 1e-9) toSun.set(0, 0, 1);
        toSun.normalize();
        const side = new THREE.Vector3().crossVectors(toSun, new THREE.Vector3(0, 1, 0)).normalize();
        dir = toSun.multiplyScalar(0.85).add(new THREE.Vector3(0, 0.38, 0)).add(side.multiplyScalar(0.3)).normalize();
      } else {
        dir = this.camera.position.clone().sub(this.controls.target).normalize();
      }
    }
    this.goalDir = dir.clone().normalize();
    this.goalDistance = distance;
    const instant = o.instant || this.reducedMotion;
    this.transitioning = !instant;
    this.controls.minDistance = Math.max(r.radius * 1.35, 0.004);
    this.controls.maxDistance = this.mode === "compressed" ? 160 : 400;
    if (instant) {
      this.controls.target.copy(r.pos);
      this.camera.position.copy(r.pos).addScaledVector(this.goalDir, distance);
      this.goalDir = null;
      this.goalDistance = null;
    }
    this.updateMissionMarkers();
  }

  private missionDistance(): number {
    return this.mode === "compressed" ? 2.2 : 6;
  }

  zoomBy(factor: number): void {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const d = THREE.MathUtils.clamp(offset.length() * factor, this.controls.minDistance, this.controls.maxDistance);
    this.goalDir = offset.normalize();
    this.goalDistance = d;
    this.transitioning = true;
  }

  // ---- picking ----

  private bindPicking(): void {
    const c = this.opts.canvas;
    let down: { x: number; y: number; t: number } | null = null;
    c.addEventListener("pointerdown", (e) => {
      down = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    c.addEventListener("pointerup", (e) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      const quick = performance.now() - down.t < 500;
      down = null;
      if (moved > 6 || !quick) return;
      const id = this.pick(e.clientX, e.clientY);
      if (id && this.opts.onPick) this.opts.onPick(id);
    });
  }

  private pick(cx: number, cy: number): FocusId | null {
    const rect = this.opts.canvas.getBoundingClientRect();
    let best: FocusId | null = null;
    let bestD = 28;
    const test = (id: FocusId, world: THREE.Vector3) => {
      const p = this.tmp.copy(world).project(this.camera);
      if (p.z > 1) return;
      const sx = rect.left + ((p.x + 1) / 2) * rect.width;
      const sy = rect.top + ((1 - p.y) / 2) * rect.height;
      const d = Math.hypot(sx - cx, sy - cy);
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    };
    test("Sun", new THREE.Vector3());
    for (const p of this.planets) test(p.data.name, p.group.position);
    for (const m of this.moons) {
      if (this.moonVisible(m)) test(m.data.name, m.mesh.getWorldPosition(new THREE.Vector3()));
    }
    return best;
  }

  // ---- frame ----

  resize(): void {
    const c = this.opts.canvas;
    const w = Math.max(1, c.clientWidth);
    const h = Math.max(1, c.clientHeight);
    this.applyPixelRatio();
    this.renderer.setSize(w, h, false);
    this.invalidate();
    this.camera.aspect = w / h;
    // Keep the horizontal field of view usable on narrow portrait screens.
    this.camera.fov = w / h < 0.8 ? 58 : 45;
    this.applyInsets();
  }

  /** Reserve screen space covered by UI so the focused body is centred in the free area. */
  setInsets(top: number, bottom: number): void {
    if (top === this.insets.top && bottom === this.insets.bottom) return;
    this.insets = { top, bottom };
    this.invalidate();
    this.applyInsets();
  }

  /** Panels that sit over the view; labels are kept out from under them. */
  setPanels(panels: Bounds[]): void {
    this.panels = panels;
    this.invalidate();
  }

  private applyInsets(): void {
    const w = Math.max(1, this.opts.canvas.clientWidth);
    const h = Math.max(1, this.opts.canvas.clientHeight);
    const shift = Math.round((this.insets.bottom - this.insets.top) / 2);
    if (shift === 0) this.camera.clearViewOffset();
    else this.camera.setViewOffset(w, h, 0, shift, w, h);
    this.camera.updateProjectionMatrix();
  }

  private moonVisible(m: MoonNode): boolean {
    const camDist = this.camera.position.distanceTo(m.parent.group.position);
    return camDist < m.parent.radius * 90 || this.focusId === m.parent.data.name || this.focusId === m.data.name;
  }

  update(dt: number): void {
    const r = this.resolve(this.focusId);
    if (r) {
      this.focusPos.copy(r.pos);
      const k = this.transitioning && !this.reducedMotion ? 1 - Math.exp(-dt * 5) : 1;
      const delta = r.pos.clone().sub(this.controls.target);
      const move = delta.clone().multiplyScalar(k);
      this.controls.target.add(move);
      this.camera.position.add(move);
      if (this.goalDistance !== null || this.goalDir !== null) {
        const off = this.camera.position.clone().sub(this.controls.target);
        let d = off.length();
        const dir = off.normalize();
        const kk = this.reducedMotion ? 1 : 1 - Math.exp(-dt * 4.5);
        if (this.goalDir) {
          dir.lerp(this.goalDir, kk).normalize();
          if (dir.distanceTo(this.goalDir) < 0.004) this.goalDir = null;
        }
        if (this.goalDistance !== null) {
          d += (this.goalDistance - d) * kk;
          if (Math.abs(d / this.goalDistance - 1) < 0.004) {
            d = this.goalDistance;
            this.goalDistance = null;
          }
        }
        this.camera.position.copy(this.controls.target).addScaledVector(dir, d);
      }
      if (this.transitioning && delta.length() < Math.max(1e-4, r.radius * 0.02) && this.goalDistance === null && this.goalDir === null) this.transitioning = false;
    }
    if (this.transitioning || this.goalDistance !== null || this.goalDir !== null) this.dirty = true;
    this.controls.update();
    const now = performance.now();
    const timeDue = this.timeDirty && now - this.lastDrawAt >= this.timeInterval;
    if (this.contextLost || !(this.dirty || timeDue)) return;
    this.dirty = false;
    this.timeDirty = false;
    this.lastDrawAt = now;
    this.drawnMs = this.ms;
    const dist = this.camera.position.distanceTo(this.controls.target);
    this.camera.near = Math.max(0.0008, Math.min(0.5, dist * 0.02, this.focusRadius * 0.4));
    this.camera.far = 4000;
    this.camera.updateProjectionMatrix();

    const scale = dist * 0.0038;
    for (const m of this.missions) {
      m.marker.scale.setScalar(Math.max(scale, 0.003));
      m.marker.visible = m.visible;
    }
    for (const m of this.moons) {
      const vis = this.moonVisible(m);
      m.mesh.visible = vis;
      m.ring.visible = this.showOrbits && vis;
    }
    this.renderer.render(this.scene, this.camera);
    this.frames++;
    this.updateLabels();
  }

  private labelSize(el: HTMLElement): { w: number; h: number } {
    let size = this.labelSizes.get(el);
    if (!size) {
      el.style.display = "block";
      size = { w: el.offsetWidth, h: el.offsetHeight };
      if (size.w > 0) this.labelSizes.set(el, size);
    }
    return size;
  }

  private updateLabels(): void {
    const all = [this.sunLabel, this.innerLabel, ...this.planets.map((p) => p.label), ...this.moons.map((m) => m.label), ...this.missions.map((m) => m.label)];
    if (!this.showLabels) {
      for (const el of all) el.style.display = "none";
      return;
    }
    const w = this.opts.canvas.clientWidth;
    const h = this.opts.canvas.clientHeight;
    const screen = (world: THREE.Vector3): { x: number; y: number } | null => {
      const p = this.tmp.copy(world).project(this.camera);
      if (p.z > 1 || Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.05) return null;
      return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h };
    };
    const requests: LabelRequest[] = [];
    const idOf = new Map<HTMLElement, string>();
    const ask = (id: string, el: HTMLElement, at: { x: number; y: number } | null, offset: number, priority: number) => {
      if (!at) return;
      const { w: lw, h: lh } = this.labelSize(el);
      idOf.set(el, id);
      requests.push({ id, x: at.x, y: at.y, offset, w: lw, h: lh, priority: this.focusId === id ? 0 : priority });
    };

    const origin = new THREE.Vector3();
    ask("Sun", this.sunLabel, screen(origin), Math.min(this.screenRadius(SUN_VISUAL_RADIUS, origin), 400), 1);

    // From far away Mercury to Mars crowd around the Sun; name them once.
    const inner = this.planets.slice(0, 4);
    const innerPts = inner.map((p) => screen(p.group.position));
    const focusInner = inner.some((p) => p.data.name === this.focusId);
    const cluster = !focusInner && innerPts.every((p) => p !== null) ? clusterOf(innerPts as { x: number; y: number }[], 90) : null;
    if (cluster) ask("inner", this.innerLabel, cluster, cluster.radius, 2);
    this.planets.forEach((p, i) => {
      if (cluster && i < 4) return;
      ask(p.data.name, p.label, screen(p.group.position), Math.min(this.screenRadius(p.radius, p.group.position), 400), 2 + i / 100);
    });

    // A moon or spacecraft passing behind a planet is hidden by its disc; so is its name.
    const behindPlanet = (world: THREE.Vector3, at: { x: number; y: number } | null): boolean => {
      if (!at) return false;
      const d = this.camera.position.distanceTo(world);
      return this.planets.some((p) => {
        if (this.camera.position.distanceTo(p.group.position) >= d) return false;
        const c = screen(p.group.position);
        return c !== null && Math.hypot(at.x - c.x, at.y - c.y) < this.screenRadius(p.radius, p.group.position);
      });
    };
    for (const m of this.moons) {
      const near = this.focusId === m.data.name || this.focusId === m.parent.data.name || this.camera.position.distanceTo(m.parent.group.position) < m.parent.radius * 14;
      if (!near || !m.mesh.visible) continue;
      const world = m.mesh.getWorldPosition(new THREE.Vector3());
      const at = screen(world);
      if (!behindPlanet(world, at)) ask(m.data.name, m.label, at, this.screenRadius(m.radius, world), 3);
    }
    for (const ms of this.missions) {
      if (!ms.visible) continue;
      const at = screen(ms.position);
      if (!behindPlanet(ms.position, at)) ask(`mission:${ms.data.name}`, ms.label, at, 4, 4);
    }

    const placed = placeLabels(requests, { left: 4, top: this.insets.top, right: w - 4, bottom: h - this.insets.bottom }, this.panels);
    for (const el of all) {
      const id = idOf.get(el);
      const p = id === undefined ? null : placed.get(id);
      if (!p) {
        el.style.display = "none";
        continue;
      }
      el.style.display = "block";
      el.dataset.side = p.side;
      el.style.transform = `translate(${Math.round(p.left)}px, ${Math.round(p.top)}px)`;
    }
  }

  private screenRadius(radius: number, world: THREE.Vector3): number {
    const dCam = this.camera.position.distanceTo(world);
    const h = this.opts.canvas.clientHeight;
    return (radius / (Math.tan((this.camera.fov * Math.PI) / 360) * dCam)) * (h / 2);
  }

  dispose(): void {
    this.renderer.dispose();
  }
}
