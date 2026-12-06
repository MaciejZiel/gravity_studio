/** Guided tours, same steps as orbit_sim/tours.py. */

export type SceneMode = "full_system" | "inner_worlds" | "outer_worlds" | "gas_giants" | "focus";

export interface TourStep {
  key: string;
  title: string;
  caption: string;
  scene: SceneMode;
  duration: number; // seconds
  focusBody?: string;
  jump?: JumpAction;
  scaleStory?: boolean;
}

export type JumpAction = "apollo" | "voyager" | "equinox" | "solstice" | "now" | "eclipse" | "webb";

export interface Tour {
  id: string;
  label: string;
  description: string;
  steps: TourStep[];
}

export const TOURS: Tour[] = [
  {
    id: "grand",
    label: "Grand Tour",
    description: "A pass from the rocky inner worlds out to the edge of the giant planets.",
    steps: [
      { key: "opening", title: "Solar System", caption: "All eight planets in one frame, with distances compressed so they fit.", scene: "full_system", duration: 5 },
      { key: "inner", title: "Inner Worlds", caption: "Mercury to Mars all orbit within 1.7 au of the Sun. Jupiter is at 5.2 au.", scene: "inner_worlds", duration: 6 },
      { key: "earth", title: "Earth System", caption: "Earth and the Moon. On the night side, the lights are cities.", scene: "focus", duration: 6, focusBody: "Earth" },
      { key: "jupiter", title: "Gas Giant Scale", caption: "Jupiter and its four Galilean moons, which orbit above its equator.", scene: "focus", duration: 6, focusBody: "Jupiter" },
      { key: "saturn", title: "Rings in Motion", caption: "Saturn's rings and Titan's orbit both lie in the planet's equatorial plane, tilted 26.7 degrees.", scene: "focus", duration: 7, focusBody: "Saturn" },
      { key: "outer", title: "Outer Reach", caption: "Uranus and Neptune, about 19 and 30 au from the Sun.", scene: "outer_worlds", duration: 6 },
      { key: "story", title: "Scale Story", caption: "The same system in linear au: the inner planets crowd the Sun and the outer ones move far out.", scene: "full_system", duration: 7, scaleStory: true },
    ],
  },
  {
    id: "history",
    label: "Historic Dates",
    description: "Apollo 11, Voyager 1, an equinox and a solstice, then back to the live clock.",
    steps: [
      { key: "apollo", title: "Apollo 11", caption: "20 July 1969: Apollo 11 lands on the Moon. The dashed line is aimed at where the Moon was that day.", scene: "focus", duration: 6, focusBody: "Earth", jump: "apollo" },
      { key: "voyager", title: "Voyager Era", caption: "5 September 1977: Voyager 1 launches. It passes Jupiter in 1979 and Saturn in 1980.", scene: "gas_giants", duration: 6, jump: "voyager" },
      { key: "equinox", title: "Equinox Geometry", caption: "At the March equinox the line between day and night runs through both poles.", scene: "focus", duration: 5, focusBody: "Earth", jump: "equinox" },
      { key: "solstice", title: "Solstice Tilt", caption: "At the June solstice the north pole leans toward the Sun and stays in daylight.", scene: "focus", duration: 5, focusBody: "Earth", jump: "solstice" },
      { key: "now", title: "Now", caption: "Back to the live clock and where the planets are today.", scene: "full_system", duration: 5, jump: "now" },
    ],
  },
];

export interface Bookmark {
  id: JumpAction;
  label: string;
  note: string;
  /** Resolves to a UTC instant; `ref` is the current simulated time. */
  at: (ref: number) => number;
}

export const BOOKMARKS: Bookmark[] = [
  { id: "now", label: "Now", note: "The live arrangement at this moment.", at: () => Date.now() },
  { id: "apollo", label: "Apollo 11 landing", note: "Apollo 11 lands in the Sea of Tranquility.", at: () => Date.UTC(1969, 6, 20, 20, 17) },
  { id: "voyager", label: "Voyager 1 launch", note: "Voyager 1 begins its outward grand tour.", at: () => Date.UTC(1977, 8, 5, 12, 56) },
  { id: "webb", label: "JWST at L2", note: "James Webb reaches the Sun-Earth L2 point, about 1.5 million km beyond Earth on the Sun-Earth line.", at: () => Date.UTC(2022, 0, 24, 19, 0) },
  { id: "eclipse", label: "Eclipse 2024", note: "The 2024 total solar eclipse over North America.", at: () => Date.UTC(2024, 3, 8, 18, 18) },
  { id: "equinox", label: "Equinox", note: "March equinox of the displayed year: day and night are equal everywhere.", at: (ref) => Date.UTC(new Date(ref).getUTCFullYear(), 2, 20, 12) },
  { id: "solstice", label: "June solstice", note: "Earth's axial tilt is at a seasonal extreme.", at: (ref) => Date.UTC(new Date(ref).getUTCFullYear(), 5, 21, 12) },
];
