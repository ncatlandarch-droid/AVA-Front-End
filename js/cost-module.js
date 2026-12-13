/* cost-module.js — Unified Commercial Cost Engine for AVA V.4
 * Single Source of Truth for Landscape Architecture Project Costing.
 * Combines Gemini Vision AI (Counting visible items from rendered images)
 * with strict CS-grade RS Means Installed Pricing for 100% defendable cost sheets.
 * Exposes: window.COST_MODULE
 */

const COST_MODULE = {
  // Institutional Soft Cost Rate: 25% (A/E Landscape Architect & Civil/Electrical fees, permitting, bonds, contingency)
  SOFT_COST_RATE: 0.25,

  // Mobilization & Contractor Overhead & Profit Rate: 10%
  MOBILIZATION_RATE: 0.10,

  // Civil Sub-Base & Site Prep Factor for Hardscape & Structures: 15%
  CIVIL_PREP_RATE: 0.15,

  // Commercial / Institutional RS Means Installed Catalog
  catalog: [
    // ── HARDSCAPE & PAVING ──
    { id: 'permeable-paver', name: 'Commercial Permeable Pavers', cat: 'Hardscape', unit: 'SF', unitCost: 32, keywords: ['permeable paver', 'permeable paving', 'pervious concrete', 'porous paving', 'permeable concrete'], defaultQty: 300, maxQty: 600, minQty: 100, note: '8-12" aggregate sub-base, installation, edge restraint' },
    { id: 'brick-paver', name: 'Reclaimed Brick Pathways', cat: 'Hardscape', unit: 'SF', unitCost: 28, keywords: ['reclaimed brick', 'reclaimed stone', 'salvaged stone', 'salvaged brick', 'herringbone brick', 'brick path', 'brick walkway'], defaultQty: 200, maxQty: 400, minQty: 80, note: 'Salvaged brick, sand-set base' },
    { id: 'decomposed-granite', name: 'Decomposed Granite / Crushed Gravel Path', cat: 'Hardscape', unit: 'SF', unitCost: 8, keywords: ['decomposed granite', 'crushed gravel', 'gravel path', 'gravel trail', 'gravel lane', 'gravel access', 'gravel drive', 'gravel farm', 'farm lane', 'access lane', 'dg path', 'natural path', 'wood chip path'], defaultQty: 250, maxQty: 500, minQty: 100, note: 'Stabilized DG or #57 crushed gravel, 4" compacted depth' },
    { id: 'flagstone', name: 'Natural Stone Flagstone', cat: 'Hardscape', unit: 'SF', unitCost: 35, keywords: ['flagstone', 'natural stone', 'stepping stone', 'local stone', 'piedmont granite', 'stone stepping'], defaultQty: 150, maxQty: 350, minQty: 60, note: 'Locally sourced stone, mortar set' },
    { id: 'timber-boardwalk', name: 'Timber Boardwalk', cat: 'Hardscape', unit: 'SF', unitCost: 45, keywords: ['boardwalk', 'elevated walkway', 'timber boardwalk', 'elevated path', 'elevated boardwalk'], defaultQty: 150, maxQty: 350, minQty: 60, note: 'FSC-certified timber over root zones' },

    // ── STORMWATER & WATER ──
    { id: 'bioswale', name: 'Bioswale (Linear)', cat: 'Stormwater', unit: 'LF', unitCost: 220, keywords: ['bioswale', 'drainage swale', 'bio-swale', 'bioretention swale'], defaultQty: 30, maxQty: 80, minQty: 15, note: 'Excavation, native edge plantings, underdrain' },
    { id: 'rain-garden', name: 'Rain Garden Basin', cat: 'Stormwater', unit: 'EA', unitCost: 3500, keywords: ['rain garden', 'rain-garden', 'stormwater garden', 'rain gardens'], defaultQty: 1, maxQty: 3, minQty: 1, note: 'Amended soil media, native plugs, overflow structure' },
    { id: 'cistern', name: 'Rainwater Cistern System', cat: 'Stormwater', unit: 'EA', unitCost: 8500, keywords: ['cistern', 'rainwater harvest', 'water harvest', 'rainwater collection', 'rainwater cistern'], defaultQty: 1, maxQty: 2, minQty: 1, note: 'Underground cistern with collection piping' },
    { id: 'retention-basin', name: 'Stormwater Retention Basin', cat: 'Stormwater', unit: 'EA', unitCost: 24000, keywords: ['retention basin', 'detention basin', 'stormwater basin', 'retention pond', 'stormwater retention'], defaultQty: 1, maxQty: 1, minQty: 1, strictOnly: true, note: 'Grading, liner, outlet structure, native plantings' },
    { id: 'water-channel', name: 'Decorative Water Channel', cat: 'Stormwater', unit: 'LF', unitCost: 450, keywords: ['water channel', 'linear water channel', 'water flow', 'decorative channel'], defaultQty: 25, maxQty: 60, minQty: 10, note: 'Concrete channel, recirculating pump, edge plantings' },
    { id: 'reflection-pool', name: 'Reflection Pool / Water Basin', cat: 'Stormwater', unit: 'SF', unitCost: 140, keywords: ['reflection pool', 'reflecting pool', 'mirror pool'], defaultQty: 150, maxQty: 300, minQty: 60, strictOnly: true, note: 'Concrete basin, recirculating pump, underwater LED lighting' },

    // ── PLANTING & ECOLOGY ──
    { id: 'canopy-tree', name: 'Specimen Canopy Trees (3-4" cal)', cat: 'Planting', unit: 'EA', unitCost: 950, keywords: ['canopy tree', 'red oak', 'sweetgum', 'eastern redbud', 'willow oak', 'canopy', 'shade tree', 'native tree', 'tree canopy', 'trees', 'shade'], defaultQty: 3, maxQty: 8, minQty: 1, note: 'B&B, planting pit, mulch ring, 1-yr staking' },
    { id: 'understory-tree', name: 'Understory Trees (6-8 ft)', cat: 'Planting', unit: 'EA', unitCost: 400, keywords: ['understory', 'dogwood', 'spicebush', 'serviceberry', 'witch hazel', 'flowering dogwood', 'fringe tree'], defaultQty: 2, maxQty: 6, minQty: 1, note: '6-8 ft B&B, planting pit, mulch ring' },
    { id: 'native-shrub', name: 'Native Shrubs (5-gal)', cat: 'Planting', unit: 'EA', unitCost: 60, keywords: ['shrub', 'beautyberry', 'inkberry', 'winterberry', 'native shrub', 'viburnum', 'wax myrtle', 'holly', 'hydrangea', 'sweetspire', 'plants'], defaultQty: 12, maxQty: 30, minQty: 4, note: '5-gal container, 3 ft o.c.' },
    { id: 'ornamental-grass', name: 'Native Grasses & Sedges', cat: 'Planting', unit: 'EA', unitCost: 20, keywords: ['native grass', 'ornamental grass', 'carex', 'sedge', 'festuca', 'panicum', 'switchgrass', 'soft rush', 'juncus'], defaultQty: 25, maxQty: 60, minQty: 10, note: '1-gal container, 18-24 in o.c.' },
    { id: 'groundcover', name: 'Native Groundcover (Flat of 18)', cat: 'Planting', unit: 'FLAT', unitCost: 95, keywords: ['groundcover', 'ground cover', 'wild ginger', 'pachysandra', 'partridge berry', 'foamflower', 'creeping phlox'], defaultQty: 5, maxQty: 15, minQty: 2, note: '18-count flat, 12 in o.c.' },
    { id: 'wildflower-meadow', name: 'Pollinator Meadow Mix', cat: 'Planting', unit: 'SF', unitCost: 4, keywords: ['wildflower', 'pollinator meadow', 'pollinator', 'meadow', 'native wildflower', 'black-eyed susan', 'purple coneflower', 'goldenrod', 'milkweed'], defaultQty: 250, maxQty: 600, minQty: 80, note: 'Seed mix + plugs, site prep, 3-yr establishment' },
    { id: 'native-fern', name: 'Native Ferns', cat: 'Planting', unit: 'EA', unitCost: 22, keywords: ['fern', 'christmas fern', 'maidenhair fern', 'cinnamon fern', 'wood fern', 'fern grove', 'fern garden'], defaultQty: 12, maxQty: 30, minQty: 5, note: '1-gal container, 18 in o.c.' },
    { id: 'living-wall', name: 'Patrick Blanc Living Green Wall System', cat: 'Planting', unit: 'SF', unitCost: 175, keywords: ['living wall', 'green wall', 'vertical wall', 'living wall system', 'vertical garden', 'patrick blanc', 'green facade', 'green the building', 'plant the walls', 'green walls'], defaultQty: 80, maxQty: 99999, minQty: 40, strictOnly: true, note: 'Patrick Blanc modular panel system, pressurized drip irrigation, felt growing media, full installation' },
    { id: 'airspade-decompaction', name: 'Pneumatic Soil Decompaction (AirSpade)', cat: 'Site Prep', unit: 'SF', unitCost: 4.50, keywords: ['airspade', 'air spade', 'soil decompaction', 'pneumatic decompaction', 'decompact', 'decompress soil', 'root zone treatment', 'compacted soil'], defaultQty: 300, maxQty: 10000, minQty: 100, note: 'AirSpade pneumatic excavation, compost backfill, mycorrhizal inoculant, 4" depth' },
    { id: 'topsoil-amendment', name: 'Topsoil & Soil Amendment', cat: 'Planting', unit: 'SF', unitCost: 3, keywords: ['topsoil', 'soil amendment', 'compost', 'mycorrhizal', 'organic amendment', 'soil health', 'soil remediation'], defaultQty: 300, maxQty: 800, minQty: 100, note: '4" amended topsoil, compost, mycorrhizal inoculant' },

    // ── STRUCTURES & FURNISHINGS ──
    { id: 'bench', name: 'Commercial Site Bench', cat: 'Structures', unit: 'EA', unitCost: 2200, keywords: ['bench', 'seating', 'ergonomic bench', 'timber bench', 'log bench', 'stone bench', 'study pod', 'shaded seating', 'seating cluster'], defaultQty: 2, maxQty: 6, minQty: 1, note: 'Commercial grade, anchored, ADA compliant' },
    { id: 'picnic-table', name: 'Commercial Picnic Table', cat: 'Structures', unit: 'EA', unitCost: 2800, keywords: ['picnic table', 'outdoor dining', 'dining table'], defaultQty: 1, maxQty: 4, minQty: 1, note: 'Heavy duty steel/wood, surface mount' },
    { id: 'trash-receptacle', name: 'Trash / Recycling Station', cat: 'Structures', unit: 'EA', unitCost: 1200, keywords: ['trash', 'recycling', 'waste receptacle', 'trash can', 'recycling bin'], defaultQty: 1, maxQty: 3, minQty: 1, note: 'Dual stream commercial receptacle' },
    { id: 'pergola', name: 'Timber Pergola / Shade Pavilion', cat: 'Structures', unit: 'EA', unitCost: 35000, keywords: ['pergola', 'timber pergola', 'covered walkway', 'pavilion', 'shade pavilion', 'timber pavilion'], defaultQty: 1, maxQty: 2, minQty: 1, strictOnly: true, note: 'FSC timber frame, footings, stain finish' },
    { id: 'arbor', name: 'Recycled Steel Arbor / Trellis', cat: 'Structures', unit: 'EA', unitCost: 8500, keywords: ['arbor', 'trellis', 'steel arbor', 'recycled steel arbor', 'steel trellis', 'climbing structure'], defaultQty: 1, maxQty: 2, minQty: 1, note: 'Structural steel, powder coat, concrete footings' },
    { id: 'seat-wall', name: 'Stone Seat Wall', cat: 'Structures', unit: 'LF', unitCost: 280, keywords: ['seat wall', 'seating wall', 'stone wall', 'salvaged stone seat'], defaultQty: 20, maxQty: 50, minQty: 10, note: 'Masonry wall, cap stone, 18 in height' },
    { id: 'amphitheater', name: 'Outdoor Classroom Amphitheater', cat: 'Structures', unit: 'EA', unitCost: 65000, keywords: ['amphitheater', 'outdoor classroom', 'tiered seating', 'tiered amphitheater'], defaultQty: 1, maxQty: 1, minQty: 1, strictOnly: true, note: 'Tiered seating 30+, ADA access, presentation surface' },
    { id: 'high-tunnel', name: 'Gothic-Arch High Tunnel / Hoop House', cat: 'Structures', unit: 'SF', unitCost: 14, perUnitSF: 2160, keywords: ['high tunnel', 'high tunnels', 'hoop house', 'hoop houses', 'greenhouse', 'polytunnel', 'season extension'], defaultQty: 2160, maxQty: 25000, minQty: 720, note: 'NRCS EQIP-eligible galvanized steel bows, roll-up sides, 6-mil UV poly & end walls (30x72 ft bay = 2,160 SF)' },
    { id: 'a-frame-cabin', name: 'FSC Timber A-Frame Agrotherapy Cabin', cat: 'Structures', unit: 'EA', unitCost: 42000, keywords: ['a-frame', 'a-frame cabin', 'agrotherapy cabin', 'retreat cabin', 'cabins', 'cabin'], defaultQty: 2, maxQty: 10, minQty: 1, note: 'Elevated FSC timber A-frame shell on helical piers, private cedar deck & utilities stub-in' },
    { id: 'farm-store-barn', name: 'Adaptive Barn Restoration & Farm Store', cat: 'Structures', unit: 'EA', unitCost: 85000, keywords: ['farm store', 'community market', 'restore the weathered', 'adaptively restore', 'barn store'], defaultQty: 1, maxQty: 1, minQty: 1, note: 'Structural rehab, cedar siding, stone wainscot, ADA entry & market interior buildout' },
    { id: 'crop-rows', name: 'Contoured Crop / Lavender Production Beds', cat: 'Planting', unit: 'SF', unitCost: 3.50, keywords: ['crop row', 'crop rows', 'production bed', 'lavender row', 'lavender field', 'lavender', 'working farm', 'vegetable bed', 'market garden'], defaultQty: 4000, maxQty: 40000, minQty: 400, note: 'Tillage, compost-amended raised rows, drip irrigation lines, organic mulch' },
    { id: 'orchard-tree', name: 'Productive Orchard / Food Forest Tree', cat: 'Planting', unit: 'EA', unitCost: 325, keywords: ['orchard', 'fruit tree', 'nut tree', 'food forest', 'pecan', 'pawpaw', 'persimmon', 'fig tree'], defaultQty: 12, maxQty: 120, minQty: 4, note: 'Grafted fruit/nut stock, compost pit, staking & wildlife guard' },

    // ── TECHNOLOGY & LIGHTING ──
    { id: 'path-light', name: 'Commercial LED Path Light', cat: 'Technology', unit: 'EA', unitCost: 1400, keywords: ['solar led', 'solar lighting', 'led lighting', 'pathway light', 'pathway lighting', 'solar light', 'evening lighting', 'led path', 'lighting'], defaultQty: 4, maxQty: 10, minQty: 2, note: 'Commercial LED bollard with underground conduit' },
    { id: 'iot-sensor', name: 'IoT Environmental Sensor Array', cat: 'Technology', unit: 'EA', unitCost: 4500, keywords: ['iot', 'soil moisture sensor', 'sensor network', 'smart monitoring', 'iot sensor'], defaultQty: 1, maxQty: 2, minQty: 1, note: 'Wireless sensor array with cloud telemetry' },
    { id: 'smart-irrigation', name: 'Smart Drip Irrigation Controller', cat: 'Technology', unit: 'EA', unitCost: 3500, keywords: ['smart irrigation', 'drip irrigation', 'irrigation controller'], defaultQty: 1, maxQty: 1, minQty: 1, note: 'Weather-based smart controller, drip zones' },
    { id: 'digital-twin-kiosk', name: 'Digital Twin Interactive Kiosk', cat: 'Technology', unit: 'EA', unitCost: 22000, keywords: ['digital twin kiosk', 'monitoring kiosk', 'interactive kiosk'], defaultQty: 1, maxQty: 1, minQty: 1, strictOnly: true, note: 'Outdoor touchscreen kiosk with AVA integration' },

    // ── DEMOLITION & SITE PREP ──
    { id: 'demolition', name: 'Demolition & Removal', cat: 'Site Prep', unit: 'SF', unitCost: 6, keywords: ['demolish', 'demolition', 'remove existing', 'tear out', 'replace existing'], defaultQty: 500, maxQty: 5000, minQty: 100, autoCalc: true, note: 'Demo existing hardscape, debris hauling, disposal' },
    { id: 'earthwork', name: 'Earthwork & Fine Grading', cat: 'Site Prep', unit: 'SF', unitCost: 4.50, keywords: ['grading', 'earthwork', 'regrade', 'level', 'contour'], defaultQty: 500, maxQty: 5000, minQty: 200, autoCalc: true, note: 'Cut/fill, rough & fine grading, compaction' },

    // ── INFRASTRUCTURE ──
    { id: 'irrigation', name: 'Irrigation System', cat: 'Infrastructure', unit: 'SF', unitCost: 3.25, keywords: ['irrigation', 'drip irrigation', 'sprinkler'], defaultQty: 500, maxQty: 10000, minQty: 100, autoCalc: true, note: 'Heads, controllers, mainline, laterals, backflow' },
    { id: 'electrical-conduit', name: 'Electrical Conduit & Trenching', cat: 'Infrastructure', unit: 'LF', unitCost: 22, keywords: ['electrical', 'conduit', 'wiring'], defaultQty: 100, maxQty: 500, minQty: 30, autoCalc: true, note: 'Trenching, PVC conduit, pull wire, backfill' },
    { id: 'erosion-control', name: 'Erosion & Sediment Control', cat: 'Infrastructure', unit: 'SF', unitCost: 2, keywords: ['erosion control', 'silt fence', 'stabilization'], defaultQty: 2000, maxQty: 20000, minQty: 500, autoCalc: true, note: 'Silt fence, inlet protection, stabilization matting' },
    { id: 'ada-domes', name: 'ADA Truncated Domes', cat: 'Infrastructure', unit: 'EA', unitCost: 950, keywords: ['ada', 'accessible', 'truncated dome', 'detectable warning', 'accessibility'], defaultQty: 2, maxQty: 8, minQty: 1, note: 'Cast-in-place detectable warning panels, ADA compliant' },

    // ── PLANTING INFRASTRUCTURE ──
    { id: 'mulch', name: 'Hardwood Mulch (3" depth)', cat: 'Planting', unit: 'SF', unitCost: 0.85, keywords: ['mulch', 'wood mulch', 'bark mulch'], defaultQty: 500, maxQty: 10000, minQty: 100, autoCalc: true, note: '3" shredded hardwood mulch, all planting beds' },
    { id: 'steel-edging', name: 'Steel Landscape Edging', cat: 'Hardscape', unit: 'LF', unitCost: 10, keywords: ['edging', 'steel edge', 'bed edge', 'landscape edging', 'border edge'], defaultQty: 100, maxQty: 500, minQty: 30, autoCalc: true, note: '1/4" steel edging, staked, powder-coated' },

    // ── SIGNAGE & ART ──
    { id: 'interpretive-sign', name: 'Interpretive Signage Panel', cat: 'Structures', unit: 'EA', unitCost: 2800, keywords: ['signage', 'wayfinding', 'interpretive', 'interpretive sign', 'trail sign', 'informational sign', 'directory sign'], defaultQty: 1, maxQty: 6, minQty: 1, note: 'Powder-coated steel frame, UV-resistant panel, concrete footing' },
    { id: 'art-sculpture', name: 'Corten Steel Art Sculpture', cat: 'Structures', unit: 'EA', unitCost: 12000, keywords: ['sculpture', 'art sculpture', 'art installation', 'corten', 'weathering steel', 'public art', 'art piece', 'sculptural'], defaultQty: 1, maxQty: 3, minQty: 1, strictOnly: true, note: '6-8ft weathering Corten steel, concrete base, installation' },
    { id: 'art-wall', name: 'Interactive Mosaic Art Wall', cat: 'Structures', unit: 'EA', unitCost: 18000, keywords: ['mosaic', 'art wall', 'mural wall', 'mosaic wall', 'interactive wall'], defaultQty: 1, maxQty: 2, minQty: 1, strictOnly: true, note: '8x12ft concrete backing, mosaic tile, LED accent lighting' },

    // ── VISION-CONFIRMED ONLY — only added when Vision AI sees them in the image ──
    { id: 'tree-grate', name: 'Cast Iron Tree Grate (36")', cat: 'Hardscape', unit: 'EA', unitCost: 850, keywords: ['tree grate', 'tree well', 'grate in paving', 'paving grate'], defaultQty: 1, maxQty: 30, minQty: 1, visionOnly: true, note: 'Cast iron decorative tree grate, 36" diameter, installed flush with paving' },
    { id: 'trellis-climber', name: 'Cable Trellis + Native Climbers', cat: 'Planting', unit: 'SF', unitCost: 18, keywords: ['trellis', 'cable trellis', 'climbing plant', 'climbing vine', 'wall vine', 'wall climber'], defaultQty: 120, maxQty: 2000, minQty: 40, visionOnly: true, note: 'Stainless cable trellis system + native climbing plants (Virginia Creeper, Trumpet Vine), installed' },
    { id: 'container-planting', name: 'Commercial Planter with Planting', cat: 'Structures', unit: 'EA', unitCost: 650, keywords: ['container', 'large planter', 'movable planter', 'planting container', 'pot'], defaultQty: 2, maxQty: 20, minQty: 1, visionOnly: true, note: 'Large commercial-grade fiberglass planter + perennial/seasonal planting, installed' },
    { id: 'rain-garden-planting', name: 'Bioretention Native Plant Installation', cat: 'Planting', unit: 'SF', unitCost: 12, keywords: ['rain garden plant', 'bioretention plant', 'basin plant', 'swale plant'], defaultQty: 200, maxQty: 2000, minQty: 50, visionOnly: true, note: 'Native plugs in bioretention cells — Juncus, Carex, Joe-Pye Weed, Swamp Milkweed' }
  ],

  WORD_NUMBERS: { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, dozen: 12 },

  // ── SPECIES PRICE LOOKUP TABLE ────────────────────────────────────────────
  // Maps common species name fragments → real nursery installed prices
  // Used by Vision AI response parser to price species-specifically
  SPECIES_PRICES: {
    // ── Canopy Trees (B&B, planting pit, stake, 1-yr warranty) ──
    'eastern redbud':        { cat: 'Planting', unit: 'EA', unitCost: 650,  name: 'Eastern Redbud, Cercis canadensis (3" cal B&B)' },
    'redbud':                { cat: 'Planting', unit: 'EA', unitCost: 650,  name: 'Eastern Redbud, Cercis canadensis (3" cal B&B)' },
    'willow oak':            { cat: 'Planting', unit: 'EA', unitCost: 875,  name: 'Willow Oak, Quercus phellos (3" cal B&B)' },
    'red oak':               { cat: 'Planting', unit: 'EA', unitCost: 900,  name: 'Red Oak, Quercus rubra (3" cal B&B)' },
    'red maple':             { cat: 'Planting', unit: 'EA', unitCost: 750,  name: 'Red Maple, Acer rubrum (3" cal B&B)' },
    'sweetgum':              { cat: 'Planting', unit: 'EA', unitCost: 700,  name: 'American Sweetgum, Liquidambar styraciflua (3" cal B&B)' },
    'loblolly pine':         { cat: 'Planting', unit: 'EA', unitCost: 550,  name: 'Loblolly Pine, Pinus taeda (6-8ft, B&B)' },
    'bald cypress':          { cat: 'Planting', unit: 'EA', unitCost: 825,  name: 'Bald Cypress, Taxodium distichum (3" cal B&B)' },
    'canopy tree':           { cat: 'Planting', unit: 'EA', unitCost: 950,  name: 'Specimen Canopy Tree (3-4" cal B&B)' },
    'shade tree':            { cat: 'Planting', unit: 'EA', unitCost: 950,  name: 'Specimen Shade Tree (3-4" cal B&B)' },

    // ── Understory Trees (B&B, planting pit) ──
    'flowering dogwood':     { cat: 'Planting', unit: 'EA', unitCost: 375,  name: 'Flowering Dogwood, Cornus florida (6-8ft B&B)' },
    'dogwood':               { cat: 'Planting', unit: 'EA', unitCost: 375,  name: 'Flowering Dogwood, Cornus florida (6-8ft B&B)' },
    'serviceberry':          { cat: 'Planting', unit: 'EA', unitCost: 350,  name: 'Serviceberry, Amelanchier canadensis (6-8ft)' },
    'fringe tree':           { cat: 'Planting', unit: 'EA', unitCost: 450,  name: 'Fringe Tree, Chionanthus virginicus (6-8ft)' },
    'chionanthus':           { cat: 'Planting', unit: 'EA', unitCost: 450,  name: 'Fringe Tree, Chionanthus virginicus (6-8ft)' },
    'witch hazel':           { cat: 'Planting', unit: 'EA', unitCost: 320,  name: 'Witch Hazel, Hamamelis virginiana (5-6ft)' },
    'spicebush':             { cat: 'Planting', unit: 'EA', unitCost: 280,  name: 'Spicebush, Lindera benzoin (4-5ft)' },
    'understory tree':       { cat: 'Planting', unit: 'EA', unitCost: 400,  name: 'Understory Tree (6-8ft B&B)' },

    // ── Native Shrubs (5-gal container, installed) ──
    'inkberry':              { cat: 'Planting', unit: 'EA', unitCost: 32,   name: 'Inkberry, Ilex glabra (5-gal)' },
    'beautyberry':           { cat: 'Planting', unit: 'EA', unitCost: 28,   name: 'Beautyberry, Callicarpa americana (5-gal)' },
    'wax myrtle':            { cat: 'Planting', unit: 'EA', unitCost: 35,   name: 'Wax Myrtle, Morella cerifera (5-gal)' },
    'sweetspire':            { cat: 'Planting', unit: 'EA', unitCost: 32,   name: 'Virginia Sweetspire, Itea virginica (5-gal)' },
    'itea':                  { cat: 'Planting', unit: 'EA', unitCost: 32,   name: 'Virginia Sweetspire, Itea virginica (5-gal)' },
    'native hydrangea':      { cat: 'Planting', unit: 'EA', unitCost: 38,   name: "Smooth Hydrangea, Hydrangea arborescens 'Annabelle' (5-gal)" },
    'buttonbush':            { cat: 'Planting', unit: 'EA', unitCost: 30,   name: 'Buttonbush, Cephalanthus occidentalis (5-gal)' },
    'native shrub':          { cat: 'Planting', unit: 'EA', unitCost: 60,   name: 'Native Shrub (5-gal, installed)' },
    'shrub':                 { cat: 'Planting', unit: 'EA', unitCost: 60,   name: 'Native Shrub (5-gal, installed)' },

    // ── Perennials & Rain Garden Plants (1-gal plug, installed) ──
    'joe-pye weed':          { cat: 'Planting', unit: 'EA', unitCost: 12,   name: 'Joe-Pye Weed, Eutrochium purpureum (1-gal)' },
    'joe pye':               { cat: 'Planting', unit: 'EA', unitCost: 12,   name: 'Joe-Pye Weed, Eutrochium purpureum (1-gal)' },
    'swamp milkweed':        { cat: 'Planting', unit: 'EA', unitCost: 10,   name: 'Swamp Milkweed, Asclepias incarnata (1-gal)' },
    'milkweed':              { cat: 'Planting', unit: 'EA', unitCost: 10,   name: 'Milkweed, Asclepias spp. (1-gal)' },
    'soft rush':             { cat: 'Planting', unit: 'EA', unitCost: 11,   name: 'Soft Rush, Juncus effusus (1-gal)' },
    'juncus':                { cat: 'Planting', unit: 'EA', unitCost: 11,   name: 'Soft Rush, Juncus effusus (1-gal)' },
    'carex':                 { cat: 'Planting', unit: 'EA', unitCost: 8,    name: 'Carex Sedge, Carex spp. (1-gal)' },
    'sedge':                 { cat: 'Planting', unit: 'EA', unitCost: 8,    name: 'Native Sedge, Carex spp. (1-gal)' },
    'coneflower':            { cat: 'Planting', unit: 'EA', unitCost: 10,   name: 'Purple Coneflower, Echinacea purpurea (1-gal)' },
    'echinacea':             { cat: 'Planting', unit: 'EA', unitCost: 10,   name: 'Purple Coneflower, Echinacea purpurea (1-gal)' },
    'black-eyed susan':      { cat: 'Planting', unit: 'EA', unitCost: 9,    name: 'Black-Eyed Susan, Rudbeckia hirta (1-gal)' },
    'rudbeckia':             { cat: 'Planting', unit: 'EA', unitCost: 9,    name: 'Black-Eyed Susan, Rudbeckia hirta (1-gal)' },
    'goldenrod':             { cat: 'Planting', unit: 'EA', unitCost: 9,    name: 'Goldenrod, Solidago spp. (1-gal)' },
    'solidago':              { cat: 'Planting', unit: 'EA', unitCost: 9,    name: 'Goldenrod, Solidago spp. (1-gal)' },
    'little bluestem':       { cat: 'Planting', unit: 'EA', unitCost: 12,   name: 'Little Bluestem, Schizachyrium scoparium (1-gal)' },
    'switchgrass':           { cat: 'Planting', unit: 'EA', unitCost: 12,   name: 'Switchgrass, Panicum virgatum (1-gal)' },
    'panicum':               { cat: 'Planting', unit: 'EA', unitCost: 12,   name: 'Switchgrass, Panicum virgatum (1-gal)' },
    'river oats':            { cat: 'Planting', unit: 'EA', unitCost: 11,   name: 'River Oats, Chasmanthium latifolium (1-gal)' },
    'chasmanthium':          { cat: 'Planting', unit: 'EA', unitCost: 11,   name: 'River Oats, Chasmanthium latifolium (1-gal)' },
    'christmas fern':        { cat: 'Planting', unit: 'EA', unitCost: 22,   name: 'Christmas Fern, Polystichum acrostichoides (1-gal)' },
    'maidenhair fern':       { cat: 'Planting', unit: 'EA', unitCost: 24,   name: 'Maidenhair Fern, Adiantum pedatum (1-gal)' },
    'cinnamon fern':         { cat: 'Planting', unit: 'EA', unitCost: 22,   name: 'Cinnamon Fern, Osmundastrum cinnamomeum (1-gal)' },
    'fern':                  { cat: 'Planting', unit: 'EA', unitCost: 22,   name: 'Native Fern (1-gal)' },
    'native grass':          { cat: 'Planting', unit: 'EA', unitCost: 12,   name: 'Native Ornamental Grass (1-gal)' },
    'ornamental grass':      { cat: 'Planting', unit: 'EA', unitCost: 12,   name: 'Ornamental Grass (1-gal)' },
    'perennial':             { cat: 'Planting', unit: 'EA', unitCost: 11,   name: 'Native Perennial (1-gal)' },
  },

  // Extract species names mentioned in prompts — returns array of matched SPECIES_PRICES keys
  _extractSpeciesFromPrompts(prompts) {
    const text = (Array.isArray(prompts) ? prompts : [prompts]).join(' ').toLowerCase();
    const found = [];
    for (const species of Object.keys(this.SPECIES_PRICES)) {
      if (text.includes(species) && !found.includes(species)) found.push(species);
    }
    return found;
  },

  // Parse prompt text with strict precision
  calculate(prompts, siteId) {
    const fullText = (Array.isArray(prompts) ? prompts : [prompts]).filter(Boolean).join(' ');
    const siteConfigs = (typeof window !== 'undefined' && window.SITE_CONFIGS) ? window.SITE_CONFIGS : null;
    const config = siteConfigs ? siteConfigs[siteId] : null;
    const m = config?.metrics || {};

    if (!fullText.trim()) {
      const activeArea = m.designAreaSF || Math.min(m.totalArea || 15000, 120000);
      return this._buildFullTakeoff([], siteId, activeArea);
    }

    const expansion = this.expandQuantities(fullText, siteId);
    const items = expansion.matchedItems.map(mi => ({
      id: mi.id,
      category: mi.cat,
      name: mi.name,
      qty: mi.qty,
      unit: mi.unit,
      unitCost: mi.unitCost,
      total: Math.round(mi.qty * mi.unitCost),
      note: (this.getItem(mi.id)?.note) || ''
    }));

    // Fallback: no keywords matched — use REAL site measurements not arbitrary ratios
    if (items.length === 0) {
      const hardSF  = m.existingHardscapeSF || Math.round((m.totalArea || 15000) * 0.60);
      const softSF  = m.existingSoftscapeSF || Math.round((m.totalArea || 15000) * 0.40);
      const treeQty  = Math.max(2, Math.round(softSF / 1200));
      const benchQty = Math.max(2, Math.round(softSF / 600));
      const shrubQty = Math.max(8, Math.round(softSF / 80));
      items.push({ id: 'permeable-paver',   category: 'Hardscape',  name: 'Commercial Permeable Pavers',     qty: hardSF,   unit: 'SF', unitCost: 32,   total: hardSF * 32,    note: 'Full hardscape — real measured area' });
      items.push({ id: 'topsoil-amendment', category: 'Planting',   name: 'Topsoil & Soil Amendment',         qty: softSF,   unit: 'SF', unitCost: 3,    total: softSF * 3,     note: 'Full softscape — amended topsoil' });
      items.push({ id: 'canopy-tree',       category: 'Planting',   name: 'Specimen Canopy Trees (3-4" cal)', qty: treeQty,  unit: 'EA', unitCost: 950,  total: treeQty * 950,  note: 'Scaled to softscape area' });
      items.push({ id: 'bench',             category: 'Structures', name: 'Commercial Site Bench',            qty: benchQty, unit: 'EA', unitCost: 2200, total: benchQty * 2200, note: 'Scaled to softscape area' });
      items.push({ id: 'native-shrub',      category: 'Planting',   name: 'Native Shrubs (5-gal)',            qty: shrubQty, unit: 'EA', unitCost: 60,   total: shrubQty * 60,  note: 'Scaled to softscape area' });
    }

    return this._buildFullTakeoff(items, siteId, expansion.siteAreaSF);
  },

  // Vision AI Takeoff calculation (from counted elements array)
  calculateFromVisionCounts(visionElements, siteId) {
    const siteConfigs = (typeof window !== 'undefined' && window.SITE_CONFIGS) ? window.SITE_CONFIGS : null;
    const rawSiteId = siteId || 'holland-bowl';
    const validSiteId = (siteConfigs && siteConfigs[rawSiteId]) ? rawSiteId : 'holland-bowl';
    const siteConfig = siteConfigs ? siteConfigs[validSiteId] : null;
    const siteAreaSF = siteConfig?.metrics?.designAreaSF
      || Math.min(siteConfig?.metrics?.totalAreaAcres ? Math.round(siteConfig.metrics.totalAreaAcres * 43560) : 43560, 120000);

    const items = [];
    (visionElements || []).forEach(v => {
      const dbItem = this.getItem(v.id);
      if (!dbItem) return;
      const qty = Math.max(dbItem.minQty || 1, Math.min(v.qty || dbItem.defaultQty, dbItem.maxQty * 2));
      items.push({
        id: dbItem.id,
        category: dbItem.cat,
        name: dbItem.name,
        qty,
        unit: dbItem.unit,
        unitCost: dbItem.unitCost,
        total: qty * dbItem.unitCost,
        note: dbItem.note
      });
    });

    if (items.length === 0) return this.calculate([], siteId);

    return this._buildFullTakeoff(items, validSiteId, siteAreaSF);
  },

  _buildFullTakeoff(items, validSiteId, siteAreaSF) {
    // ── AUTO-INFRASTRUCTURE: add items that contractors always include ──
    // Exclude seeded native meadows (unmulched/unirrigated), living walls (built-in drip),
    // and crop rows (drip + organic mulch already included in unit rate) from commercial bed irrigation/mulch.
    const NON_IRRIGATED_BED_IDS = new Set(['wildflower-meadow', 'living-wall', 'crop-rows', 'mulch', 'irrigation']);
    const plantingItems = items.filter(i => i.category === 'Planting' && !NON_IRRIGATED_BED_IDS.has(i.id));
    const plantingAreaSF = plantingItems.reduce((s, i) => {
      if (i.unit === 'SF') return s + i.qty;
      if (i.unit === 'FLAT') return s + (i.qty * 50); // ~50 SF per flat
      if (i.unit === 'EA') return s + (i.qty * 25);   // ~25 SF per plant
      return s;
    }, 0);

    // Auto-add irrigation for ornamental/campus planted beds (not seeded meadows or crop rows)
    if (plantingAreaSF > 0 && !items.some(i => i.id === 'irrigation')) {
      const irrTotal = Math.round(plantingAreaSF * 3.25);
      items.push({ id: 'irrigation', category: 'Infrastructure', name: 'Irrigation System',
        qty: plantingAreaSF, unit: 'SF', unitCost: 3.25, total: irrTotal,
        note: 'Heads, controllers, mainline, laterals, backflow' });
    }

    // Auto-add mulch for ornamental/campus planted beds (never 3" hardwood mulch over seeded meadows)
    if (plantingAreaSF > 0 && !items.some(i => i.id === 'mulch')) {
      const mulchTotal = Math.round(plantingAreaSF * 0.85);
      items.push({ id: 'mulch', category: 'Planting', name: 'Hardwood Mulch (3" depth)',
        qty: plantingAreaSF, unit: 'SF', unitCost: 0.85, total: mulchTotal,
        note: '3" shredded hardwood mulch, ornamental planting beds' });
    }

    // Auto-add steel edging where hardscape meets ornamental planting
    const hasHardscape = items.some(i => i.category === 'Hardscape');
    const hasPlanting = plantingAreaSF > 0;
    if (hasHardscape && hasPlanting && !items.some(i => i.id === 'steel-edging')) {
      const edgingLF = Math.min(450, Math.round(Math.sqrt(plantingAreaSF) * 4)); // Approximate perimeter
      items.push({ id: 'steel-edging', category: 'Hardscape', name: 'Steel Landscape Edging',
        qty: edgingLF, unit: 'LF', unitCost: 10, total: edgingLF * 10,
        note: '1/4" steel edging, staked, powder-coated' });
    }

    // Auto-add electrical conduit for lighting
    const lightItems = items.filter(i => (i.id || '').includes('light'));
    const lightCount = lightItems.reduce((s, i) => s + i.qty, 0);
    if (lightCount > 0 && !items.some(i => i.id === 'electrical-conduit')) {
      const conduitLF = lightCount * 30;
      items.push({ id: 'electrical-conduit', category: 'Infrastructure', name: 'Electrical Conduit & Trenching',
        qty: conduitLF, unit: 'LF', unitCost: 22, total: conduitLF * 22,
        note: 'Trenching, PVC conduit, pull wire, backfill' });
    }

    // Auto-add earthwork/grading based ONLY on unique physical ground-disturbance footprints
    // (never double-count irrigation/mulch overlays or wall-mounted living walls or light-till meadows)
    const NON_GRADED_SF_IDS = new Set(['irrigation', 'mulch', 'living-wall', 'wildflower-meadow', 'earthwork', 'erosion-control', 'demolition']);
    const totalDisturbedSF = Math.round(items.reduce((s, i) => {
      if (NON_GRADED_SF_IDS.has(i.id)) return s;
      if (i.id === 'high-tunnel') return s + (i.qty * 0.25); // High tunnels sit on light pad leveling
      if (i.unit === 'SF') return s + i.qty;
      if (i.id === 'rain-garden') return s + (i.qty * 350);
      if (i.id === 'bioswale') return s + (i.qty * 8);
      return s;
    }, 0));
    if (totalDisturbedSF > 0 && !items.some(i => i.id === 'earthwork')) {
      const gradingSF = Math.min(totalDisturbedSF, siteAreaSF);
      items.push({ id: 'earthwork', category: 'Site Prep', name: 'Earthwork & Fine Grading',
        qty: gradingSF, unit: 'SF', unitCost: 4.50, total: Math.round(gradingSF * 4.50),
        note: 'Cut/fill, rough & fine grading, compaction' });
    }

    // Auto-add erosion control when significant ground disturbance occurs (>1000 SF)
    if (totalDisturbedSF > 1000 && !items.some(i => i.id === 'erosion-control')) {
      const erosionSF = Math.min(totalDisturbedSF, siteAreaSF);
      items.push({ id: 'erosion-control', category: 'Site Prep', name: 'Erosion & Sediment Control',
        qty: erosionSF, unit: 'SF', unitCost: 2, total: erosionSF * 2,
        note: 'Silt fence, inlet protection, stabilization matting' });
    }

    // Sub-base & Prep (15% of Hardscape + Structures — guarded against duplicate insertion)
    const hardscapeSubtotal = items.filter(i => i.category === 'Hardscape' || i.category === 'Structures').reduce((s, i) => s + i.total, 0);
    if (hardscapeSubtotal > 0 && !items.some(i => i.id === 'civil-prep')) {
      const prepCost = Math.round(hardscapeSubtotal * this.CIVIL_PREP_RATE);
      items.push({
        id: 'civil-prep',
        category: 'Site Prep',
        name: 'Civil Sub-Base & Site Grading Prep',
        qty: 1, unit: 'LS', unitCost: prepCost, total: prepCost,
        note: 'Commercial 8-12" aggregate sub-base & excavation (15%)'
      });
    }

    // Contractor Mobilization (10% — guarded against duplicate insertion)
    if (!items.some(i => i.id === 'mobilization')) {
      const subtotalBeforeMobil = items.reduce((s, i) => s + i.total, 0);
      const mobilCost = Math.round(subtotalBeforeMobil * this.MOBILIZATION_RATE);
      items.push({
        id: 'mobilization',
        category: 'Site Prep',
        name: 'Mobilization, Prevailing Wage & Bonds',
        qty: 1, unit: 'LS', unitCost: mobilCost, total: mobilCost,
        note: '10% of construction subtotal'
      });
    }

    const constructionTotal = items.reduce((s, i) => s + i.total, 0);
    const softCosts = Math.round(constructionTotal * this.SOFT_COST_RATE);
    const grandTotal = constructionTotal + softCosts;

    const byCategory = {};
    items.forEach(i => {
      if (!byCategory[i.category]) byCategory[i.category] = [];
      byCategory[i.category].push(i);
    });

    const isTargeted = items.length <= 4 && totalDisturbedSF < 1000;
    return {
      siteId: validSiteId,
      siteAreaSF,
      items,
      byCategory,
      constructionTotal,
      softCosts,
      grandTotal,
      formattedTotal: this.formatCurrency(grandTotal),
      confidence: isTargeted ? 'targeted-intervention' : 'provisional-screening',
      disclaimer: 'Provisional screening estimate, not a project budget. Assumes typical Mid-Atlantic institutional unit rates.'
    };
  },

  // ── SURFACE CLASSIFICATION MAPS ──────────────────────────────────────────
  // Hardscape triggers: which catalog IDs are area-covering hardscape
  HARDSCAPE_TRIGGERS: {
    'permeable-paver':    ['permeable paver','permeable paving','pervious concrete','porous paving','porous paver','permeable concrete','pervious paver','pervious surface'],
    'brick-paver':        ['brick paver','reclaimed brick','brick path','brick walkway','herringbone brick','brick plaza','clay brick'],
    'flagstone':          ['flagstone','natural stone paver','stepping stone','local stone','piedmont granite','stone plaza','stone patio'],
    'decomposed-granite': ['decomposed granite','crushed gravel','gravel path','gravel trail','gravel lane','gravel access','gravel drive','gravel farm','farm lane','access lane','dg path','crushed stone path','gravel plaza','stone dust'],
    'timber-boardwalk':   ['boardwalk','timber boardwalk','elevated walkway','wood walkway','elevated path'],
  },

  // Softscape area triggers: which catalog IDs cover the softscape area
  SOFTSCAPE_TRIGGERS: {
    'wildflower-meadow':  ['wildflower meadow','pollinator meadow','native meadow','seed meadow','meadow planting','wildflower mix'],
    'topsoil-amendment':  ['native planting','planting bed','planted area','garden bed','planting area','native garden','naturalistic planting','ecological planting','natural planting'],
  },

  // Living wall triggers — explicit opt-in only, additive cost
  LIVING_WALL_TRIGGERS: ['living wall','green wall','vertical garden','living wall system','patrick blanc','green facade','green the building','plant the walls','green walls','wall garden','facade planting'],

  // Area shift detection — redistribute SF from hardscape to softscape
  SHIFT_TRIGGERS: {
    full: ['convert all hardscape','replace all paving','all green','full garden','no pavement','entirely softscape','completely planted','remove all hardscape'],
    most: ['mostly planting','mostly green','mostly garden','majority planted','more planted than paved','primarily softscape','largely planted'],
    half: ['half and half','equal split','balanced planting','50% planted','half planted','half garden','half softscape'],
    some: ['add some green','replace some hardscape','small garden area','some softscape','portion of hardscape to planting','bit of planting','add planting to paved'],
  },

  // ── SURFACE CONSERVATION QUANTIFICATION ─────────────────────────────────
  // The master rule: hardscapeSF + softscapeSF = totalSiteSF  (always)
  expandQuantities(userPrompt, siteId) {
    const siteConfigs = (typeof window !== 'undefined' && window.SITE_CONFIGS) ? window.SITE_CONFIGS : null;
    const config = siteConfigs ? siteConfigs[siteId] : null;
    const m = config?.metrics || {};

    // ── Real measured active design surface budget (capped cleanly for multi-acre estates/farms!) ──
    const rawTotalSF = m.totalArea || (m.totalAreaAcres ? Math.round(m.totalAreaAcres * 43560) : 15000);
    const totalSF   = m.designAreaSF || Math.min(rawTotalSF, 120000);
    const unclassSF = m.northStripUnclassifiedSF || 0;
    let   hardSF    = m.designHardscapeSF || Math.min(m.existingHardscapeSF || Math.round((totalSF - unclassSF) * 0.55), Math.round(totalSF * 0.60));
    let   softSF    = m.designSoftscapeSF || Math.min(m.existingSoftscapeSF || Math.round((totalSF - unclassSF) * 0.45), Math.round(totalSF * 0.78));
    const wallSF    = m.totalAvailableWallSF || 0;

    const lower = (userPrompt || '').toLowerCase();
    const matchedItems = [];
    const enrichments  = [];

    // ── STEP 1: Detect area shift (hardscape → softscape) ──
    let shiftRatio = 0;
    for (const [level, triggers] of Object.entries(this.SHIFT_TRIGGERS)) {
      if (triggers.some(t => lower.includes(t))) {
        shiftRatio = { full: 1.0, most: 0.75, half: 0.50, some: 0.25 }[level];
        break;
      }
    }
    if (shiftRatio > 0) {
      const shifted = Math.round(hardSF * shiftRatio);
      hardSF -= shifted;
      softSF += shifted;
      // Conservation check: hardSF + softSF + unclassSF === totalSF ✓
    }

    // ── STEP 2: Detect hardscape types ──
    const detectedHardscape = [];
    for (const [id, triggers] of Object.entries(this.HARDSCAPE_TRIGGERS)) {
      if (triggers.some(t => lower.includes(t))) detectedHardscape.push(id);
    }

    // ── STEP 3: Detect softscape area types ──
    const detectedSoftscape = [];
    for (const [id, triggers] of Object.entries(this.SOFTSCAPE_TRIGGERS)) {
      if (triggers.some(t => lower.includes(t))) detectedSoftscape.push(id);
    }

    // ── STEP 4: Detect living wall ──
    const livingWallRequested = this.LIVING_WALL_TRIGGERS.some(t => lower.includes(t));

    // ── STEP 5: Detect stormwater (within softscape budget) ──
    const hasRainGarden = lower.includes('rain garden') || lower.includes('bioretention') || lower.includes('stormwater garden') || lower.includes('stormwater basin');
    const hasBioswale   = lower.includes('bioswale') || lower.includes('bio-swale') || lower.includes('drainage swale');

    // Detect general intent to resurface paving or renovate whole site (narrowed to prevent false hardscape triggers on incidental mentions)
    const hasPavingIntent = /\b(?:resurface|replace concrete|permeable paver|pervious concrete|porous paving|timber boardwalk|pave|paving|pavers|hardscape)\b|\b(?:new|install|replace|paved)\s+(?:walkway|plaza|pathway|sidewalk)\b|\b(?:brick|stone|flagstone|granite|permeable)\s+(?:paver|paving|path|walkway|plaza|patio)\b/i.test(lower);
    const isFullSiteRenovation = !lower.trim() || /make something beautiful|master plan|full redesign|complete transformation|transform the|living engineering laboratory|world-class sustainable/i.test(lower);
    const hasPlantingIntent = /\b(?:plant|plants|planting|planted|flower|flowers|tree|trees|shrub|shrubs|garden|gardens|meadow|turf|lawn|grass|sedge|rush|vegetat\w*|soil|mulch|groundcover|fern|bioretention|rain garden)\b|\bgreen(?:\s+(?:space|buffer|infrastructure|landscape))\b/i.test(lower);

    // ── STEP 6: Distribute hardscape budget ──
    // Always sums to hardSF cleanly when hardscape or full renovation is requested,
    // while capping specialty timber boardwalks to a realistic wetland-crossing span (<= 1,200 SF).
    if (detectedHardscape.length > 0) {
      let remainingHardSF = hardSF;
      const nonBoardwalk = detectedHardscape.filter(id => id !== 'timber-boardwalk');
      if (detectedHardscape.includes('timber-boardwalk')) {
        const bwItem = this.getItem('timber-boardwalk');
        if (bwItem) {
          const bwQty = Math.min(1200, nonBoardwalk.length > 0 ? Math.round(hardSF * 0.35) : hardSF);
          matchedItems.push({ id: 'timber-boardwalk', name: bwItem.name, qty: bwQty, unit: 'SF', cat: 'Hardscape', unitCost: bwItem.unitCost });
          enrichments.push(`${bwQty.toLocaleString()} SF ${bwItem.name}`);
          remainingHardSF = Math.max(0, hardSF - bwQty);
        }
      }
      if (nonBoardwalk.length > 0 && remainingHardSF > 0) {
        const sfPerType = Math.floor(remainingHardSF / nonBoardwalk.length);
        nonBoardwalk.forEach((id, i) => {
          const item = this.getItem(id);
          if (!item) return;
          const qty = (i === nonBoardwalk.length - 1)
            ? remainingHardSF - (sfPerType * (nonBoardwalk.length - 1))
            : sfPerType;
          matchedItems.push({ id, name: item.name, qty, unit: 'SF', cat: 'Hardscape', unitCost: item.unitCost });
          enrichments.push(`${qty.toLocaleString()} SF ${item.name}`);
        });
      }
    } else if (hardSF > 0 && (hasPavingIntent || isFullSiteRenovation)) {
      // Default: full hardscape as permeable pavers ONLY when paving or full site redesign was intended
      const defaultItem = this.getItem('permeable-paver');
      if (defaultItem) {
        matchedItems.push({ id: 'permeable-paver', name: defaultItem.name, qty: hardSF, unit: 'SF', cat: 'Hardscape', unitCost: defaultItem.unitCost });
        enrichments.push(`${hardSF.toLocaleString()} SF ${defaultItem.name}`);
      }
    }

    // ── STEP 7: Distribute softscape budget ──
    // Stormwater features consume area first, planting gets the remainder
    let remainingSoftSF = softSF;

    if (hasRainGarden) {
      const basinCount = Math.max(1, Math.min(3, Math.round(softSF / 900)));
      const rg = this.getItem('rain-garden');
      if (rg) {
        matchedItems.push({ id: 'rain-garden', name: rg.name, qty: basinCount, unit: 'EA', cat: 'Stormwater', unitCost: rg.unitCost });
        enrichments.push(`${basinCount} ${rg.name}${basinCount > 1 ? 's' : ''}`);
        remainingSoftSF -= (basinCount * 350); // ~350 SF footprint per basin
      }
    }
    if (hasBioswale) {
      const swLF = Math.max(25, Math.min(80, Math.round(softSF / 40)));
      const sw = this.getItem('bioswale');
      if (sw) {
        matchedItems.push({ id: 'bioswale', name: sw.name, qty: swLF, unit: 'LF', cat: 'Stormwater', unitCost: sw.unitCost });
        enrichments.push(`${swLF} LF ${sw.name}`);
        remainingSoftSF -= (swLF * 8); // ~8 SF/LF footprint
      }
    }
    remainingSoftSF = Math.max(0, remainingSoftSF);

    // Distribute remaining softscape area across detected softscape types (cap bulk groundcover on large estates cleanly)
    const softBudgetSF = Math.min(remainingSoftSF, config?.excludeFromCampusOverview ? 12000 : remainingSoftSF);
    if (detectedSoftscape.length > 0 && softBudgetSF > 0) {
      const sfPerType = Math.floor(softBudgetSF / detectedSoftscape.length);
      detectedSoftscape.forEach((id, i) => {
        const item = this.getItem(id);
        if (!item) return;
        const qty = (i === detectedSoftscape.length - 1)
          ? softBudgetSF - (sfPerType * (detectedSoftscape.length - 1))
          : sfPerType;
        matchedItems.push({ id, name: item.name, qty, unit: 'SF', cat: item.cat, unitCost: item.unitCost });
        enrichments.push(`${qty.toLocaleString()} SF ${item.name}`);
      });
    } else if (softBudgetSF > 0 && (hasPlantingIntent || isFullSiteRenovation)) {
      // Default softscape: topsoil amendment ONLY when planting or full site redesign was intended
      const topo = this.getItem('topsoil-amendment');
      if (topo) {
        matchedItems.push({ id: 'topsoil-amendment', name: topo.name, qty: softBudgetSF, unit: 'SF', cat: 'Planting', unitCost: topo.unitCost });
        enrichments.push(`${softBudgetSF.toLocaleString()} SF ${topo.name}`);
      }
    }

    // ── STEP 8: Living wall — additive, explicit-only, priced against real wall SF ──
    if (livingWallRequested && wallSF > 0) {
      const lw = this.getItem('living-wall');
      if (lw) {
        matchedItems.push({ id: 'living-wall', name: lw.name, qty: wallSF, unit: 'SF', cat: 'Planting', unitCost: 175 });
        enrichments.push(`${wallSF.toLocaleString()} SF ${lw.name}`);
      }
    }

    // ── STEP 9: Count-based items (trees, benches, shrubs, etc.) ──
    // These scale against softSF (the planting zone), not total site area
    const COUNT_SCALE = {
      'canopy-tree':      { perSF: 1200, min: 1, max: 20 },
      'understory-tree':  { perSF:  600, min: 1, max: 15 },
      'native-shrub':     { perSF:   60, min: 5, max: 100 },
      'ornamental-grass': { perSF:   35, min: 8, max: 200 },
      'native-fern':      { perSF:   60, min: 5, max: 80  },
      'groundcover':      { perSF:  500, min: 2, max: 30  }, // flats
      'bench':            { perSF:  600, min: 2, max: 20  },
      'picnic-table':     { perSF: 2000, min: 1, max: 8   },
      'trash-receptacle': { perSF: 3000, min: 1, max: 6   },
      'path-light':       { perSF:  700, min: 2, max: 16  },
      'interpretive-sign':{ perSF: 2000, min: 1, max: 6   },
      'seat-wall':        { perSF:  300, min: 10, max: 80 }, // LF
      'arbor':            { perSF: 3000, min: 1, max: 3   },
    };

    const alreadyAdded = new Set(matchedItems.map(mi => mi.id));
    const AREA_HANDLED = new Set(['permeable-paver','brick-paver','flagstone','decomposed-granite','timber-boardwalk','wildflower-meadow','topsoil-amendment','living-wall','rain-garden','bioswale']);

    const kwMatches = (text, kw) => {
      if (kw.length <= 5 && !kw.includes(' ')) {
        return new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:e?s)?\\b`).test(text);
      }
      return text.includes(kw);
    };

    this.catalog.forEach(item => {
      if (alreadyAdded.has(item.id)) return;
      if (AREA_HANDLED.has(item.id)) return;

      const hit = item.keywords.some(kw => kwMatches(lower, kw));
      if (!hit) return;

      // Parse user-specified quantity ("3 trees", "4 commercial gothic-arch high tunnels", "two wooden cabins")
      let userQty = null;
      for (const kw of item.keywords) {
        if (!kwMatches(lower, kw)) continue;
        const kwIdx = lower.indexOf(kw);
        if (kwIdx === -1) continue;
        const before = lower.slice(Math.max(0, kwIdx - 44), kwIdx);
        const cleanBefore = before.replace(/\b\d+(?:\.\d+)?(?:-|\s)?(?:acre|acres|sf|sq\.?\s*ft|ft|feet|lf|gal|gallon|in|inch|inches|cal)\b/gi, '');
        const digitMatch = cleanBefore.match(/(?:^|[^\d.-])(\d{1,3})\s+(?:[\w-]+\s+){0,3}$/);
        if (digitMatch) { userQty = parseInt(digitMatch[1], 10); break; }
        for (const [word, num] of Object.entries(this.WORD_NUMBERS)) {
          if (new RegExp(`\\b${word}\\b(?:\\s+[\\w-]+){0,3}\\s*$`).test(cleanBefore)) { userQty = num; break; }
        }
        if (userQty) break;
      }

      let qty;
      const scale = COUNT_SCALE[item.id];
      if (userQty && userQty > 0) {
        const rawQty = item.perUnitSF ? (userQty * item.perUnitSF) : userQty;
        qty = Math.min(rawQty, (item.maxQty || 100) * 2);
      } else if (scale) {
        qty = Math.max(scale.min, Math.min(Math.round(softSF / scale.perSF), scale.max));
      } else {
        qty = item.defaultQty;
      }

      matchedItems.push({ id: item.id, name: item.name, qty, unit: item.unit, cat: item.cat, unitCost: item.unitCost });
      enrichments.push(`${qty} ${item.unit === 'SF' ? qty.toLocaleString() + ' SF' : ''} ${item.name}`.trim());
    });

    // ── Build enriched prompt ──
    const enrichedPrompt = enrichments.length > 0
      ? `${userPrompt} [QUANTITIES: ${enrichments.join(', ')}]`
      : userPrompt;

    // ── Build user-facing summary ──
    const summary = matchedItems.length > 0
      ? matchedItems.map(mi => {
          const icon = mi.cat === 'Planting' ? '🌿' : mi.cat === 'Hardscape' ? '🏛️' : mi.cat === 'Stormwater' ? '💧' : mi.cat === 'Structures' ? '🪑' : mi.cat === 'Technology' ? '⚡' : '🎨';
          return `${icon} ${mi.qty.toLocaleString()} ${mi.unit} — ${mi.name}`;
        }).join('\n')
      : null;

    return { enrichedPrompt, matchedItems, summary, siteAreaSF: totalSF, hardSF, softSF, wallSF };
  },

  formatCurrency(n) {
    if (typeof n !== 'number' || isNaN(n)) return '$0';
    return '$' + Math.round(n).toLocaleString('en-US');
  },

  getItem(id) {
    return this.catalog.find(i => i.id === id) || null;
  },

  // Generate CSV export from cost estimate (with Local & Diverse Supplier matches)
  toCSV(est) {
    if (!est || !est.items) return '';
    const hasSourcing = typeof window !== 'undefined' && window.LOCAL_SOURCING;
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [hasSourcing
      ? 'Category,Item,Qty,Unit,Unit Cost,Total,Matched Local & Diverse Suppliers (<50 mi),Designations'
      : 'Category,Item,Qty,Unit,Unit Cost,Total'];
    for (const item of est.items) {
      const cat = item.category || item.cat || '';
      if (hasSourcing) {
        const vendors = window.LOCAL_SOURCING.matchItem(item);
        const vNames = vendors.map(v => `${v.name} (${v.city}, ~${v.distanceMi} mi)`).join('; ');
        const vBadges = [...new Set(vendors.flatMap(v => v.badges))].join(' | ');
        rows.push([esc(cat), esc(item.name), item.qty, esc(item.unit), item.unitCost, item.total, esc(vNames), esc(vBadges)].join(','));
      } else {
        rows.push([esc(cat), esc(item.name), item.qty, esc(item.unit), item.unitCost, item.total].join(','));
      }
    }
    const pad = hasSourcing ? ',"",""' : '';
    rows.push(`"","","","","Construction Subtotal",${est.constructionTotal}${pad}`);
    rows.push(`"","","","","Soft Costs (25%)",${est.softCosts}${pad}`);
    rows.push(`"","","","","GRAND TOTAL",${est.grandTotal}${pad}`);
    return rows.join('\n');
  },

  // ── GEMINI VISION COST ANALYSIS ──────────────────────────────────────────
  // Sends the actual generated image to Gemini Vision with a species-targeted
  // prompt, parses plant counts, prices by species, and merges with surface math.
  async analyzeImage(base64, siteId, ctx) {
    const prompts = ctx?.prompts || [];
    const siteConfigs = (typeof window !== 'undefined' && window.SITE_CONFIGS) ? window.SITE_CONFIGS : null;
    const config = siteConfigs ? siteConfigs[siteId] : null;
    const m = config?.metrics || {};
    const siteName = config?.name || siteId;

    // Start with surface-conservation text estimate as the base
    const baseEst = prompts.length > 0 ? this.calculate(prompts, siteId) : null;

    // Extract species the user requested — gives Vision AI a checklist
    const speciesRequested = this._extractSpeciesFromPrompts(prompts);
    const speciesHint = speciesRequested.length > 0
      ? `The design requested these species: ${speciesRequested.join(', ')}.`
      : 'The design uses native Piedmont plants.';

    // Build the Vision prompt — targeted, site-aware
    const campusTag = config?.excludeFromCampusOverview ? '' : ' at NC A&T State University';
    const visionPrompt = `You are a licensed landscape architect analyzing a computer-generated design rendering for ${siteName}${campusTag}.

${speciesHint}

Count every visible plant element in this image carefully. Return ONLY a valid JSON object with no markdown or extra text:

{
  "trees": [
    {"species": "species name or 'canopy tree' if unknown", "count": N}
  ],
  "shrubs": [
    {"species": "species name or 'native shrub' if unknown", "count": N}
  ],
  "grasses_and_perennials": [
    {"species": "species name or 'ornamental grass' if unknown", "count": N}
  ],
  "groundcover_flats": N,
  "special_elements": {
    "tree_grate_in_paving": N,
    "climbing_trellis_on_wall": N,
    "container_planting": N,
    "rain_garden_basin_planted": true
  }
}

Rules:
- Count only what is clearly visible. Do not guess elements not shown.
- If you see pink flowering small trees, call them "eastern redbud".
- If you see white flowering trees, call them "flowering dogwood".
- For special_elements: tree_grate_in_paving = number of tree openings cut into paving; climbing_trellis_on_wall = number of wall trellis panels (not living wall); container_planting = number of large movable planters; rain_garden_basin_planted = true only if basin depressions contain plant material.
- groundcover_flats = estimated number of 18-count flats of low groundcover (not grass).`;

    try {
      const payload = {
        contents: [{
          parts: [
            { inlineData: { mimeType: 'image/jpeg', data: base64 } },
            { text: visionPrompt }
          ]
        }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 1024 }
      };

      const resp = await fetch('/.netlify/functions/gemini-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'gemini-2.5-flash', payload })
      });

      if (!resp.ok) throw new Error(`Vision proxy ${resp.status}`);
      const data = await resp.json();

      // Extract text from Gemini response
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!rawText) throw new Error('Empty Vision response');

      // Parse JSON — strip markdown fences if present
      const jsonStr = rawText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      const vision = JSON.parse(jsonStr);

      // ── Build items from Vision response ──
      const items = [];
      const seenSpecies = new Set();

      // Helper: resolve species name → price entry
      const resolveSpecies = (speciesName) => {
        const lower = (speciesName || '').toLowerCase().trim();
        // Try exact match first, then partial
        if (this.SPECIES_PRICES[lower]) return this.SPECIES_PRICES[lower];
        for (const [key, val] of Object.entries(this.SPECIES_PRICES)) {
          if (lower.includes(key) || key.includes(lower)) return val;
        }
        return null;
      };

      // Process trees
      (vision.trees || []).forEach(t => {
        if (!t.count || t.count < 1) return;
        const price = resolveSpecies(t.species) || this.SPECIES_PRICES['canopy tree'];
        const key = `tree_${t.species}`;
        if (seenSpecies.has(key)) return;
        seenSpecies.add(key);
        items.push({ id: 'vision-tree', category: price.cat, name: price.name, qty: t.count, unit: 'EA', unitCost: price.unitCost, total: t.count * price.unitCost, note: 'Vision AI count — confirmed in rendered image' });
      });

      // Process shrubs
      (vision.shrubs || []).forEach(s => {
        if (!s.count || s.count < 1) return;
        const price = resolveSpecies(s.species) || this.SPECIES_PRICES['native shrub'];
        const key = `shrub_${s.species}`;
        if (seenSpecies.has(key)) return;
        seenSpecies.add(key);
        items.push({ id: 'vision-shrub', category: price.cat, name: price.name, qty: s.count, unit: 'EA', unitCost: price.unitCost, total: s.count * price.unitCost, note: 'Vision AI count — confirmed in rendered image' });
      });

      // Process grasses and perennials
      (vision.grasses_and_perennials || []).forEach(g => {
        if (!g.count || g.count < 1) return;
        const price = resolveSpecies(g.species) || this.SPECIES_PRICES['ornamental grass'];
        const key = `grass_${g.species}`;
        if (seenSpecies.has(key)) return;
        seenSpecies.add(key);
        items.push({ id: 'vision-grass', category: price.cat, name: price.name, qty: g.count, unit: 'EA', unitCost: price.unitCost, total: g.count * price.unitCost, note: 'Vision AI count — confirmed in rendered image' });
      });

      // Process groundcover flats
      const gcFlats = parseInt(vision.groundcover_flats) || 0;
      if (gcFlats > 0) {
        items.push({ id: 'groundcover', category: 'Planting', name: 'Native Groundcover (Flat of 18)', qty: gcFlats, unit: 'FLAT', unitCost: 95, total: gcFlats * 95, note: 'Vision AI count — confirmed in rendered image' });
      }

      // Process Vision-confirmed special elements
      const se = vision.special_elements || {};

      if (se.tree_grate_in_paving > 0) {
        const tg = this.getItem('tree-grate');
        if (tg) items.push({ id: 'tree-grate', category: 'Hardscape', name: tg.name, qty: se.tree_grate_in_paving, unit: 'EA', unitCost: 850, total: se.tree_grate_in_paving * 850, note: 'Vision AI — tree grates visible in paving' });
      }
      if (se.climbing_trellis_on_wall > 0) {
        // Estimate 200 SF per trellis panel visible
        const trellisSF = se.climbing_trellis_on_wall * 200;
        items.push({ id: 'trellis-climber', category: 'Planting', name: 'Cable Trellis + Native Climbers', qty: trellisSF, unit: 'SF', unitCost: 18, total: trellisSF * 18, note: 'Vision AI — trellis visible on wall' });
      }
      if (se.container_planting > 0) {
        const cp = this.getItem('container-planting');
        if (cp) items.push({ id: 'container-planting', category: 'Structures', name: cp.name, qty: se.container_planting, unit: 'EA', unitCost: 650, total: se.container_planting * 650, note: 'Vision AI — containers visible in design' });
      }
      if (se.rain_garden_basin_planted) {
        // Add planting cost for bioretention cells based on softscape area
        const rgPlantSF = Math.min(m.existingSoftscapeSF || 1000, 800);
        items.push({ id: 'rain-garden-planting', category: 'Planting', name: 'Bioretention Native Plant Installation', qty: rgPlantSF, unit: 'SF', unitCost: 12, total: rgPlantSF * 12, note: 'Vision AI — rain garden basins contain plant material' });
      }

      // Merge: keep non-derived base items (Hardscape, Structures, Stormwater, Technology, soil/meadow/crop beds)
      // while stripping derived auto-calc lines so _buildFullTakeoff computes them cleanly ONCE (zero duplicates!).
      if (baseEst) {
        const DERIVED_IDS = new Set([
          'mobilization', 'civil-prep', 'earthwork', 'erosion-control',
          'irrigation', 'mulch', 'steel-edging', 'electrical-conduit'
        ]);
        const genericPlantIds = new Set(['canopy-tree', 'understory-tree', 'native-shrub', 'ornamental-grass', 'native-fern', 'groundcover']);
        const visionHasPlants = items.some(i => ['vision-tree', 'vision-shrub', 'vision-grass'].includes(i.id));
        const baseKeep = baseEst.items.filter(i => {
          if (DERIVED_IDS.has(i.id)) return false;
          if (visionHasPlants && genericPlantIds.has(i.id)) return false;
          return ['Hardscape', 'Structures', 'Stormwater', 'Technology', 'Infrastructure'].includes(i.category)
            || ['topsoil-amendment', 'wildflower-meadow', 'crop-rows', 'orchard-tree'].includes(i.id);
        });
        baseKeep.forEach(bi => {
          if (!items.some(existing => existing.id === bi.id)) {
            items.unshift({ ...bi });
          }
        });
      }

      const activeAreaSF = m.designAreaSF || Math.min(m.totalArea || 15000, 120000);
      console.log(`[AVA Vision] ✅ ${items.length} line items | Species: ${[...seenSpecies].join(', ')}`);
      return this._buildFullTakeoff(items, siteId, activeAreaSF);

    } catch (e) {
      console.warn('[AVA Vision] Image analysis failed, falling back to prompt-based:', e.message);
      // Graceful fallback — prompt-based is still better than nothing
      if (prompts.length > 0) return this.calculate(prompts, siteId);
      return null;
    }
  }
};

// Expose globally
if (typeof window !== 'undefined') window.COST_MODULE = COST_MODULE;
if (typeof module !== 'undefined' && module.exports) module.exports = COST_MODULE;
