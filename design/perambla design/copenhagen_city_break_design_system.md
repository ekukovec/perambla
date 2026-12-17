---
name: "Nordic Editorial City Break"
description: "An interactive independent travel magazine design system built on pure white paper, sharp ink typography, square crops, and a single city-sourced accent."
---

## Overview

This design system powers a 390px-wide mobile web app for planning walkable city breaks—calm, observant, confident, and slightly unexpected, like a modern independent travel magazine that happens to be interactive. Every screen pairs one oversized editorial headline with small, precise functional type, letting documentary overcast photography supply all colour beyond the single copper-roof green accent.

## Colors

Pure white `#FFFFFF` serves as the sole paper background, paired with deep ink `#15191A` for primary text, muted slate `#5C6466` for secondary metadata, and `#DDE1E1` for crisp 1px hairlines. A single accent—Copenhagen copper-roof green `#1F6F63`—is reserved strictly for kept places, the printed map route line, and the main action.

```yaml
colors:
  surface: "#FFFFFF"
  on-surface: "#15191A"
  on-surface-secondary: "#5C6466"
  hairline: "#DDE1E1"
  map-water: "#ECEFEF"
  surface-subtle: "#F7F8F8"
  copper-green: "#1F6F63"
  on-copper-green: "#FFFFFF"
  copper-green-hover: "#17594F"
```

## Typography

A strict two-family editorial pairing: **Schibsted Grotesk** (medium weight, tight line spacing, sentence case) for headlines, buttons, times, and labels; and **Newsreader** (regular, 17px, comfortable line spacing) for place descriptions. Every screen uses strong contrast in scale—one very large headline element, with everything else small and precise.

```yaml
typography:
  display-hero:
    fontFamily: "Schibsted Grotesk"
    fontSize: 56px
    fontWeight: 500
    lineHeight: 54px
    letterSpacing: -1.5px
  display-hero-mobile:
    fontFamily: "Schibsted Grotesk"
    fontSize: 32px
    fontWeight: 500
    lineHeight: 34px
    letterSpacing: -0.8px
  display-lg:
    fontFamily: "Schibsted Grotesk"
    fontSize: 44px
    fontWeight: 500
    lineHeight: 46px
    letterSpacing: -1.2px
  display-lg-mobile:
    fontFamily: "Schibsted Grotesk"
    fontSize: 32px
    fontWeight: 500
    lineHeight: 34px
    letterSpacing: -0.8px
  headline-md:
    fontFamily: "Schibsted Grotesk"
    fontSize: 24px
    fontWeight: 500
    lineHeight: 28px
    letterSpacing: -0.4px
  headline-sm:
    fontFamily: "Schibsted Grotesk"
    fontSize: 19px
    fontWeight: 500
    lineHeight: 24px
    letterSpacing: -0.2px
  body-editorial:
    fontFamily: "Newsreader"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 25px
    letterSpacing: 0px
  body-ui:
    fontFamily: "Schibsted Grotesk"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Schibsted Grotesk"
    fontSize: 15px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Schibsted Grotesk"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  label-sm:
    fontFamily: "Schibsted Grotesk"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

Mobile-first 4-column grid with `20px` outer margins and `12px` column gutters, all text left-aligned. Rhythm varies intentionally across entries: full-width photographs, small offset photographs beside text, and text-only entries. Touch targets are at least `44px` tall.

```yaml
spacing:
  xs: 4px
  sm: 8px
  gutter: 12px
  md: 16px
  page-margin: 20px
  lg: 24px
  xl: 32px
  section: 48px
```

## Elevation & Depth

Surfaces are completely flat. Hierarchy is established exclusively through typographic scale, generous white space, and 1px `#DDE1E1` hairline rules. Drop shadows, glass effects, backdrop blurs, and gradients are never used.

## Shapes

Every photograph, button, bar, and container uses crisp square corners (`0px` radius). Pill shapes and rounded cards are excluded.

```yaml
rounded:
  none: 0px
  DEFAULT: 0px
```

## Motion & Micro-interaction

State transitions are immediate and understated, lasting 120ms with an ease-out curve. Nothing bounces, loops, or animates layout geometry.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
```

## Voice & Content Strategy

Copy is short, plain, and specific, like a well-travelled friend: *"Go for the chairs, stay for the courtyard."* All headings and buttons use sentence case. Never use uppercase category labels above headings, star ratings, emoji, or any mention of AI.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **List** → `@components/list.html` — `list-single`, `list-two-line`, `list-leading-icon`, `list-trailing-action`, `list-interactive`, `list-interactive-2`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`

## Do's and Don'ts

- **Do** use `#1F6F63` (`copper-green`) exclusively for kept places, the route line, and the main action.
- **Do** keep all corners square (`0px`) and all text left-aligned.
- **Do** ensure every interactive control has at least a `44px` touch target.
- **Don't** use gradients, glass effects, drop shadows, pill-shaped tags, emoji, icons in coloured circles, identical rounded cards, centred hero text, small uppercase labels above headings, star ratings, or any mention of AI.
- **Don't** use default map styling; render maps as printed city plans with `#FFFFFF` land, `#ECEFEF` pale grey water, thin `#DDE1E1` street lines, and a solid `#1F6F63` route line with small numbered stops.
