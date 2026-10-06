/* cost-engine.js — Project Cost Estimation for AVA V3
   Parses cumulative design prompts, matches known materials / plants / finishes,
   estimates quantities from site area, and produces a categorized breakdown. */

const _LEGACY_COST_DB = [
  // ── HARDSCAPE ──
  { id:'permeable-pavers', cat:'Hardscape',
    name:'Permeable Pavers',
    keywords:['permeable paver','permeable paving','pervious concrete','porous paving','permeable concrete'],
    unit:'SF', low:18, high:26,
    qty:(sf)=>Math.min(600, Math.max(150, Math.round(sf*0.08))),
    note:'Subbase, installation, edge restraint' },

  { id:'reclaimed-brick', cat:'Hardscape',
    name:'Reclaimed Brick Pathways',
    keywords:['reclaimed brick','reclaimed stone','salvaged stone','salvaged brick','herringbone brick','brick path','brick walkway'],
    unit:'SF', low:22, high:32,
    qty:(sf)=>Math.min(400, Math.max(100, Math.round(sf*0.05))),
    note:'Salvaged brick, sand-set base' },

  { id:'decomposed-granite', cat:'Hardscape',
    name:'Decomposed Granite Paths',
    keywords:['decomposed granite','gravel path','dg path','natural path','wood chip path'],
    unit:'SF', low:4, high:8,
    qty:(sf)=>Math.min(400, Math.max(100, Math.round(sf*0.05))),
    note:'Stabilized DG, 4" compacted depth' },

  { id:'flagstone', cat:'Hardscape',
    name:'Natural Stone Flagstone',
    keywords:['flagstone','natural stone','stepping stone','local stone','piedmont granite','stone stepping'],
    unit:'SF', low:28, high:45,
    qty:(sf)=>Math.min(300, Math.max(80, Math.round(sf*0.04))),
    note:'Locally sourced stone, mortar or sand-set' },

  { id:'timber-boardwalk', cat:'Hardscape',
    name:'Timber Boardwalk',
    keywords:['boardwalk','elevated walkway','timber boardwalk','elevated path','elevated boardwalk'],
    unit:'SF', low:38, high:58,
    qty:(sf)=>Math.min(300, Math.max(80, Math.round(sf*0.03))),
    note:'FSC-certified timber, elevated over root zones' },

  // ── STORMWATER & WATER ──
  { id:'bioswale', cat:'Stormwater & Water',
    name:'Bioswale (Linear)',
    keywords:['bioswale','drainage swale','bio-swale','bioretention swale','green infrastructure drainage'],
    unit:'LF', low:175, high:325,
    qty:(sf)=>Math.min(80, Math.max(20, Math.round(Math.sqrt(sf)*1.2))),
    note:'Excavation, native edge plantings, underdrain' },

  { id:'rain-garden', cat:'Stormwater & Water',
    name:'Rain Gardens',
    keywords:['rain garden','rain-garden','stormwater garden','rain gardens'],
    unit:'EA', low:2500, high:5500,
    qty:()=>1,
    note:'Amended soil, native plantings, overflow structure' },

  { id:'cistern', cat:'Stormwater & Water',
    name:'Rainwater Cistern / Harvest System',
    keywords:['cistern','rainwater harvest','water harvest','rainwater collection','rainwater cistern'],
    unit:'EA', low:4000, high:9000,
    qty:()=>1,
    note:'Underground cistern with collection piping' },

  { id:'retention-basin', cat:'Stormwater & Water',
    name:'Stormwater Retention Basin',
    keywords:['retention basin','detention basin','stormwater basin','retention pond','stormwater retention'],
    unit:'EA', low:18000, high:45000,
    qty:()=>1,
    note:'Grading, liner, outlet structure, native plantings' },

  { id:'infiltration-planter', cat:'Stormwater & Water',
    name:'Infiltration Planters at Downspouts',
    keywords:['infiltration planter','downspout planter','building downspout','at downspout'],
    unit:'EA', low:2000, high:4000,
    qty:()=>2,
    note:'Amended soil, overflow to grade' },

  { id:'water-channel', cat:'Stormwater & Water',
    name:'Decorative Water Channel',
    keywords:['water channel','linear water channel','water flow','decorative channel'],
    unit:'LF', low:350, high:650,
    qty:(sf)=>Math.min(50, Math.max(10, Math.round(Math.sqrt(sf)*0.5))),
    note:'Concrete channel, recirculating pump, edge plantings' },

  { id:'reflection-pool', cat:'Stormwater & Water',
    name:'Reflection Pool / Water Basin',
    keywords:['reflection pool','reflecting pool','water basin','water pond','decorative pool','mirror pool','reflection pond','plunge pool'],
    unit:'SF', low:110, high:180,
    qty:(sf)=>Math.min(250, Math.max(80, Math.round(sf*0.02))),
    note:'Concrete basin, recirculating pump, underwater LED lighting' },

  { id:'constructed-wetland', cat:'Stormwater & Water',
    name:'Constructed Wetland',
    keywords:['constructed wetland','wetland','ephemeral stream','wetland filter'],
    unit:'EA', low:25000, high:55000,
    qty:()=>1,
    note:'Grading, liner, aquatic plantings, inlet/outlet structure' },

  { id:'bioretention-cell', cat:'Stormwater & Water',
    name:'Bioretention Cell',
    keywords:['bioretention cell','bioretention','bioretention basin'],
    unit:'SF', low:22, high:38,
    qty:(sf)=>Math.min(300, Math.max(100, Math.round(sf*0.03))),
    note:'Engineered media, underdrain, native plantings' },

  // ── PLANTING ──
  { id:'canopy-trees', cat:'Planting',
    name:'Canopy Trees (2–3" caliper)',
    keywords:['canopy tree','red oak','sweetgum','eastern redbud','willow oak','canopy','shade tree','native tree','tree canopy','native canopy'],
    unit:'EA', low:400, high:650,
    qty:(sf)=>Math.min(6, Math.max(2, Math.round(sf/1200))),
    note:'B&B, planting pit, mulch ring, 1-yr staking' },

  { id:'understory-trees', cat:'Planting',
    name:'Understory / Small Trees (6–8 ft)',
    keywords:['understory','dogwood','spicebush','serviceberry','witch hazel','flowering dogwood','fringe tree'],
    unit:'EA', low:225, high:375,
    qty:(sf)=>Math.min(4, Math.max(1, Math.round(sf/1500))),
    note:'6–8 ft B&B, planting pit, mulch ring' },

  { id:'shrubs', cat:'Planting',
    name:'Native Shrubs (5-gal)',
    keywords:['shrub','beautyberry','inkberry','winterberry','native shrub','viburnum','wax myrtle','holly','hydrangea','sweetspire','mountain laurel','native azalea','oakleaf hydrangea'],
    unit:'EA', low:50, high:80,
    qty:(sf)=>Math.min(25, Math.max(5, Math.round(sf/200))),
    note:'5-gal container, 3\' o.c. typical' },

  { id:'ornamental-grasses', cat:'Planting',
    name:'Native Grasses & Sedges',
    keywords:['native grass','ornamental grass','carex','sedge','festuca','panicum','switchgrass','rush','native sedge'],
    unit:'EA', low:14, high:22,
    qty:(sf)=>Math.min(50, Math.max(10, Math.round(sf/100))),
    note:'1-gal container, 18–24" o.c.' },

  { id:'groundcover', cat:'Planting',
    name:'Groundcover (flat of 18)',
    keywords:['groundcover','ground cover','wild ginger','pachysandra','partridge berry','foamflower','creeping phlox','virginia creeper'],
    unit:'FLAT', low:75, high:130,
    qty:(sf)=>Math.min(10, Math.max(2, Math.round(sf/500))),
    note:'18-count flat, 12" o.c.' },

  { id:'wildflower-meadow', cat:'Planting',
    name:'Wildflower / Pollinator Meadow',
    keywords:['wildflower','pollinator meadow','pollinator','meadow','native wildflower','black-eyed susan','purple coneflower','goldenrod','milkweed','aster','joe-pye'],
    unit:'SF', low:3, high:5.50,
    qty:(sf)=>Math.min(600, Math.max(150, Math.round(sf*0.08))),
    note:'Seed mix + plugs, site prep, 3-yr establishment' },

  { id:'ferns', cat:'Planting',
    name:'Native Ferns',
    keywords:['fern','christmas fern','maidenhair fern','cinnamon fern','wood fern','fern grove','fern garden'],
    unit:'EA', low:15, high:28,
    qty:(sf)=>Math.min(20, Math.max(5, Math.round(sf/300))),
    note:'1-gal container, 18–24" o.c.' },

  { id:'woodland-wildflowers', cat:'Planting',
    name:'Woodland Wildflower Plugs',
    keywords:['trillium','bloodroot','virginia bluebells','hepatica','mayapple','solomon\'s seal','jack-in-the-pulpit','woodland floor','forest floor'],
    unit:'EA', low:8, high:18,
    qty:(sf)=>Math.min(40, Math.max(15, Math.round(sf/100))),
    note:'Potted plugs, 6" o.c.' },

  { id:'living-wall', cat:'Planting',
    name:'Living Green Wall System',
    keywords:['living wall','green wall','vertical wall','living wall system','vertical garden','wall vegetation','heuchera','tradescantia','wall planting','vertical living'],
    unit:'SF', low:220, high:400,
    qty:(sf)=>Math.min(150, Math.max(40, Math.round(sf*0.01))),
    note:'Modular panels, drip irrigation, growing media, installation' },

  { id:'topsoil', cat:'Planting',
    name:'Topsoil & Soil Amendment',
    keywords:['topsoil','soil amendment','compost','mycorrhizal','organic amendment','deep tilled','soil health','soil remediation','engineered topsoil','organic topsoil','soil restoration'],
    unit:'SF', low:1.75, high:3.25,
    qty:(sf)=>Math.min(1000, Math.max(200, Math.round(sf*0.10))),
    note:'4" amended topsoil, compost, mycorrhizal inoculant' },

  { id:'green-roof', cat:'Planting',
    name:'Green Roof System',
    keywords:['green roof','living roof','roof garden','vegetated roof','planted roof'],
    unit:'SF', low:22, high:42,
    qty:(sf)=>Math.max(200, Math.round(sf*0.015)),
    note:'Growing media, drainage, waterproofing, sedum/sedge mix' },

  // ── STRUCTURES & FURNISHINGS ──
  { id:'pergola', cat:'Structures & Furnishings',
    name:'Timber Pergola / Shade Structure',
    keywords:['pergola','shade structure','timber pergola','overhead canopy','overhead shade','shade canopy','covered walkway','overhead cover'],
    unit:'EA', low:28000, high:65000,
    qty:()=>1,
    note:'FSC-certified timber, footings, staining' },

  { id:'arbor', cat:'Structures & Furnishings',
    name:'Recycled Steel Arbor / Trellis',
    keywords:['arbor','trellis','steel arbor','recycled steel arbor','steel trellis','climbing structure','trellis screen','corten steel'],
    unit:'EA', low:7000, high:20000,
    qty:()=>1,
    note:'Structural steel, powder coat, concrete footings' },

  { id:'parametric-canopy', cat:'Structures & Furnishings',
    name:'Parametric Canopy Structure',
    keywords:['parametric canopy','parametric structure','sculptural canopy','dramatic canopy','canopy structure'],
    unit:'EA', low:40000, high:95000,
    qty:()=>1,
    note:'Custom structural frame, CNC fabrication, installation' },

  { id:'seat-wall', cat:'Structures & Furnishings',
    name:'Seat Walls (Stone / Salvaged)',
    keywords:['seat wall','seating wall','stone wall','salvaged stone seat','stone bench','stone seat wall'],
    unit:'LF', low:225, high:425,
    qty:(sf)=>Math.max(10, Math.round(Math.sqrt(sf)*0.6)),
    note:'Salvaged stone, mortar set, cap stone, 18" wide' },

  { id:'amphitheater', cat:'Structures & Furnishings',
    name:'Outdoor Classroom / Amphitheater',
    keywords:['amphitheater','outdoor classroom','tiered seating','tiered amphitheater','presentation wall','outdoor learning','classroom amphitheater'],
    unit:'EA', low:45000, high:110000,
    qty:()=>1,
    note:'Tiered seating 30+, ADA access, shade canopy, presentation surface' },

  { id:'benches', cat:'Structures & Furnishings',
    name:'Benches & Seating',
    keywords:['bench','seating','ergonomic bench','timber bench','log bench','stone bench','natural bench','study pod','shaded seating','seating cluster'],
    unit:'EA', low:1400, high:3800,
    qty:(sf)=>Math.max(2, Math.round(sf/3000)),
    note:'Commercial grade, anchored, ADA compliant' },

  { id:'lighting', cat:'Structures & Furnishings',
    name:'Solar LED Pathway Lighting',
    keywords:['solar led','solar lighting','led lighting','pathway light','pathway lighting','solar light','solar-powered','evening lighting','led path'],
    unit:'EA', low:500, high:950,
    qty:(sf)=>Math.max(4, Math.round(sf/1500)),
    note:'Solar LED bollard, no trenching required' },

  { id:'interpretive-signage', cat:'Structures & Furnishings',
    name:'Interpretive Signage Panels',
    keywords:['interpretive sign','interpretive panel','educational sign','ecology sign','plant sign','signage about','education panel','interpretive signage','living lab','tree species identification','sustainability sign'],
    unit:'EA', low:1800, high:4500,
    qty:(sf)=>Math.max(2, Math.round(sf/5000)),
    note:'Aluminum panel, UV-resistant print, steel post mount' },

  { id:'wayfinding', cat:'Structures & Furnishings',
    name:'Wayfinding Totems',
    keywords:['wayfinding','wayfinding totem','directional sign','totem','navigation marker','wayfinding sign'],
    unit:'EA', low:2500, high:5500,
    qty:()=>2,
    note:'CNC routed or laser-cut steel, post-mounted' },

  { id:'qr-stations', cat:'Structures & Furnishings',
    name:'QR Code Education Stations',
    keywords:['qr code','qr station','qr marker','digital label','interactive sign','qr code station'],
    unit:'EA', low:600, high:1600,
    qty:(sf)=>Math.max(2, Math.round(sf/3000)),
    note:'Weather-resistant display, steel post or panel mount' },

  // ── TECHNOLOGY & INNOVATION ──
  { id:'iot-sensors', cat:'Technology & Innovation',
    name:'IoT Sensor Network (Soil / Env.)',
    keywords:['iot','soil moisture sensor','sensor network','smart monitoring','iot sensor','monitoring sensor','soil sensor'],
    unit:'EA', low:5500, high:13000,
    qty:()=>1,
    note:'Multi-node wireless array, gateway, cloud dashboard' },

  { id:'smart-irrigation', cat:'Technology & Innovation',
    name:'Smart Irrigation System',
    keywords:['smart irrigation','drip irrigation','irrigation controller','smart drip','irrigation scheduling','drip system','micro irrigation'],
    unit:'EA', low:3500, high:9000,
    qty:()=>1,
    note:'Weather-based controller, drip/micro zones' },

  { id:'weather-station', cat:'Technology & Innovation',
    name:'Microclimate Weather Station',
    keywords:['weather station','microclimate','micro-weather','climate station','atmospheric','air quality sensor'],
    unit:'EA', low:4500, high:11000,
    qty:()=>1,
    note:'Research-grade multi-parameter, cellular upload' },

  { id:'digital-twin-kiosk', cat:'Technology & Innovation',
    name:'Digital Twin Kiosk',
    keywords:['digital twin','kiosk','monitoring kiosk','interactive kiosk','display kiosk','digital twin kiosk'],
    unit:'EA', low:16000, high:32000,
    qty:()=>1,
    note:'Weatherproof touchscreen, cellular, AVA integration' },

  { id:'solar-panel-canopy', cat:'Technology & Innovation',
    name:'Solar Panel Canopy',
    keywords:['solar panel','solar canopy','photovoltaic','pv panel','solar shade structure','solar energy','solar panels'],
    unit:'EA', low:35000, high:90000,
    qty:()=>1,
    note:'Structural steel, bifacial PV, grid-tie inverter, permits' },

  { id:'bird-monitoring', cat:'Technology & Innovation',
    name:'Acoustic Wildlife Monitoring',
    keywords:['bird monitoring','acoustic sensor','wildlife camera','acoustic bird','bioacoustic','wildlife monitoring','wildlife sensor'],
    unit:'EA', low:3500, high:9000,
    qty:()=>1,
    note:'Bioacoustic recorders, species-ID software' },

  { id:'ev-charging', cat:'Technology & Innovation',
    name:'Solar-Powered Device / EV Charging',
    keywords:['charging station','ev charging','solar charging','device charging','charging port','usb charging','charging ports'],
    unit:'EA', low:9000, high:22000,
    qty:()=>1,
    note:'Solar-powered pedestal, Level 2 or USB-A/C' },

  { id:'greywater-recycle', cat:'Technology & Innovation',
    name:'Greywater Recycling System',
    keywords:['greywater recycling','grey water recycling','water recycling','water reuse','greywater'],
    unit:'EA', low:8000, high:20000,
    qty:()=>1,
    note:'Collection, treatment, reuse for irrigation — permits required' },

  { id:'smart-compost', cat:'Technology & Innovation',
    name:'Smart Composting System',
    keywords:['smart compost','composting system','compost system','organic waste','composting'],
    unit:'EA', low:2500, high:7000,
    qty:()=>1,
    note:'In-vessel or bin system, aeration, signage' },
];

// 30% institutional soft-cost add-on: A/E Landscape Architecture & Engineering fees, permitting, prevailing wage/bonds, and construction contingency
const SOFT_COST_RATE = 0.30;

// ── Smart quantity estimation ─────────────────────────────────────────────────
// Reads the actual prompt text rather than returning a fixed % of site area.
// Priority order: explicit digit/word number > scale modifier > hit-count boost > base area heuristic.

const WORD_NUMBERS = { one:1, two:2, three:3, four:4, five:5, six:6,
                       seven:7, eight:8, nine:9, ten:10, dozen:12 };

const SCALE_UP   = /\b(large|extensive|throughout|many|multiple|several|full|major|significant|complete|comprehensive|dramatic|sprawling|entire|whole|big|wide|long|deep|dense|rich|lush|abundant|maximize|maximum|lot of|lots of)\b/;
const SCALE_DOWN = /\b(small|minor|simple|minimal|few|little|modest|compact|basic|limited|narrow|short|thin|sparse|one|single|just a|a small)\b/;
const SCALE_MED  = /\b(medium|moderate|some|additional|a few|couple|standard|typical|normal|average)\b/;

function _smartQty(item, areaSF, fullText) {
  // Cap effective site area to 4,000 SF max for targeted campus plaza interventions
  // Prevents 1.5-acre site footprints (65,340 SF) from multiplying items into massive quantities
  const effectiveSF = Math.min(areaSF, 4000);

  // 1. Collect all context windows around each keyword hit
  const windows = [];
  let totalHits = 0;
  item.keywords.forEach(kw => {
    let idx = 0;
    while ((idx = fullText.indexOf(kw, idx)) !== -1) {
      totalHits++;
      windows.push(fullText.slice(Math.max(0, idx - 40), idx + kw.length + 40));
      idx += kw.length;
    }
  });
  if (!totalHits) return null; // item not present

  // 2. Try to find an explicit digit or word-number in any context window
  let explicit = null;
  for (const win of windows) {
    // digit before keyword: "3 rain gardens", "two benches"
    let m = win.match(/\b(\d{1,3})\s+(?:\w+\s+){0,3}(?:of\s+)?(?:the\s+)?/);
    if (m) { explicit = Math.min(parseInt(m[1]), 50); break; }
    // word number: "three bioswales"
    for (const [word, num] of Object.entries(WORD_NUMBERS)) {
      if (win.includes(word + ' ') || win.includes(' ' + word)) {
        explicit = num; break;
      }
    }
    if (explicit !== null) break;
  }

  // For counted items (EA) an explicit number is authoritative
  if (explicit !== null && item.unit === 'EA') return explicit;

  // 3. Determine scale modifier from combined context (conservative)
  const combinedCtx = windows.join(' ');
  let scale = 1.0;
  if (SCALE_UP.test(combinedCtx))   scale = 1.25;
  else if (SCALE_MED.test(combinedCtx)) scale = 1.1;
  else if (SCALE_DOWN.test(combinedCtx)) scale = 0.5;

  // 4. Hit-count bonus — slight bump for repeated mentions (max 1.44× total)
  if (totalHits >= 4)      scale *= 1.15;
  else if (totalHits >= 2) scale *= 1.05;

  // 5. Apply to base heuristic using effectiveSF (intervention area)
  const base = item.qty(effectiveSF);
  return Math.max(1, Math.round(base * scale));
}
// ─────────────────────────────────────────────────────────────────────────────

window.COST_ENGINE = {
  COST_DB: _LEGACY_COST_DB,

  estimate(siteId, prompts) {
    const config = SITE_CONFIGS[siteId];
    if (!config || !prompts.length) return null;

    const areaSF   = (config.metrics?.totalAreaAcres || 1) * 43560;
    const fullText = prompts.join(' ').toLowerCase();
    const items    = [];

    _LEGACY_COST_DB.forEach(item => {
      const qty = _smartQty(item, areaSF, fullText);
      if (qty === null) return; // keyword not found
      const unitCost = Math.round((item.low + item.high) / 2);
      items.push({
        category: item.cat,
        name:     item.name,
        qty,
        unit:     item.unit,
        unitCost,
        total:    qty * unitCost,
        note:     item.note
      });
    });

    if (!items.length) return null;

    const hardscapeSubtotal = items.filter(i => i.category === 'Hardscape' || i.category === 'Structures').reduce((s, i) => s + i.total, 0);
    if (hardscapeSubtotal > 0) {
      const prepCost = Math.round(hardscapeSubtotal * 0.15);
      items.push({
        category: 'Site Prep',
        name: 'Civil Sub-Base & Site Grading Prep',
        qty: 1, unit: 'LS', unitCost: prepCost, total: prepCost,
        note: 'Commercial 8-12" stone base & sub-grade prep (15%)'
      });
    }

    const byCategory = {};
    items.forEach(i => {
      if (!byCategory[i.category]) byCategory[i.category] = [];
      byCategory[i.category].push(i);
    });

    const constructionTotal = items.reduce((s, i) => s + i.total, 0);
    const softCosts         = Math.round(constructionTotal * SOFT_COST_RATE);
    const grandTotal        = constructionTotal + softCosts;

    return { items, byCategory, constructionTotal, softCosts, grandTotal, areaSF, siteId };
  },

  // Vision-based cost estimation — SPLIT ARCHITECTURE
  // AI → counts elements only | Local database → applies consistent pricing
  async analyzeImage(imageBase64, siteId, designContext) {
    const config = SITE_CONFIGS[siteId];
    if (!config || !imageBase64) return null;
    if (typeof COST_DB === 'undefined' || typeof COST_DB.getItem !== 'function') {
      console.warn('[AVA Cost] COST_DB not loaded or invalid. Type:', typeof COST_DB, 'Has getItem:', typeof COST_DB?.getItem);
      return null;
    }

    const areaSF = Math.round((config.metrics?.totalAreaAcres || 1) * 43560);
    const siteName = config.name || siteId;
    const m = config.metrics || {};

    // Build design context for AI
    let designInfo = '';
    if (designContext) {
      if (designContext.prompts && designContext.prompts.length) {
        designInfo += `\nDESIGN ELEMENTS REQUESTED:\n${designContext.prompts.map((p, i) => `${i + 1}. ${p}`).join('\n')}\n`;
      }
      if (designContext.scores && designContext.sections) {
        const scoreLines = designContext.sections
          .map((sec, i) => ({ name: sec.name, pts: designContext.scores[i], max: sec.maxPts }))
          .filter(s => s.pts > 0 && !['Site Context', 'Pre-Design', 'Construction', 'Operations'].includes(s.name))
          .map(s => `- ${s.name}: ${s.pts}/${s.max} pts`);
        if (scoreLines.length) designInfo += `\nSITES v2 SCORES:\n${scoreLines.join('\n')}\n`;
      }
    }

    // Build takeoff context from SketchUp data (if available)
    let takeoffInfo = '';
    if (m.existingHardscapeSF) {
      takeoffInfo = `
EXISTING CONDITIONS (from Studio Model v13f baseline):
- Working boundary: ${m.totalArea || 14845} SF (${m.totalAreaAcres || 0.34} acres)
- Classified hardscape (paved/built): ${m.existingHardscapeSF} SF (walks/plaza: ${m.existingClassesSF?.walks || m.existingPlazaSF || 5828} SF, covered: ${m.existingClassesSF?.covered || 506} SF, seating: ${m.existingClassesSF?.seating || 747} SF, stairs: ${m.existingClassesSF?.stairs || 40} SF)
- Existing softscape (lawn/planting ground): ${m.existingSoftscapeSF} SF
- North Monroe frontage strip: ${m.northStripUnclassifiedSF || 2100} SF (MIXED surface, unclassified — do NOT add to hardscape or softscape)
- Building wall face 1: ${m.buildingWallFace1SF || 0} SF (gross wall face, windows not netted, unverified)
- Building wall face 2: ${m.buildingWallFace2SF || 0} SF (gross wall face, windows not netted, unverified)
- Total available wall area for living walls: ${m.totalAvailableWallSF || 0} SF (gross wall face, unverified)
- Existing mature canopy trees: ${m.existingTrees || 3}

IMPORTANT: For "living-wall", estimate what PERCENTAGE of the ${m.totalAvailableWallSF || 0} SF available wall area is covered with green/living wall in the image. Use that as your qty.
For "demolition", use the classified hardscape area (${m.existingHardscapeSF} SF) as the maximum — only count surfaces being removed.
`;
    }

    // Build the valid IDs list from database
    const validIds = COST_DB.getItemIds();

    // ── AI PROMPT: COUNT ONLY WHAT'S IN THE PROMPT & SCENE ──
    const analysisPrompt = `You are a precise landscape element counter for cost estimation. Count ONLY items that are VISIBLE in the rendered image or EXPLICITLY requested in the design prompt below.

Site: "${siteName}", Total Area: ${areaSF} SF.
${takeoffInfo}${designInfo}

VALID ELEMENT IDS (use ONLY these):
${validIds.join(', ')}

CRITICAL RULES:
- Count ONLY what you can SEE in the image or what was SPECIFICALLY REQUESTED in the design prompt.
- DO NOT add infrastructure items (grading, electrical, irrigation, erosion-control, demolition) unless they were explicitly requested.
- DO NOT add items just because they "should" be there. If nobody asked for lights, do not add lights.
- Count each tree INDIVIDUALLY — if you see 3 trees, qty is 3, not 8.
- Count each bench INDIVIDUALLY — if you see 2 benches, qty is 2.
- For paved areas, estimate ONLY the visible paved surface in the image. A small courtyard patio is 200-600 SF, NOT 4000 SF.
- For living walls, estimate ONLY the visible green wall coverage. A typical accent wall is 80-200 SF.
- For rain gardens, count each basin individually. A typical rain garden is 150-400 SF.
- ALL quantities must be whole numbers and REALISTIC for the site scale.
- When in doubt, estimate CONSERVATIVELY.

Return ONLY a JSON array, no markdown, no explanation:
[{"id":"concrete-paver","qty":350},{"id":"shade-tree","qty":3},{"id":"perennial","qty":45},{"id":"bench","qty":2}]`;

    const payload = {
      contents: [{
        parts: [
          { text: analysisPrompt },
          { inlineData: { mimeType: 'image/jpeg', data: imageBase64 } }
        ]
      }],
      generationConfig: { maxOutputTokens: 4096, temperature: 0 }
    };

    const isLocal = location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    const models = ['gemini-2.5-pro', 'gemini-2.5-flash'];

    for (const model of models) {
      try {
        let resp;
        if (!isLocal) {
          try {
            resp = await fetch('/.netlify/functions/gemini-proxy', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ model, payload, useCostKey: true })
            });
            if (!resp.ok) {
              const errBody = await resp.text().catch(() => '');
              console.warn('[AVA Cost] Proxy HTTP', resp.status, errBody.substring(0, 200));
              resp = null;
            }
          } catch (e) {
            console.warn('[AVA Cost] Proxy fetch error:', e.message);
            resp = null;
          }
        }
        if (!resp) {
          if (isLocal && state.geminiKey) {
            resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${state.geminiKey}`, {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload)
            });
          } else {
            console.warn('[AVA Cost] No valid response from proxy, skipping model:', model);
            continue;
          }
        }
        if (!resp.ok) { console.warn('[AVA Cost] Response not OK:', resp.status); continue; }
        const data = await resp.json();
        if (data.error) { console.warn('[AVA Cost] API error:', JSON.stringify(data.error).substring(0, 200)); continue; }
        if (!data.candidates?.length) { console.warn('[AVA Cost] No candidates'); continue; }

        const text = data.candidates[0]?.content?.parts?.[0]?.text || '';
        if (!text) { console.warn('[AVA Cost] Empty response text'); continue; }

        console.log('[AVA Cost] AI element counts:', text.substring(0, 300));

        // ── Parse AI counts ──
        let aiCounts;
        // Strategy 1: Direct parse
        try {
          aiCounts = JSON.parse(text);
        } catch (e1) {
          // Strategy 2: Clean markdown + extract array
          try {
            let cleaned = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').replace(/\n/g, ' ');
            const m = cleaned.match(/\[[\s\S]*\]/);
            if (m) {
              let arr = m[0].replace(/,\s*]/g, ']').replace(/,\s*}/g, '}');
              aiCounts = JSON.parse(arr);
              console.log('[AVA Cost] Strategy 2 succeeded');
            }
          } catch (e2) {
            console.log('[AVA Cost] Strategy 2 failed:', e2.message);
          }
        }

        // Strategy 3: Repair truncated JSON (runs if strategies 1+2 both failed)
        if (!aiCounts && text.includes('[')) {
          try {
            let repaired = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').replace(/\n/g, ' ');
            const arrStart = repaired.indexOf('[');
            repaired = repaired.substring(arrStart);
            // Remove incomplete last item
            repaired = repaired.replace(/,\s*\{[^}]*$/, '').replace(/,\s*"[^"]*$/, '').replace(/,\s*$/, '');
            if (!repaired.includes(']')) repaired += ']';
            repaired = repaired.replace(/,\s*]/g, ']').replace(/,\s*}/g, '}');
            aiCounts = JSON.parse(repaired);
            console.log('[AVA Cost] Strategy 3 succeeded (repaired truncated JSON,', aiCounts.length, 'items)');
          } catch (e3) {
            console.warn('[AVA Cost] All parse strategies failed:', text.substring(0, 300));
            continue;
          }
        }

        if (!Array.isArray(aiCounts) || !aiCounts.length) { console.warn('[AVA Cost] Parse succeeded but empty/invalid aiCounts'); continue; }
        console.log('[AVA Cost] Parsed', aiCounts.length, 'element counts from AI');

        // ── LOCAL PRICING: Map AI counts → database prices ──
        const items = [];
        const usedIds = new Set();

        for (const ai of aiCounts) {
          const id = ai.id;
          const qty = Math.max(1, Math.round(ai.qty || 1));
          const dbItem = COST_DB.getItem(id);
          
          if (dbItem) {
            // Mobilization is special: 10% of construction, calculated later
            if (id === 'mobilization') {
              items.push({
                category: dbItem.cat, name: dbItem.name,
                qty: 1, unit: 'LS', unitCost: 0, total: 0,
                note: '10% of construction', _isMobilization: true
              });
            } else {
              items.push({
                category: dbItem.cat, name: dbItem.name,
                qty, unit: dbItem.unit, unitCost: dbItem.unitCost,
                total: qty * dbItem.unitCost,
                note: ai.note || ''
              });
            }
            usedIds.add(id);
          } else {
            console.log('[AVA Cost] Unknown item ID from AI:', id);
          }
        }

        console.log(`[AVA Cost] Priced ${items.length}/${aiCounts.length} items from database`);
        if (!items.length) { console.warn('[AVA Cost] No items matched database IDs'); continue; }

        // ── PROMPT-DRIVEN COSTING: No forced baselines ──
        // Only cost what was requested in the prompt or visible in the scene.
        // Infrastructure items (grading, electrical, irrigation, erosion) are
        // only included if the AI detected them in the image or the user asked.
        // Calculate Civil Sub-base & Site Prep Allowance (15% of Hardscape + Structure subtotal for commercial installation)
        const hardscapeTotal = items.filter(i => i.category === 'Hardscape' || i.category === 'Structures').reduce((s, i) => s + i.total, 0);
        if (hardscapeTotal > 0 && !usedIds.has('civil-prep')) {
          const prepCost = Math.round(hardscapeTotal * 0.15);
          items.push({
            category: 'Site Prep',
            name: 'Civil Sub-Base & Site Grading Prep',
            qty: 1, unit: 'LS', unitCost: prepCost, total: prepCost,
            note: 'Commercial 8-12" stone base & sub-grade prep (15%)'
          });
          usedIds.add('civil-prep');
        }

        // Calculate mobilization as 10% of non-mobilization construction
        const mobilItem = items.find(i => i._isMobilization);
        const constructionBeforeMobil = items.filter(i => !i._isMobilization).reduce((s, i) => s + i.total, 0);
        if (mobilItem) {
          mobilItem.unitCost = Math.round(constructionBeforeMobil * 0.10);
          mobilItem.total = mobilItem.unitCost;
          delete mobilItem._isMobilization;
        } else {
          const mobilCost = Math.round(constructionBeforeMobil * 0.10);
          items.push({ category: 'Site Prep', name: 'Mobilization, Prevailing Wage & Bonds', qty: 1, unit: 'LS', unitCost: mobilCost, total: mobilCost, note: '10% of construction' });
        }

        // Recalculate all totals
        items.forEach(i => { if (!i.note?.includes('10% of')) i.total = i.qty * i.unitCost; });

        const byCategory = {};
        items.forEach(i => {
          if (!byCategory[i.category]) byCategory[i.category] = [];
          byCategory[i.category].push(i);
        });

        const constructionTotal = items.reduce((s, i) => s + i.total, 0);
        const softCosts = Math.round(constructionTotal * SOFT_COST_RATE);
        const grandTotal = constructionTotal + softCosts;
        const confidenceLow = Math.round(grandTotal * 0.85);
        const confidenceHigh = Math.round(grandTotal * 1.15);

        const regionLabel = COST_DB.regions[COST_DB.activeRegion]?.label || 'Southeast';
        console.log(`[AVA Cost] ✅ ${regionLabel} estimate: ${this.formatCurrency(grandTotal)} ±15% (${items.length} items, ${Object.keys(byCategory).length} categories)`);
        return { items, byCategory, constructionTotal, softCosts, grandTotal, confidenceLow, confidenceHigh, areaSF, siteId, region: regionLabel, visionBased: true };
      } catch (e) {
        console.warn('[AVA Cost] Analysis failed:', e.message);
        continue;
      }
    }
    return null;
  },

  formatCurrency(n) {
    return '$' + Math.round(n).toLocaleString('en-US');
  },

  toCSV(est) {
    if (!est) return '';
    const config   = SITE_CONFIGS[est.siteId];
    const siteName = config?.name || est.siteId;
    const date     = new Date().toLocaleDateString('en-US', { year:'numeric', month:'long', day:'numeric' });

    const rows = [
      ['AVA — Project Cost Estimate'],
      [`Site:, ${siteName}`],
      [`Date:, ${date}`],
      [`Estimated Site Area:, ${Math.round(est.areaSF).toLocaleString()} SF`],
      [],
      ['Category', 'Line Item', 'Qty', 'Unit', 'Unit Cost', 'Line Total', 'Notes'],
    ];

    Object.entries(est.byCategory).forEach(([cat, items]) => {
      items.forEach(item => {
        rows.push([
          cat,
          item.name,
          item.qty,
          item.unit,
          this.formatCurrency(item.unitCost),
          this.formatCurrency(item.total),
          item.note
        ]);
      });
    });

    rows.push([]);
    rows.push(['', '', '', '', 'Construction Subtotal', this.formatCurrency(est.constructionTotal), '']);
    rows.push(['', '', '', '', 'Design / Engineering / Contingency (20%)', this.formatCurrency(est.softCosts), '']);
    rows.push(['', '', '', '', 'TOTAL PROJECT ESTIMATE', this.formatCurrency(est.grandTotal), '']);
    rows.push([]);
    rows.push(['Disclaimer: Estimates based on 2024 Mid-Atlantic/SE US unit costs. Quantities are algorithmically derived from site area and design keywords. Actual costs vary by contractor, market conditions, and site-specific factors. A licensed landscape architect should prepare a final detailed estimate for project budgeting.']);

    return rows.map(r =>
      r.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')
    ).join('\n');
  }
};
