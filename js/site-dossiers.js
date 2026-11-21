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
    lightingProfile: 'Crisp luminous clear-blue-sky daylight with rich natural directional sunlight from the upper-right (same sun angle and sky position as the baseline photo), elevated to vibrant peak-summer clarity, rich emerald foliage, sparkling water highlights, and crisp architectural contrast.',
    immutableAnchors: [
      'RIGHT HORIZON ARCHITECTURE: Keep the three tan-brick two-story student apartment buildings with dark hipped/gabled roofs and window grids along the right edge in their EXACT original position, scale, roof pitch, and perspective.',
      'LEFT EMBANKMENT RIDGE & PARKING EDGE: Keep the chain-link parking lot fence, parked vehicles behind the fence, and three dark vertical light poles along the upper-left ridge in their EXACT pixel positions.',
      'FOREGROUND FRAMING TREES: Keep the two tall mature hardwood/sycamore tree trunks framing center-left and center-right in their EXACT locations and diameters (invasive vines may be cleared and healthy foliage added, but never move or delete the main trunks).',
      'DISTANT VANISHING POINT: Preserve the distant corridor sightline and small white/light-gray campus utility building centered along the horizon.',
      'EXACT STREAM CHANNEL FOOTPRINT LOCK: Keep the existing stream waterline in the EXACT same diagonal footprint curving from the bottom-left corner up toward the center-left trees — do NOT widen, straighten, or shift the creek bed left or right. Dress the existing banks directly in place without moving the channel centerline.'
    ],
    gradingAndConstructability: [
      'LEFT BANK (LAUREL ST. PARKING SIDE): Steep 8–10 ft earthen embankment rising straight up to the chain-link parking fence. Stabilize with natural bioengineered 2.5:1–3:1 vegetated terraces, live willow/dogwood stakes, coir logs, and native stone toe protection — avoid bulky multi-tier boxy timber retaining walls jammed against the fence.',
      'RIGHT BANK (STUDENT HOUSING SIDE): Broader, gentler grassy floodplain terrace bordering the brick apartments. This is the primary buildable zone for accessible FSC timber boardwalks, overlook seating decks, bioswales, and campus walking paths.',
      'BRIDGES & CROSSINGS (IF REQUESTED): Any pedestrian footbridge must sit at a believable low-profile grade with realistic concrete/stone abutments resting on graded stream-bank landings connected to visible approach pathways on BOTH banks — NEVER dead-ending into a chain-link fence or sheer vertical wall.',
      'MULTI-ANGLE SITE CONTEXT (CULVERT & FLOODPLAIN): Immediately upstream is a concrete box culvert beneath the road with exposed Piedmont red-clay bank erosion, and an adjacent parking/greenhouse terrace drains runoff toward the left bank. Design bioswales along the upper parking edge and natural rock cross-vane riffles inside the channel to slow peak storm flows.'
    ],
    autoDesignPrompt: `Transform Muddy Creek on NC A&T campus into a breathtaking, award-winning BIG / MVVA / Sasaki caliber urban streamfront park — dramatic contemporary landscape architecture meets explosive peak-summer Piedmont color — while keeping the existing brick student apartments, Laurel Street parking fence, light poles, framing tree trunks, distant white building, and exact curving creek footprint locked in place:
BOLD ARCHITECTURAL LANDMARKS: Along the right bank, sculpt a sweeping cantilevered weathering Corten-steel and warm FSC-cedar ribbon boardwalk with geometric stepped Piedmont granite amphitheater seating cascading toward the creek, crowned by a dramatic open-lattice architectural timber-and-steel shade pavilion/canopy framing an outdoor campus gathering overlook. Where a crossing is appropriate along the midground, integrate a sleek low-profile sculptural Corten-steel and timber pedestrian overlook bridge resting on engineered stone abutments connected seamlessly to pathways on both banks.
STREAM RESTORATION IN PLACE: Keep the exact diagonal curving stream channel footprint locked in place; embed sculpted Piedmont granite boulder cascades and rock cross-vane riffles inside the shimmering sunlit water, with lushly planted mossy boulder edges and clear reflections.
EXPLOSIVE PEAK-SUMMER COLOR TAPESTRIES (USDA Zone 7b): Replace ALL drab brown dormant weeds and bare dirt on BOTH banks with lush, deeply saturated peak-summer native planting ribbons — full emerald canopy leaves on the framing trees, sweeping vibrant drifts of golden-yellow Black-eyed Susan (Rudbeckia), rich magenta-purple Coneflower (Echinacea) and Joe-Pye Weed, brilliant coral-orange Butterfly Weed, bright pink Swamp Milkweed, electric-blue Southern Blue Flag Iris along the waterline, deep burgundy Heuchera, and glowing chartreuse/emerald Carex sedges and Switchgrass.
CAMPUS LIFE & DETAILS: Warm architectural under-bench and canopy LED accents, sculptural SITES v2 interpretive totems, and candid, portrait-sharp African American NC A&T students in blue and gold studying on the granite amphitheater steps and walking the cantilevered timber overlook.`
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
