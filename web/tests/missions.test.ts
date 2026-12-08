import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { heliocentricPosition, longitudeDeg } from "../src/astro/ephemeris";
import { L2_AU, L2_MIN_SCENE_OFFSET, focusFallback, heldAtBody, l2ScenePosition, missionCurve, missionMarkerAt, missionPathVisible, missionPointAt } from "../src/astro/missionpath";
import { MOONS, PLANETS } from "../src/data/bodies";
import { MISSIONS, missionJumpMs, type MissionData } from "../src/data/missions";
import { moonOffset, planetScenePosition, toScene } from "../src/astro/layout";
import { describe as describeInfo } from "../src/ui/info";

const MODES = ["compressed", "true"] as const;
const mission = (name: string): MissionData => MISSIONS.find((m) => m.name === name)!;
const utc = (y: number, m: number, d: number, h = 0, min = 0) => Date.UTC(y, m - 1, d, h, min);
const EARTH_KM = PLANETS.find((p) => p.name === "Earth")!.radiusKm;
const MOON = MOONS.find((m) => m.name === "Moon")!;

function at(name: string, ms: number, mode: (typeof MODES)[number]): THREE.Vector3 {
  const m = mission(name);
  return missionPointAt(m, missionCurve(m, mode), ms);
}

function planet(name: string, ms: number, mode: (typeof MODES)[number]): THREE.Vector3 {
  return new THREE.Vector3(...planetScenePosition(name, ms, mode));
}

/** Heliocentric ecliptic longitude of a scene-space point, in degrees. */
function sceneLongitude(v: THREE.Vector3): number {
  return longitudeDeg({ x: v.x, y: -v.z, z: v.y });
}

describe("mission paths meet the planets on the encounter dates", () => {
  const encounters: [string, number, string][] = [
    ["Voyager 1", utc(1979, 3, 5, 12, 5), "Jupiter"],
    ["Voyager 1", utc(1980, 11, 12, 23, 46), "Saturn"],
    ["Cassini-Huygens", utc(1998, 4, 26), "Venus"],
    ["Cassini-Huygens", utc(1999, 6, 24), "Venus"],
    ["Cassini-Huygens", utc(1999, 8, 18), "Earth"],
    ["Cassini-Huygens", utc(2000, 12, 30), "Jupiter"],
    ["Cassini-Huygens", utc(2004, 7, 1), "Saturn"],
    ["Parker Solar Probe", utc(2018, 10, 3), "Venus"],
    ["Parker Solar Probe", utc(2021, 10, 16), "Venus"],
    ["Parker Solar Probe", utc(2024, 11, 6), "Venus"],
    ["Voyager 1", utc(1977, 9, 5, 12, 56), "Earth"],
  ];
  for (const mode of MODES) {
    for (const [name, ms, body] of encounters) {
      it(`${name} is at ${body} on ${new Date(ms).toISOString().slice(0, 10)} (${mode})`, () => {
        expect(at(name, ms, mode).distanceTo(planet(body, ms, mode))).toBeLessThan(1e-6);
      });
    }
  }

  it("puts Voyager 1 near the real longitudes of Jupiter and Saturn, not at the old schematic angles", () => {
    const jup = at("Voyager 1", utc(1979, 3, 5, 12, 5), "true");
    const sat = at("Voyager 1", utc(1980, 11, 12, 23, 46), "true");
    expect(Math.abs(sceneLongitude(jup) - 127.5)).toBeLessThan(2);
    expect(Math.abs(sceneLongitude(sat) - 182)).toBeLessThan(2);
  });

  it("puts Cassini at Saturn's longitude (about 106 degrees) in July 2004", () => {
    const end = at("Cassini-Huygens", utc(2004, 7, 1), "true");
    expect(Math.abs(sceneLongitude(end) - 106)).toBeLessThan(2);
  });
});

describe("Voyager 1 leaves the ecliptic plane", () => {
  it("stays in the plane at Saturn and is well above it later", () => {
    const sat = at("Voyager 1", utc(1980, 11, 12, 23, 46), "true");
    const later = at("Voyager 1", utc(1990, 2, 14), "true");
    expect(Math.abs(sat.y)).toBeLessThan(0.6);
    expect(later.y).toBeGreaterThan(15);
    expect(later.length()).toBeCloseTo(40.5, 5);
  });
});

describe("JWST follows Earth at Sun-Earth L2", () => {
  for (const mode of MODES) {
    it(`sits on the Sun-Earth line beyond Earth on the 2022-01-24 bookmark (${mode})`, () => {
      const ms = utc(2022, 1, 24, 19, 0);
      const j = at("JWST", ms, mode);
      const e = planet("Earth", ms, mode);
      expect(j.clone().normalize().angleTo(e.clone().normalize())).toBeLessThan(1e-6);
      expect(j.length()).toBeGreaterThan(e.length());
      expect(Math.abs(sceneLongitude(j) - sceneLongitude(e))).toBeLessThan(1e-4);
    });
    it(`keeps following Earth at L2 after insertion, years later too (${mode})`, () => {
      const m = mission("JWST");
      const curve = missionCurve(m, mode);
      for (const ms of [utc(2022, 6, 3), utc(2023, 9, 14), utc(2026, 12, 6)]) {
        const j = missionMarkerAt(m, curve, ms, mode);
        expect(j).not.toBeNull();
        expect(j!.distanceTo(l2ScenePosition(ms, mode))).toBeLessThan(1e-9);
        expect(Math.abs(sceneLongitude(j!) - sceneLongitude(planet("Earth", ms, mode)))).toBeLessThan(1e-4);
      }
    });
  }

  it("uses the real distance when it is large enough to see, about 1.5 million km", () => {
    expect(L2_AU * 149_597_870.7).toBeGreaterThan(1.4e6);
    expect(L2_AU * 149_597_870.7).toBeLessThan(1.6e6);
    const ms = utc(2022, 1, 24, 19, 0);
    const j = at("JWST", ms, "true");
    const e = planet("Earth", ms, "true");
    expect(j.distanceTo(e)).toBeCloseTo(L2_MIN_SCENE_OFFSET, 6);
  });
});

describe("Apollo 11 reaches the Moon", () => {
  const m = mission("Apollo 11");
  const moonAt = (ms: number) => new THREE.Vector3(...moonOffset(MOON, EARTH_KM, ms));

  it("is at the Moon at landing and at lunar liftoff", () => {
    const curve = missionCurve(m, "compressed");
    for (const ms of [utc(1969, 7, 20, 20, 17), utc(1969, 7, 21, 17, 54)]) {
      expect(missionPointAt(m, curve, ms).distanceTo(moonAt(ms))).toBeLessThan(1e-9);
    }
  });

  it("is next to Earth at launch and at splashdown, and between Earth and the Moon on the way", () => {
    const curve = missionCurve(m, "compressed");
    const start = missionPointAt(m, curve, m.launchMs);
    const end = missionPointAt(m, curve, m.endMs);
    const moonDist = moonAt(utc(1969, 7, 20, 20, 17)).length();
    expect(start.length()).toBeLessThan(0.4 * moonDist);
    expect(end.length()).toBeLessThan(0.4 * moonDist);
    const mid = missionPointAt(m, curve, utc(1969, 7, 18, 3));
    expect(mid.length()).toBeGreaterThan(0.3 * moonDist);
    expect(mid.length()).toBeLessThan(0.7 * moonDist);
  });
});

describe("mission data", () => {
  it("has waypoints in time order, starting at launch and ending at the end date", () => {
    for (const m of MISSIONS) {
      expect(m.waypoints[0]!.at).toBe(m.launchMs);
      expect(m.waypoints[m.waypoints.length - 1]!.at).toBe(m.endMs);
      for (let i = 1; i < m.waypoints.length; i++) expect(m.waypoints[i]!.at).toBeGreaterThan(m.waypoints[i - 1]!.at);
    }
  });
  it("only references known planets", () => {
    for (const m of MISSIONS) {
      for (const w of m.waypoints) {
        const a = w.anchor;
        const name = "body" in a ? a.body : "bodyDir" in a ? a.bodyDir : null;
        if (name) expect(() => heliocentricPosition(name, w.at)).not.toThrow();
      }
    }
  });
  it("converts heliocentric anchors with the same mapping as the planets", () => {
    const p = heliocentricPosition("Jupiter", utc(1979, 3, 5));
    expect(toScene(p, "true")[0]).toBeCloseTo(planetScenePosition("Jupiter", utc(1979, 3, 5), "true")[0], 12);
  });
});

describe("mission markers outside the mission dates", () => {
  const DAY = 86_400_000;
  for (const mode of MODES) {
    it(`hides missions after their last waypoint and every mission before launch (${mode})`, () => {
      for (const name of ["Voyager 1", "Parker Solar Probe", "Apollo 11"]) {
        const m = mission(name);
        const curve = missionCurve(m, mode);
        expect(missionMarkerAt(m, curve, m.launchMs - DAY, mode)).toBeNull();
        expect(missionMarkerAt(m, curve, m.endMs + DAY, mode)).toBeNull();
        expect(missionMarkerAt(m, curve, (m.launchMs + m.endMs) / 2, mode)).not.toBeNull();
      }
    });
  }

  it("draws the Apollo 11 path only during the flight, the heliocentric paths from launch on", () => {
    const apollo = mission("Apollo 11");
    expect(missionPathVisible(apollo, utc(1969, 7, 20, 20, 17))).toBe(true);
    expect(missionPathVisible(apollo, utc(1970, 7, 20))).toBe(false);
    expect(missionPathVisible(apollo, utc(2026, 7, 20))).toBe(false);
    expect(missionPathVisible(mission("Voyager 1"), utc(2026, 7, 20))).toBe(true);
    expect(missionPathVisible(mission("Voyager 1"), utc(1965, 1, 1))).toBe(false);
  });

  it("drops the transfer path of a held spacecraft once it has arrived, since the marker moves on without it", () => {
    expect(missionPathVisible(mission("JWST"), utc(2022, 1, 10))).toBe(true);
    expect(missionPathVisible(mission("JWST"), utc(2026, 12, 6))).toBe(false);
    expect(missionPathVisible(mission("Cassini-Huygens"), utc(2010, 6, 1))).toBe(false);
  });

  it("moves the camera off a spacecraft once it leaves the chart", () => {
    const voyager = mission("Voyager 1");
    expect(focusFallback("mission:Voyager 1", voyager.endMs + DAY, MISSIONS)).toBe("Sun");
    expect(focusFallback("mission:Voyager 1", voyager.launchMs - DAY, MISSIONS)).toBe("Sun");
    expect(focusFallback("mission:Voyager 1", missionJumpMs(voyager), MISSIONS)).toBeNull();
    expect(focusFallback("mission:JWST", utc(2026, 12, 6), MISSIONS)).toBeNull();
    expect(focusFallback("Mars", utc(2026, 12, 6), MISSIONS)).toBeNull();
  });
});

describe("Cassini stays at Saturn until the end of the mission", () => {
  for (const mode of MODES) {
    it(`is at Saturn in 2010 and gone after 15 September 2017 (${mode})`, () => {
      const m = mission("Cassini-Huygens");
      const curve = missionCurve(m, mode);
      const ms = utc(2010, 6, 1);
      expect(missionMarkerAt(m, curve, ms, mode)!.distanceTo(planet("Saturn", ms, mode))).toBeLessThan(1e-6);
      expect(missionMarkerAt(m, curve, utc(2017, 9, 14), mode)).not.toBeNull();
      expect(missionMarkerAt(m, curve, utc(2017, 9, 16), mode)).toBeNull();
    });
  }

  it("counts as held at Saturn only after orbit insertion, so the Saturn close-up can leave it out", () => {
    const m = mission("Cassini-Huygens");
    expect(heldAtBody(m, utc(2010, 6, 1))).toBe("Saturn");
    expect(heldAtBody(m, utc(2001, 1, 1))).toBeNull();
    expect(heldAtBody(mission("JWST"), utc(2026, 12, 6))).toBeNull();
  });
});

describe("mission plates say what happens after the last waypoint", () => {
  const after = (name: string) => describeInfo(`mission:${name}`, utc(2026, 12, 6)).stats.find(([k]) => k === "After that")![1];
  it("does not call operating spacecraft finished", () => {
    expect(after("Voyager 1")).toBe("still operating, not drawn");
    expect(after("Parker Solar Probe")).toBe("still operating, not drawn");
    expect(after("JWST")).toBe("shown where it is now");
    expect(after("Cassini-Huygens")).toBe("at its last waypoint until 2017-09-15");
    expect(after("Apollo 11")).toBe("mission over, not drawn");
  });
});

describe("mission buttons", () => {
  it("jump to a date during the flight, where the spacecraft is drawn", () => {
    for (const m of MISSIONS) {
      const ms = missionJumpMs(m);
      expect(ms).toBeGreaterThan(m.launchMs);
      expect(ms).toBeLessThan(m.endMs);
      expect(missionMarkerAt(m, missionCurve(m, "compressed"), ms, "compressed")).not.toBeNull();
    }
  });
});
