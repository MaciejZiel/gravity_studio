# Gravity Studio

[![CI](https://github.com/MaciejZiel/gravity_studio/actions/workflows/ci.yml/badge.svg)](https://github.com/MaciejZiel/gravity_studio/actions/workflows/ci.yml) [![License](https://img.shields.io/github/license/MaciejZiel/gravity_studio)](LICENSE) [![Live site](https://img.shields.io/badge/live-gravity.maciejzielinski.dev-blue)](https://gravity.maciejzielinski.dev)

Where are the planets today, or on the day Voyager 1 launched? Gravity Studio answers that for any date from 1960 to 2165. It runs in the browser at [gravity.maciejzielinski.dev](https://gravity.maciejzielinski.dev). Planet positions come from JPL's approximate orbital elements, and the view is drawn with Three.js in the style of a printed star atlas.

![The Solar System running at 10 days per second: planets move along their orbits while the clock and timeline advance](docs/web-timelapse.gif)

![Saturn close-up with its rings and Titan, both in the planet's equatorial plane, next to a typeset plate of its figures](docs/web-saturn.jpg)

## What the browser version does

- The Sun, the eight planets and six major moons (the Moon, Io, Europa, Ganymede, Callisto, Titan), with paths for Parker Solar Probe, JWST, Voyager 1, Cassini and Apollo 11.
- A live clock, real time or speeds from 1 minute to 1000 days per second, a timeline with decade ticks, a date field and bookmarked moments (Apollo 11 landing, the 2024 eclipse, equinox, solstice).
- Click or tap any body for a close-up and a plate of its figures; two guided tours.
- Works on phones in portrait and landscape, and with the keyboard (press `?` for the list).

## Run it locally

```bash
cd web
npm ci
npm run dev
```

`npm test` runs the unit tests (vitest) and `npm run test:e2e` the Playwright smoke tests. CI runs the type check, unit tests, build and e2e tests on every change to `web/` or `assets/planets/`. How positions are computed, start-up details and the keyboard map are in [web/README.md](web/README.md).

## Accuracy, and what I simplified

Planet positions use the Keplerian elements of Standish and Williams (JPL), solved with Newton's method; tests check Earth at J2000 and at the 2024 perihelion, aphelion and equinox against reference values. What is not real, and says so on screen:

- Sizes are enlarged and distances compressed (square root of au) so everything stays visible. "True distances" switches to linear au.
- Moons other than the Moon have illustrative phases on circular orbits.
- Mission paths are smooth curves through dated waypoints placed at the bodies they met; between the waypoints the path is interpolated, so it only approximates the real trajectory.

## The desktop prototype

The repository started as a Pygame app, and it is still here in `orbit_sim/`. Its orbits are simplified ellipses without an ephemeris, and I only fix bugs in it.

![The desktop prototype: the full system view with mission paths and the Earth sky strip](docs/desktop-system.png)

It needs Python 3.10 to 3.13 (pygame 2.6.1 has no wheels for 3.14) and opens fullscreen:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python main.py
```

Settings are stored in `.gravity_studio/` in the working directory. A one-file build: `pip install pyinstaller`, then `python scripts/build_desktop.py`. The tests run without a display, and CI runs them on Python 3.10 to 3.13:

```bash
pip install -r requirements.txt pytest ruff
ruff check .
SDL_VIDEODRIVER=dummy SDL_AUDIODRIVER=dummy pytest
```

## Repository

| Path | Contents |
| --- | --- |
| `web/` | The browser version (Vite, TypeScript, Three.js) |
| `assets/planets/` | Planet maps and the Saturn ring mask, shared by both versions |
| `orbit_sim/`, `main.py` | The desktop prototype |
| `tests/` | pytest suite for the desktop prototype |

## License

The code is MIT, see [LICENSE](LICENSE). The planet textures in `assets/planets/` are from [Solar System Scope](https://www.solarsystemscope.com/textures/) under CC BY 4.0. Third-party components are listed in [3rdparty_licenses.md](3rdparty_licenses.md).
