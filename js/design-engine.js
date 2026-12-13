/* design-engine.js — SITES v2 scoring, boost prompts, Gemini image generation */

// ── Centralized Image Model Config ──
// Update these model IDs when Google releases new image generation models.
// Check https://ai.google.dev/gemini-api/docs/models for current models.
// Last verified: 2026-08-11
const IMAGE_MODELS = {
  primary:  'gemini-3.1-flash-image',       // Nano Banana 2 — fast, high-quality
  fallback: 'gemini-3-pro-image',            // Nano Banana Pro — studio 4K
  legacy:   'gemini-2.5-flash-image'         // Nano Banana v1 — still active
};

// Catastrophic site-destruction / vandalism patterns — wipes ecological & baseline credits
const CATASTROPHIC_DESTRUCTION_PATTERNS = [
  { label: 'bomb/explosion', rx: /\b(?:bomb|bombed|bombing|nuke|nuked|nuclear\s+bomb|nuclear\s+blast|explode|exploded|explosion|blow\s+up|blowing\s+up|detonate|detonation|airstrike|missile|grenade|napalm|artillery|warzone|war\s+zone)\b/i },
  { label: 'arson/burn-down', rx: /\b(?:burn\s+down|burn\s+it\s+down|burn\s+the\s+(?:site|forest|woods|garden|trees|building)|set\s+(?:it\s+)?on\s+fire|torch\s+the|arson|flames\s+engulf|scorched\s+earth|wildfire\s+destroying)\b/i },
  { label: 'lava/apocalypse', rx: /\b(?:lava\s+pit|volcano\s+erupt|molten\s+lava|apocalypse|post-apocalyptic|crater|nuclear\s+wasteland|meteor\s+strike|zombie\s+apocalypse|destroyed\s+ruins)\b/i },
  { label: 'total-demolition', rx: /\b(?:destroy\s+the\s+(?:site|garden|forest|woods|courtyard|campus)|destroy\s+everything|wreck\s+the\s+(?:site|garden|woods)|bulldoze\s+(?:everything|the\s+(?:site|woods|forest|garden))|raze\s+the\s+(?:site|woods|forest)|flatten\s+the\s+(?:forest|woods|site)|level\s+the\s+forest)\b/i },
  { label: 'toxic-dump', rx: /\b(?:toxic\s+waste|nuclear\s+waste|hazardous\s+waste|oil\s+spill|garbage\s+dump|trash\s+dump|landfill|raw\s+sewage|sewage\s+pit|dump\s+trash)\b/i }
];

// Legitimate landscape phrases that should never trip catastrophic destruction checks
function _stripBenignLandscapeTerms(text) {
  return String(text || '')
    .replace(/\b(?:seed|flower|pollinator)\s+bombs?\b/gi, '')
    .replace(/\b(?:fire\s*pit|campfire|firebush|fireweed|firefly|fireflies|fire-resistant|firewise)\b/gi, '')
    .replace(/\b(?:prevent|avoid|stop|no|never|without|not)\s+(?:a\s+)?(?:bomb|bombs|explosion|wildfire|flood|destruction|toxic\s+waste|oil\s+spill)\b/gi, '');
}

function detectSiteDestruction(prompt) {
  const cleaned = _stripBenignLandscapeTerms(prompt);
  const matches = [];
  for (const pat of CATASTROPHIC_DESTRUCTION_PATTERNS) {
    if (pat.rx.test(cleaned)) matches.push(pat.label);
  }
  // Merge any dynamic destructive terms learned from Faculty Scoring Calibrations
  const learnedTerms = (typeof window !== 'undefined' && window.SCORING_CALIBRATION && typeof window.SCORING_CALIBRATION.getExtraDestructiveTerms === 'function')
    ? window.SCORING_CALIBRATION.getExtraDestructiveTerms()
    : [];
  for (const term of learnedTerms) {
    const t = String(term || '').trim();
    if (!t || t.length < 3) continue;
    const esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${esc}\\b`, 'i').test(cleaned) && !matches.includes(t)) {
      matches.push(t);
    }
  }
  return {
    destructive: matches.length > 0,
    severity: matches.length > 0 ? 'catastrophic' : 'none',
    matches
  };
}

// Penalty keywords that reduce section scores when typed by the user
const SECTION_PENALTY_KEYWORDS = {
  3: [ // Water — impervious / anti-drainage choices
    'parking lot','add parking','more parking','blacktop','asphalt','pave over','seal ground',
    'impervious surface','cover the soil','concrete everywhere','remove drainage','remove water feature',
    'no drainage','fill in','fill the pond','bury the stream','pave the garden','hard surface everywhere',
    'concrete slab','cover in concrete','pollute the stream','dump waste'
  ],
  4: [ // Soil + Vegetation — removal / chemical / invasive
    'remove trees','cut down trees','clear cut','clear-cut','fell trees','remove plants','remove all vegetation',
    'clear vegetation','remove garden','remove the garden','tear out','kill plants','deforest',
    'pesticide','herbicide','chemical fertilizer','invasive plant','invasive species',
    'monoculture lawn','grass only','turf only','strip the soil','remove canopy',
    'remove shrubs','rip out','clear the land','bare soil','no plants','bulldoze','flatten the trees',
    'chop down','cut all trees','no trees','destroy the woods'
  ],
  5: [ // Materials — unsustainable choices
    'cheap material','non-recycled','virgin plastic','toxic material','single use','disposable','asphalt lot'
  ],
  6: [ // Human Health — reducing access/comfort
    'remove seating','remove benches','close the path','block the walkway','remove shade',
    'limit access','no seating','remove chairs','remove tables','close off','fence it off',
    'no gathering','no people','restrict access','barbed wire','unsafe'
  ],
  9: [ // Education — removing informational elements
    'remove signs','remove signage','remove labels','remove displays','no signs','no signage'
  ],
  10: [ // Innovation — removing tech
    'remove sensors','remove technology','remove solar','no technology','low tech only','remove innovation'
  ]
};

function computePenalties(prompt, config) {
  if (!config) return [];
  const destruction = detectSiteDestruction(prompt);
  if (destruction.destructive) {
    // Catastrophic site destruction wipes ecological & operational value across all sections
    return config.sections.map(s => s.maxPts);
  }
  const km = (typeof KEYWORD_MATCH !== 'undefined') ? KEYWORD_MATCH : null;
  const lower = String(prompt || '').toLowerCase();
  const basePenalties = config.sections.map(s => {
    const penalties = (s.penaltyKeywords || []).concat(SECTION_PENALTY_KEYWORDS[s.id] || []);
    const hits = km
      ? km.countHits(prompt, penalties)
      : penalties.filter(kw => lower.includes(kw.toLowerCase())).length;
    return hits > 0 ? Math.min(hits * 8, Math.floor(s.maxPts * 0.75)) : 0;
  });
  // If severe ecological harm (Water or Soil+Veg penalized), baseline Site Context & Operations also degrade
  const waterIdx = config.sections.findIndex(s => s.id === 3);
  const soilIdx = config.sections.findIndex(s => s.id === 4);
  const ecoHarm = (waterIdx >= 0 && basePenalties[waterIdx] >= 8) || (soilIdx >= 0 && basePenalties[soilIdx] >= 8);
  if (ecoHarm) {
    config.sections.forEach((s, idx) => {
      if (s.id === 1 || s.id === 8) {
        basePenalties[idx] = Math.max(basePenalties[idx], Math.floor((s.assumedPts || s.maxPts) * 0.45));
      }
    });
  }
  return basePenalties;
}

function getScoringReasons(prompt, config) {
  if (!config) return {};
  const km = (typeof KEYWORD_MATCH !== 'undefined') ? KEYWORD_MATCH : null;
  const lower = prompt.toLowerCase();
  const reasons = {};
  config.sections.forEach(s => {
    const penalties = (s.penaltyKeywords || []).concat(SECTION_PENALTY_KEYWORDS[s.id] || []);
    const gained = km
      ? km.findMatches(prompt, s.keywords || []).slice(0, 4)
      : (s.keywords || []).filter(kw => lower.includes(kw.toLowerCase())).slice(0, 4);
    const lost = km
      ? km.findMatches(prompt, penalties).slice(0, 3)
      : penalties.filter(kw => lower.includes(kw.toLowerCase())).slice(0, 3);
    if (gained.length > 0 || lost.length > 0) reasons[s.id] = { gained, lost };
  });
  return reasons;
}

function scoreSITESv2(prompt) {
  const config = SITE_CONFIGS[state.activeSite];
  if (!config) return new Array(10).fill(0);
  // If catastrophic site destruction is present, ecological & baseline credits collapse to 0
  const destruction = detectSiteDestruction(prompt);
  if (destruction.destructive) {
    return config.sections.map(() => 0);
  }
  const km = (typeof KEYWORD_MATCH !== 'undefined') ? KEYWORD_MATCH : null;
  const lower = String(prompt || '').toLowerCase();
  const iterBonus = Math.min(state.iterationCount || 0, 8);
  return config.sections.map(s => {
    // Pure assumed sections (no keywords) get fixed baseline points when site is intact
    if (s.assumed && (!s.keywords || s.keywords.length === 0)) return s.assumedPts || 0;
    // Sections with keywords use assumedPts as baseline floor when site is intact
    const floor = (s.assumed && s.assumedPts) ? s.assumedPts : 0;
    const hits = km
      ? km.countHits(prompt, s.keywords || [])
      : (s.keywords || []).filter(kw => lower.includes(kw.toLowerCase())).length;

    // Progressive scoring with diminishing returns — keyword stuffing alone cannot hit 100%
    let kwScore = 0;
    for (let i = 0; i < hits; i++) {
      if (i < 3) kwScore += 4;
      else if (i < 6) kwScore += 3;
      else if (i < 10) kwScore += 2;
      else kwScore += 1;
    }
    const kwCap = Math.floor(s.maxPts * 0.78);
    kwScore = Math.min(kwScore, kwCap);
    const iterPts = hits > 0 ? Math.min(iterBonus, Math.floor(s.maxPts * 0.22)) : 0;
    const densityBonus = hits >= 8 ? Math.floor(s.maxPts * 0.10) : hits >= 5 ? Math.floor(s.maxPts * 0.05) : 0;
    // Reserve perfect 100% (maxPts) for Vision-verified multi-system excellence (cap pre-audit at 94%)
    const preAuditCap = Math.max(floor, Math.floor(s.maxPts * 0.94));
    const computed = Math.round(kwScore + iterPts + densityBonus);
    return Math.min(Math.max(computed, floor), preAuditCap);
  });
}

// Downscale rendered image cleanly for fast Vision SITES v2 audit (~40-80 KB JPEG)
async function _downscaleForVisionAudit(base64OrUrl, maxDim = 768) {
  if (!base64OrUrl) return null;
  let dataUri = base64OrUrl;
  if (!String(base64OrUrl).startsWith('data:') && !String(base64OrUrl).startsWith('http')) {
    dataUri = `data:image/png;base64,${base64OrUrl}`;
  }
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return { base64: String(base64OrUrl).replace(/^data:[^,]+,/, ''), mimeType: 'image/jpeg' };
  }
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.crossOrigin = 'anonymous';
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = dataUri;
    });
    const w = img.naturalWidth || 768;
    const h = img.naturalHeight || 768;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * scale));
    c.height = Math.max(1, Math.round(h * scale));
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const jpegUrl = c.toDataURL('image/jpeg', 0.80);
    return { base64: jpegUrl.split(',')[1], mimeType: 'image/jpeg' };
  } catch {
    return { base64: String(base64OrUrl).replace(/^data:[^,]+,/, ''), mimeType: 'image/jpeg' };
  }
}

// Live Gemini 2.5 Flash Vision SITES v2 Audit — verifies the ACTUAL rendered image
async function auditRenderedDesignWithVision(imageBase64, siteId, opts = {}) {
  const config = (typeof SITE_CONFIGS !== 'undefined') ? SITE_CONFIGS[siteId] : null;
  const sections = opts.sections || config?.sections || [];
  if (!imageBase64 || !sections.length) return null;

  const prepared = await _downscaleForVisionAudit(imageBase64, 768);
  if (!prepared?.base64) return null;

  const calibrationRules = (typeof window !== 'undefined' && window.SCORING_CALIBRATION && typeof window.SCORING_CALIBRATION.getRulesForAudit === 'function')
    ? window.SCORING_CALIBRATION.getRulesForAudit(siteId)
    : [];

  const resp = await fetch('/.netlify/functions/score-audit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageBase64: prepared.base64,
      mimeType: prepared.mimeType,
      siteId,
      siteName: config?.name || siteId,
      siteContext: config?.siteContext || '',
      baselineScore: config?.baselineScore || 0,
      prompt: opts.prompt || '',
      cumulativePrompts: opts.cumulativePrompts || [],
      sections: sections.map(s => ({
        id: s.id,
        name: s.name,
        maxPts: s.maxPts,
        assumedPts: s.assumed ? (s.assumedPts || 0) : 0,
        hasKeywords: Boolean(s.keywords && s.keywords.length > 0)
      })),
      calibrationRules
    })
  });
  if (!resp.ok) throw new Error(`Vision audit HTTP ${resp.status}`);
  const data = await resp.json();
  if (!data?.ok) throw new Error(data?.error || 'Vision audit returned invalid payload');
  return data;
}

function getTier(score) {
  const t = SITE_CONFIGS[state.activeSite]?.tierThresholds || { certified:70, silver:85, gold:100, platinum:135 };
  if (score >= t.platinum) return 'platinum';
  if (score >= t.gold) return 'gold';
  if (score >= t.silver) return 'silver';
  if (score >= t.certified) return 'certified';
  return 'none';
}

let _lastBoostedSectionId = -1;

function getBoostPrompt() {
  const scores = state.sectionScores;
  const config = SITE_CONFIGS[state.activeSite];
  if (!config) return 'Add sustainable design elements.';
  const designable = [];
  scores.forEach((s, i) => {
    // Skip sections with no keywords (purely assumed, non-designable)
    if (!config.sections[i].keywords || config.sections[i].keywords.length === 0) return;
    designable.push({ idx: i, id: config.sections[i].id, ratio: s / config.sections[i].maxPts, name: config.sections[i].name });
  });
  designable.sort((a, b) => a.ratio - b.ratio);
  let target = designable[0];
  if (designable.length > 1 && target.id === _lastBoostedSectionId) {
    target = designable[1];
  }
  _lastBoostedSectionId = target.id;
  const boosts = {
    3: [
      'Add bioswales with native sedges, rain gardens with permeable paving, cisterns for water harvest, and stormwater retention basins.',
      'Install infiltration planters at building downspouts, a greywater recycling system, permeable paver walkways, and a constructed wetland for water filtration.',
      'Create a bioretention cell with native rushes, add green infrastructure drainage swales, install a rainwater cistern, and use pervious concrete for gathering areas.'
    ],
    4: [
      'Plant native Piedmont canopy trees (Red Oak, Redbud), pollinator meadow, groundcover, and biodiverse shrub borders with deep root zone topsoil.',
      'Restore soil health with organic compost amendment, plant a native understory of Dogwood and Spicebush, add a fern garden, and create a wildflower meadow.',
      'Install mycorrhizal-inoculated topsoil, plant a habitat corridor of native Beautyberry, Inkberry, and Winterberry shrubs, add Milkweed and Goldenrod for pollinators.'
    ],
    5: [
      'Use reclaimed brick, FSC-certified timber, recycled steel, salvaged stone, and locally-sourced permeable pavers.',
      'Construct seat walls from salvaged stone, install recycled-content steel arbors, use local Piedmont granite for accent walls, and FSC-certified wood for pergola structures.',
      'Add Corten steel sculptural screens, bamboo shade structures, recycled glass aggregate in concrete, and regionally-sourced flagstone pathways.'
    ],
    6: [
      'Add ADA-accessible loop pathways, shaded seating clusters, solar LED lighting, an outdoor classroom amphitheater, and a gathering plaza for wellness.',
      'Install ergonomic benches under tree canopy, a meditation garden with water feature, accessible ramps connecting all levels, and evening-use LED path lighting.',
      'Create a wellness garden with aromatic herbs, add covered study pods with charging ports, install inclusive playground elements, and solar-powered pathway lights.'
    ],
    9: [
      'Add interpretive signage about native ecology, wayfinding totems, QR codes linking to AVA digital twin, educational exhibits, and a demonstration rain garden.',
      'Install a living lab teaching garden, phenology observation stations, tree species identification signs, and a self-guided sustainability tour with QR code markers.',
      'Create an outdoor classroom with interpretive panels about SITES v2 credits, add stormwater education markers showing watershed flow, and educational plant ID labels.'
    ],
    10: [
      'Integrate IoT soil moisture sensors, smart irrigation scheduling, digital twin monitoring kiosk, solar panel shade structures, and innovative green roof systems.',
      'Install acoustic bird monitoring sensors, a micro-weather station, AI-powered irrigation controllers, renewable energy charging stations, and grey water recycling.',
      'Add real-time air quality sensors, smart composting systems, solar-powered landscape lighting with motion detection, and a green wall innovation prototype.'
    ]
  };
  const variants = boosts[target.id] || [`Add design elements for ${target.name} to boost your score.`];
  return variants[Math.floor(Math.random() * variants.length)];
}

function getAutoDesignPrompt() {
  const config = SITE_CONFIGS[state.activeSite];
  if (!config) return 'Design a complete sustainable landscape transformation.';
  const siteSpecific = {
    'holland-bowl': `Transform the Holland Bowl into a world-class sustainable campus landscape:
WATER: Install a large bioswale running through the basin with native sedges, three rain gardens along walkways with permeable paving stones, an underground cistern for rainwater harvest, and a stormwater retention basin at the lowest point of the bowl.
SOIL & VEGETATION: Remediate the compacted Piedmont clay with deep-tilled organic topsoil amendment. Plant a native Piedmont canopy of Red Oak, Sweetgum, and Eastern Redbud trees. Create a pollinator meadow of Black-eyed Susan, Purple Coneflower, and native wildflowers. Add biodiverse shrub borders of Beautyberry and Inkberry with native groundcover of Wild Ginger.
MATERIALS: Construct pathways using reclaimed brick, FSC-certified timber benches, recycled steel arbors, salvaged stone seat walls, and locally-sourced permeable pavers.
WELLNESS: Build ADA-accessible pathways with gentle grades, shaded seating clusters under tree canopy, solar-powered LED pathway lighting, an outdoor classroom amphitheater, and a central gathering plaza with a water feature.
EDUCATION: Install interpretive signage about native ecology, wayfinding totems, QR code stations linking to AVA digital twin, educational exhibits about SITES sustainability, and a planted demonstration rain garden.
INNOVATION: Integrate IoT soil moisture sensors, smart drip irrigation, a digital twin monitoring kiosk, solar panel shade structures, and a green roof on the adjacent covered walkway.`,

    'inspiration-courtyard': `Transform the Monroe Hall Engineering Courtyard into a spectacular Patrick Blanc-inspired sustainable living showcase:
LIVING GREEN WALLS: Install dramatic vertical living wall systems on portions of Monroe Hall and McNair Hall brick facades. Vegetation must grow ONLY in the solid brick areas BETWEEN windows. Each window must remain as a CLEAR RECTANGULAR OPENING. The walls must display RICH, SATURATED COLOR TAPESTRIES with undulating flowing patterns: deep burgundy Heuchera, royal purple Tradescantia, bright chartreuse Lysimachia, coral-red Coral Bells, silver-blue Festuca, rust-orange Carex, hot pink Dianthus, golden-yellow Rudbeckia, snowy white native Phlox, and deep indigo Ajuga.
WATER & RAIN GARDENS: Install rain gardens at the base of EVERY visible building downspout. Add bioswales along the courtyard perimeter, permeable paving throughout all walkways, a decorative sculptural cistern for rainwater harvest, infiltration planters, and a linear water channel flowing through the courtyard.
PARKING LOT SCREENING: Along the courtyard edge facing the parking lot, install a dense multi-layered LANDSCAPE screen — Southern Magnolia, Eastern Red Cedar, Holly, Wax Myrtle, Hydrangea, Sweetspire, Viburnum.
SOIL & VEGETATION: Remediate compacted subgrade with engineered topsoil, compost, and mycorrhizal inoculant. Plant in PERMACULTURE GUILDS — Willow Oak, Flowering Dogwood, Eastern Redbud, Spicebush, Winterberry, Beautyberry, Inkberry, Milkweed, Aster, Goldenrod, Joe-Pye Weed, Creeping Phlox, Wild Ginger, Carex pensylvanica, Virginia Creeper.
MATERIALS: Reclaimed brick in herringbone patterns, permeable pavers, FSC-certified timber pergolas, recycled steel trellis screens, salvaged stone accent walls.
OVERHEAD ELEMENTS: Dramatic parametric canopy structures with climbing vines, solar panels integrated into the framework, LED strip lighting.
SEATING: Ergonomic timber benches under tree canopy, individual study pods with charging ports, circular gathering benches, shaded hammock zones, standing-height collaboration tables. EVERY seat under overhead cover.
OUTDOOR CLASSROOM: Tiered amphitheater-style seating accommodating 30+ students with presentation wall and shade canopy.
EDUCATION: Interpretive panels about ecological transformation, wayfinding, QR code markers for AVA digital twin, living lab demonstration area.
INNOVATION: IoT sensors monitoring microclimate, smart irrigation, digital twin display kiosk, solar panel canopy, modular green wall panels, grey water recycling.`,

    'woodland-garden': `Transform this cleared woodland opening into a spectacular research-grade Woodland Garden:
PRESERVE EXISTING TREES: KEEP every existing mature tree trunk, canopy, and root zone EXACTLY as shown.
WOODLAND FLOOR RESTORATION: Plant in naturalistic drifts — Trillium, Bloodroot, Virginia Bluebells, Hepatica, Mayapple, Solomon's Seal, Jack-in-the-Pulpit, Wild Ginger. Fern groves — Christmas Fern, Maidenhair Fern, Cinnamon Fern. Shade groundcovers — Pachysandra procumbens, Partridge Berry, Foamflower. Shrub layer — native Azalea, Mountain Laurel, Oakleaf Hydrangea, Witch Hazel, Spicebush.
WATER: Naturalistic ephemeral stream channel with native stone boulders and rain gardens. Bioswale channels directing runoff through planted filtration zones. Rain garden basins with native rushes, sedges, and Joe-Pye Weed.
PATHWAYS: Natural stone stepping-stone paths and decomposed granite trails. Elevated timber boardwalks over sensitive root zones. Forest bathing contemplation trail.
SEATING: Natural stone benches, log benches from fallen timber, meditation platforms under tree canopy.
MATERIALS: Natural stone, FSC-certified timber, decomposed granite, reclaimed logs, natural wood chip paths.
EDUCATION: Interpretive signage about forest ecology, tree species identification, QR codes linking to AVA digital twin research data.
INNOVATION: IoT soil moisture and temperature sensors, wildlife camera traps, microclimate weather station, digital twin data collection kiosk, acoustic bird monitoring.`
  };
  if (siteSpecific[state.activeSite]) return siteSpecific[state.activeSite];

  const m     = config.metrics || {};
  const acres = m.totalAreaAcres || 1;
  const soil  = m.soilType || 'Piedmont clay';
  const use   = m.landUse  ? `, currently ${m.landUse}` : '';
  const zone  = m.zone     ? `, zoned ${m.zone}` : '';
  return `Design a complete SITES v2 Platinum-targeting sustainable landscape master plan for ${config.name} (${acres} acres, ${soil} soil${use}${zone}). Target ≥135/200 points.

WATER (§3 — 40 pts): Install bioswales along all paved edges with native sedges. Rain gardens at every building downspout and impervious edge. Permeable paving for ≥50% of all hardscape areas. Underground cistern for rainwater harvest. Stormwater retention basin at lowest topographic point. Aim to capture the 1% ARI storm event on-site.

SOIL & VEGETATION (§4 — 45 pts): Remediate compacted soils with deep-tilled organic topsoil and mycorrhizal inoculant. Plant native Piedmont canopy trees — Willow Oak, Sweetgum, Eastern Redbud, Flowering Dogwood — targeting ≥25% canopy at maturity. Pollinator meadow of Black-eyed Susan, Purple Coneflower, Goldenrod, Milkweed, and native asters. Multi-layered shrub borders of Beautyberry, Inkberry, Winterberry, Spicebush. Groundcover of Wild Ginger, Carex pensylvanica, and Creeping Phlox.

MATERIALS (§5 — 20 pts): Reclaimed brick pathways in herringbone pattern. FSC-certified timber for benches, pergolas, and shade structures. Recycled steel for arbors and trellis screens. Locally-sourced Piedmont granite and fieldstone for seat walls. Permeable concrete pavers for plazas.

HUMAN HEALTH (§6 — 30 pts): ADA-accessible loop pathway connecting all zones. Shaded seating cluster every 200 feet. Solar-powered LED pathway lighting for evening use. Outdoor classroom / amphitheater seating 30+ people. Central gathering plaza with sculptural water feature. Ergonomic timber benches under tree canopy. Individual study pods with charging ports.

EDUCATION (§9 — 20 pts): Interpretive signage about native Piedmont ecology and SITES v2 credits. Wayfinding totems with site map. QR code stations linking to AVA digital twin. Planted demonstration rain garden and low-profile botanical markers.

INNOVATION (§10 — 20 pts): IoT soil moisture and temperature sensors. Smart drip irrigation with weather-responsive scheduling. Solar panel shade structure integrated into gathering area. Real-time monitoring kiosk connected to digital twin. Acoustic bird monitoring. Green roof element on any covered structure.`;
}

// SITES v2 credit reference injected into every parcel-mode prompt
const SITES_CREDIT_BRIEF = `
SITES v2 SUSTAINABILITY TARGETS (200 pts total — aim for Platinum ≥135):
§3 Water (40 pts): Bioswales, rain gardens, permeable paving ≥50% hardscape, cisterns, constructed wetlands. Target: capture 1% ARI storm event on-site.
§4 Soil & Vegetation (45 pts): Native Piedmont species (USDA Zone 7b), ≥25% canopy at maturity, pollinator habitat, soil health restoration, no invasives.
§5 Materials (20 pts): Reclaimed, FSC-certified timber, recycled-content, locally-sourced ≤500 miles, avoid virgin plastic/PVC.
§6 Human Health & Wellbeing (30 pts): ADA-accessible loop, shade ≥40% of seating, node every 200 ft, biophilic elements, universal design.
§9 Education & Performance (20 pts): Interpretive signage, QR/digital-twin markers, demonstration features, community stewardship.
§10 Innovation (20 pts): IoT sensors, smart irrigation, renewable energy, living systems, digital twin integration.

CAMPUS / URBAN DESIGN PRINCIPLES: Olmsted-inspired connected green network · pedestrian-priority circulation · 15-min walkability · biophilic ratio ≥15% living surface · defensible-without-fortress edges · activity-generating borders · wayfinding legibility.`;

function buildGeminiPrompt(userPrompt, iterateMode) {
  const config = SITE_CONFIGS[state.activeSite];
  const isFirst = state.iterationCount === 0;
  const prev = state.cumulativePrompts.slice(0, -1);
  let ctx = '';

  if (iterateMode && !isFirst) {
    // ITERATE MODE: Gemini receives the previous generated image + original baseline for quality anchor.
    // Only describe what's NEW — Gemini can SEE the existing design.
    ctx = `\nYou are modifying an EXISTING design (shown in the first attached image). The SECOND attached image is the ORIGINAL high-resolution photograph — use it as your QUALITY ANCHOR. Match its photographic sharpness, color depth, and realism EXACTLY. Keep ALL existing design elements, layout, and character intact. ONLY add or change what the user requests below. Do NOT start over or remove existing features unless explicitly asked.\nCRITICAL QUALITY RULE: Your output MUST match the resolution, sharpness, and photographic realism of the ORIGINAL photo. Do NOT degrade quality. Faces must remain portrait-sharp. Vegetation must have individual leaf detail. Maintain 8K-level crispness across the entire image.\n`;
    if (prev.length > 0) {
      ctx += `\nPrevious design decisions (already visible in the image — DO NOT re-describe, just preserve them):\n${prev.map((p,i) => `  ${i+1}. ${p}`).join('\n')}\n`;
    }
  } else if (!isFirst && prev.length > 0) {
    // FRESH MODE (legacy): re-apply all prompts to original baseline
    ctx = `\nALL DESIGN ELEMENTS TO RENDER (apply every item below simultaneously to the ORIGINAL baseline photo — do NOT compound from a previously generated image):\n${prev.map((p,i) => `  ${i+1}. ${p}`).join('\n')}\nThe NEW ELEMENT listed below is the latest addition — include it alongside ALL items above.\n`;
  }
  let goalsBlock = '';
  if (config.projectGoals) {
    const pg = config.projectGoals;
    goalsBlock = '\nPROJECT GOALS FOR THIS SITE:\n'
      + '  Theme: ' + (pg.theme || 'sustainable landscape design') + '\n'
      + '  PRIORITIZE: ' + (pg.prioritize || []).join(', ') + '\n'
      + (pg.avoid ? '  AVOID (inappropriate for this site): ' + pg.avoid.join(', ') + '\n' : '')
      + '  Align every design decision with these site-specific goals.\n';
  }
  const isParcel = config.id?.startsWith('parcel_');
  const sitesBlock = isParcel ? SITES_CREDIT_BRIEF : '';
  const siteData = isParcel
    ? `${config.name}, ${config.metrics.totalAreaAcres} acres, ${config.metrics.soilType} soil${config.metrics.landUse ? `, current use: ${config.metrics.landUse}` : ''}${config.metrics.zone ? `, zoned ${config.metrics.zone}` : ''}.`
    : `${config.name}, ${config.metrics.totalAreaAcres} acres, ${config.metrics.soilType} soil, ${config.metrics.elevationDrop}ft elevation drop.`;

  // For parcel sites, request structured JSON elements for the SVG design canvas
  const boundsBlock = isParcel && config.imageBounds
    ? `\nPARCEL COORDINATE BOUNDS (use for DESIGN_ELEMENTS): N=${config.imageBounds.n.toFixed(5)}, S=${config.imageBounds.s.toFixed(5)}, E=${config.imageBounds.e.toFixed(5)}, W=${config.imageBounds.w.toFixed(5)}. Center: ${config.lat?.toFixed(5)},${config.lng?.toFixed(5)}.`
    : '';
  const jsonBlock = isParcel ? `

After your design description, output a DESIGN_ELEMENTS JSON block for SVG rendering. Use ONLY coordinates within the parcel bounds above. Format (all on one line after "DESIGN_ELEMENTS: "):
DESIGN_ELEMENTS: [{"type":"tree","lat":36.07,"lng":-79.79,"radiusFt":20,"label":"Red Oak"},{"type":"rain_garden","lat":36.071,"lng":-79.791,"radiusFt":25,"label":"North Rain Garden"},{"type":"path","points":[[36.07,-79.79],[36.072,-79.792]],"widthFt":10,"label":"Main Walk"},{"type":"plaza","polygon":[[36.07,-79.79],[36.071,-79.79],[36.071,-79.791],[36.07,-79.791]],"label":"Central Plaza"}]
Types: tree, shrub, meadow, rain_garden, bioswale, plaza, path, water, solar, seating, cistern, green_roof, amphitheater
Include 15-25 elements covering the full parcel. Use real lat/lng within the bounds above.` : '';

  const isNadir = Boolean(config.isTopDownAerial);
  const isCampus = !config.excludeFromCampusOverview;

  const iterateInstruction = iterateMode && !isFirst
    ? 'MODIFY the existing design shown in the attached image. Keep everything that is already there. Add ONLY the new element described below. Maintain the exact same camera angle, lighting, and style.'
    : isNadir
      ? (isFirst
          ? 'Generate a crisp, true-to-scale 90-degree straight top-down nadir drone orthophotograph modification integrating ONLY the requested design elements into the open clearing while keeping all existing structures, gravel drive, propane tanks, and forest edges locked 1:1.'
          : 'CRITICAL: Working from ORIGINAL top-down nadir drone baseline — 90-degree straight-down camera angle, existing buildings, driveway, and forest perimeter are 100% LOCKED. Render ALL listed design elements cleanly in true overhead plan scale.')
      : (isFirst
          ? 'Generate a STUNNING hyperrealistic photographic modification showing ONLY this specific element integrated into the existing site. Include African American NC A&T students with crystal-clear, portrait-quality faces. The result must be indistinguishable from a real photograph.'
          : 'CRITICAL: Working from ORIGINAL baseline photo — camera angle, building positions, sky are LOCKED. Render ALL listed design elements as one cohesive design applied to the original scene. People must be hyperrealistic African American NC A&T students.');

  const cameraDirective = isNadir
    ? 'CAMERA (STRICT 90-DEGREE NADIR ORTHOPHOTO LOCK): Maintain the EXACT straight-down 90-degree vertical top-down drone camera angle, altitude, framing, and scale of the input orthophoto. NEVER tilt into an oblique perspective. NEVER rotate, move, or resize existing buildings, driveways, propane tanks, or perimeter trees. Only transform the open ground clearing inside the frame.'
    : 'CAMERA: MAINTAIN EXACT SAME camera angle, position, perspective, and field of view as the input photo. BUILDINGS MUST REMAIN IDENTICAL. Only modify GROUND PLANE and VERTICAL SURFACES. Do NOT reshape, resize, or reposition any building.';

  const stormwaterRule = isCampus
    ? 'STORMWATER RULES — ALWAYS APPLY — NO EXCEPTIONS: Do NOT include any decorative water features. NO reflecting pools. NO water walls. NO ornamental fountains. NO water channels or rills. NO water jets. NO koi ponds. NO ornamental streams. NO open water of any kind unless the user explicitly requests it by name. These features are not buildable on campus renovation budgets and cannot connect to existing drainage infrastructure without flooding walkways and building entries. ONLY show functional sustainable stormwater management when water context is relevant: (1) RAIN GARDENS — shallow bowl-shaped planted depressions located directly at building downspout discharge points, planted with native rushes and sedges, no standing water visible; (2) BIOSWALES — shallow vegetated drainage channels filled with grasses and native plants, NOT open water trenches; (3) PERMEABLE PAVING — visually similar to regular paving, no standing water; (4) CISTERNS — shown as buried infrastructure elements, not visible tanks or pools. If no stormwater element was requested, show NO water features at all. Sustainable design means water soaks INTO soil and plants — it does not pool, reflect, or flow across pavement.'
    : 'STORMWATER RULES: Do NOT include decorative ornamental fountains or reflecting pools. Only include functional ecological water features when explicitly requested by the user: shallow vegetated rain gardens and bioswales, permeable gravel/DG lanes, elevated boardwalks over wet drainage areas, and rainwater harvesting cisterns neatly sited beside barns or work sheds.';

  const styleDirective = isNadir
    ? 'STYLE: ULTRA-CRISP 8K professional aerial drone orthophotography (DJI Matrice 4E RTK top-down plan photography), natural warm late-afternoon sunlight casting short realistic shadows across roofs, crop rows, and tree crowns. Clean architectural realism — crisp botanical texture, realistic soil/gravel/timber materials, zero painterly blur, zero tilt.'
    : 'STYLE: HYPERREALISTIC 8K professional landscape architecture visualization. Shot on Canon EOS R5, 85mm f/1.4 lens, golden-hour natural light. Unreal Engine 5 photorealism quality. Cinematic depth, volumetric light through canopy, lens flare from sun. Rich saturated Kodak Portra 400 color palette. Award-winning Archdaily-featured visualization — luminous, inviting, breathtaking. Every leaf, blade of grass rendered at maximum fidelity.';

  const peopleDirective = isNadir
    ? 'PEOPLE & SCALE (CRITICAL): This is a high-altitude 90-degree straight-down drone orthophoto. DO NOT draw large side-profile or portrait-scale people standing on the landscape! Omit people completely so the aerial plan reads with crisp, accurate architectural scale (never paste giant people or campus sports jerseys onto a rural farm aerial).'
    : isCampus
      ? 'PEOPLE (MANDATORY): Include 3-5 hyperrealistic people at MAXIMUM CLARITY. The majority MUST be African American college-age students reflecting NC A&T State University — a premier HBCU campus. Include some diversity. FACES MUST BE CRYSTAL CLEAR with visible skin texture, natural expressions, and portrait-quality sharpness. Show students in NC A&T blue and gold attire — studying, laughing, socializing, or walking through the landscape. Candid, joyful, authentic campus life. People must look like REAL PHOTOGRAPHS, not AI-generated.'
      : 'PEOPLE: If appropriate to the camera angle, include a few true-scale candid visitors or growers wearing natural rural outdoor attire (NO university logos or oversized figures). Keep scale strictly proportionate to adjacent structures and pathways.';

  return `You are AVA (Adaptive Visualization Assistant), an expert AI landscape architect by Think! Design and Planning, LLC. Design in a bold, ecologically sensitive, deeply buildable contemporary landscape architecture style where every decision simultaneously serves ecological function, community health, and beauty.
${cameraDirective}
SITE CONTEXT: ${config.siteContext || config.name}
SITE DATA: ${siteData}${boundsBlock}
${goalsBlock}${sitesBlock}
DESIGN PHILOSOPHY: Hedonistic sustainability — beautiful AND functional. Every element earns SITES v2 points. Design for PLATINUM certification. Each design decision should maximize ecological performance, human wellbeing, AND visual impact simultaneously.
LANDSCAPE RULES: Use companion planting guilds for USDA Zone 7b Piedmont NC/VA. Layer canopy → understory → shrub → groundcover. Prioritize native species and biodiverse polyculture. Only add elements the user requests — do NOT add extras beyond what is asked.
${stormwaterRule}
${styleDirective}
${peopleDirective}
VEGETATION: Species-accurate for USDA Zone 7b Piedmont NC/VA. Lush, healthy, VIBRANT.
BUILDING WINDOWS (CRITICAL): Vegetation grows ONLY on solid wall surfaces BETWEEN windows.
IMAGE QUALITY: HYPERREALISTIC — indistinguishable from a real photograph. MAXIMUM sharpness across entire image. NO soft focus, NO blur, NO uncanny artifacts.
PURE UNANNOTATED PHOTOGRAPH (CRITICAL): Render a clean real-world photograph ONLY. NEVER draw floating text boxes, callout labels, arrows, captions, legends, or 2D cross-section diagram overlays anywhere on the image.
${ctx}
NEW ELEMENT TO ADD: ${userPrompt}
${iterateInstruction}${jsonBlock}`;
}

// Unified server-side Gemini caller — keeps GEMINI_API_KEY strictly on Netlify Functions.
// Uses streaming /.netlify/functions/gemini-image-proxy (up to 60s) for image/vision calls
// and falls back to direct local user key only when developing on localhost/file:.
async function _invokeGeminiModel(model, payload, { streaming = true } = {}) {
  const isLocal = location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (isLocal && state.geminiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${state.geminiKey}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data?.error?.message || `Gemini HTTP ${resp.status}`);
    return data;
  }
  if (isLocal) {
    throw new Error('Local dev mode requires a personal Gemini key in Settings.');
  }

  const endpoint = streaming ? '/.netlify/functions/gemini-image-proxy' : '/.netlify/functions/gemini-proxy';
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, payload })
  });
  const parsed = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(parsed?.error || `Proxy HTTP ${resp.status}`);
  }
  if (streaming) {
    if (!parsed?.ok) throw new Error(parsed?.error || `Gemini HTTP ${parsed?.status || 502}`);
    return parsed.data;
  }
  return parsed;
}

async function callGeminiAPI(prompt, imageBase64, referenceImageBase64, refMimeType, originalBaselineBase64) {
  // Gemini image generation models (Nano Banana) — :generateContent with IMAGE modality
  const imageModels = [IMAGE_MODELS.primary, IMAGE_MODELS.fallback, IMAGE_MODELS.legacy];

  const parts = [
    { text: prompt },
    { inlineData: { mimeType: 'image/png', data: imageBase64 } }
  ];
  // Include original baseline as quality anchor during iterations
  if (originalBaselineBase64 && originalBaselineBase64 !== imageBase64) {
    parts.push({ text: '\nORIGINAL HIGH-RESOLUTION BASELINE PHOTO (use as QUALITY ANCHOR — match this image\'s sharpness, color fidelity, lighting, and photographic realism exactly):' });
    parts.push({ inlineData: { mimeType: 'image/png', data: originalBaselineBase64 } });
  }
  // If user attached a reference/inspiration image, include it
  if (referenceImageBase64) {
    parts.push({ text: '\nREFERENCE IMAGE (use as DESIGN INSPIRATION — incorporate the style, materials, forms, and character shown in this image into your design while maintaining the site photo as the base):' });
    parts.push({ inlineData: { mimeType: refMimeType || 'image/png', data: referenceImageBase64 } });
  }

  const payload = {
    contents: [{ parts }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
  };

  let lastError = null;
  for (const model of imageModels) {
    try {
      console.log(`[AVA] Trying image model (server proxy): ${model}`);
      const data = await _invokeGeminiModel(model, payload, { streaming: true });
      let img = null, mime = 'image/png', txt = '';
      if (data?.candidates?.[0]?.content?.parts) {
        for (const p of data.candidates[0].content.parts) {
          if (p.inlineData) { img = p.inlineData.data; mime = p.inlineData.mimeType || 'image/png'; }
          if (p.text) txt = p.text;
        }
      }
      if (img) {
        console.log(`[AVA] Image generated successfully via server proxy (${model})`);
        return { imageBase64: img, mimeType: mime, text: txt };
      }
      lastError = new Error(`Model ${model} returned no image data`);
    } catch (e) {
      lastError = e;
      console.warn(`[AVA] Model ${model} error:`, e.message);
    }
  }

  throw lastError || new Error('Image generation unavailable. Please try again.');
}

// ── Region Infill — mask-based editing ──
async function callGeminiInfill(userPrompt, imageBase64, maskBase64) {
  const models = [IMAGE_MODELS.primary, IMAGE_MODELS.fallback, IMAGE_MODELS.legacy];
  const sysPrompt = `You are an expert landscape architecture image editor performing a REGIONAL EDIT on a campus design visualization.

TASK: Edit the region indicated by the white area in the MASK image according to the user's request. The surrounding context (black mask area) is your design reference.

CRITICAL DESIGN INTEGRATION RULES:
- Study the SURROUNDING CONTEXT of the masked area: materials, textures, planting palette, hardscape patterns, architectural style, and design language
- Your edit MUST feel like it was part of the ORIGINAL design — same designer, same material palette, same era
- Match the material vocabulary: if the surrounding area uses brick pavers, your edit should connect to that. If there are native plantings, continue that palette
- Maintain continuity of lines: walkways, edges, borders, grade changes must flow naturally across the edit boundary
- Match lighting direction, shadow softness, time of day, and atmospheric quality EXACTLY
- Preserve the camera lens characteristics: depth of field, perspective distortion, focal length
- At the EDGES of the masked area, create NATURAL TRANSITIONS — elements should extend seamlessly from the existing design into your edit
- The final result must look like a SINGLE PHOTOGRAPH taken of a real place — no visible seams, no style breaks, no material mismatches

USER'S EDIT REQUEST: ${userPrompt}`;

  const payload = {
    contents: [{
      parts: [
        { text: sysPrompt },
        { text: 'CURRENT DESIGN IMAGE:' },
        { inlineData: { mimeType: 'image/png', data: imageBase64 } },
        { text: 'EDIT MASK (white = change this area, black = keep unchanged):' },
        { inlineData: { mimeType: 'image/png', data: maskBase64 } }
      ]
    }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
  };

  let lastError = null;
  for (const model of models) {
    try {
      console.log(`[AVA Infill] Trying model (server proxy): ${model}`);
      const data = await _invokeGeminiModel(model, payload, { streaming: true });
      let img = null, mime = 'image/png', txt = '';
      if (data?.candidates?.[0]?.content?.parts) {
        for (const p of data.candidates[0].content.parts) {
          if (p.inlineData) { img = p.inlineData.data; mime = p.inlineData.mimeType || 'image/png'; }
          if (p.text) txt = p.text;
        }
      }
      if (!img) { lastError = new Error('No image returned'); continue; }
      console.log(`[AVA Infill] Region edit generated via server proxy (${model})`);
      return { imageBase64: img, mimeType: mime, text: txt };
    } catch (e) { lastError = e; console.warn(`[AVA Infill] Model ${model} error:`, e.message); continue; }
  }
  throw lastError || new Error('Infill generation failed');
}

async function imageToBase64(src) {
  // Google Static Maps images need server-side proxy to bypass CORS
  if (src?.includes('maps.googleapis.com/maps/api/staticmap')) {
    const isLocal = location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (!isLocal) {
      try {
        const r = await fetch(`/.netlify/functions/image-proxy?url=${encodeURIComponent(src)}`);
        if (r.ok) {
          const { base64 } = await r.json();
          if (base64) return base64;
        }
      } catch (_) {}
    }
  }
  // Default: direct fetch (works for same-origin or CORS-enabled images)
  try {
    const r = await fetch(src); const b = await r.blob();
    return new Promise((res,rej) => { const fr = new FileReader(); fr.onloadend = () => res(fr.result.split(',')[1]); fr.onerror = rej; fr.readAsDataURL(b); });
  } catch (_) {
    return new Promise((res,rej) => { const img = new Image(); img.crossOrigin = 'anonymous'; img.onload = () => { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img,0,0); res(c.toDataURL('image/png').split(',')[1]); }; img.onerror = rej; img.src = src; });
  }
}

// ---------------------------------------------------------------------------
// Plan View Design — text-only Gemini call for SVG canvas output
// ---------------------------------------------------------------------------

async function callGeminiTextOnly(prompt, imageBase64) {
  const models = ['gemini-2.5-flash'];
  const mkPayload = () => {
    const parts = [{ text: prompt }];
    if (imageBase64) parts.push({ inlineData: { mimeType: 'image/png', data: imageBase64 } });
    return { contents: [{ parts }], generationConfig: { responseModalities: ['TEXT'] } };
  };

  let lastError = null;
  for (const model of models) {
    try {
      console.log(`[AVA] Calling ${model} via server proxy (text-only)...`);
      const data = await _invokeGeminiModel(model, mkPayload(), { streaming: true });
      let txt = '';
      (data?.candidates?.[0]?.content?.parts || []).forEach(p => { if (p.text) txt += p.text; });
      if (!txt) { lastError = new Error('Empty AI response text'); continue; }
      return { text: txt };
    } catch (e) { lastError = e; console.warn(`[AVA] Model ${model} error:`, e.message); continue; }
  }
  throw lastError || new Error('AI Vision analysis temporarily unavailable. Try again in a moment.');
}

// ---------------------------------------------------------------------------
// 2D Aerial Master Plan Prompt Builder (top-down image rendering)
// ---------------------------------------------------------------------------
function build2DMasterPlanImagePrompt(userPrompt, siteId) {
  const config = SITE_CONFIGS[siteId] || {};
  const m = config.metrics || {};
  const siteName = config.name || 'Landscape Parcel';
  
  return `Professional 2D top-down landscape architecture master plan aerial rendering for ${siteName}.
SITE SPECS: ${m.totalAreaAcres || 1} acres, ${m.soilType || 'Piedmont clay'} soil, USDA Zone 7b.

DESIGN ELEMENTS REQUESTED:
${userPrompt}

VISUAL STYLE & RENDERING RULES:
- Orthographic 90-degree top-down vertical aerial view (plan view).
- Architectural master plan illustration with clean graphic clarity.
- Vibrant green native tree canopy crowns, textured permeable paver plazas, blue bio-retention rain gardens, curving gravel pathways, and manicured native meadow drifts.
- High-contrast site boundary with clear environmental landscape zoning.
- Photorealistic aerial lighting, soft shadow drops under tree canopies, crisp water reflections.
- NO 3D perspective horizon, NO side walls, NO text labels in the image. Pure top-down master plan rendering.`;
}

function buildPlanViewPrompt(userPrompt) {
  const config = SITE_CONFIGS[state.activeSite];
  const bounds = config.imageBounds;
  const m = config.metrics || {};

  // Build a 3×3 grid of real coordinates inside the parcel
  const s = bounds.s, n = bounds.n, w = bounds.w, e = bounds.e;
  const dLat = n - s, dLng = e - w;
  const g = (r, c) => ({ lat: (s + dLat * r).toFixed(6), lng: (w + dLng * c).toFixed(6) });
  // 9 anchor points at 20/50/80% across the parcel
  const p = [
    g(0.8,0.2), g(0.8,0.5), g(0.8,0.8),
    g(0.5,0.2), g(0.5,0.5), g(0.5,0.8),
    g(0.2,0.2), g(0.2,0.5), g(0.2,0.8),
  ];

  // Parcel ring for exact boundary awareness
  const ringBlock = config.parcelRing?.length
    ? `\nACTUAL PARCEL POLYGON — design ONLY inside this ring:\n[${config.parcelRing.map(pt => `[${pt.lat.toFixed(6)},${pt.lng.toFixed(6)}]`).join(',')}]`
    : '';

  const existing = window.DESIGN_CANVAS?.elements?.length
    ? `\nEXISTING ELEMENTS ON CANVAS: ${DESIGN_CANVAS.getSummary()}. Add complementary elements — avoid duplicating positions.`
    : '';

  return `You are AVA, an expert landscape architect at Think! Design and Planning, LLC.
Design a sustainable landscape master plan for ${config.name}.
Site: ${m.totalAreaAcres || '?'} acres, ${m.soilType || 'unknown'} soil${m.landUse ? `, current use: ${m.landUse}` : ''}${m.zone ? `, zoned ${m.zone}` : ''}.
Climate: USDA Zone 7b, Piedmont NC. Use native Piedmont plant palette.

${SITES_CREDIT_BRIEF}

DESIGN REQUEST: ${userPrompt}
Target SITES v2 Platinum (≥135 pts, max 200).${existing}

COORDINATE RULES — CRITICAL:
• Bounding box: N=${n.toFixed(6)}, S=${s.toFixed(6)}, E=${e.toFixed(6)}, W=${w.toFixed(6)}
• Every single lat/lng you output MUST satisfy: ${s.toFixed(6)} ≤ lat ≤ ${n.toFixed(6)} AND ${w.toFixed(6)} ≤ lng ≤ ${e.toFixed(6)}
• Do NOT use any coordinate outside these ranges — elements outside the parcel will be invisible${ringBlock}

VALID ANCHOR POINTS (use these as a grid — interpolate between them for other positions):
NW=${p[0].lat},${p[0].lng}  N=${p[1].lat},${p[1].lng}  NE=${p[2].lat},${p[2].lng}
 W=${p[3].lat},${p[3].lng}  C=${p[4].lat},${p[4].lng}   E=${p[5].lat},${p[5].lng}
SW=${p[6].lat},${p[6].lng}  S=${p[7].lat},${p[7].lng}  SE=${p[8].lat},${p[8].lng}

REQUIRED OUTPUT FORMAT (CRITICAL — YOU MUST INCLUDE THE DESIGN_ELEMENTS LINE):
Write a 1-paragraph design summary. Then output EXACTLY this line on its own line:
DESIGN_ELEMENTS: [...]

Include 20–30 elements spread across the FULL parcel grid. Element formats:
{"type":"tree","lat":${p[4].lat},"lng":${p[4].lng},"radiusFt":20,"label":"Willow Oak"}
{"type":"shrub","lat":${p[1].lat},"lng":${p[1].lng},"radiusFt":8,"label":"Inkberry Holly"}
{"type":"rain_garden","lat":${p[3].lat},"lng":${p[3].lng},"radiusFt":25,"label":"North Bioretention"}
{"type":"cistern","lat":${p[6].lat},"lng":${p[6].lng},"radiusFt":12,"label":"Stormwater Cistern"}
{"type":"seating","lat":${p[7].lat},"lng":${p[7].lng},"radiusFt":10,"label":"Seating Node"}
{"type":"signage","lat":${p[2].lat},"lng":${p[2].lng},"radiusFt":5,"label":"Interpretive Sign"}
{"type":"path","points":[[${p[0].lat},${p[0].lng}],[${p[4].lat},${p[4].lng}],[${p[8].lat},${p[8].lng}]],"widthFt":10,"label":"Primary Walk"}
{"type":"bioswale","points":[[${p[3].lat},${p[3].lng}],[${p[4].lat},${p[4].lng}],[${p[5].lat},${p[5].lng}]],"widthFt":8,"label":"Central Swale"}
{"type":"meadow","polygon":[[${p[0].lat},${p[0].lng}],[${p[1].lat},${p[1].lng}],[${p[4].lat},${p[4].lng}],[${p[3].lat},${p[3].lng}]],"label":"Native Meadow"}
{"type":"plaza","polygon":[[${p[4].lat},${p[4].lng}],[${p[5].lat},${p[5].lng}],[${p[8].lat},${p[8].lng}],[${p[7].lat},${p[7].lng}]],"label":"Gathering Plaza"}
{"type":"solar","polygon":[[${p[1].lat},${p[1].lng}],[${p[2].lat},${p[2].lng}],[${p[5].lat},${p[5].lng}],[${p[4].lat},${p[4].lng}]],"label":"Solar Canopy"}
{"type":"amphitheater","polygon":[[${p[6].lat},${p[6].lng}],[${p[7].lat},${p[7].lng}],[${p[4].lat},${p[4].lng}],[${p[3].lat},${p[3].lng}]],"label":"Outdoor Classroom"}
ALL coordinates must be strictly within the bounding box. Spread elements across every quadrant of the parcel.`;
}

// ---------------------------------------------------------------------------
// Aerial Vision Analysis — Gemini reads the satellite image for site baseline
// ---------------------------------------------------------------------------
async function analyzeParcelAerial(config) {
  if (!config.baselineImage) return null;
  try {
    let imageBase64 = null;
    try {
      imageBase64 = await imageToBase64(config.baselineImage);
    } catch (_) { imageBase64 = null; }

    const acres = config.metrics?.totalAreaAcres || '?';
    const soil  = config.metrics?.soilType || 'unknown';
    const use   = config.metrics?.landUse ? `, current use: ${config.metrics.landUse}` : '';
    const zone  = config.metrics?.zone    ? `, zoned ${config.metrics.zone}` : '';

    const prompt = `You are an expert landscape architect and sustainability consultant performing an existing conditions analysis.

Analyze this site of ${config.name} (${acres} acres, ${soil} soil${use}${zone}).

Provide a professional site analysis in this exact structure:

**Existing Conditions Analysis**
• **Impervious surface:** estimate % of site that is pavement, rooftop, or hardscape
• **Tree canopy:** estimate % canopy coverage visible
• **Open / green space:** brief character and condition description
• **Key observations:** 2-3 site-specific notes about drainage, topography, adjacencies, or existing infrastructure

**Top 3 Sustainable Design Opportunities**
1. [Most impactful opportunity given existing conditions]
2. [Second opportunity]
3. [Third opportunity]

Keep analysis to ~150 words. Use landscape architecture terminology.

Then end your response with EXACTLY these 4 lines (integers only, no ranges):
SITES_V2_BASELINE: [0-200]
LEED_ND_BASELINE: [0-110]
LBC_BASELINE: [0-7]
CARBON_BASELINE: [0-100]`;

    const parts = [{ text: prompt }];
    if (imageBase64) {
      parts.push({ inlineData: { mimeType: 'image/jpeg', data: imageBase64 } });
    }

    const payload = {
      contents: [{ parts }],
      generationConfig: { responseModalities: ['TEXT'] }
    };

    for (const model of ['gemini-2.5-flash']) {
      try {
        console.log(`[AVA Aerial] Calling ${model} via server proxy...`);
        const data = await _invokeGeminiModel(model, payload, { streaming: true });
        const raw = data?.candidates?.[0]?.content?.parts?.find(p => p.text)?.text;
        if (!raw) continue;
        // Parse structured baseline scores
        const parse = (key, max) => {
          const m = raw.match(new RegExp(`${key}:\\s*(\\d+)`));
          const v = m ? parseInt(m[1]) : 0;
          return Math.min(v, max);
        };
        const baselines = {
          sites:  parse('SITES_V2_BASELINE',  200),
          leed:   parse('LEED_ND_BASELINE',   110),
          lbc:    parse('LBC_BASELINE',         7),
          carbon: parse('CARBON_BASELINE',     100),
        };
        // Strip the structured lines from the display text
        const displayText = raw.replace(/\n?[A-Z_]+_BASELINE:.*$/gm, '').trim();
        return { text: displayText, baselines };
      } catch (_) { continue; }
    }
  } catch (_) {}
  return null;
}

// ---------------------------------------------------------------------------
// Plan View Capture — listen for overhead parcel screenshot from GEO_LAYERS
// ---------------------------------------------------------------------------
document.addEventListener('ava:planViewCapture', async (evt) => {
  const { imageDataUrl, soils, area, address, siteId } = evt.detail || {};

  // Build enriched prompt from parcel context (works with or without a screenshot)
  const soilLine = soils   ? `Soil: ${soils}.` : '';
  const areaLine = area    ? `Site area: ${area} acres.` : '';
  const addrLine = address ? `Location: ${address}.` : '';
  const hasImage = !!imageDataUrl;
  const prompt = [
    'You are AVA, an expert landscape architect and sustainable site designer.',
    hasImage
      ? 'I am sharing an overhead aerial view of a site captured from a 3D digital twin.'
      : 'I am sharing parcel data for a site selected in the Geoscope.',
    addrLine, areaLine, soilLine,
    'Generate a detailed conceptual landscape master plan for this site.',
    'Include: circulation paths, planting zones, stormwater features, gathering spaces,',
    'and any sustainability opportunities evident from the site geometry.',
    'Describe your design decisions and provide a rendered plan view image.'
  ].filter(Boolean).join(' ');

  // Pre-fill the design prompt textarea if it exists
  const textarea = document.getElementById('designPrompt') || document.querySelector('[data-design-prompt]');
  if (textarea) {
    textarea.value = prompt;
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // Switch to design panel if tab exists
  const designTab = document.querySelector('[data-tab="design"], [data-panel="design"], #tab-design');
  if (designTab) designTab.click();

  if (hasImage && (window.STATE?.siteId || siteId)) {
    // Cesium path: send aerial screenshot + prompt to design AI
    const imageBase64 = imageDataUrl.split(',')[1];
    const mimeType = imageDataUrl.startsWith('data:image/jpeg') ? 'image/jpeg' : 'image/png';
    try {
      await window.sendDesignMessage?.({ prompt, imageBase64, mimeType });
    } catch (_) {}
  } else {
    // GM / text-only path: inject design brief into the map sidebar AVA chat
    const chatBox = document.getElementById('avaMapMessages');
    const chatInput = document.getElementById('avaMapInput') || document.querySelector('.ava-input-row input, .ava-chat-input input');
    if (chatBox) {
      const msg = document.createElement('div');
      msg.className = 'chat-msg ava';
      const label = address ? `<strong>${address}</strong>` : 'the selected parcel';
      const meta = [areaLine, soilLine].filter(Boolean).join(' ');
      msg.innerHTML = `I've set the design context to ${label}. ${meta} What would you like to design here? I can suggest a landscape concept, SITES v2 strategies, or a planting plan.`;
      chatBox.appendChild(msg);
      chatBox.scrollTop = chatBox.scrollHeight;
    }
    if (chatInput) chatInput.focus();
  }
});

window.DESIGN_ENGINE={scoreSITESv2,getTier,getBoostPrompt,getAutoDesignPrompt,buildGeminiPrompt,build2DMasterPlanImagePrompt,callGeminiAPI,callGeminiTextOnly,buildPlanViewPrompt,imageToBase64,computePenalties,detectSiteDestruction,auditRenderedDesignWithVision,getScoringReasons,analyzeParcelAerial};
