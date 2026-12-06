# Gravity Studio for the browser

The Solar System on any date from 1960 to 2165, live at [gravity.maciejzielinski.dev](https://gravity.maciejzielinski.dev). Vite, TypeScript and Three.js; no framework and no runtime dependency besides three.

## Run

```
cd web
npm ci
npm run dev        # development server
npm test           # vitest: ephemeris, clock, tours, missions, layout, labels
npm run build      # type check and static build into web/dist
npm run test:e2e   # Playwright smoke tests (first: npx playwright install chromium)
npm run textures   # re-bake the textures in public/textures (needs ffmpeg with libwebp)
```

The e2e run starts `vite preview` on port 4179, or `PW_PORT` if set.

## Keyboard

| Key | Action |
| --- | --- |
| `1` to `8` | Focus Mercury to Neptune |
| `S` | Focus the Sun |
| `0` | Overview |
| `+` `-` | Zoom |
| `Space` | Pause or play |
| `Esc` | Stop the tour |
| `?` | Show this list |

Any camera, focus or time change made during a tour pauses it on the current step; Next carries on.

## How positions are computed

`src/astro/ephemeris.ts` uses the approximate Keplerian elements of Standish and Williams (JPL SSD): Table 1 up to 2050, Table 2a from 2050 to 2165 (the switch moves positions by less than 0.2 degrees), with Newton iteration on Kepler's equation. `src/astro/layout.ts` maps them to the scene: square-root distances by default, linear au in "True distances", enlarged bodies. The Galilean moons and Titan orbit in their planet's equatorial plane, the Moon near the ecliptic; except for the Moon their phases are illustrative.

Missions (`src/data/missions.ts`) are curves through dated waypoints anchored to the same ephemeris, so Voyager 1 is at Jupiter on 5 March 1979 and Cassini at Saturn on 1 July 2004. Where the waypoints stop, so does the drawing: Voyager 1 and Parker are still operating but are not drawn past their last waypoint. JWST stays at the Sun-Earth L2 point on the current date, and Cassini at Saturn until the mission ended on 15 September 2017; their transfer paths are dropped on arrival, because the planets move on without them. The Apollo 11 path is drawn only during the flight.

## Start-up and rendering

- The Sun and moon maps are generated from noise by `scripts/make-textures.ts` and committed as WebP (114 kB in all). Generating them in the page used to block start-up for about 1.8 s.
- Devices whose screen has a short side under 720 px (phones, also in landscape) load 1k copies of the planet maps: about 0.8 MB instead of 4.6 MB.
- Frames are drawn only when something changes. In live mode and up to 1 min/s the clock alone asks for two frames a second; camera moves and input draw at once.

Measured in headless Chromium with SwiftShader (no GPU) against a local static server, median of 5 loads: the script finishes setting up the scene after about 0.1 s instead of 1.35 s, and at 390 px wide the first frame appears after 1.4 s instead of 4.0 s. A real GPU draws the first frame much sooner; these numbers only compare the two builds.

## Deploying

`web/dist` is a static site with relative URLs (`base: "./"`), one `index.html` and no server code. The planet maps live once, in `../assets/planets`; a small plugin in `vite.config.ts` serves them in development and copies them into the build. The page uses no inline script or style, so it runs under `default-src 'self'`.

## Credits

Planet textures: Solar System Scope, CC BY 4.0. Orbital elements: JPL Solar System Dynamics. Fonts: Newsreader and IBM Plex Mono, OFL 1.1. See `3rdparty_licenses.md` in the repository root.
