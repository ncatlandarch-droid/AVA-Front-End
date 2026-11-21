/* site-dossiers.js — Pre-Compiled Multi-Angle Spatial Dossiers for AVA V.4
 * Synthesizes multi-angle site photography, campus takeoff metrics, and 3D grading context
 * into locked architectural anchors & constructability rules for Gemini image generation.
 * Ready to ingest Pix4Dcatch / RealityScan 3D mesh measurements as they are captured.
 * Exposes: window.SITE_DOSSIERS
 */

const SITE_DOSSIERS = {

  'elijah-muddy-creek': {
    siteId: 'elijah-muddy-creek',
    aspectRatio: '4:3',
    hasExistingWaterway: true,
    cameraProfile: 'Wide-angle (~24mm) eye-level perspective standing on the right stream embankment looking downstream along the curving Muddy Creek channel toward the distant center vanishing point.',
    lightingProfile: 'Crisp clear morning daylight with bright blue sky; natural directional sunlight coming from the upper-right, casting clean shadows toward the shaded left embankment. Preserve this exact sky tone, sun direction, and daylight clarity unless evening/seasonal lighting is explicitly requested.',
    immutableAnchors: [
      'RIGHT HORIZON ARCHITECTURE: Keep the three tan-brick two-story student apartment buildings with dark hipped/gabled roofs and window grids along the right edge in their EXACT original position, scale, roof pitch, and perspective.',
      'LEFT EMBANKMENT RIDGE & PARKING EDGE: Keep the chain-link parking lot fence, parked vehicles behind the fence, and three dark vertical light poles along the upper-left ridge in their EXACT pixel positions.',
      'FOREGROUND FRAMING TREES: Keep the two tall mature hardwood/sycamore tree trunks framing center-left and center-right in their EXACT locations and diameters (invasive vines may be cleared and healthy foliage added, but never move or delete the main trunks).',
      'DISTANT VANISHING POINT: Preserve the distant corridor sightline and small white/light-gray campus utility building centered along the horizon.',
      'NATURAL CURVING STREAM CHANNEL: Preserve Muddy Creek as a real, shallow, gently curving Piedmont rocky stream (~10–15 ft wetted width) flowing from lower-left foreground toward center background — NEVER straighten or widen it into a rectangular concrete canal.'
    ],
    gradingAndConstructability: [
      'LEFT BANK (LAUREL ST. PARKING SIDE): Steep 8–10 ft earthen embankment rising straight up to the chain-link parking fence. Stabilize with natural bioengineered 2.5:1–3:1 vegetated terraces, live willow/dogwood stakes, coir logs, and native stone toe protection — avoid bulky multi-tier boxy timber retaining walls jammed against the fence.',
      'RIGHT BANK (STUDENT HOUSING SIDE): Broader, gentler grassy floodplain terrace bordering the brick apartments. This is the primary buildable zone for accessible FSC timber boardwalks, overlook seating decks, bioswales, and campus walking paths.',
      'BRIDGES & CROSSINGS (IF REQUESTED): Any pedestrian footbridge must sit at a believable low-profile grade with realistic concrete/stone abutments resting on graded stream-bank landings connected to visible approach pathways on BOTH banks — NEVER dead-ending into a chain-link fence or sheer vertical wall.',
      'MULTI-ANGLE SITE CONTEXT (CULVERT & FLOODPLAIN): Immediately upstream is a concrete box culvert beneath the road with exposed Piedmont red-clay bank erosion, and an adjacent parking/greenhouse terrace drains runoff toward the left bank. Design bioswales along the upper parking edge and natural rock cross-vane riffles inside the channel to slow peak storm flows.'
    ],
    autoDesignPrompt: `Restore Muddy Creek on NC A&T campus as an ecologically resilient, welcoming Piedmont urban stream corridor while keeping the existing brick student apartments, fenced Laurel Street parking edge, light poles, and mature tree trunks locked in place:
STREAM & FLOODPLAIN RESTORATION: Regrade the steep eroding banks into natural bioengineered vegetated floodplain benches with Piedmont fieldstone toe armor and low rock cross-vane riffles inside the curving shallow stream channel to halt erosion and oxygenate water. Clean invasive vines off the mature framing sycamores while preserving their trunks.
RIPARIAN PLANTING (USDA Zone 7b): Plant dense layered native riparian buffers along both banks — River Birch, Silky Dogwood, Virginia Sweetspire, Inkberry, Soft Rush (Juncus effusus), Carex sedges, Switchgrass, Swamp Milkweed, Joe-Pye Weed, and Black-eyed Susan.
ACCESSIBLE CAMPUS GREENWAY: Along the wider right floodplain terrace beside the student apartments, build a graceful elevated FSC-certified cedar boardwalk and stone-edged overlook deck with ergonomic timber benches, subtle dark-sky solar LED bollard lights, and an interpretive SITES v2 living-lab signage station explaining stream hydrology and peak-flow reduction. Add a vegetated bioswale along the upper left edge below the parking fence to filter parking-lot runoff before it reaches the creek.`
  },

  'inspiration-courtyard': {
    siteId: 'inspiration-courtyard',
    aspectRatio: '4:3',
    hasExistingWaterway: false,
    cameraProfile: 'Wide-angle eye-level campus plaza perspective standing on the foreground concrete walkway looking across the courtyard toward the center canopy tree, brick monument, and distant campus horizon.',
    lightingProfile: 'Bright, clean, naturally diffused daylight matching the original photo with soft architectural shadows and crisp material contrast on red-brown brick and light concrete paving. Preserve exact overcast/soft-daylight color balance unless evening or seasonal lighting is explicitly requested.',
    immutableAnchors: [
      'LEFT BUILDING (MONROE HALL): Preserve the entire 3-story red-brown brick facade, horizontal concrete lintel bands, dark rectangular window grids, vertical black/white downspouts, and ground-level mechanical units in their EXACT pixel positions and perspective.',
      'RIGHT BUILDING (McNAIR / FORT IRC): Preserve the red-brown brick tower, lower brick wing, recessed doorway, dark square light poles, and foreground right gray structural canopy post in their EXACT positions.',
      'CENTER CANOPY & MONUMENT: Keep the large mature green canopy tree right-of-center, the square brick monument pedestal ("The Bent"), the concrete stepped amphitheater terrace behind it, and the distant brick campus buildings along the horizon locked in exact alignment.'
    ],
    gradingAndConstructability: [
      'EXISTING OCTAGONAL CONCRETE PLANTER & WORN TURF: The central worn bare-earth zone (~5,624 SF softscape) and low hexagonal concrete seat curbs are the primary editable ground plane for soil remediation, rain gardens, permeable brick/stone paving, and native Piedmont guilds.',
      'BUILDING WINDOWS & FACADES: Any vertical green wall or trellis must mount strictly on solid brick piers BETWEEN windows — every existing window pane must remain 100% unobstructed and rectangular.',
      'DRAINAGE & DOWNSPOUTS: Locate shallow planted bioretention rain gardens directly beneath Monroe Hall vertical downspouts and along perimeter paving edges, maintaining flush ADA-accessible campus walking routes (minimum 6–8 ft clear width).'
    ],
    autoDesignPrompt: null // Uses curated site-specific prompt in design-engine.js
  },

  'holland-bowl': {
    siteId: 'holland-bowl',
    aspectRatio: '4:3',
    hasExistingWaterway: false,
    cameraProfile: 'Wide-angle eye-level perspective standing on the south rim of Holland Bowl looking across the concave 1.5-acre lawn directly toward the glass Student Center.',
    lightingProfile: 'Crisp late-afternoon clear blue sky with clean directional sunlight raking from the right across the campus lawn and Student Center facade. Preserve exact sky clarity and light direction.',
    immutableAnchors: [
      'CENTER HORIZON (NC A&T STUDENT CENTER): Keep the entire two-story green-tinted glass Student Center, curved white structural canopy arch, ground-level masonry terrace walls, and signage 100% IDENTICAL in scale, position, and perspective.',
      'LEFT & RIGHT ACADEMIC BUILDINGS: Preserve the red-brick academic halls on the far-left and far-right edges, the mature specimen oak tree on the upper-right rim, and the Greek letters/lawn landmarks in their exact positions.',
      'CONCAVE BOWL TOPOGRAPHY: Preserve the real 18-foot bowl depression and open central sightline toward the Student Center — keep tall shade trees framing the rim/slopes rather than blocking the center glass facade.'
    ],
    gradingAndConstructability: [
      'TERRACED SLOPES: Follow the real concave contour curves of the bowl when adding reclaimed-brick seat walls, amphitheater steps, or ADA switchback/loop walkways (<=5% slope).',
      'BOWL CENTER STORMWATER: Place bioretention meadows and native Piedmont grass sweeps at the natural low point of the bowl where runoff already collects; keep durable pedestrian loop connections between Carver, Sockwell, and the Student Center.'
    ],
    autoDesignPrompt: null
  },

  'woodland-garden': {
    siteId: 'woodland-garden',
    aspectRatio: '4:3',
    hasExistingWaterway: false,
    cameraProfile: 'Wide-angle eye-level forest clearing perspective looking across the cleared dark-mulched woodland floor toward the curved perimeter forest edge.',
    lightingProfile: 'Soft, lush diffused overcast woodland daylight filtering gently through the mature Piedmont hardwood canopy onto rich organic forest soils. Keep lighting soft and natural — no artificial harsh glare.',
    immutableAnchors: [
      'LEFT FOREGROUND TREE TRUNKS: Preserve all four tall straight dark-barked mature hardwood trunks standing left-of-center in their EXACT positions, diameters, and root flares.',
      'PERIMETER WOODLAND CANOPY: Preserve the dense curved wall of mature green Piedmont forest surrounding the back and right edges of the clearing and the overcast sky opening above.'
    ],
    gradingAndConstructability: [
      'ROOT-ZONE PROTECTION: Use elevated low-profile FSC timber boardwalks, natural stepping stones, or decomposed granite trails curving lightly over the cleared mulch floor without disturbing existing mature tree roots.',
      'SHADE-ACCURATE PIEDMONT ECOLOGY: Layer woodland ephemerals, native ferns (Christmas, Maidenhair, Cinnamon), shade sedges, Wild Ginger, Mountain Laurel, Oakleaf Hydrangea, and Witch Hazel in naturalistic drifts across the dark organic soil.'
    ],
    autoDesignPrompt: null
  },

  get(siteId) {
    return this[siteId] || null;
  },

  /**
   * Detect if a user prompt involves complex 3D structural geometry
   * (bridges, boardwalks, walls, amphitheaters, pergolas, multi-element briefs)
   * so the engine prioritizes Gemini Pro Image for tighter spatial coherence.
   */
  isComplexGeometryPrompt(userPrompt) {
    if (!userPrompt) return false;
    const text = String(userPrompt);
    const hasStructural = /\b(bridge|footbridge|boardwalk|retaining wall|seat wall|terrace|terraced|amphitheater|pergola|pavilion|canopy|overlook|deck|stairs|steps|ramp|culvert|arbor|kiosk|sculpture|green wall|living wall)\b/i.test(text);
    const clauseCount = (text.match(/,|;|\band\b|\bwith\b/gi) || []).length;
    return hasStructural || text.length >= 140 || clauseCount >= 4;
  },

  /**
   * Build the structured spatial anchor & constructability block injected into buildGeminiPrompt()
   */
  buildPromptContext(siteId) {
    const d = this.get(siteId);
    if (!d) return '';
    const lines = [
      `CAMERA & PERSPECTIVE LOCK: ${d.cameraProfile}`,
      `LIGHTING & SKY LOCK: ${d.lightingProfile}`,
      'IMMUTABLE ARCHITECTURAL & SITE ANCHORS (KEEP PIXEL-LOCKED — DO NOT SHIFT, RESIZE, CROP, OR REDRAW):',
      ...d.immutableAnchors.map((a, i) => `  ${i + 1}. ${a}`),
      'REAL-SITE GRADING & CONSTRUCTABILITY RULES:',
      ...d.gradingAndConstructability.map(r => `  - ${r}`)
    ];
    return lines.join('\n');
  }
};

if (typeof window !== 'undefined') window.SITE_DOSSIERS = SITE_DOSSIERS;
if (typeof module !== 'undefined' && module.exports) module.exports = SITE_DOSSIERS;
