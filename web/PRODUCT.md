# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People who open a link to see where the planets are today, or on a date they care about (a launch, a birthday, an eclipse), and then poke around: click a planet, scrub the timeline, run a tour. Also developers and recruiters looking at the repository as a portfolio piece, who judge it in the first minute. They arrive on a laptop or a phone, often from a shared link, with no instructions.

## Product Purpose

A Solar System viewer for 1960–2165 that runs in the browser. Planet positions come from JPL's approximate Keplerian elements, so any date gives the same, roughly correct answer. Success: within a few seconds the visitor sees today's arrangement, understands what is real (positions, dates) and what is drawn for legibility (sizes, distances, mission curves), and can move through time without reading help.

## Positioning

Not a game-engine space sim and not a planetarium. It is a chart: one honest view of where things are on a date, set like a printed star atlas, with the simplifications stated on screen.

## Operating Context

- Static site, served from a home server at gravity.maciejzielinski.dev under a strict CSP (`default-src 'self'`, no inline script or style).
- Desktop browsers and phones in portrait and landscape; WebGL can be missing or lost.
- A Pygame desktop app in the same repository is the earlier prototype and is frozen.

## Capabilities and Constraints

- Sun, 8 planets, 6 major moons, 5 mission paths (Parker, JWST, Voyager 1, Cassini, Apollo 11), 2 tours, bookmarked dates, live 1:1 clock and speeds up to 1000 d/s.
- Sizes enlarged and distances compressed by default; "True distances" switches to linear au.
- Moons other than the Moon use illustrative phases; mission paths are curves through dated waypoints anchored to the app's own ephemeris.
- No accounts, no tracking, no network calls beyond same-origin assets.

## Brand Commitments

- Name: Gravity Studio.
- Voice: plain, factual, first-person in docs; on screen, short declarative captions that state what is real and what is approximate. No marketing adjectives.

## Evidence on Hand

- Planet textures: Solar System Scope, CC BY 4.0 (`assets/planets/`).
- Orbital elements: Standish & Williams, JPL SSD. Tests in `web/tests/` check Earth at J2000, the 2024 perihelion, aphelion and equinox.
- No users, testimonials or usage numbers exist; none may be invented.

## Product Principles

1. Truth first: every simplification is named where the visitor sees it.
2. The view is the product; controls stay out of its way and never cover the focused body.
3. Time is the main control; any date in range must be one or two actions away.
4. Cheap when idle: no frames while paused, two a second in live mode.

## Accessibility & Inclusion

Keyboard operable (shortcuts plus tab pattern on phones), screen-reader announcements for the selection and tour steps only, honours `prefers-reduced-motion` (no camera easing, tours wait for Next), text over the 3D view kept at AA contrast via scrim and halo.
