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

// Penalty keywords that reduce section scores when typed by the user
const SECTION_PENALTY_KEYWORDS = {
  3: [ // Water — impervious / anti-drainage choices
    'parking lot','add parking','more parking','blacktop','asphalt','pave over','seal ground',
    'impervious surface','cover the soil','concrete everywhere','remove drainage','remove water feature',
    'no drainage','fill in','fill the pond','bury the stream','pave the garden','hard surface everywhere'
  ],
  4: [ // Soil + Vegetation — removal / chemical / invasive
    'remove trees','cut down trees','clear cut','fell trees','remove plants','remove all vegetation',
    'clear vegetation','remove garden','remove the garden','tear out','kill plants','deforest',
    'pesticide','herbicide','chemical fertilizer','invasive plant','invasive species',
    'monoculture lawn','grass only','turf only','strip the soil','remove canopy',
    'remove shrubs','rip out','clear the land','bare soil','no plants'
  ],
  5: [ // Materials — unsustainable choices
    'cheap material','non-recycled','virgin plastic','toxic material','single use','disposable'
  ],
  6: [ // Human Health — reducing access/comfort
    'remove seating','remove benches','close the path','block the walkway','remove shade',
    'limit access','no seating','remove chairs','remove tables','close off','fence it off',
    'no gathering','no people','restrict access'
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
  const km = (typeof KEYWORD_MATCH !== 'undefined') ? KEYWORD_MATCH : null;
  const lower = prompt.toLowerCase();
  return config.sections.map(s => {
    const penalties = (s.penaltyKeywords || []).concat(SECTION_PENALTY_KEYWORDS[s.id] || []);
    const hits = km
      ? km.countHits(prompt, penalties)
      : penalties.filter(kw => lower.includes(kw.toLowerCase())).length;
    return hits > 0 ? Math.min(hits * 4, Math.floor(s.maxPts * 0.30)) : 0;
  });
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
  const km = (typeof KEYWORD_MATCH !== 'undefined') ? KEYWORD_MATCH : null;
  const lower = prompt.toLowerCase();
  const iterBonus = Math.min(state.iterationCount || 0, 15);
  return config.sections.map(s => {
    // Pure assumed sections (no keywords) get fixed points only
    if (s.assumed && (!s.keywords || s.keywords.length === 0)) return s.assumedPts || 0;
    // Sections with keywords use assumedPts as FLOOR, can grow via keyword matching
    const floor = (s.assumed && s.assumedPts) ? s.assumedPts : 0;
    const hits = km
      ? km.countHits(prompt, s.keywords || [])
      : (s.keywords || []).filter(kw => lower.includes(kw.toLowerCase())).length;

    // Progressive scoring: first few hits are high-value so every decision matters
    let kwScore = 0;
    for (let i = 0; i < hits; i++) {
      if (i < 3) kwScore += 4;        // First 3 keywords: 4 pts each (student feels impact)
      else if (i < 6) kwScore += 3;    // Next 3: 3 pts each
      else if (i < 10) kwScore += 2;   // Next 4: 2 pts each
      else kwScore += 1;               // Remaining: 1 pt each (diminishing returns)
    }
    const kwCap = Math.floor(s.maxPts * 0.85);  // Allow up to 85% from keywords alone
    kwScore = Math.min(kwScore, kwCap);
    const iterPts = hits > 0 ? Math.min(iterBonus, Math.floor(s.maxPts * 0.40)) : 0;
    const densityBonus = hits >= 8 ? Math.floor(s.maxPts * 0.15) : hits >= 5 ? Math.floor(s.maxPts * 0.08) : 0;
    const computed = Math.round(kwScore + iterPts + densityBonus);
    return Math.min(Math.max(computed, floor), s.maxPts);
  });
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
EDUCATION: Install interpretive signage about native ecology, wayfinding totems, QR code stations linking to AVA digital twin, educational exhibits about SITES sustainability, and a demonstration rain garden with visible cross-section.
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
  if (window.SITE_DOSSIERS?.get(state.activeSite)?.autoDesignPrompt) {
    return window.SITE_DOSSIERS.get(state.activeSite).autoDesignPrompt;
  }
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

EDUCATION (§9 — 20 pts): Interpretive signage about native Piedmont ecology and SITES v2 credits. Wayfinding totems with site map. QR code stations linking to AVA digital twin. Demonstration rain garden with visible cross-section exhibit. Tree species identification labels.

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
  const dossier = window.SITE_DOSSIERS?.get(state.activeSite) || null;
  const isFirst = state.iterationCount === 0;
  const cleanPrevPrompt = (s) => String(s || '').replace(/\s*\[QUANTITIES:[\s\S]*?\]/g, '').trim();
  const prev = state.cumulativePrompts.slice(0, -1).map(cleanPrevPrompt).filter(Boolean);
  const userAskedLightingShift = /\b(sunset|golden hour|dusk|twilight|night|evening|winter|snow|autumn|fall|spring|rainy|foggy)\b/i.test(userPrompt || '');
  let ctx = '';

  if (iterateMode && !isFirst) {
    ctx = `\nITERATIVE EDIT MODE: Image 1 is the current design to modify. Image 2 is the ORIGINAL SITE PHOTOGRAPH — treat Image 2 as your IMMUTABLE GEOMETRIC & ARCHITECTURAL GROUND TRUTH and photographic quality anchor. Every existing building facade, roofline, window grid, fence, light pole, horizon height, and main foreground tree trunk MUST align pixel-for-pixel with Image 2 (zero drift, zero zoom, zero crop). Keep ALL previous design additions visible in Image 1 intact, and cleanly integrate ONLY the new request below.\n`;
    if (prev.length > 0) {
      ctx += `\nPrevious design decisions (already visible in Image 1 — preserve without distorting geometry):\n${prev.map((p,i) => `  ${i+1}. ${p}`).join('\n')}\n`;
    }
  } else if (!isFirst && prev.length > 0) {
    ctx = `\nFRESH BASELINE RE-RENDER: Apply ALL design decisions below simultaneously onto the ORIGINAL baseline site photograph (do NOT compound prior renders). Camera angle, focal length, horizon line, sky, buildings, fences, light poles, and mature tree trunks MUST remain locked to the original photograph:\n${prev.map((p,i) => `  ${i+1}. ${p}`).join('\n')}\nInclude the NEW REQUEST below harmoniously alongside all items above.\n`;
  }

  let goalsBlock = '';
  if (config.projectGoals) {
    const pg = config.projectGoals;
    goalsBlock = '\nPROJECT GOALS FOR THIS SITE:\n'
      + '  Theme: ' + (pg.theme || pg.character || 'sustainable landscape design') + '\n'
      + '  PRIORITIZE: ' + (pg.prioritize || []).join(', ') + '\n'
      + (pg.avoid ? '  AVOID (inappropriate for this site): ' + pg.avoid.join(', ') + '\n' : '')
      + '  Align every design decision with these site-specific goals.\n';
  }

  const isParcel = config.id?.startsWith('parcel_');
  const sitesBlock = isParcel ? SITES_CREDIT_BRIEF : '';
  const siteData = isParcel
    ? `${config.name}, ${config.metrics.totalAreaAcres} acres, ${config.metrics.soilType} soil${config.metrics.landUse ? `, current use: ${config.metrics.landUse}` : ''}${config.metrics.zone ? `, zoned ${config.metrics.zone}` : ''}.`
    : `${config.name}, ${config.metrics.totalAreaAcres} acres, ${config.metrics.soilType} soil, ${config.metrics.elevationDrop}ft elevation drop.`;

  const boundsBlock = isParcel && config.imageBounds
    ? `\nPARCEL COORDINATE BOUNDS (use for DESIGN_ELEMENTS): N=${config.imageBounds.n.toFixed(5)}, S=${config.imageBounds.s.toFixed(5)}, E=${config.imageBounds.e.toFixed(5)}, W=${config.imageBounds.w.toFixed(5)}. Center: ${config.lat?.toFixed(5)},${config.lng?.toFixed(5)}.`
    : '';
  const jsonBlock = isParcel ? `

After your design description, output a DESIGN_ELEMENTS JSON block for SVG rendering. Use ONLY coordinates within the parcel bounds above. Format (all on one line after "DESIGN_ELEMENTS: "):
DESIGN_ELEMENTS: [{"type":"tree","lat":36.07,"lng":-79.79,"radiusFt":20,"label":"Red Oak"},{"type":"rain_garden","lat":36.071,"lng":-79.791,"radiusFt":25,"label":"North Rain Garden"},{"type":"path","points":[[36.07,-79.79],[36.072,-79.792]],"widthFt":10,"label":"Main Walk"},{"type":"plaza","polygon":[[36.07,-79.79],[36.071,-79.79],[36.071,-79.791],[36.07,-79.791]],"label":"Central Plaza"}]
Types: tree, shrub, meadow, rain_garden, bioswale, plaza, path, water, solar, seating, cistern, green_roof, amphitheater
Include 15-25 elements covering the full parcel. Use real lat/lng within the bounds above.` : '';

  const dossierBlock = window.SITE_DOSSIERS?.buildPromptContext
    ? '\n' + window.SITE_DOSSIERS.buildPromptContext(state.activeSite)
    : '';

  // Waterway-aware stormwater rules (never fight an existing stream like Muddy Creek!)
  const stormwaterBlock = dossier?.hasExistingWaterway
    ? 'STREAM & RIPARIAN RESTORATION RULES: This site contains an EXISTING natural Piedmont stream. Preserve its natural gently curving alignment and realistic shallow rocky water surface — do NOT erase the stream, dry it up, or straighten it into a rectangular concrete canal. Use bioengineered vegetated floodplain benches (2.5:1–3:1 natural slopes), natural fieldstone toe armor and rock cross-vane riffles, dense native riparian sedges/rushes/shrubs, and vegetated upland bioswales to filter runoff before it enters the creek.'
    : 'STORMWATER RULES (DRY CAMPUS PLAZA): Do NOT add decorative fountains, reflecting pools, water walls, or artificial streams unless explicitly requested by name. Use buildable SITES v2 green infrastructure: shallow planted bioretention rain gardens at downspouts, vegetated bioswales filled with native sedges/rushes, permeable paving, and buried cisterns.';

  const lightingDirective = userAskedLightingShift
    ? 'LIGHTING: Apply the atmospheric/seasonal lighting requested by the user while keeping camera position, focal length, and architectural geometry 100% locked.'
    : 'LIGHTING LOCK: Preserve the EXACT sun direction, shadow angle, sky color, and clean natural daylight balance of the original input photograph.';

  const iterateInstruction = iterateMode && !isFirst
    ? 'EDIT Image 1 in place while locking all buildings, horizon, fences, poles, and tree trunks pixel-for-pixel to Image 2 (the original baseline). Add ONLY the new element requested below with crisp architectural photography beauty.'
    : (isFirst
      ? 'Create a BEAUTIFUL, ASLA Honor Award / ArchDaily quality architectural photograph editing ONLY the landscape/ground zones of the input site photo while locking camera perspective, focal length, sky, buildings, fences, and framing tree trunks in place. Include natural, portrait-sharp African American NC A&T students appropriately scaled in depth.'
      : 'CRITICAL: Working fresh from the ORIGINAL baseline photograph — camera focal length, horizon, buildings, fences, and sky are LOCKED. Render ALL listed design elements as one cohesive, buildable, publication-grade landscape photograph with natural NC A&T students.');

  return `You are AVA (Adaptive Visualization Assistant), an expert licensed landscape architect and architectural photographer by Think! Design and Planning, LLC.
CAMERA & GEOMETRY LOCK (NON-NEGOTIABLE): Maintain the EXACT camera position, wide-angle focal length, vanishing point, horizon height, and aspect ratio of the input photograph. Do NOT switch focal lengths (no telephoto compression), do NOT zoom or crop, and do NOT reshape, resize, move, or redraw any existing building, roofline, window grid, fence line, or light pole.
${lightingDirective}
SITE CONTEXT: ${config.siteContext || config.name}
SITE DATA: ${siteData}${boundsBlock}${dossierBlock}
${goalsBlock}${sitesBlock}
STRUCTURAL CONSTRUCTABILITY (CRITICAL): Every bridge, boardwalk, retaining/seat wall, stair, ramp, overlook deck, or shade structure MUST obey real site grading and civil engineering — show believable piers/abutments/footings and connect cleanly to logical flat grade landings and continuous pathways on BOTH ends. NEVER float structures, skew perspective vanishing points, or dead-end a bridge into a fence or vertical wall.
LANDSCAPE ECOLOGY & SEASONAL LUSHNESS: Use lush peak-summer USDA Zone 7b Piedmont NC companion planting guilds (layered emerald canopy -> flowering understory -> structured native shrubs -> bold saturated sweeps of blooming native perennials and sedges). Make the plantings look vibrant, intentional, and designer-curated — never dull, dry, or weedy.
${stormwaterBlock}
DESIGN AMBITION, DRAMATIC ARCHITECTURE & VIBRANT COLOR (CRITICAL): Design at the level of Bjarke Ingels Group (BIG), Michael Van Valkenburgh Associates (MVVA), OLIN, and Sasaki — bold, sculptural, unforgettable contemporary landscape architecture (sweeping cantilevered timber & weathering Corten-steel forms, dramatic geometric shade canopies, sculpted stone amphitheater terraces, refined architectural details) combined with EXPLOSIVE PEAK-SEASON BOTANICAL COLOR. Transform any drab dormant brown winter grass, dead leaves, or bare dirt in the editable landscape zones into lush peak-summer emerald canopy and rich, saturated flowering color tapestries (golden Rudbeckia, magenta-purple Coneflower & Joe-Pye Weed, coral Butterfly Weed, bright pink Swamp Milkweed, electric-blue Iris, deep burgundy Heuchera, and luminous ornamental grasses). Produce a jaw-dropping ASLA / Landezine / ArchDaily publication-grade architectural photograph with rich color saturation, sparkling sunlit highlights, crisp tactile materials, and grounded contact shadows — while keeping the camera lens, horizon, sky position, and existing buildings 100% LOCKED.
PEOPLE (AUTHENTIC CAMPUS LIFE): Include 2-4 hyperrealistic people naturally scaled to perspective depth (never giant or pasted-on). Reflect NC A&T State University (premier HBCU) with candid, joyful African American college students (plus natural diversity) in subtle NC A&T blue & gold or casual campus attire walking paths, seated studying, or conversing. Crisp natural skin texture and grounded shadows.
BUILDING WINDOWS (CRITICAL): Any wall vegetation grows ONLY on solid masonry piers BETWEEN windows — never cover or warp existing windows.
${ctx}
DESIGN REQUEST: ${userPrompt}
${iterateInstruction}${jsonBlock}`;
}

async function callGeminiAPI(prompt, imageBase64, referenceImageBase64, refMimeType, originalBaselineBase64, options = {}) {
  const isLocal = location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';

  let apiKey = state.geminiKey;
  if (!apiKey && !isLocal) {
    try {
      const keyResp = await fetch('/.netlify/functions/gemini-image-key', { method: 'POST' });
      if (keyResp.ok) {
        const keyData = await keyResp.json();
        apiKey = keyData.key;
      }
    } catch (_) {}
  }

  if (!apiKey) {
    throw new Error('Image generation key unavailable. Please try again.');
  }

  // Smart model routing: prioritize Gemini Pro Image for complex structural geometry (bridges, walls, boardwalks, multi-clause briefs)
  const preferPro = Boolean(options?.preferPro);
  const imageModels = preferPro
    ? [IMAGE_MODELS.fallback, IMAGE_MODELS.primary, IMAGE_MODELS.legacy]
    : [IMAGE_MODELS.primary, IMAGE_MODELS.fallback, IMAGE_MODELS.legacy];

  const parts = [
    { text: prompt },
    { inlineData: { mimeType: 'image/png', data: imageBase64 } }
  ];
  // Include original baseline as IMMUTABLE GEOMETRIC + QUALITY ANCHOR during iterations
  if (originalBaselineBase64 && originalBaselineBase64 !== imageBase64) {
    parts.push({ text: '\nIMAGE 2 — ORIGINAL SITE PHOTOGRAPH (IMMUTABLE GEOMETRIC, ARCHITECTURAL & QUALITY ANCHOR): Keep all existing buildings, rooflines, windows, fences, utility poles, horizon height, and main tree trunks aligned pixel-for-pixel with this photograph, and match its crisp photographic realism exactly:' });
    parts.push({ inlineData: { mimeType: 'image/png', data: originalBaselineBase64 } });
  }
  // If user attached a reference/inspiration image, include it
  if (referenceImageBase64) {
    parts.push({ text: '\nREFERENCE IMAGE (DESIGN MATERIAL/STYLE INSPIRATION ONLY — incorporate its material palette and craft while keeping the site photograph camera angle and architecture 100% locked):' });
    parts.push({ inlineData: { mimeType: refMimeType || 'image/png', data: referenceImageBase64 } });
  }

  const targetAspect = options?.aspectRatio || window.SITE_DOSSIERS?.get(state.activeSite)?.aspectRatio || null;

  let lastError = null;
  for (const model of imageModels) {
    try {
      console.log(`[AVA] Trying image model: ${model}${preferPro ? ' (precision geometry priority)' : ''}`);
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const isV3Model = model.startsWith('gemini-3');
      const genCfg = { responseModalities: ['TEXT', 'IMAGE'] };
      if (isV3Model && targetAspect) {
        genCfg.imageConfig = { aspectRatio: targetAspect };
      }
      let payload = { contents: [{ parts }], generationConfig: genCfg };
      let resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      // Safe fallback if a model rejects imageConfig field with 400
      if (!resp.ok && resp.status === 400 && genCfg.imageConfig) {
        console.warn(`[AVA] ${model} rejected imageConfig, retrying without aspectRatio lock`);
        delete genCfg.imageConfig;
        payload = { contents: [{ parts }], generationConfig: genCfg };
        resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      }

      if (!resp.ok) {
        const e = await resp.json().catch(() => ({}));
        const errMsg = e?.error?.message || `${resp.status}`;
        lastError = new Error(errMsg);
        console.warn(`[AVA] Model ${model} failed: ${errMsg}`);
        if ((errMsg.includes('API key not valid') || resp.status === 400 || resp.status === 401) && state.geminiKey) {
          console.warn('[AVA] Cached user API key is invalid, reverting to server key');
          state.geminiKey = '';
          localStorage.removeItem('ava_gemini_key');
          try {
            const kr = await fetch('/.netlify/functions/gemini-image-key', { method: 'POST' });
            if (kr.ok) apiKey = (await kr.json()).key;
          } catch (_) {}
        }
        continue;
      }

      const data = await resp.json();
      let img = null, mime = 'image/png', txt = '';
      if (data.candidates?.[0]?.content?.parts) {
        for (const p of data.candidates[0].content.parts) {
          if (p.inlineData) { img = p.inlineData.data; mime = p.inlineData.mimeType || 'image/png'; }
          if (p.text) txt = p.text;
        }
      }
      if (img) {
        console.log(`[AVA] Image generated successfully with ${model}!`);
        return { imageBase64: img, mimeType: mime, text: txt, modelUsed: model };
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

  const isLocal = location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';

  // Image generation models take 30-60s, exceeding Netlify's 26s function timeout.
  let apiKey = state.geminiKey;
  if (!apiKey && !isLocal) {
    try {
      const keyResp = await fetch('/.netlify/functions/gemini-image-key', { method: 'POST' });
      if (keyResp.ok) { apiKey = (await keyResp.json()).key; }
    } catch (_) {}
  }
  if (!apiKey) throw new Error('Image generation key unavailable.');

  let lastError = null;
  for (const model of models) {
    try {
      console.log(`[AVA Infill] Trying model: ${model}`);
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!resp.ok) { const e = await resp.json().catch(()=>({})); lastError = new Error(e?.error?.message || `${resp.status}`); continue; }
      const data = await resp.json();
      let img = null, mime = 'image/png', txt = '';
      if (data.candidates?.[0]?.content?.parts) {
        for (const p of data.candidates[0].content.parts) {
          if (p.inlineData) { img = p.inlineData.data; mime = p.inlineData.mimeType || 'image/png'; }
          if (p.text) txt = p.text;
        }
      }
      if (!img) { lastError = new Error('No image returned'); continue; }
      console.log(`[AVA Infill] Region edit generated with model: ${model}`);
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
  const isLocal = location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';

  // Fetch API key — vision analysis with images can take 15-20s, exceeding Netlify's 10s default timeout
  let apiKey = state.geminiKey;
  if (!apiKey && !isLocal) {
    try {
      const keyResp = await fetch('/.netlify/functions/gemini-image-key', { method: 'POST' });
      if (keyResp.ok) { apiKey = (await keyResp.json()).key; }
    } catch (_) {}
  }
  if (!apiKey) throw new Error('API key unavailable. Please try again.');

  let lastError = null;
  for (const model of models) {
    try {
      console.log(`[AVA] Calling ${model} directly (text-only)...`);
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const resp = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mkPayload())
      });
      if (!resp.ok) { const e = await resp.json().catch(()=>({})); lastError = new Error(e?.error?.message || `${resp.status}`); continue; }
      const data = await resp.json();
      let txt = '';
      (data.candidates?.[0]?.content?.parts || []).forEach(p => { if (p.text) txt += p.text; });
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

    const isLocal = location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';

    // Fetch API key — bypass Netlify proxy timeout for vision analysis
    let apiKey = state.geminiKey;
    if (!apiKey && !isLocal) {
      try {
        const keyResp = await fetch('/.netlify/functions/gemini-image-key', { method: 'POST' });
        if (keyResp.ok) { apiKey = (await keyResp.json()).key; }
      } catch (_) {}
    }
    if (!apiKey) return null;

    for (const model of ['gemini-2.5-flash']) {
      try {
        console.log(`[AVA Aerial] Calling ${model} directly...`);
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const resp = await fetch(url, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!resp?.ok) continue;
        const data = await resp.json();
        const raw = data.candidates?.[0]?.content?.parts?.find(p => p.text)?.text;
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

window.DESIGN_ENGINE={scoreSITESv2,getTier,getBoostPrompt,getAutoDesignPrompt,buildGeminiPrompt,build2DMasterPlanImagePrompt,callGeminiAPI,callGeminiTextOnly,buildPlanViewPrompt,imageToBase64,computePenalties,getScoringReasons,analyzeParcelAerial};
