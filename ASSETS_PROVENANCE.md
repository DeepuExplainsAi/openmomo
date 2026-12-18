# Asset Provenance & Rights Audit

This document records the provenance of all visual assets shipped in this repository.

> **Disclaimer:** OpenMomo is an independent, unofficial open-source UI exploration inspired by OpenMomo. It is **not** affiliated with, endorsed by, or sponsored by Meta Platforms, Inc. All product names, logos, and brands mentioned as optional integration or model targets are property of their respective owners.

---

## 1. Original / Self-Authored Assets Shipped in This Repository

| Path | Provenance | Status |
| --- | --- | --- |
| `assets/icon.svg` | 4-line geometric SVG authored for OpenMomo (`#db2777` tile with `"O"`). | Original |
| `public/assets/design/companion-headshot.svg`, `companion-standing.svg` | Freshly authored minimalist dark-mode orb companion SVGs. | Original |
| `public/assets/design/podcast-cover-{1,2,3}.svg` | Freshly authored abstract dark-mode gradient & audio motif SVGs. | Original |
| `public/assets/design/icon-3d-*.svg`, `icon-space-*.svg` (11 SVGs) | Freshly authored 72×72 dark-mode geometric icon SVGs. | Original |
| `src/components/SoulMemoryCard.tsx` | Procedural WebGL `GrainGradient` shader powered by `@paper-design/shaders-react`. | Code-driven |
| `src/components/icons.tsx` | Hand-coded monochrome stroke SVGs and neutral dark-mode semantic badges (`ChannelBridgeIcon`, `ToolkitIconBadge`, `CompanionVibeBadge`, `AudioPlayerBadge`, `PodcastRssBadge`, `QrBadge`, etc.). | Original |

---

## 2. Excluded Screenshot-Derived & Brand Assets

During early local UI exploration, raster crops from OpenMomo screenshots and inline SVG approximations of third-party logos were used locally. **None of those files or brand-approximating marks are included in this public release:**

- All 16 Meta OpenMomo screenshot raster crops (`nimbus-*.jpg`, `podcast-cover-*.jpg`, `icon-3d-*.png`, `icon-space-*.png`) were excluded and replaced with the 16 original SVGs in `public/assets/design/`.
- Third-party brand-approximating SVG badges (`WhatsAppIcon`, Notion `"N"` cube, Google Drive colored triangle, `SpotifyBadge`, `ApplePodcastsBadge`) and the snowman character badge (`SnowmanBadge`) were replaced with neutral original semantic icons in `src/components/icons.tsx`.
- Plain-text integration and model labels (e.g., `Notion`, `Google Drive`, `Slack`, `WhatsApp`, `Gmail`, `GitHub`, `YouTube`, `meta/muse-spark-1.3`) remain solely as factual nominative references for optional connectors and model gateways.

---

## 3. Contributor Asset Policy

When contributing artwork, icons, or screenshots to OpenMomo:
- Submit only original assets or assets with a verified MIT-compatible license (include attribution if required).
- Do not commit screenshots, cropped icons, mascots, or proprietary brand marks from third-party products.
