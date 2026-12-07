# Brand Identity & Icon Package — Emergency Alert & Hospital Assistance System

**"Every Second Matters. Connected Healthcare. Faster Emergency Response."**

This package defines the cohesive visual identity, color system, typography, editable SVG assets, raster icon exports, web/PWA metadata, and Android/iOS launcher integrations for the **Emergency Alert & Hospital Assistance System**.

---

## 1. Visual Concept

The **Emergency Alert & Hospital Assistance System Pulse Shield** emblem unifies four mission-critical meanings into a single geometric healthcare SaaS mark engineered to scale down clearly to `16 × 16` pixels:

1. **Architectural Shield Silhouette (`#102A43` & `#1677FF`)**: Conveys clinical protection, reliability, and converging GPS dispatch orientation at the lower shield point.
2. **Precision Swiss Cross (`#FFFFFF`)**: High-contrast clinical center carved on an `8px` grid for immediate medical recognition across light and dark backgrounds.
3. **Integrated VitalPulse Channel (`#E53945` → `#20C7D9`)**: An active cardiac pulse cuts cleanly through the cross midline rather than stacking over it—highlighting urgency sparingly in Emergency Red while bridging into Medical Cyan connected telemetry.
4. **Telemetry Crest Beacon (`#20C7D9`)**: A compact crown node and broadcast arc symbolizing real-time IoT sensor telemetry (ESP32, MPU6050, MAX30102) and rapid network dispatch.

---

## 2. Official Color Palette

| Token | Role | Hex | Usage Guidance |
|---|---|---|---|
| **Primary Navy** | Trust, security, shield foundation, primary headings | `#102A43` | Dominant structural fill, light-theme typography, dark app icon canvas |
| **Healthcare Blue** | Platform identity, shield rim, primary CTA/subhead | `#1677FF` | Core UI accent, shield perimeter, sub-wordmark |
| **Medical Cyan** | Connectivity, IoT signal, dark-mode subheads | `#20C7D9` | Telemetry crown, connected pulse tail, dark-surface highlights |
| **Emergency Red** | Sparingly applied urgent cardiac signal peak | `#E53945` | Active pulse peak and critical alert actions only |
| **White** | Clean cross cutout, dark-surface headings | `#FFFFFF` | Inner cross cutout, inverse logo variant |
| **Background Light** | Clean clinical canvas & light app tiles | `#F5F8FC` | Light-theme cards, light app icon canvas, documentation |

---

## 3. Typography & Wordmark Hierarchy

- **Primary Font Stack**: `'Inter', 'Plus Jakarta Sans', 'Segoe UI', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif` (geometric modern sans-serif, high legibility, clean tracking).
- **Master Wordmark Lockup**:
  - Line 1 (800 ExtraBold, `-0.02em` tracking): `Emergency Alert`
  - Line 2 (600 SemiBold, `-0.01em` tracking): `& Hospital Assistance System`
- **Compact Wordmark Lockup** (mobile/narrow headers):
  - Line 1: `Emergency Alert`
  - Line 2: `& Hospital Assistance`

---

## 4. Complete File & Resolution Inventory

### A. Editable Vector SVGs (`frontend/public/branding/` & `frontend/public/`)

| File | Layout / Variant | ViewBox | Purpose |
|---|---|---|---|
| `branding/logo.svg` | Primary Full-Colour Emblem | `512 × 512` | Canonical emblem (also mirrored to `/brand_logo.svg`) |
| `branding/logo-master.svg` | Stacked Master Lockup (Light) | `760 × 620` | Presentations, login hero, project docs |
| `branding/logo-master-dark.svg` | Stacked Master Lockup (Dark) | `760 × 620` | Dark-theme presentations & hero sections |
| `branding/logo-horizontal.svg` | Master Horizontal (Light) | `1020 × 260` | Web headers, light documentation, banners |
| `branding/logo-horizontal-dark.svg` | Master Horizontal (Dark) | `1020 × 260` | Dark navbars, dark headers |
| `branding/logo-compact.svg` | Compact Horizontal (Light) | `680 × 176` | Compact sidebars, mobile top bars |
| `branding/logo-compact-dark.svg` | Compact Horizontal (Dark) | `680 × 176` | Dark compact headers |
| `branding/logo-white.svg` | Inverse All-White Emblem | `512 × 512` | Watermarks & dark hero overlays |
| `branding/logo-white-horizontal.svg` | Inverse All-White Horizontal | `1020 × 260` | Monochrome white banners |
| `branding/logo-monochrome.svg` | Dark Monochrome Emblem (`#102A43`) | `512 × 512` | Print reports, single-ink documents |
| `branding/logo-monochrome-horizontal.svg` | Dark Monochrome Horizontal | `1020 × 260` | Formal grayscale documents |
| `branding/logo-single-blue.svg` | Single-Colour Healthcare Blue (`#1677FF`) | `512 × 512` | Monochrome UI accents |
| `branding/logo-light-bg.svg` | Light-Surface App Tile (`#F5F8FC`) | `512 × 512` | Light-background UI & showcases |
| `branding/logo-dark-bg.svg` | Dark-Surface App Tile (`#102A43`) | `512 × 512` | Dark-background UI & showcases |
| `branding/app-icon.svg` | Square Rounded App Icon (1:1) | `512 × 512` | Launcher preview & SaaS brand tile |
| `branding/favicon.svg` & `/favicon.svg` | Simplified High-Contrast Favicon | `512 × 512` | Crisp rendering at `16 × 16` and `32 × 32` |
| `branding/social-preview.svg` | Repository Banner Vector | `1280 × 640` | GitHub social preview master source |

### B. Raster PNG, ICO, Web & PWA Exports (`frontend/public/icons/` & `frontend/public/`)

- **Transparent PNG Series (`frontend/public/icons/`)**:
  - `icon-16x16.png` (`16 × 16`, RGBA transparent)
  - `icon-32x32.png` (`32 × 32`, RGBA transparent)
  - `icon-48x48.png` (`48 × 48`, RGBA transparent)
  - `icon-64x64.png` (`64 × 64`, RGBA transparent)
  - `icon-128x128.png` (`128 × 128`, RGBA transparent)
  - `icon-192x192.png` (`192 × 192`, RGBA transparent)
  - `icon-256x256.png` (`256 × 256`, RGBA transparent)
  - `icon-512x512.png` (`512 × 512`, RGBA transparent)
  - `icon-1024x1024.png` (`1024 × 1024`, RGBA transparent)
- **Apple Touch Icon (`180 × 180`, opaque `#102A43` canvas for iOS compatibility)**:
  - `frontend/public/apple-touch-icon.png` and `frontend/public/icons/icon-180x180.png`
- **Browser Multi-Size Favicon**:
  - `frontend/public/favicon.ico` (embedded `16 × 16`, `32 × 32`, and `48 × 48` representations)
  - `frontend/public/favicon-16x16.png`, `frontend/public/favicon-32x32.png`
- **PWA Icons (`frontend/public/icons/` & `frontend/public/site.webmanifest`)**:
  - Standard: `icon-192.png` (`192 × 192`), `icon-512.png` (`512 × 512`)
  - Maskable (centered in 80% safe zone on `#102A43`): `icon-maskable-192.png` (`192 × 192`), `icon-maskable-512.png` (`512 × 512`)
- **Presentation & Social Exports (`frontend/public/branding/`)**:
  - `social-preview.png` (`1280 × 640`), `logo-horizontal.png` (`1020 × 260`), `logo-compact.png` (`680 × 176`), `logo-master.png` (`760 × 620`), `app-icon-512.png` (`512 × 512`).

### C. Flutter, Android Adaptive, & iOS Assets (`mobile-app/`)

- **Flutter Bundled Assets (`mobile-app/assets/branding/`, registered in `pubspec.yaml`)**:
  - `logo_mark.png`, `logo_horizontal.png`, `logo_horizontal_dark.png`, `logo_compact.png`
- **In-App Vector Widgets (`mobile-app/lib/core/theme/`)**:
  - `BrandLogoWidget` / `_BrandLogoPainter` renders the matching Emergency Alert & Hospital Assistance System Pulse Shield mark natively on Canvas; `AppTheme` defines the unified brand colors.
- **Android Adaptive & Legacy Launchers (`mobile-app/android/app/src/main/res/`)**:
  - Adaptive Background: `drawable/ic_launcher_background.xml` (`#102A43` gradient) + `values/colors.xml`
  - Adaptive Monochrome (Android 13+): `drawable/ic_launcher_monochrome.xml`
  - Adaptive Foregrounds (`RGBA` transparent inside 66% safe zone): `drawable-mdpi` (`108×108`) through `drawable-xxxhdpi` (`432×432`)
  - Legacy Launcher Mipmaps (`mipmap-mdpi` `48×48` through `mipmap-xxxhdpi` `192×192`)
  - Native Splash Screen: `drawable/launch_background.xml`, `drawable-v21/launch_background.xml`, and `drawable-*/splash_logo.png`
- **iOS Assets (`mobile-app/ios/Runner/Assets.xcassets/`)**:
  - Complete opaque RGB `AppIcon.appiconset` (`20×20` through `1024×1024`) matching `Contents.json`
  - `LaunchImage.imageset` (`LaunchImage.png`, `@2x`, `@3x`)

---

## 5. Integration Notes

- **React Web App (`frontend/`)**:
  - Document metadata, favicons, Apple touch icon, theme-color media queries (`#F5F8FC` / `#102A43`), Open Graph preview, and `/site.webmanifest` are wired in `frontend/index.html`.
  - Navbar, collapsible Sidebar, and Login screen use `BrandIcon` (`frontend/src/components/common/BrandIcon.tsx`) with light/dark theme adaptation.
- **Flutter Mobile App (`mobile-app/`)**:
  - Launcher icons and splash screens load automatically on Android & iOS builds via native resource directories.
  - `AppIcons.brandLogo()` and `assets/branding/` power in-app headers, login hero, and SOS emblem states.
