/**
 * AVA Cost Database — RS Means 2024 Installed Unit Costs
 * Region: Southeast US (Greensboro, NC area)
 * All costs include: Materials + Labor + Equipment
 * Source: RS Means Site Work & Landscape Cost Data, 2024 Edition
 * 
 * Regional Factor: Southeast = 0.92 (vs national average 1.0)
 * Inflation: 3.5% annual from 2024 baseline
 */

const COST_DB = {

  // ── Configuration ──────────────────────────────────────
  baseYear: 2024,
  annualInflation: 0.035,  // 3.5% per year (construction industry avg)
  
  regions: {
    'southeast':    { factor: 0.92, label: 'Southeast US' },
    'mid-atlantic': { factor: 1.00, label: 'Mid-Atlantic' },
    'northeast':    { factor: 1.12, label: 'Northeast' },
    'midwest':      { factor: 0.95, label: 'Midwest' },
    'west-coast':   { factor: 1.18, label: 'West Coast' },
    'southwest':    { factor: 0.96, label: 'Southwest' }
  },

  activeRegion: 'southeast',  // Default for Greensboro, NC

  // ── Price Lookup ───────────────────────────────────────
  getPrice(itemId) {
    const item = this.items[itemId];
    if (!item) return null;
    const region = this.regions[this.activeRegion] || this.regions['southeast'];
    const yearsElapsed = new Date().getFullYear() - this.baseYear;
    const inflationMultiplier = Math.pow(1 + this.annualInflation, Math.max(0, yearsElapsed));
    return Math.round(item.cost * region.factor * inflationMultiplier);
  },

  getItem(itemId) {
    const item = this.items[itemId];
    if (!item) return null;
    return { ...item, unitCost: this.getPrice(itemId) };
  },

  // Get all valid item IDs for the AI prompt
  getItemIds() {
    return Object.keys(this.items);
  },

  // Build pricing summary for AI context
  getPricingSummary() {
    const region = this.regions[this.activeRegion];
    const year = new Date().getFullYear();
    return `Region: ${region.label} | Year: ${year} | All costs INSTALLED (materials + labor + equipment)`;
  },

  // ── Unit Cost Items (2024 RS Means Base, National Average) ──
  // Actual price = cost × regionFactor × inflationMultiplier
  items: {

    // ═══ HARDSCAPE ═══════════════════════════════════════
    'concrete-paver':      { name: 'Concrete Pavers',           cat: 'Hardscape',   unit: 'SF', cost: 22 },
    'permeable-paver':     { name: 'Permeable Pavers',          cat: 'Hardscape',   unit: 'SF', cost: 32 },
    'stone-walkway':       { name: 'Natural Stone Walkway',     cat: 'Hardscape',   unit: 'SF', cost: 35 },
    'brick-paver':         { name: 'Brick Pavers',              cat: 'Hardscape',   unit: 'SF', cost: 28 },
    'asphalt-path':        { name: 'Asphalt Path',              cat: 'Hardscape',   unit: 'SF', cost: 12 },
    'concrete-sidewalk':   { name: 'Concrete Sidewalk',         cat: 'Hardscape',   unit: 'SF', cost: 18 },
    'stamped-concrete':    { name: 'Stamped/Decorative Concrete', cat: 'Hardscape', unit: 'SF', cost: 25 },
    'gravel-path':         { name: 'Decomposed Granite Path',   cat: 'Hardscape',   unit: 'SF', cost: 8 },
    'stepping-stones':     { name: 'Stepping Stones',           cat: 'Hardscape',   unit: 'EA', cost: 85 },
    'concrete-curb':       { name: 'Concrete Curb',             cat: 'Hardscape',   unit: 'LF', cost: 22 },

    // ═══ PLANTING ════════════════════════════════════════
    'shade-tree':          { name: 'Shade Tree 3-4" cal',       cat: 'Planting',    unit: 'EA', cost: 1000 },
    'ornamental-tree':     { name: 'Ornamental Tree 2-3" cal',  cat: 'Planting',    unit: 'EA', cost: 650 },
    'evergreen-tree':      { name: 'Evergreen Tree 6-8\' ht',   cat: 'Planting',    unit: 'EA', cost: 750 },
    'large-shade-tree':    { name: 'Large Shade Tree 4-6" cal', cat: 'Planting',    unit: 'EA', cost: 2200 },
    'shrub-5gal':          { name: 'Shrubs 5 gallon',           cat: 'Planting',    unit: 'EA', cost: 60 },
    'shrub-3gal':          { name: 'Shrubs 3 gallon',           cat: 'Planting',    unit: 'EA', cost: 40 },
    'hedge-row':           { name: 'Hedge Row (planted)',        cat: 'Planting',    unit: 'LF', cost: 35 },
    'perennials':          { name: 'Perennials',                cat: 'Planting',    unit: 'SF', cost: 12 },
    'groundcover':         { name: 'Groundcover',               cat: 'Planting',    unit: 'SF', cost: 10 },
    'ornamental-grass':    { name: 'Ornamental Grasses',        cat: 'Planting',    unit: 'EA', cost: 45 },
    'native-meadow':       { name: 'Native Meadow Seed Mix',    cat: 'Planting',    unit: 'SF', cost: 4 },
    'sod':                 { name: 'Sod (Bermuda/Fescue)',      cat: 'Planting',    unit: 'SF', cost: 4 },
    'mulch':               { name: 'Hardwood Mulch 3" depth',   cat: 'Planting',    unit: 'SF', cost: 2 },
    'soil-amendment':      { name: 'Soil Amendment/Compost',    cat: 'Planting',    unit: 'SF', cost: 3 },
    'raised-planter':      { name: 'Raised Planter (masonry)',  cat: 'Planting',    unit: 'LF', cost: 120 },
    'living-wall':         { name: 'Living/Green Wall System',  cat: 'Planting',    unit: 'SF', cost: 120 },
    'green-roof':          { name: 'Green Roof System',         cat: 'Planting',    unit: 'SF', cost: 35 },
    'vine-trellis':        { name: 'Vine on Trellis',           cat: 'Planting',    unit: 'EA', cost: 350 },
    'tree-grate':          { name: 'Tree Grate (cast iron)',    cat: 'Planting',    unit: 'EA', cost: 1800 },

    // ═══ STORMWATER ══════════════════════════════════════
    'bioswale':            { name: 'Bioswale/Rain Garden',      cat: 'Stormwater',  unit: 'SF', cost: 28 },
    'rain-garden':         { name: 'Rain Garden (planted)',      cat: 'Stormwater',  unit: 'SF', cost: 32 },
    'retention-basin':     { name: 'Retention/Detention Basin',  cat: 'Stormwater',  unit: 'SF', cost: 18 },
    'cistern':             { name: 'Underground Cistern',       cat: 'Stormwater',  unit: 'EA', cost: 8500 },
    'rain-barrel':         { name: 'Rain Barrel',               cat: 'Stormwater',  unit: 'EA', cost: 350 },
    'french-drain':        { name: 'French Drain',              cat: 'Stormwater',  unit: 'LF', cost: 35 },
    'storm-drain':         { name: 'Storm Drainage Piping',     cat: 'Stormwater',  unit: 'LF', cost: 45 },
    'catch-basin':         { name: 'Catch Basin/Inlet',         cat: 'Stormwater',  unit: 'EA', cost: 2500 },
    'trench-drain':        { name: 'Trench Drain (linear)',     cat: 'Stormwater',  unit: 'LF', cost: 55 },
    'constructed-wetland':  { name: 'Constructed Wetland',      cat: 'Stormwater',  unit: 'SF', cost: 22 },

    // ═══ STRUCTURES ══════════════════════════════════════
    'bench':               { name: 'Site Bench',                cat: 'Structures',  unit: 'EA', cost: 2500 },
    'picnic-table':        { name: 'Picnic Table',              cat: 'Structures',  unit: 'EA', cost: 3000 },
    'bistro-table':        { name: 'Bistro Table + 2 Chairs',  cat: 'Structures',  unit: 'EA', cost: 2200 },
    'trash-receptacle':    { name: 'Trash/Recycling Receptacle', cat: 'Structures', unit: 'EA', cost: 1200 },
    'bike-rack':           { name: 'Bike Rack',                 cat: 'Structures',  unit: 'EA', cost: 800 },
    'bollard':             { name: 'Decorative Bollard',        cat: 'Structures',  unit: 'EA', cost: 1200 },
    'pergola':             { name: 'Pergola/Shade Structure',   cat: 'Structures',  unit: 'SF', cost: 150 },
    'gazebo':              { name: 'Gazebo/Pavilion',           cat: 'Structures',  unit: 'SF', cost: 200 },
    'retaining-wall':      { name: 'Retaining Wall (masonry)',  cat: 'Structures',  unit: 'SF', cost: 55 },
    'seat-wall':           { name: 'Seat Wall (stone/masonry)', cat: 'Structures',  unit: 'LF', cost: 85 },
    'fencing':             { name: 'Ornamental Fencing',        cat: 'Structures',  unit: 'LF', cost: 40 },
    'railing':             { name: 'Metal Railing',             cat: 'Structures',  unit: 'LF', cost: 65 },
    'stairs':              { name: 'Concrete/Stone Steps',      cat: 'Structures',  unit: 'LF', cost: 120 },
    'amphitheater':        { name: 'Amphitheater Seating',      cat: 'Structures',  unit: 'LF', cost: 200 },
    'water-feature':       { name: 'Water Feature/Fountain',    cat: 'Structures',  unit: 'EA', cost: 15000 },
    'reflection-pool':     { name: 'Reflection Pool / Water Basin', cat: 'Structures', unit: 'SF', cost: 140 },
    'decorative-fountain': { name: 'Decorative Fountain',        cat: 'Structures',  unit: 'EA', cost: 12000 },
    'water-wall':          { name: 'Cascading Water Wall',       cat: 'Structures',  unit: 'SF', cost: 180 },

    // ═══ TECHNOLOGY ══════════════════════════════════════
    'led-path-light':      { name: 'LED Path Light',            cat: 'Technology',  unit: 'EA', cost: 1800 },
    'bollard-light':       { name: 'Bollard Light',             cat: 'Technology',  unit: 'EA', cost: 2000 },
    'uplight':             { name: 'Uplight/Accent Light',      cat: 'Technology',  unit: 'EA', cost: 1000 },
    'area-light':          { name: 'Area/Pole Light',           cat: 'Technology',  unit: 'EA', cost: 5500 },
    'irrigation':          { name: 'Irrigation System',         cat: 'Technology',  unit: 'SF', cost: 3 },
    'electrical':          { name: 'Electrical & Conduit',      cat: 'Technology',  unit: 'SF', cost: 4 },
    'ev-charger':          { name: 'EV Charging Station',       cat: 'Technology',  unit: 'EA', cost: 8000 },
    'solar-panel':         { name: 'Solar Panel Array',         cat: 'Technology',  unit: 'SF', cost: 25 },
    'wifi-node':           { name: 'Outdoor WiFi Node',         cat: 'Technology',  unit: 'EA', cost: 2500 },
    'weather-station':     { name: 'Weather Station/Sensor',    cat: 'Technology',  unit: 'EA', cost: 3500 },
    'smart-irrigation':    { name: 'Smart Irrigation Controller', cat: 'Technology', unit: 'EA', cost: 4000 },
    'security-camera':     { name: 'Security Camera',           cat: 'Technology',  unit: 'EA', cost: 3000 },

    // ═══ SITE PREP ═══════════════════════════════════════
    'grading':             { name: 'Site Grading & Earthwork',  cat: 'Site Prep',   unit: 'SF', cost: 5 },
    'demolition':          { name: 'Demolition & Removal',      cat: 'Site Prep',   unit: 'SF', cost: 6 },
    'mobilization':        { name: 'Mobilization & General Conditions', cat: 'Site Prep', unit: 'LS', cost: 0 },  // calculated as % of construction
    'erosion-control':     { name: 'Erosion & Sediment Control', cat: 'Site Prep',  unit: 'SF', cost: 2 },
    'clearing':            { name: 'Clearing & Grubbing',       cat: 'Site Prep',   unit: 'SF', cost: 3 },
    'topsoil-import':      { name: 'Import Topsoil (6" depth)', cat: 'Site Prep',   unit: 'SF', cost: 4 },
    'ada-ramp':            { name: 'ADA Ramp & Landing',        cat: 'Site Prep',   unit: 'EA', cost: 5000 },

    // ═══ SIGNAGE & EDUCATION ═════════════════════════════
    'wayfinding-sign':     { name: 'Wayfinding Signage',        cat: 'Structures',  unit: 'EA', cost: 1500 },
    'interpretive-sign':   { name: 'Interpretive Display',      cat: 'Structures',  unit: 'EA', cost: 3000 },
    'monument-sign':       { name: 'Monument/Gateway Sign',     cat: 'Structures',  unit: 'EA', cost: 8000 },
    'kiosk':               { name: 'Information Kiosk',         cat: 'Structures',  unit: 'EA', cost: 12000 },
    'qr-marker':           { name: 'QR Code Marker/Post',       cat: 'Structures',  unit: 'EA', cost: 500 }
  }
};

// Make available globally
if (typeof window !== 'undefined') window.COST_DB = COST_DB;
