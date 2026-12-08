import "./style.css";
import { Vector3 } from "three";
import { MISSIONS, missionJumpMs } from "./data/missions";
import { BOOKMARKS, TOURS, type Tour, type TourStep } from "./data/tours";
import { MOONS, PLANETS } from "./data/bodies";
import { moonsOf } from "./astro/layout";
import { focusFallback } from "./astro/missionpath";
import { TIMELINE_END_MS, TIMELINE_START_MS, clampToTimeline } from "./astro/time";
import { Clock, SPEEDS, dateInputValue, formatUtc, parseDateInput } from "./clock";
import { SolarScene } from "./render/scene";
import { motionPreference, shouldFreezeSpin, timeRedrawInterval } from "./motion";
import { TourRunner } from "./tour";
import { describe } from "./ui/info";

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
};

function webglAvailable(): boolean {
  if (new URLSearchParams(location.search).has("nowebgl")) return false;
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

function setupCredits(): void {
  const dlg = $<HTMLDialogElement>("credits");
  $("credits-open").addEventListener("click", () => {
    if (typeof dlg.showModal === "function") dlg.showModal();
    else dlg.setAttribute("open", "");
  });
}

function showNoWebgl(): void {
  document.body.classList.add("no-gl");
  $("nowebgl").hidden = false;
  $("view").hidden = true;
}

declare global {
  interface Window {
    __gravity?: { frames: () => number; focus: () => string; ms: () => number; live: () => boolean; mode: () => string; distance: () => number };
  }
}

function start(): void {
  setupCredits();
  if (!webglAvailable()) return showNoWebgl();

  $("reload").addEventListener("click", () => location.reload());
  const canvas = $<HTMLCanvasElement>("view");
  let scene: SolarScene;
  try {
    scene = new SolarScene({
      canvas,
      labels: $("labels"),
      onPick: (id) => focusBody(id),
      onContextLost: () => {
        document.body.classList.add("context-lost");
        $("contextlost").hidden = false;
      },
      onContextRestored: () => {
        document.body.classList.remove("context-lost");
        $("contextlost").hidden = true;
      },
    });
  } catch (err) {
    console.error(err);
    return showNoWebgl();
  }

  const clock = new Clock();
  let userTrue = false;
  /** Any camera, focus or clock change by the user pauses a running tour, so the tour does not yank the view back. */
  function takeOver(): void {
    tours.pause();
  }

  // ---- dock layout ----
  const dock = $("dock");
  // Portrait phones stack the plate and the body strip above the controls; see style.css.
  const phone = window.matchMedia("(max-width: 720px) and (min-height: 501px)");
  const syncDock = () => {
    document.documentElement.style.setProperty("--dock-h", `${dock.offsetHeight}px`);
    document.documentElement.style.setProperty("--strip-h", `${$("bodies").offsetHeight}px`);
    // On phones the info card and body strip also sit over the lower part of the view.
    const vh = window.innerHeight;
    let covered = vh - dock.getBoundingClientRect().top;
    if (phone.matches) {
      for (const id of ["bodies", "info"]) {
        const el = $(id);
        if (el.getClientRects().length > 0) covered = Math.max(covered, vh - el.getBoundingClientRect().top);
      }
    }
    scene.setInsets($("topbar").offsetHeight, Math.round(covered));
    const panels = [];
    for (const id of ["info", "bodies"]) {
      const el = $(id);
      if (el.getClientRects().length === 0) continue;
      const r = el.getBoundingClientRect();
      // The plate's scrim fades out to the right of it; keep labels clear of the fade too.
      panels.push({ left: r.left, top: r.top, right: r.right + (id === "info" ? 32 : 0), bottom: r.bottom });
    }
    scene.setPanels(panels);
  };
  new ResizeObserver(syncDock).observe(dock);
  new ResizeObserver(syncDock).observe($("info"));
  new ResizeObserver(syncDock).observe($("bodies"));
  window.addEventListener("resize", syncDock);
  syncDock();

  const tabs = Array.from(dock.querySelectorAll<HTMLButtonElement>(".tabs button"));
  const groups = Array.from(dock.querySelectorAll<HTMLElement>(".group"));
  const selectTab = (name: string) => {
    for (const t of tabs) {
      t.setAttribute("aria-selected", String(t.dataset.tab === name));
      t.tabIndex = t.dataset.tab === name ? 0 : -1;
    }
    for (const g of groups) g.classList.toggle("active", g.dataset.group === name);
    syncDock();
  };
  for (const t of tabs) {
    t.addEventListener("click", () => selectTab(t.dataset.tab!));
    t.addEventListener("keydown", (e) => {
      const i = tabs.indexOf(t);
      const next = e.key === "ArrowRight" ? (i + 1) % tabs.length : e.key === "ArrowLeft" ? (i + tabs.length - 1) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
      if (next < 0) return;
      e.preventDefault();
      selectTab(tabs[next]!.dataset.tab!);
      tabs[next]!.focus();
    });
  }
  selectTab("time");

  // ---- bodies list ----
  const nav = $("bodies");
  const focusBody = (id: string) => {
    takeOver();
    scene.focus(id);
    renderBodies();
    renderInfo();
  };
  const chip = (id: string, label: string, color: string, cls = "") => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `chip ${cls}`.trim();
    b.dataset.id = id;
    b.setAttribute("aria-pressed", String(scene.getFocus() === id));
    const dot = document.createElement("span");
    dot.className = "dot";
    dot.style.background = color;
    b.append(dot, document.createTextNode(label));
    b.addEventListener("click", () => focusBody(id));
    return b;
  };
  function renderBodies(): void {
    const f = scene.getFocus();
    const moon = MOONS.find((m) => m.name === f);
    const showMoonsOf = moon ? moon.parent : PLANETS.some((p) => p.name === f) ? f : null;
    nav.replaceChildren(chip("Sun", "Sun", "#ffcf70"));
    for (const p of PLANETS) {
      nav.appendChild(chip(p.name, p.name, p.accent));
      if (p.name === showMoonsOf) for (const m of moonsOf(p.name)) nav.appendChild(chip(m.name, m.name, m.accent, "moon"));
    }
    nav.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }

  // ---- info ----
  const infoName = $("info-name");
  const infoKind = $("info-kind");
  const infoFact = $("info-fact");
  const infoStats = $("info-stats");
  const announce = $("announce");
  let infoKey = "";
  let announced = "";
  const setText = (el: HTMLElement, text: string) => {
    if (el.textContent !== text) el.textContent = text;
  };
  function renderInfo(): void {
    const f = scene.getFocus();
    const view = describe(f, clock.ms);
    setText(infoName, view.name);
    setText(infoKind, view.kind);
    setText(infoFact, view.fact);
    // Screen readers hear the name and kind once per selection, not the live numbers.
    if (f !== announced) {
      if (announced) announce.textContent = view.kind ? `${view.name}, ${view.kind}` : view.name;
      announced = f;
    }
    const key = f + view.stats.map((s) => s[0]).join();
    if (key !== infoKey) {
      infoKey = key;
      infoStats.replaceChildren(
        ...view.stats.flatMap(([k]) => {
          const dt = document.createElement("dt");
          dt.textContent = k;
          const dd = document.createElement("dd");
          return [dt, dd];
        }),
      );
    }
    const dds = infoStats.querySelectorAll("dd");
    view.stats.forEach(([, v], i) => {
      if (dds[i] && dds[i]!.textContent !== v) dds[i]!.textContent = v;
    });
  }

  // ---- time controls ----
  const speeds = $("speeds");
  SPEEDS.forEach((s, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = s.label;
    b.dataset.index = String(i);
    b.addEventListener("click", () => {
      takeOver();
      clock.setSpeed(i);
      syncTime(true);
    });
    speeds.appendChild(b);
  });
  const jump = $<HTMLSelectElement>("jump");
  for (const b of BOOKMARKS) {
    const o = document.createElement("option");
    o.value = b.id;
    o.textContent = b.label;
    jump.appendChild(o);
  }
  const jumpTo = (id: string) => {
    const b = BOOKMARKS.find((x) => x.id === id);
    if (!b) return;
    if (id === "now") clock.goLive();
    else {
      clock.setTime(b.at(clock.ms));
      clock.playing = false;
    }
    syncTime(true);
  };
  jump.addEventListener("change", () => {
    takeOver();
    jumpTo(jump.value);
    jump.value = "";
  });
  $("live").addEventListener("click", () => {
    takeOver();
    clock.goLive();
    syncTime(true);
  });
  $("play").addEventListener("click", () => {
    takeOver();
    clock.togglePlay();
    syncTime(true);
  });
  $("reverse").addEventListener("click", () => {
    takeOver();
    clock.toggleReverse();
    syncTime(true);
  });
  const slider = $<HTMLInputElement>("timeline");
  let scrubbing = false;
  slider.addEventListener("input", () => {
    takeOver();
    scrubbing = true;
    clock.setTime(TIMELINE_START_MS + (Number(slider.value) / 10000) * (TIMELINE_END_MS - TIMELINE_START_MS));
    clock.playing = false;
    syncTime(false);
    slider.setAttribute("aria-valuetext", `${dateInputValue(clock.ms)} UTC`);
  });
  slider.addEventListener("change", () => {
    scrubbing = false;
  });
  // Decade ticks under the timeline, a labelled one every 50 years, and a mark at today.
  {
    const ticks = $("ticks");
    const span = TIMELINE_END_MS - TIMELINE_START_MS;
    const at = (ms: number) => `${(((ms - TIMELINE_START_MS) / span) * 100).toFixed(3)}%`;
    const first = new Date(TIMELINE_START_MS).getUTCFullYear();
    const last = new Date(TIMELINE_END_MS).getUTCFullYear();
    for (let y = first; y <= last; y += 10) {
      const t = document.createElement("span");
      t.style.left = at(Date.UTC(y, 0, 1));
      if (y === first || y % 50 === 0) {
        t.className = "major";
        t.dataset.year = String(y);
      }
      ticks.appendChild(t);
    }
    const now = document.createElement("span");
    now.className = "now";
    now.style.left = at(clampToTimeline(Date.now()));
    ticks.appendChild(now);
  }
  const dateInput = $<HTMLInputElement>("date");
  // Chrome fires change after every segment, so typing 2026 passes through the years 0002, 0020 and 0202.
  // Show the message once typing pauses, or on Enter, instead of flashing it on each digit.
  let reportTimer = 0;
  const reportDate = () => {
    clearTimeout(reportTimer);
    if (document.activeElement === dateInput && dateInput.validity.customError) dateInput.reportValidity();
  };
  dateInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") reportDate();
  });
  dateInput.addEventListener("change", () => {
    clearTimeout(reportTimer);
    const r = parseDateInput(dateInput.value);
    if (r && "error" in r) {
      dateInput.setCustomValidity(r.error);
      reportTimer = window.setTimeout(reportDate, 1200);
      return;
    }
    dateInput.setCustomValidity("");
    if (r) {
      takeOver();
      clock.setTime(r.ms);
      clock.playing = false;
      syncTime(true);
    }
  });
  // A rejected date stays in the field while it has focus; put the shown date back when the user leaves it.
  dateInput.addEventListener("blur", () => {
    clearTimeout(reportTimer);
    if (!dateInput.validity.customError) return;
    dateInput.setCustomValidity("");
    dateInput.value = dateInputValue(clock.ms);
  });

  const clockMin = $("clock-min");
  const clockSec = $("clock-sec");
  const modeEl = $("clock-mode");
  const playBtn = $("play");
  const playIcon = $("play-icon");
  const PAUSE = "M7 5h4v14H7zM13 5h4v14h-4z";
  const PLAY = "M8 5v14l11-7z";
  function syncTime(full: boolean): void {
    const stamp = formatUtc(clock.ms);
    setText(clockMin, stamp.slice(0, 16));
    setText(clockSec, stamp.slice(16));
    const state = clock.live ? "Live" : !clock.playing ? "Paused" : `${clock.reverse ? "Reverse " : ""}${SPEEDS[clock.speedIndex]!.label}`;
    if (modeEl.textContent !== state) modeEl.textContent = state;
    modeEl.classList.toggle("live", clock.live);
    if (full) {
      $("live").setAttribute("aria-pressed", String(clock.live));
      $("reverse").setAttribute("aria-pressed", String(clock.reverse && !clock.live));
      const showPlay = !clock.playing && !clock.live;
      playBtn.setAttribute("aria-label", showPlay ? "Play" : "Pause");
      playIcon.firstElementChild!.setAttribute("d", showPlay ? PLAY : PAUSE);
      speeds.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", String(i === clock.speedIndex && clock.playing)));
      if (document.activeElement !== dateInput) dateInput.value = dateInputValue(clock.ms);
      const spoken = `${dateInputValue(clock.ms)} UTC`;
      if (slider.getAttribute("aria-valuetext") !== spoken) slider.setAttribute("aria-valuetext", spoken);
    }
    const pos = String(Math.round(clock.fraction * 10000));
    if (!scrubbing && slider.value !== pos) slider.value = pos;
  }

  // ---- view controls ----
  const toggle = (id: string, on: (v: boolean) => void) => {
    const b = $(id);
    b.addEventListener("click", () => {
      const v = b.getAttribute("aria-pressed") !== "true";
      b.setAttribute("aria-pressed", String(v));
      on(v);
    });
  };
  toggle("t-orbits", (v) => scene.setVisibility({ orbits: v }));
  toggle("t-labels", (v) => scene.setVisibility({ labels: v }));
  toggle("t-missions", (v) => scene.setVisibility({ missions: v }));
  /** The True distances toggle always shows the mode on screen, including the one a tour step chose. */
  const showDistanceMode = (mode: "true" | "compressed") => {
    scene.setDistanceMode(mode);
    $("t-true").setAttribute("aria-pressed", String(mode === "true"));
  };
  toggle("t-true", (v) => {
    takeOver();
    userTrue = v;
    showDistanceMode(v ? "true" : "compressed");
  });
  const zoom = (factor: number) => {
    takeOver();
    scene.zoomBy(factor);
  };
  scene.controls.addEventListener("start", takeOver);
  $("zoom-in").addEventListener("click", () => zoom(0.6));
  $("zoom-out").addEventListener("click", () => zoom(1.6));
  $("overview").addEventListener("click", () => {
    if (tours.active) tours.stop();
    scene.focus("Sun", { direction: new Vector3(0, 0.55, 0.83) });
    renderBodies();
    renderInfo();
  });

  // ---- missions ----
  const missions = $("missions");
  for (const m of MISSIONS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    const dot = document.createElement("span");
    dot.className = "dot";
    dot.style.background = m.color;
    b.append(dot, document.createTextNode(m.label));
    const at = missionJumpMs(m);
    b.title = `${m.name}: jump to ${dateInputValue(at)}, during the flight`;
    b.addEventListener("click", () => {
      clock.setTime(at);
      clock.playing = false;
      syncTime(true);
      scene.setTime(clock.ms);
      if (m.frame === "earth_local") focusBody("Earth");
      else focusBody(`mission:${m.name}`);
    });
    missions.appendChild(b);
  }

  // ---- tours ----
  const tourbar = $("tourbar");
  const tourBox = $("tours");
  const applyStep = (step: TourStep) => {
    if (step.jump) {
      const bm = BOOKMARKS.find((b) => b.id === step.jump)!;
      if (step.jump === "now") clock.goLive();
      else {
        clock.setTime(bm.at(clock.ms));
        clock.setSpeed(0);
        clock.playing = true;
      }
      syncTime(true);
      scene.setTime(clock.ms);
    }
    showDistanceMode(step.scaleStory || userTrue ? "true" : "compressed");
    if (step.focusBody) scene.focus(step.focusBody);
    else scene.focus("Sun", { distance: scene.sceneModeDistance(step.scene), direction: new Vector3(0, step.scene === "full_system" ? 0.55 : 0.4, 0.83) });
    renderBodies();
    renderInfo();
  };
  const tourState = $("tour-state");
  const markTour = (id: string | null) => {
    for (const b of tourBox.querySelectorAll<HTMLButtonElement>("button")) b.setAttribute("aria-pressed", String(b.dataset.id === id));
  };
  const tours = new TourRunner({
    enter: (step, tour: Tour, index) => {
      document.body.classList.add("touring");
      tourbar.hidden = false;
      tourState.hidden = true;
      const title = `${tour.label}, ${index + 1} of ${tour.steps.length}: ${step.title}`;
      $("tour-title").textContent = title;
      $("tour-caption").textContent = step.caption;
      markTour(tour.id);
      applyStep(step);
      // After applyStep: a step that changes the focus would otherwise replace this with the body's name.
      announce.textContent = title;
    },
    exit: () => {
      document.body.classList.remove("touring");
      tourbar.hidden = true;
      markTour(null);
      showDistanceMode(userTrue ? "true" : "compressed");
    },
    paused: () => {
      tourState.hidden = false;
    },
  });
  const motion = motionPreference();
  const applyMotion = (reduced: boolean) => {
    scene.setReducedMotion(reduced);
    tours.autoAdvance = !reduced;
    document.body.classList.toggle("reduced-motion", reduced);
  };
  applyMotion(motion.reduced);
  motion.onChange(applyMotion);
  for (const t of TOURS) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.id = t.id;
    b.setAttribute("aria-pressed", "false");
    b.textContent = t.label;
    b.title = t.description;
    b.addEventListener("click", () => tours.start(t));
    tourBox.appendChild(b);
  }
  $("tour-stop").addEventListener("click", () => tours.stop());
  $("tour-next").addEventListener("click", () => tours.next());
  $("tour-prev").addEventListener("click", () => tours.prev());

  // ---- keyboard ----
  const credits = $<HTMLDialogElement>("credits");
  const keys = $("keys");
  // Older Safari and Firefox have no Popover API; the legend and its button are hidden there by CSS.
  const hasPopover = typeof keys.togglePopover === "function";
  // beforetoggle fires synchronously, so the flag is set before any later key. On close it stays
  // set until the next task: Escape that closes the legend must not also stop a running tour.
  let legendOpen = false;
  keys.addEventListener("beforetoggle", (e) => {
    if ((e as ToggleEvent).newState === "open") legendOpen = true;
    else setTimeout(() => { legendOpen = false; }, 0);
  });
  window.addEventListener("keydown", (e) => {
    if (credits.open) return; // the dialog owns the keyboard, including Escape
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "+" || e.key === "=") zoom(0.6);
    else if (e.key === "-" || e.key === "_") zoom(1.6);
    else if (e.key === "0") $("overview").click();
    else if (e.key >= "1" && e.key <= "8") focusBody(PLANETS[Number(e.key) - 1]!.name);
    else if (e.key === "s" || e.key === "S") focusBody("Sun");
    else if (e.key === "?" && hasPopover) keys.togglePopover();
    else if (e.key === " " && tag !== "BUTTON") {
      e.preventDefault();
      takeOver();
      clock.togglePlay();
      syncTime(true);
    } else if (e.key === "Escape" && tours.active && !legendOpen) tours.stop();
  });

  // ---- loop ----
  window.addEventListener("resize", () => scene.resize());
  new ResizeObserver(() => scene.resize()).observe(canvas);
  let last = performance.now();
  let infoTimer = 0;
  const loop = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    clock.tick(dt);
    tours.update(dt);
    scene.setSpinFrozen(shouldFreezeSpin(motion.reduced, clock));
    scene.setTimeRedrawInterval(timeRedrawInterval(clock));
    scene.setTime(clock.ms);
    const fallback = focusFallback(scene.getFocus(), clock.ms, MISSIONS);
    if (fallback) {
      scene.focus(fallback);
      renderBodies();
      renderInfo();
    }
    scene.update(dt);
    syncTime(false);
    if (tours.active) $("tour-bar").style.width = `${(tours.progress * 100).toFixed(1)}%`;
    infoTimer += dt;
    if (infoTimer > 0.25) {
      infoTimer = 0;
      renderInfo();
      syncTime(true);
    }
    requestAnimationFrame(loop);
  };

  renderBodies();
  renderInfo();
  syncTime(true);
  requestAnimationFrame(loop);
  window.__gravity = {
    frames: () => scene.frames,
    focus: () => scene.getFocus(),
    ms: () => clock.ms,
    live: () => clock.live,
    mode: () => scene.getDistanceMode(),
    distance: () => scene.camera.position.distanceTo(scene.controls.target),
  };
  document.body.dataset.ready = "true";
}

start();
