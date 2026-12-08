---
name: Gravity Studio
description: A Solar System chart for any date from 1960 to 2165, set like a printed star atlas.
colors:
  ground: "#0d0c0a"
  ink: "rgba(13, 12, 10, 0.95)"
  solid: "#14120f"
  scrim: "rgba(13, 12, 10, 0.92)"
  text: "#ebe5d6"
  muted: "#b4ad9c"
  line: "rgba(233, 226, 210, 0.2)"
  rule: "rgba(233, 226, 210, 0.38)"
  accent: "#9fb8a4"
  focus: "#c9dccb"
typography:
  display:
    fontFamily: "Newsreader, Iowan Old Style, Palatino, Georgia, serif"
    fontSize: "44px"
    fontWeight: 400
    lineHeight: 1.05
    letterSpacing: "-0.015em"
  heading:
    fontFamily: "Newsreader, serif"
    fontSize: "28px"
    fontWeight: 400
  title:
    fontFamily: "Newsreader, serif"
    fontSize: "20px"
    fontWeight: 500
  body:
    fontFamily: "Newsreader, serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.45
  meta:
    fontFamily: "Newsreader, serif"
    fontSize: "14px"
    fontWeight: 400
  data:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
    fontSize: "13px"
    fontFeature: "tnum"
  data-small:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
    fontSize: "12px"
    fontFeature: "tnum"
rounded:
  none: "0px"
  label: "2px"
components:
  button-text:
    textColor: "{colors.muted}"
    rounded: "{rounded.none}"
    height: "36px"
  button-text-active:
    textColor: "{colors.text}"
  info-plate:
    textColor: "{colors.text}"
    width: "340px"
  dialog:
    backgroundColor: "{colors.solid}"
    textColor: "{colors.text}"
    rounded: "{rounded.none}"
    padding: "22px 26px"
---

# Design

## Overview

An editorial star atlas laid over a live 3D view. The canvas is the page; text sits on it the way captions sit on a printed chart: a serif plate for the focused body, a ruled index of bodies in the margin, figures set in mono with dotted leaders. Dark because the subject is the night sky, warm off-white ink rather than screen white. No cards, no glass, no gradients used as decoration.

## Colors

Neutrals plus one accent. `accent` (a pale sage) marks the active state, the live badge and the tour progress; nothing else is coloured except the bodies themselves, whose dots and orbit lines use each body's own accent from `src/data/bodies.ts`. Text over the canvas gets a `scrim` ground and a black `--halo` text shadow so orbit lines never cut through it. Contrast: text on ground 15.6:1, muted on ground 8.7:1.

## Typography

Newsreader for words, IBM Plex Mono only for figures (clock, stats, speeds, years, mission markers). Seven roles, nothing in between: mono 12 / 13; serif 14 (meta, moons, field captions), 16 (body, planets, controls), 20 (brand, tour title), 28 (dialogs, phone plate heading), 44 (plate heading). Italic marks secondary information (kinds, badges, captions, moon names), never emphasis.

## Layout

Wide screens: plate top left, index top right, a three-column dock (time, view, tours) along the bottom. Up to 980 px wide the dock becomes tabs so it never covers the plate. Phones in portrait: tabs, the index a scrolling strip, the plate above them. Phones in landscape (height 500 px or less): tabs, a two-column time panel, plate top left, index on the right. The camera is offset so the focused body is centred in the area the panels leave free, and labels are kept out from under the panels.

## Elevation & Depth

Flat. Depth comes only from the scene. Panels separate by hairline rules (`line`, `rule`) and the scrim; the dock and tour bar use the `ink` ground. Dialogs and the keyboard legend use `solid` with a top rule, no shadow.

## Shapes

Square corners everywhere except the 2 px on body labels. Hairlines are 1 px; the dotted leader is `border-bottom: 1px dotted rule`. Body dots are 5 px circles.

## Components

- **Text buttons:** no fill, no border; muted until hovered; the active or pressed state is a 1 px accent underline (`aria-pressed`, `aria-selected`). 36 px tall, 44 px on touch screens.
- **Info plate:** heading, italic kind, one fact sentence, then a `dl` with dotted leaders and right-aligned mono values.
- **Body index:** right-aligned names with the body's dot, a vertical rule at the gutter, moons indented in italic under their planet.
- **Body labels:** italic name on a translucent ground with a short hairline leader toward the body; placed greedily by priority, hidden when there is no room.
- **Timeline:** a 2 px track, a 14 px thumb, decade ticks under it, years every 50 and an accent mark at today.

## Do's and Don'ts

- Do state what is approximate on screen, next to the thing it qualifies.
- Do keep figures in mono with tabular numerals and units.
- Don't add filled buttons, cards, shadows, gradients or icons beyond the four control glyphs.
- Don't add type sizes outside the seven roles.
- Don't use colour for state other than the accent underline; semantic colour only for the invalid-date rule, with a message.
