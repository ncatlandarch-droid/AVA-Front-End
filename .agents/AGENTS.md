# AVA V.4 — Project Rules & Context
# This file is auto-loaded every conversation for this workspace.
# Last updated: 2026-07-05

## Project Identity
- **Project:** AVA (Adaptive Visualization Assistant) — AI-powered landscape design platform
- **Company:** Think! Design and Planning, LLC
- **Live URL:** https://ava3-digital-twin.netlify.app
- **Local folder:** `c:\Users\Chris\Desktop\WEBSITES\AVA V.4`
- **Netlify Site ID:** `8c4533d7-f5ca-4345-8e65-fd61a02945ae`
- **Git:** Deployed via Netlify CLI
- **Deploy command:**
  ```
  git add .
  git commit -m "Description"
  npx -y netlify-cli deploy --prod --dir="." --site="8c4533d7-f5ca-4345-8e65-fd61a02945ae"
  ```

## Tech Stack
- **Core:** Vanilla HTML + CSS + JavaScript — NO framework, NO bundler, NO TypeScript
- **Script load order (index.html):** `js/i18n.js` → `js/site-configs.js` → `geo.js` → `tts.js` → `js/design-engine.js` → `js/admin-panel.js` → `app.js` → `community.js` → `cre-publish.js`
- **Mapping:** ArcGIS JS SDK (3D MapView) + Leaflet fallback
- **AI:** Gemini 2.5 Flash (`gemini-2.5-flash-image`) for image-to-image design
- **TTS:** Gemini Neural TTS (`gemini-2.5-flash-preview-tts`) — Kore voice (warm female)
- **Auth/DB:** Firebase compat SDK v10.12.0 (Firestore + Auth)
- **SITES v2 Scoring:** 250 total points, 10 sections, keyword-match engine in `app.js`
- **i18n:** 6 languages — EN ✅, ES ✅, FR ✅, ZH/AR/PT (pending locale files)

## Key Files

| File | Purpose |
|------|---------|
| `index.html` | Single-page app — header, Map View / Projects tabs, 2-col map workspace, 3-col bottom-sheet design workspace, modals |
| `app.js` | Core orchestration — state, Gemini API calls, SITES v2 scoring, design pipeline, `handleDesign()` |
| `styles.css` | Full design system — animated header, glassmorphism, bottom-sheet, speaking ring, score panel |
| `geo.js` | ArcGIS MapView init, project pins (3 sites), PPGIS, proximity detection |
| `tts.js` | TTS engine — pre-recorded WAV coaching + live Gemini TTS, queue, speaking ring |
| `community.js` | Firebase Auth + Firestore community gallery |
| `cre-publish.js` | Community Research Exchange publish pipeline |
| `js/i18n.js` | Language manager — `window.AVA_I18N` API, DOM `data-i18n` swap |
| `js/site-configs.js` | `SITE_CONFIGS` object — 3 sites with SITES v2 sections/keywords/thresholds |
| `js/design-engine.js` | Design pipeline helpers — prompt building, Gemini multimodal calls |
| `js/admin-panel.js` | Admin controls UI |
| `js/master-plan-studio.js` | Master plan generation module |
| `js/design-canvas.js` | Canvas compositing, watermark export |
| `js/cost-engine.js` | Cost estimation engine |
| `js/geo-layers.js` | Extended GIS layer management (71KB — largest JS module) |
| `js/think-avatar-tts.js` | Extended TTS / avatar integration |
| `js/aggregate-engine.js` | Aggregation utilities |
| `js/ava-commands.js` | Chat command routing |
| `js/gallery-panel.js` | Gallery UI panel |

## Netlify Serverless Functions (`netlify/functions/`)

| Function | Purpose |
|---------|---------|
| `gemini-proxy.mjs` | Gemini image generation proxy (protects API key) |
| `gemini-tts-proxy.mjs` | Gemini TTS proxy |
| `gis-proxy.mjs` | ArcGIS / GIS data proxy (25KB) |
| `ee-proxy.mjs` | Google Earth Engine proxy (13KB) |
| `image-proxy.mjs` | Image fetch proxy |
| `master-plan-render.mjs` | Master plan PDF/render function |
| `firebase-config.mjs` | Firebase config delivery |
| `cesium-config.mjs` | CesiumJS config delivery |
| `google-maps-config.mjs` | Google Maps config delivery |

## Application State (`state` in app.js)

```javascript
let state = {
  activeSite: null,              // 'holland-bowl' | 'inspiration-courtyard' | 'woodland-garden'
  geminiKey: '',                 // Gemini API key (localStorage)
  geminiModel: 'gemini-2.5-flash-image',
  currentScore: 0,               // Cumulative SITES v2 score (0-250)
  sectionScores: [0,0,0,0,0,0,0,0,0,0], // 10-section array
  currentTier: 'none',           // 'none'|'certified'|'silver'|'gold'|'platinum'
  workingBaselineBase64: null,   // Last generated image (fed into next iteration)
  iterationCount: 0,
  cumulativePrompts: []
  // NOTE: voiceMuted managed by tts.js (localStorage: 'ava-voice-muted'), NOT here
};
```

## Active Sites (`SITE_CONFIGS` in js/site-configs.js)

| Site ID | Name | PI |
|---------|------|-----|
| `holland-bowl` | Holland Bowl | Dr. Christopher Hopper |
| `inspiration-courtyard` | Inspiration Courtyard | Dr. Christopher Hopper |
| `woodland-garden` | Woodland Garden | Dr. Yang |

SITES v2 tier thresholds: **Certified 100** / **Silver 135** / **Gold 170** / **Platinum 200**

- 4 **assumed** sections (fixed pts, non-design): Site Context (16), Pre-Design (4), Construction (9), Operations (22)
- 6 **designable** sections scored by keyword matching: Water (44), Soil+Veg (51), Materials (36), Human Health (36), Education (20), Innovation (12)

## Design System (styles.css)

```css
--aggie-blue:      #004684;
--aggie-blue-dark: #002B52;
--aggie-gold:      #FDB927;
--caes-green:      #2E8B57;
--bg-light:        #f5f6fa;
--bg-surface:      rgba(255,255,255,0.92);
--radius-sm: 8px; --radius-md: 12px; --radius-lg: 16px; --radius-xl: 24px;
--glass: blur(20px);
```

- **Font:** Google Fonts — use modern sans-serif (Outfit or Inter preferred)
- **Header:** Animated blue gradient (`headerGradient` 12s keyframe) + gold border-image at bottom
- **Speaking ring:** Green pulse (`#22c55e`, `greenPulse` keyframe) around AVA avatar when TTS is active
- **NO university branding** — AVA = "Adaptive Visualization Assistant" by Think! Design and Planning, LLC
- **NO generic emoji** — use custom CSS SVG icons only

## i18n Architecture

- `window.AVA_I18N` module lives in `js/i18n.js`
- All UI text uses `data-i18n="key"` HTML attributes; placeholders use `data-i18n-placeholder="key"`
- `locales/en.json` ✅ | `locales/es.json` ✅ | `locales/fr.json` ✅ | zh/ar/pt (pending)
- Pre-recorded coaching WAVs: `assets/audio/{lang}-{key}.wav`
- Generate WAVs: `node scripts/generate-coaching-wavs.mjs --lang=en`
- TTS live output also responds in selected language via `AVA_I18N.getGeminiLang()` injected into Gemini prompt

## TTS Engine

- `window.AVA_TTS` API from `tts.js`
- Pre-recorded WAV keys: `welcome`, `design_welcome`, `tier_certified`, `tier_silver`, `tier_gold`, `tier_platinum`, `boost_applied`
- Click AVA portrait to toggle mute — no separate voice button
- `AVA_TTS.stop()` called on every view switch, sheet open, and sheet close

## Key Coding Conventions

1. **No modules/bundler** — all JS loaded as `<script>` tags; globals via `window.*`
2. **Modal pattern** — `openModal(id)` / `closeModal(id)` toggle `.active` on `.modal-overlay`
3. **Toast** — `showToast(message, type)` — type: `'success'|'error'|'warn'|'info'`
4. **Chat** — `addChatMessage('ava'|'user', htmlContent, isWelcome?)`
5. **Proxy all API keys** — never expose any secret in frontend JS; always route through Netlify functions
6. **Watermark** — `addWatermark()` composites Think! branding on canvas before download
7. **Map container** — `position: absolute; inset: 0` within `.map-col-map` (NOT `position: fixed`)
8. **ArcGIS webMapId:** `'7b30dfae8b14468aa68a3e8584e14be8'` (NC A&T WebMap at ncat.maps.arcgis.com)
9. **Pin click flow:** `view.on('click')` → `hitTest()` → `window.openSiteCard(siteId)` — bypasses ArcGIS popup

## Environment Variables (Windows User scope — check existence only, NEVER echo values)

| Variable | Used By |
|---------|---------|
| `GEMINI_API_KEY` | Gemini image gen + TTS (via Netlify proxy) |
| `ARCGIS_API_KEY` | ArcGIS MapView (via Netlify proxy) |
| `FIREBASE_API_KEY` | Firebase Auth + Firestore |
| `EE_SERVICE_ACCOUNT` | Google Earth Engine proxy (`ee-proxy.mjs`) |
| `EE_PRIVATE_KEY` | Google Earth Engine proxy (`ee-proxy.mjs`) |
| `GOOGLE_MAPS_API_KEY` | Google Maps config proxy |

Check existence: `if ($env:GEMINI_API_KEY) { "Found" } else { "Missing" }`
All Netlify env vars are set in the Netlify dashboard — NOT in `.env` committed to git.

## MCP Tools Relevant to This Project

- **netlify/*** — Check deploy status, env vars, site settings for site ID `8c4533d7-f5ca-4345-8e65-fd61a02945ae`
- **github/*** — Browse repo, create PRs
- **google-drive/*** — Share design exports, research reports
- **notebooklm-mcp/*** — Load AVA docs into NotebookLM for AI-assisted research

## Deployment Checklist

- [ ] No API keys in any frontend HTML/JS file
- [ ] `.env` is gitignored — not committed
- [ ] All new Netlify function env vars added to Netlify dashboard
- [ ] `locales/*.json` keys consistent across en/es/fr
- [ ] `data-i18n` attributes added to all new UI text elements
- [ ] `styles.css` token system used — no ad-hoc hex colors inline
- [ ] Run deploy: `git add . && git commit -m "Description" && npx -y netlify-cli deploy --prod --dir="." --site="8c4533d7-f5ca-4345-8e65-fd61a02945ae"`

## Current Next Steps / Known Issues

- [ ] Create `locales/zh.json`, `locales/ar.json`, `locales/pt.json` locale files
- [ ] Generate pre-recorded coaching WAVs for ES and FR (`node scripts/generate-coaching-wavs.mjs --lang=es`)
- [ ] Update `cre-publish.js` report headers to use translated i18n strings
- [ ] Verify Firebase Auth wiring (compat SDK v10.12.0 — may need migration)
- [ ] Verify Google Earth Engine proxy (`ee-proxy.mjs`) service account is still active
- [ ] Master plan studio (`js/master-plan-studio.js`) — confirm full pipeline is wired end-to-end
- [ ] Cost engine (`js/cost-engine.js`) — confirm UI entry point in `index.html`
- [ ] Consider adding 4th site config when a new NC A&T site is scoped
