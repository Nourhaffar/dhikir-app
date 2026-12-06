---
name: "ذكر (Dhikr) — Design System"
description: "A calm, spiritual, and modern Arabic (RTL) mobile design system for Dhikr, pairing deep emerald green, soft cream, and warm gold with Stripe-inspired typographic clarity and tabular-numeral precision."
---

## Overview

**ذكر (Dhikr)** is a calm, spiritual, and modern Islamic Dua, Azkar, and Reminder mobile application designed natively in Arabic (`dir="rtl"`). Inspired by the structural clarity, generous breathing room, and numeric discipline of modern fintech systems, the interface strips away visual clutter so the user's attention rests on remembrance, prayer times, and daily tasbih.

The visual language is **Minimalist & Serene**: soft cream (`#F8F4EC`) grounds the experience like warm parchment, crisp white (`#FFFFFF`) cards lift key actions and Azkar verses with `16px` rounded corners, deep emerald green (`#0F5132`) anchors primary actions and spiritual focus, and warm gold (`#C9A227`) marks milestones, active states, and blessed moments. Light mode only.

## Colors

The palette preserves exact user-defined brand hues—Deep Emerald Green (`#0F5132`), Soft Cream (`#F8F4EC`), Warm Gold (`#C9A227`), and Pure White (`#FFFFFF`)—paired with high-contrast warm charcoal inks from the tonal spread so every Arabic glyph and counter clears WCAG AA (4.5:1+).

- **Primary (`#0F5132`):** Deep emerald green for primary CTAs, active navigation indicators, tasbih buttons, and progress fills.
- **Accent (`#C9A227`):** Warm gold for spiritual highlights, countdown badges, active streaks, and milestone accents.
- **Surface (`#F8F4EC`) & Surface Card (`#FFFFFF`):** Soft cream canvas beneath elevated white cards for effortless visual separation without harsh borders.
- **Inks:** Warm deep charcoal (`#1C1C17`) for primary Arabic text, muted olive-charcoal (`#484741` / `#605E58`) for virtues, references, and metadata.

```yaml
colors:
  primary: "#0F5132"
  on-primary: "#FFFFFF"
  primary-container: "#E6F0EA"
  on-primary-container: "#002111"
  primary-press: "#093822"
  accent: "#C9A227"
  on-accent: "#241A00"
  accent-container: "#FFEFCE"
  on-accent-container: "#3D2E00"
  surface: "#F8F4EC"
  surface-card: "#FFFFFF"
  surface-muted: "#F4F0E8"
  on-surface: "#1C1C17"
  on-surface-secondary: "#484741"
  on-surface-muted: "#605E58"
  outline: "#C9C6BF"
  outline-variant: "#E6E2DA"
  error: "#BA1A1A"
  on-error: "#FFFFFF"
```

## Typography

A dual Arabic Google Font pairing balances geometric clarity with comfortable long-form reading:
- **Cairo** handles display counters, screen titles, section headings, navigation labels, and buttons with crisp geometric precision.
- **Tajawal** handles Azkar verses, virtues, descriptions, and settings copy with open, legible Arabic counters and generous line-height.
- **Tabular Numerals (`tnum`)** are applied to all tasbih counters, countdown timers, prayer times, and weekly statistics so digits align cleanly without layout jitter.

```yaml
typography:
  display-xl:
    fontFamily: "Cairo"
    fontSize: 48px
    fontWeight: 700
    lineHeight: 56px
    fontFeature: "tnum"
  display-xl-mobile:
    fontFamily: "Cairo"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 40px
    fontFeature: "tnum"
  display-lg:
    fontFamily: "Cairo"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    fontFeature: "tnum"
  display-lg-mobile:
    fontFamily: "Cairo"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    fontFeature: "tnum"
  headline-lg:
    fontFamily: "Cairo"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 34px
  headline-md:
    fontFamily: "Cairo"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
  headline-sm:
    fontFamily: "Cairo"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
  body-azkar:
    fontFamily: "Tajawal"
    fontSize: 20px
    fontWeight: 500
    lineHeight: 34px
  body-lg:
    fontFamily: "Tajawal"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 26px
  body-md:
    fontFamily: "Tajawal"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 24px
  body-tabular:
    fontFamily: "Cairo"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    fontFeature: "tnum"
  label-lg:
    fontFamily: "Cairo"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 20px
  label-md:
    fontFamily: "Cairo"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
  label-sm:
    fontFamily: "Cairo"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
```

## Layout & Spacing

Designed mobile-first for `390x844` viewports with `dir="rtl"` set on `<html>`. Content sits in a single-column vertical flow with `20px` horizontal page padding and generous `16px`–`24px` vertical gaps between cards. A persistent fixed bottom navigation bar (`الرئيسية`، `الأذكار`، `الاستغفار`، `الإعدادات`) anchors the four primary destinations, with `96px` bottom clearance on `<main>` so scrollable content never hides behind the bar.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 20px
  xxl: 24px
  section: 32px
```

## Elevation & Depth

Hierarchy relies on tonal contrast (white `#FFFFFF` cards over soft cream `#F8F4EC`) paired with whisper-quiet ambient shadows (`0 2px 10px rgba(15, 81, 50, 0.05)`) and `1px` `outline-variant` (`#E6E2DA`) hairlines where needed. Heavy drop shadows, dark overlays, and `backdrop-blur` glassmorphism are avoided to keep the interface grounded and tranquil.

## Shapes

Every card, prayer widget, and Azkar container uses a soft `16px` (`rounded-lg`) corner radius for a welcoming, unhurried feel. Interactive tasbih buttons, counter badges, chips, and search inputs use pill (`9999px`) or `12px` (`rounded-md`) radii so nested elements step down cleanly.

```yaml
rounded:
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion is gentle, tactile, and reverent. Tasbih taps respond immediately (`100ms`) with a subtle scale-down and emerald/gold ring pulse, while screen transitions and progress bars ease smoothly without bouncing or looping decorations.

```yaml
motion:
  tap-feedback:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  progress-fill:
    duration: 300ms
    delay: 0ms
    timingFunction: ease-in-out
```

## Voice & Content Strategy

All copy is written in clear, respectful, contemporary Arabic (`dir="rtl"`):
- **Tone:** Calm, spiritual, encouraging, and concise—never loud or gamified with harsh alerts.
- **Terminology:** Consistent Islamic terms (`أذكار الصباح`, `أذكار المساء`, `الاستغفار`, `الصلاة على النبي ﷺ`, `التاريخ الهجري`).
- **Numerals & Dates:** Use consistent Arabic-Indic or clear tabular numerals (`٠ / ٣` or `0`) and Hijri + Gregorian context where appropriate.
- **Actions:** Clear Arabic verb or dhikr phrases (`استغفر الله`, `إعادة تعيين`, `تفعيل التذكيرات`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Searchbar** → `@components/searchbar.html` — `searchbar-standard`, `searchbar-with-suggestions`
- **Toggle** → `@components/toggle.html` — `toggle-standard`, `toggle-label`, `toggle-description`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`

## Do's and Don'ts

### Do
- Always set `dir="rtl"` and `lang="ar"` on `<html>`.
- Use light mode only (`#F8F4EC` surface, `#FFFFFF` cards, `#0F5132` primary, `#C9A227` gold accent).
- Keep `16px` (`rounded-lg`) corners on all cards and `9999px` (`rounded-full`) on circular tasbih counters and pill buttons.
- Apply `tabular-nums` to every counter, countdown timer, and prayer time.
- Keep Azkar text large (`text-body-azkar`) with generous line height for effortless reading.

### Don't
- Don't use dark mode, neon glows, or heavy drop shadows.
- Don't use `backdrop-blur` or glassmorphism.
- Don't crowd cards with extra badges, percentages, or secondary clutter.
- Don't use emojis as UI icons; use Material Symbols Outlined.
