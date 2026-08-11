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
    { id: 'decomposed-granite', name: 'Decomposed Granite Path', cat: 'Hardscape', unit: 'SF', unitCost: 8, keywords: ['decomposed granite', 'gravel path', 'dg path', 'natural path', 'wood chip path'], defaultQty: 250, maxQty: 500, minQty: 100, note: 'Stabilized DG, 4" compacted depth' },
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
    { id: 'ornamental-grass', name: 'Native Grasses & Sedges', cat: 'Planting', unit: 'EA', unitCost: 20, keywords: ['native grass', 'ornamental grass', 'carex', 'sedge', 'festuca', 'panicum', 'switchgrass', 'rush'], defaultQty: 25, maxQty: 60, minQty: 10, note: '1-gal container, 18-24 in o.c.' },
    { id: 'groundcover', name: 'Native Groundcover (Flat of 18)', cat: 'Planting', unit: 'FLAT', unitCost: 95, keywords: ['groundcover', 'ground cover', 'wild ginger', 'pachysandra', 'partridge berry', 'foamflower', 'creeping phlox'], defaultQty: 5, maxQty: 15, minQty: 2, note: '18-count flat, 12 in o.c.' },
    { id: 'wildflower-meadow', name: 'Pollinator Meadow Mix', cat: 'Planting', unit: 'SF', unitCost: 4, keywords: ['wildflower', 'pollinator meadow', 'pollinator', 'meadow', 'native wildflower', 'black-eyed susan', 'purple coneflower', 'goldenrod', 'milkweed'], defaultQty: 250, maxQty: 600, minQty: 80, note: 'Seed mix + plugs, site prep, 3-yr establishment' },
    { id: 'native-fern', name: 'Native Ferns', cat: 'Planting', unit: 'EA', unitCost: 22, keywords: ['fern', 'christmas fern', 'maidenhair fern', 'cinnamon fern', 'wood fern', 'fern grove', 'fern garden'], defaultQty: 12, maxQty: 30, minQty: 5, note: '1-gal container, 18 in o.c.' },
    { id: 'living-wall', name: 'Living Green Wall System', cat: 'Planting', unit: 'SF', unitCost: 140, keywords: ['living wall', 'green wall', 'vertical wall', 'living wall system', 'vertical garden'], defaultQty: 80, maxQty: 200, minQty: 40, strictOnly: true, note: 'Modular panels, drip irrigation, growing media, installation' },
    { id: 'topsoil-amendment', name: 'Topsoil & Soil Amendment', cat: 'Planting', unit: 'SF', unitCost: 3, keywords: ['topsoil', 'soil amendment', 'compost', 'mycorrhizal', 'organic amendment', 'soil health', 'soil remediation'], defaultQty: 300, maxQty: 800, minQty: 100, note: '4" amended topsoil, compost, mycorrhizal inoculant' },

    // ── STRUCTURES & FURNISHINGS ──
    { id: 'bench', name: 'Commercial Site Bench', cat: 'Structures', unit: 'EA', unitCost: 2200, keywords: ['bench', 'seating', 'ergonomic bench', 'timber bench', 'log bench', 'stone bench', 'study pod', 'shaded seating', 'seating cluster'], defaultQty: 2, maxQty: 6, minQty: 1, note: 'Commercial grade, anchored, ADA compliant' },
    { id: 'picnic-table', name: 'Commercial Picnic Table', cat: 'Structures', unit: 'EA', unitCost: 2800, keywords: ['picnic table', 'outdoor dining', 'dining table'], defaultQty: 1, maxQty: 4, minQty: 1, note: 'Heavy duty steel/wood, surface mount' },
    { id: 'trash-receptacle', name: 'Trash / Recycling Station', cat: 'Structures', unit: 'EA', unitCost: 1200, keywords: ['trash', 'recycling', 'waste receptacle', 'trash can', 'recycling bin'], defaultQty: 1, maxQty: 3, minQty: 1, note: 'Dual stream commercial receptacle' },
    { id: 'pergola', name: 'Timber Pergola / Shade Structure', cat: 'Structures', unit: 'EA', unitCost: 35000, keywords: ['pergola', 'timber pergola', 'covered walkway'], defaultQty: 1, maxQty: 2, minQty: 1, strictOnly: true, note: 'FSC timber frame, footings, stain finish' },
    { id: 'arbor', name: 'Recycled Steel Arbor / Trellis', cat: 'Structures', unit: 'EA', unitCost: 8500, keywords: ['arbor', 'trellis', 'steel arbor', 'recycled steel arbor', 'steel trellis', 'climbing structure'], defaultQty: 1, maxQty: 2, minQty: 1, note: 'Structural steel, powder coat, concrete footings' },
    { id: 'seat-wall', name: 'Stone Seat Wall', cat: 'Structures', unit: 'LF', unitCost: 280, keywords: ['seat wall', 'seating wall', 'stone wall', 'salvaged stone seat'], defaultQty: 20, maxQty: 50, minQty: 10, note: 'Masonry wall, cap stone, 18 in height' },
    { id: 'amphitheater', name: 'Outdoor Classroom Amphitheater', cat: 'Structures', unit: 'EA', unitCost: 65000, keywords: ['amphitheater', 'outdoor classroom', 'tiered seating', 'tiered amphitheater'], defaultQty: 1, maxQty: 1, minQty: 1, strictOnly: true, note: 'Tiered seating 30+, ADA access, presentation surface' },

    // ── TECHNOLOGY & LIGHTING ──
    { id: 'path-light', name: 'Commercial LED Path Light', cat: 'Technology', unit: 'EA', unitCost: 1400, keywords: ['solar led', 'solar lighting', 'led lighting', 'pathway light', 'pathway lighting', 'solar light', 'evening lighting', 'led path', 'lighting'], defaultQty: 4, maxQty: 10, minQty: 2, note: 'Commercial LED bollard with underground conduit' },
    { id: 'iot-sensor', name: 'IoT Environmental Sensor Array', cat: 'Technology', unit: 'EA', unitCost: 4500, keywords: ['iot', 'soil moisture sensor', 'sensor network', 'smart monitoring', 'iot sensor'], defaultQty: 1, maxQty: 2, minQty: 1, note: 'Wireless sensor array with cloud telemetry' },
    { id: 'smart-irrigation', name: 'Smart Drip Irrigation Controller', cat: 'Technology', unit: 'EA', unitCost: 3500, keywords: ['smart irrigation', 'drip irrigation', 'irrigation controller'], defaultQty: 1, maxQty: 1, minQty: 1, note: 'Weather-based smart controller, drip zones' },
    { id: 'digital-twin-kiosk', name: 'Digital Twin Interactive Kiosk', cat: 'Technology', unit: 'EA', unitCost: 22000, keywords: ['digital twin kiosk', 'monitoring kiosk', 'interactive kiosk'], defaultQty: 1, maxQty: 1, minQty: 1, strictOnly: true, note: 'Outdoor touchscreen kiosk with AVA integration' },

    // ── DEMOLITION & SITE PREP ──
    { id: 'demolition', name: 'Demolition & Removal', cat: 'Site Prep', unit: 'SF', unitCost: 6, keywords: ['demolish', 'remove existing', 'tear out', 'demo', 'replace existing'], defaultQty: 500, maxQty: 5000, minQty: 100, autoCalc: true, note: 'Demo existing hardscape, debris hauling, disposal' },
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
    { id: 'interpretive-sign', name: 'Interpretive Signage Panel', cat: 'Structures', unit: 'EA', unitCost: 2800, keywords: ['sign', 'signage', 'wayfinding', 'interpretive', 'informational', 'directory'], defaultQty: 1, maxQty: 6, minQty: 1, note: 'Powder-coated steel frame, UV-resistant panel, concrete footing' },
    { id: 'art-sculpture', name: 'Corten Steel Art Sculpture', cat: 'Structures', unit: 'EA', unitCost: 12000, keywords: ['sculpture', 'art sculpture', 'art installation', 'corten', 'weathering steel', 'public art', 'art piece', 'sculptural'], defaultQty: 1, maxQty: 3, minQty: 1, strictOnly: true, note: '6-8ft weathering Corten steel, concrete base, installation' },
    { id: 'art-wall', name: 'Interactive Mosaic Art Wall', cat: 'Structures', unit: 'EA', unitCost: 18000, keywords: ['mosaic', 'art wall', 'mural wall', 'mosaic wall', 'interactive wall'], defaultQty: 1, maxQty: 2, minQty: 1, strictOnly: true, note: '8x12ft concrete backing, mosaic tile, LED accent lighting' }
  ],

  WORD_NUMBERS: { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, dozen: 12 },

  // Parse prompt text with strict precision
  calculate(prompts, siteId) {
    const siteConfigs = (typeof window !== 'undefined' && window.SITE_CONFIGS) ? window.SITE_CONFIGS : null;
    const rawSiteId = siteId || 'holland-bowl';
    const validSiteId = (siteConfigs && siteConfigs[rawSiteId]) ? rawSiteId : 'holland-bowl';
    const siteConfig = siteConfigs ? siteConfigs[validSiteId] : null;
    const siteAreaSF = siteConfig?.metrics?.totalAreaAcres ? Math.round(siteConfig.metrics.totalAreaAcres * 43560) : 43560;

    const fullText = (Array.isArray(prompts) ? prompts : [prompts]).filter(Boolean).join(' ').toLowerCase();
    const items = [];

    this.catalog.forEach(item => {
      // Check keyword hits
      let hits = 0;
      let matchedWin = '';
      item.keywords.forEach(kw => {
        const idx = fullText.indexOf(kw);
        if (idx !== -1) {
          hits++;
          matchedWin = fullText.slice(Math.max(0, idx - 30), Math.min(fullText.length, idx + kw.length + 30));
        }
      });

      if (hits === 0) return;

      // Extract explicit quantity if present
      let qty = item.defaultQty;
      let explicitNum = null;

      const digitMatch = matchedWin.match(/\b(\d{1,3})\s+/);
      if (digitMatch) explicitNum = parseInt(digitMatch[1], 10);

      if (explicitNum === null) {
        for (const [word, num] of Object.entries(this.WORD_NUMBERS)) {
          if (matchedWin.includes(word)) { explicitNum = num; break; }
        }
      }

      if (explicitNum !== null && explicitNum > 0) {
        qty = Math.min(explicitNum, item.maxQty * 2);
      } else {
        qty = item.defaultQty;
      }

      qty = Math.max(item.minQty || 1, Math.min(qty, item.maxQty || 1000));
      const total = qty * item.unitCost;

      items.push({
        id: item.id,
        category: item.cat,
        name: item.name,
        qty,
        unit: item.unit,
        unitCost: item.unitCost,
        total,
        note: item.note
      });
    });

    // Baseline if empty prompt
    if (items.length === 0) {
      items.push({ id: 'canopy-tree', category: 'Planting', name: 'Specimen Canopy Trees (3-4" cal)', qty: 2, unit: 'EA', unitCost: 950, total: 1900, note: 'Specimen trees' });
      items.push({ id: 'bench', category: 'Structures', name: 'Commercial Site Bench', qty: 2, unit: 'EA', unitCost: 2200, total: 4400, note: 'Commercial seating' });
      items.push({ id: 'native-shrub', category: 'Planting', name: 'Native Shrubs (5-gal)', qty: 10, unit: 'EA', unitCost: 60, total: 600, note: 'Planted border' });
    }

    return this._buildFullTakeoff(items, validSiteId, siteAreaSF);
  },

  // Vision AI Takeoff calculation (from counted elements array)
  calculateFromVisionCounts(visionElements, siteId) {
    const siteConfigs = (typeof window !== 'undefined' && window.SITE_CONFIGS) ? window.SITE_CONFIGS : null;
    const rawSiteId = siteId || 'holland-bowl';
    const validSiteId = (siteConfigs && siteConfigs[rawSiteId]) ? rawSiteId : 'holland-bowl';
    const siteConfig = siteConfigs ? siteConfigs[validSiteId] : null;
    const siteAreaSF = siteConfig?.metrics?.totalAreaAcres ? Math.round(siteConfig.metrics.totalAreaAcres * 43560) : 43560;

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
    const plantingItems = items.filter(i => i.category === 'Planting');
    const plantingAreaSF = plantingItems.reduce((s, i) => {
      if (i.unit === 'SF') return s + i.qty;
      if (i.unit === 'FLAT') return s + (i.qty * 50); // ~50 SF per flat
      if (i.unit === 'EA') return s + (i.qty * 25);   // ~25 SF per plant
      return s;
    }, 0);

    // Auto-add irrigation for all planted areas
    if (plantingAreaSF > 0 && !items.some(i => i.id === 'irrigation')) {
      const irrTotal = Math.round(plantingAreaSF * 3.25);
      items.push({ id: 'irrigation', category: 'Infrastructure', name: 'Irrigation System',
        qty: plantingAreaSF, unit: 'SF', unitCost: 3.25, total: irrTotal,
        note: 'Heads, controllers, mainline, laterals, backflow' });
    }

    // Auto-add mulch for all planted areas
    if (plantingAreaSF > 0 && !items.some(i => i.id === 'mulch')) {
      const mulchTotal = Math.round(plantingAreaSF * 0.85);
      items.push({ id: 'mulch', category: 'Planting', name: 'Hardwood Mulch (3" depth)',
        qty: plantingAreaSF, unit: 'SF', unitCost: 0.85, total: mulchTotal,
        note: '3" shredded hardwood mulch, all planting beds' });
    }

    // Auto-add steel edging where hardscape meets planting
    const hasHardscape = items.some(i => i.category === 'Hardscape');
    const hasPlanting = plantingAreaSF > 0;
    if (hasHardscape && hasPlanting && !items.some(i => i.id === 'steel-edging')) {
      const edgingLF = Math.round(Math.sqrt(plantingAreaSF) * 4); // Approximate perimeter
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

    // Auto-add earthwork/grading (always present for institutional projects)
    const totalDisturbedSF = items.reduce((s, i) => {
      if (i.unit === 'SF') return s + i.qty;
      return s;
    }, 0);
    if (totalDisturbedSF > 0 && !items.some(i => i.id === 'earthwork')) {
      const gradingSF = Math.min(totalDisturbedSF, siteAreaSF);
      items.push({ id: 'earthwork', category: 'Site Prep', name: 'Earthwork & Fine Grading',
        qty: gradingSF, unit: 'SF', unitCost: 4.50, total: Math.round(gradingSF * 4.50),
        note: 'Cut/fill, rough & fine grading, compaction' });
    }

    // Auto-add erosion control for larger sites
    if (siteAreaSF > 5000 && !items.some(i => i.id === 'erosion-control')) {
      items.push({ id: 'erosion-control', category: 'Site Prep', name: 'Erosion & Sediment Control',
        qty: siteAreaSF, unit: 'SF', unitCost: 2, total: siteAreaSF * 2,
        note: 'Silt fence, inlet protection, stabilization matting' });
    }

    // Sub-base & Prep (15% of Hardscape + Structures)
    const hardscapeSubtotal = items.filter(i => i.category === 'Hardscape' || i.category === 'Structures').reduce((s, i) => s + i.total, 0);
    if (hardscapeSubtotal > 0) {
      const prepCost = Math.round(hardscapeSubtotal * this.CIVIL_PREP_RATE);
      items.push({
        id: 'civil-prep',
        category: 'Site Prep',
        name: 'Civil Sub-Base & Site Grading Prep',
        qty: 1, unit: 'LS', unitCost: prepCost, total: prepCost,
        note: 'Commercial 8-12" aggregate sub-base & excavation (15%)'
      });
    }

    // Contractor Mobilization (10%)
    const subtotalBeforeMobil = items.reduce((s, i) => s + i.total, 0);
    const mobilCost = Math.round(subtotalBeforeMobil * this.MOBILIZATION_RATE);
    items.push({
      id: 'mobilization',
      category: 'Site Prep',
      name: 'Mobilization, Prevailing Wage & Bonds',
      qty: 1, unit: 'LS', unitCost: mobilCost, total: mobilCost,
      note: '10% of construction subtotal'
    });

    const constructionTotal = items.reduce((s, i) => s + i.total, 0);
    const softCosts = Math.round(constructionTotal * this.SOFT_COST_RATE);
    const grandTotal = constructionTotal + softCosts;

    const byCategory = {};
    items.forEach(i => {
      if (!byCategory[i.category]) byCategory[i.category] = [];
      byCategory[i.category].push(i);
    });

    return {
      siteId: validSiteId,
      siteAreaSF,
      items,
      byCategory,
      constructionTotal,
      softCosts,
      grandTotal,
      formattedTotal: this.formatCurrency(grandTotal)
    };
  },

  // Expand user prompt with site-proportional quantities
  expandQuantities(userPrompt, siteId) {
    const siteConfigs = (typeof window !== 'undefined' && window.SITE_CONFIGS) ? window.SITE_CONFIGS : null;
    const config = siteConfigs ? siteConfigs[siteId] : null;
    const siteAreaSF = config?.metrics?.totalAreaAcres ? Math.round(config.metrics.totalAreaAcres * 43560) : 15000;
    const lower = (userPrompt || '').toLowerCase();

    // Scaling ratios (items per SF of site area)
    const SCALE = {
      'bench':            { perSF: 2500, min: 2, max: 16 },
      'picnic-table':     { perSF: 5000, min: 1, max: 6 },
      'canopy-tree':      { perSF: 2000, min: 2, max: 20 },
      'understory-tree':  { perSF: 3500, min: 1, max: 12 },
      'native-shrub':     { perSF: 400,  min: 6, max: 60 },
      'ornamental-grass': { perSF: 250,  min: 8, max: 80 },
      'groundcover':      { perSF: 1500, min: 2, max: 20 },  // flats
      'native-fern':      { perSF: 600,  min: 4, max: 40 },
      'wildflower-meadow': { perSF: 0.15, min: 100, max: 2000, areaMode: true }, // 15% of site
      'permeable-paver':  { perSF: 0.30, min: 200, max: 8000, areaMode: true },  // 30% of site
      'brick-paver':      { perSF: 0.15, min: 100, max: 4000, areaMode: true },
      'flagstone':        { perSF: 0.10, min: 80, max: 3000, areaMode: true },
      'decomposed-granite': { perSF: 0.12, min: 100, max: 4000, areaMode: true },
      'timber-boardwalk': { perSF: 0.08, min: 60, max: 2000, areaMode: true },
      'bioswale':         { perSF: 200, min: 15, max: 100 },  // LF per catchment SF
      'pathway-light':    { perSF: 1000, min: 4, max: 30 },
      'trash-receptacle':  { perSF: 7500, min: 1, max: 4 },
      'pergola':          { perSF: 15000, min: 1, max: 3 },
    };

    const matchedItems = [];
    const enrichments = [];

    this.catalog.forEach(item => {
      const hit = item.keywords.some(kw => lower.includes(kw));
      if (!hit) return;

      // Check if user already specified a number
      let userQty = null;
      for (const kw of item.keywords) {
        const kwIdx = lower.indexOf(kw);
        if (kwIdx === -1) continue;
        const before = lower.slice(Math.max(0, kwIdx - 20), kwIdx);
        const digitMatch = before.match(/(\d{1,3})\s*$/);
        if (digitMatch) { userQty = parseInt(digitMatch[1], 10); break; }
        for (const [word, num] of Object.entries(this.WORD_NUMBERS)) {
          if (before.includes(word)) { userQty = num; break; }
        }
        if (userQty) break;
      }

      let qty;
      const scale = SCALE[item.id];
      if (userQty && userQty > 0) {
        qty = Math.min(userQty, (item.maxQty || 100) * 2);
      } else if (scale) {
        if (scale.areaMode) {
          qty = Math.round(siteAreaSF * scale.perSF);
        } else {
          qty = Math.round(siteAreaSF / scale.perSF);
        }
        qty = Math.max(scale.min, Math.min(qty, scale.max));
      } else {
        qty = item.defaultQty;
      }

      matchedItems.push({ id: item.id, name: item.name, qty, unit: item.unit, cat: item.cat, unitCost: item.unitCost });
      enrichments.push(`${qty} ${item.name}`);
    });

    // Build enriched prompt — append quantities to original
    let enrichedPrompt = userPrompt;
    if (enrichments.length > 0) {
      enrichedPrompt = userPrompt + ' [QUANTITIES: ' + enrichments.join(', ') + ']';
    }

    // Build user-facing summary
    const summary = matchedItems.length > 0
      ? matchedItems.map(m => {
          let icon = '🎨';
          if (m.cat === 'Planting') icon = '🌿';
          else if (m.cat === 'Hardscape') icon = '🏛️';
          else if (m.cat === 'Stormwater') icon = '💧';
          else if (m.cat === 'Structures') icon = '🪑';
          else if (m.cat === 'Technology') icon = '⚡';
          else if (m.cat === 'Lighting') icon = '💡';
          return `${icon} ${m.qty} ${m.unit === 'SF' ? m.qty.toLocaleString() + ' SF' : ''} ${m.name}`.replace(/  +/g, ' ').trim();
        }).join('\n')
      : null;

    return { enrichedPrompt, matchedItems, summary, siteAreaSF };
  },

  formatCurrency(n) {
    if (typeof n !== 'number' || isNaN(n)) return '$0';
    return '$' + Math.round(n).toLocaleString('en-US');
  },

  getItem(id) {
    return this.catalog.find(i => i.id === id) || null;
  },

  // Generate CSV export from cost estimate
  toCSV(est) {
    if (!est || !est.items) return '';
    const rows = ['Category,Item,Qty,Unit,Unit Cost,Total'];
    for (const item of est.items) {
      rows.push(`"${item.cat}","${item.name}",${item.qty},"${item.unit}",${item.unitCost},${item.total}`);
    }
    rows.push(`"","","","","Construction Subtotal",${est.constructionTotal}`);
    rows.push(`"","","","","Soft Costs (25%)",${est.softCosts}`);
    rows.push(`"","","","","GRAND TOTAL",${est.grandTotal}`);
    return rows.join('\n');
  },

  // Analyze image wrapper — uses prompt-based calculate() from design context
  async analyzeImage(base64, siteId, ctx) {
    // Use prompt-based calculation from cumulative design prompts
    const prompts = ctx?.prompts || [];
    if (!prompts.length) return null;
    return this.calculate(prompts, siteId);
  }
};

// Expose globally
if (typeof window !== 'undefined') window.COST_MODULE = COST_MODULE;
if (typeof module !== 'undefined' && module.exports) module.exports = COST_MODULE;
