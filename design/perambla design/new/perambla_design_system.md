---
name: "Perambla"
description: "Calm, modern, independent travel magazine design system with crisp editorial typography, square geometry, hairline rules, and city-specific accent colors."
---

## Overview

Perambla is a trip-planning web app that feels like a calm, modern, independent travel magazine that is also quick to use—never a booking site or a dashboard. Content is left-aligned within 20 px side margins, separated by generous whitespace and thin `#DDE1E1` hairline rules rather than boxes or cards.

- **Audience:** Independent travellers choosing cities, keeping places they like, and following walkable daily plans on the go.
- **Design Style:** Swiss-inspired editorial minimalism—flat surfaces, square 0 px corners, quiet documentary street photography in natural light, and restrained city-specific colour accents.
- **Do's:** Keep all corners strictly square (`0px`). Keep all layouts left-aligned. Ensure every interactive tap target is at least `44px` tall. Use `#15191A` for Perambla's own chrome and actions; reserve each city's colour strictly for that city's name, route line, kept places, and main action.
- **Don'ts:** Never use gradients, drop shadows, rounded cards, pills, emoji, uppercase labels, icons in circles, illustrations, centred layouts, badges, star ratings, prices per night, or any mention of AI.

## Colors

White `#FFFFFF` forms the primary canvas, paired with deep ink `#15191A` for primary text and Perambla's own UI, muted slate-grey `#5C6466` for secondary text, and `#DDE1E1` for 1 px hairline dividers. Each city carries its own editorial colour and pale tint:

- **Perambla Ink (`primary`):** `#15191A` for Perambla headlines, navigation, and global actions.
- **Copenhagen (`copenhagen` / `copenhagen-tint`):** `#1F6F63` with pale tint `#E8F0EE`.
- **Ljubljana (`ljubljana` / `ljubljana-tint`):** `#A13C31` with pale tint `#F6EBE9`.
- **Cities without a guide (`slate-city` / `slate-city-tint`):** `#3E5366` with pale tint `#EBEEF1`.

```yaml
colors:
  primary: "#15191A"
  on-primary: "#FFFFFF"
  surface: "#FFFFFF"
  on-surface: "#15191A"
  on-surface-secondary: "#5C6466"
  outline: "#DDE1E1"
  copenhagen: "#1F6F63"
  on-copenhagen: "#FFFFFF"
  copenhagen-tint: "#E8F0EE"
  on-copenhagen-tint: "#15191A"
  ljubljana: "#A13C31"
  on-ljubljana: "#FFFFFF"
  ljubljana-tint: "#F6EBE9"
  on-ljubljana-tint: "#15191A"
  slate-city: "#3E5366"
  on-slate-city: "#FFFFFF"
  slate-city-tint: "#EBEEF1"
  on-slate-city-tint: "#15191A"
```

## Typography

Perambla pairs **Schibsted Grotesk** (medium weight, tight tracking, sentence case) for headlines, buttons, labels, and small interface text with **Newsreader** at `17px` for editorial descriptions.

```yaml
typography:
  headline-lg:
    fontFamily: "Schibsted Grotesk"
    fontSize: 32px
    fontWeight: 500
    lineHeight: 36px
    letterSpacing: -0.96px
  headline-md:
    fontFamily: "Schibsted Grotesk"
    fontSize: 22px
    fontWeight: 500
    lineHeight: 28px
    letterSpacing: -0.44px
  body-lg:
    fontFamily: "Newsreader"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Schibsted Grotesk"
    fontSize: 15px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: -0.15px
  label-md:
    fontFamily: "Schibsted Grotesk"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-sm:
    fontFamily: "Schibsted Grotesk"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

Mobile screens are `390px` wide with `20px` left and right side margins. Content flows in a single left-aligned column separated by vertical space and `1px` `#DDE1E1` hairline rules. All interactive controls maintain a minimum height of `44px`.

```yaml
spacing:
  page-margin: 20px
  page-margin-desktop: 64px
  form-max: 480px
  tap-min: 44px
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
```

## Elevation & Depth

Completely flat. Hierarchy is established through typographic scale, `1px` `#DDE1E1` hairline rules, generous whitespace, and large flat areas of a city's pale tint. Shadows and blurs are never used.

## Shapes

Strictly square corners (`0px`) on all buttons, inputs, calendar cells, photos, and containers.

```yaml
rounded:
  none: 0px
  DEFAULT: 0px
```

## Motion & Micro-interaction

Transitions are crisp, immediate, and understated—limited to colour and opacity changes on tap or selection. Nothing bounces, loops, or animates layout.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 180ms
    delay: 0ms
    timingFunction: ease-out
```

## Voice & Content Strategy

- **Tone of voice:** Calm, plain-spoken, and specific. Never promotional or chatty.
- **Capitalisation:** Strict sentence case everywhere—no uppercase labels or all-caps eyebrows.
- **Terminology:** Use "trip", "city", "places", "stops", "days", and "Perambla guide". Never mention AI.
- **Button and action labels:** Plain verb phrases such as "Start planning", "Send the link", "Copy the link", "Add dates", "Add another city".
- **Dates and numbers:** Day-first editorial format ("14 to 16 May, 3 days"), Monday-start calendars, tabular numerals for counts and calendar dates.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Date Picker** → `@components/date-picker.html` — `date-picker-default`, `date-picker-range`, `date-picker-with-time`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Stepper** → `@components/stepper.html` — `stepper-standard`, `stepper-invalid`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
