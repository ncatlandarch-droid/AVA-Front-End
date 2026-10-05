/* ============================================================
 * AVA Plant Database — NC Piedmont Native Species
 * v1.0 · September 2026 · Think! Design and Planning, LLC
 *
 * Source: USDA PLANTS Database / PlantAtlas.ai / NC Native Plant Society
 * Curated for NC Piedmont conditions (Guilford County, Zone 7b)
 *
 * Tolerance fields:
 *   drainageClasses — SSURGO drainage class strings the plant tolerates
 *   phMin / phMax   — soil pH range
 *   minPAR          — minimum photosynthetically active radiation (mol/m²/day)
 *   annualPrecipMin/Max — inches per year
 *   droughtTol      — 'Low' | 'Moderate' | 'High'
 *   floodTol        — 'Low' | 'Moderate' | 'High'
 *   sites_credits   — SITES v2 credit IDs this species supports
 *   ava_keywords    — text strings to match in AVA's generated designs
 * ============================================================ */

window.AVA_PLANTS = {

  // ── CANOPY TREES ──────────────────────────────────────────────────────────

  "quercus_phellos": {
    commonName: "Willow Oak", scientificName: "Quercus phellos",
    sizeClass: "Canopy", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained","Poorly drained"],
      phMin: 4.5, phMax: 7.0, textures: ["Clay","Clay loam","Loam","Sandy loam","Sandy clay loam"]
    },
    light: { tolerance: "Full sun to Part shade", minPAR: 14, optimalPAR: 28 },
    water: { droughtTol: "Moderate", floodTol: "Moderate", annualPrecipMin: 30, annualPrecipMax: 65 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["willow oak","quercus phellos","pin oak","willow-leaf oak"]
  },

  "quercus_rubra": {
    commonName: "Northern Red Oak", scientificName: "Quercus rubra",
    sizeClass: "Canopy", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained"],
      phMin: 4.5, phMax: 6.8, textures: ["Loam","Sandy loam","Clay loam"]
    },
    light: { tolerance: "Full sun to Part shade", minPAR: 16, optimalPAR: 30 },
    water: { droughtTol: "Moderate", floodTol: "Low", annualPrecipMin: 30, annualPrecipMax: 60 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["northern red oak","red oak","quercus rubra"]
  },

  "quercus_alba": {
    commonName: "White Oak", scientificName: "Quercus alba",
    sizeClass: "Canopy", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained"],
      phMin: 4.5, phMax: 6.5, textures: ["Loam","Clay loam","Sandy loam","Clay"]
    },
    light: { tolerance: "Full sun", minPAR: 18, optimalPAR: 32 },
    water: { droughtTol: "High", floodTol: "Low", annualPrecipMin: 28, annualPrecipMax: 60 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["white oak","quercus alba"]
  },

  "celtis_occidentalis": {
    commonName: "Hackberry", scientificName: "Celtis occidentalis",
    sizeClass: "Canopy", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained","Poorly drained"],
      phMin: 5.5, phMax: 8.0, textures: ["Clay","Clay loam","Loam","Sandy loam","Silty clay loam"]
    },
    light: { tolerance: "Full sun to Part shade", minPAR: 12, optimalPAR: 26 },
    water: { droughtTol: "High", floodTol: "Moderate", annualPrecipMin: 25, annualPrecipMax: 70 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["hackberry","celtis occidentalis","sugarberry"]
  },

  "betula_nigra": {
    commonName: "River Birch", scientificName: "Betula nigra",
    sizeClass: "Canopy", nativeToNC: true,
    soil: {
      drainageClasses: ["Somewhat poorly drained","Poorly drained","Very poorly drained","Moderately well drained"],
      phMin: 4.0, phMax: 6.5, textures: ["Sandy loam","Loam","Clay loam","Clay","Silty clay loam"]
    },
    light: { tolerance: "Full sun to Part shade", minPAR: 14, optimalPAR: 28 },
    water: { droughtTol: "Low", floodTol: "High", annualPrecipMin: 35, annualPrecipMax: 75 },
    sites_credits: ["soil-3.4","veg-4.1","water-5.2","veg-4.5"],
    ava_keywords: ["river birch","betula nigra","birch","multi-stem birch"]
  },

  "acer_rubrum": {
    commonName: "Red Maple", scientificName: "Acer rubrum",
    sizeClass: "Canopy", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained","Poorly drained"],
      phMin: 4.5, phMax: 7.0, textures: ["Clay","Clay loam","Loam","Sandy loam","Silty clay loam"]
    },
    light: { tolerance: "Full sun to Part shade", minPAR: 12, optimalPAR: 26 },
    water: { droughtTol: "Moderate", floodTol: "High", annualPrecipMin: 30, annualPrecipMax: 70 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["red maple","acer rubrum","maple"]
  },

  "liquidambar_styraciflua": {
    commonName: "Sweetgum", scientificName: "Liquidambar styraciflua",
    sizeClass: "Canopy", nativeToNC: true,
    soil: {
      drainageClasses: ["Moderately well drained","Somewhat poorly drained","Poorly drained"],
      phMin: 5.0, phMax: 7.0, textures: ["Clay","Clay loam","Silty clay loam","Loam"]
    },
    light: { tolerance: "Full sun", minPAR: 18, optimalPAR: 32 },
    water: { droughtTol: "Moderate", floodTol: "High", annualPrecipMin: 35, annualPrecipMax: 70 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["sweetgum","liquidambar","sweet gum","star-leaf gum"]
  },

  "platanus_occidentalis": {
    commonName: "American Sycamore", scientificName: "Platanus occidentalis",
    sizeClass: "Canopy", nativeToNC: true,
    soil: {
      drainageClasses: ["Moderately well drained","Somewhat poorly drained","Poorly drained"],
      phMin: 5.5, phMax: 7.5, textures: ["Loam","Silty clay loam","Clay loam","Sandy loam"]
    },
    light: { tolerance: "Full sun", minPAR: 18, optimalPAR: 34 },
    water: { droughtTol: "Low", floodTol: "High", annualPrecipMin: 35, annualPrecipMax: 75 },
    sites_credits: ["soil-3.4","veg-4.1","water-5.2"],
    ava_keywords: ["sycamore","platanus","american sycamore","buttonwood"]
  },

  // ── UNDERSTORY TREES ──────────────────────────────────────────────────────

  "cercis_canadensis": {
    commonName: "Eastern Redbud", scientificName: "Cercis canadensis",
    sizeClass: "Understory", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained"],
      phMin: 5.5, phMax: 7.5, textures: ["Loam","Clay loam","Sandy loam","Clay"]
    },
    light: { tolerance: "Part shade to Full sun", minPAR: 10, optimalPAR: 22 },
    water: { droughtTol: "Moderate", floodTol: "Low", annualPrecipMin: 30, annualPrecipMax: 60 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["eastern redbud","redbud","cercis","judas tree"]
  },

  "amelanchier_arborea": {
    commonName: "Downy Serviceberry", scientificName: "Amelanchier arborea",
    sizeClass: "Understory", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained"],
      phMin: 4.5, phMax: 6.5, textures: ["Loam","Sandy loam","Clay loam"]
    },
    light: { tolerance: "Part shade to Full sun", minPAR: 10, optimalPAR: 22 },
    water: { droughtTol: "Moderate", floodTol: "Low", annualPrecipMin: 30, annualPrecipMax: 60 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["serviceberry","amelanchier","downy serviceberry","shadblow","juneberry"]
  },

  "cornus_florida": {
    commonName: "Flowering Dogwood", scientificName: "Cornus florida",
    sizeClass: "Understory", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained"],
      phMin: 5.0, phMax: 6.5, textures: ["Loam","Sandy loam","Clay loam"]
    },
    light: { tolerance: "Part shade", minPAR: 8, optimalPAR: 18 },
    water: { droughtTol: "Moderate", floodTol: "Low", annualPrecipMin: 30, annualPrecipMax: 60 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["flowering dogwood","dogwood","cornus florida"]
  },

  "magnolia_virginiana": {
    commonName: "Sweetbay Magnolia", scientificName: "Magnolia virginiana",
    sizeClass: "Understory", nativeToNC: true,
    soil: {
      drainageClasses: ["Somewhat poorly drained","Poorly drained","Very poorly drained","Moderately well drained"],
      phMin: 4.5, phMax: 6.5, textures: ["Clay","Clay loam","Silty clay loam","Loam"]
    },
    light: { tolerance: "Full sun to Part shade", minPAR: 12, optimalPAR: 24 },
    water: { droughtTol: "Low", floodTol: "High", annualPrecipMin: 38, annualPrecipMax: 70 },
    sites_credits: ["soil-3.4","veg-4.1","water-5.2","veg-4.5"],
    ava_keywords: ["sweetbay magnolia","sweetbay","magnolia virginiana","swamp magnolia"]
  },

  "ilex_opaca": {
    commonName: "American Holly", scientificName: "Ilex opaca",
    sizeClass: "Understory", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained"],
      phMin: 4.5, phMax: 6.5, textures: ["Sandy loam","Loam","Clay loam","Clay"]
    },
    light: { tolerance: "Part shade to Full sun", minPAR: 10, optimalPAR: 22 },
    water: { droughtTol: "Moderate", floodTol: "Moderate", annualPrecipMin: 30, annualPrecipMax: 65 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["american holly","holly","ilex opaca","evergreen holly"]
  },

  // ── SHRUBS ────────────────────────────────────────────────────────────────

  "ilex_verticillata": {
    commonName: "Winterberry Holly", scientificName: "Ilex verticillata",
    sizeClass: "Shrub", nativeToNC: true,
    soil: {
      drainageClasses: ["Somewhat poorly drained","Poorly drained","Very poorly drained","Moderately well drained"],
      phMin: 4.5, phMax: 6.5, textures: ["Clay","Clay loam","Silty clay loam","Loam"]
    },
    light: { tolerance: "Full sun to Part shade", minPAR: 10, optimalPAR: 22 },
    water: { droughtTol: "Low", floodTol: "High", annualPrecipMin: 36, annualPrecipMax: 70 },
    sites_credits: ["soil-3.4","veg-4.1","water-5.2","veg-4.3","veg-4.5"],
    ava_keywords: ["winterberry","ilex verticillata","winterberry holly","possumhaw","possumhaw holly"]
  },

  "ilex_glabra": {
    commonName: "Inkberry", scientificName: "Ilex glabra",
    sizeClass: "Shrub", nativeToNC: true,
    soil: {
      drainageClasses: ["Somewhat poorly drained","Poorly drained","Very poorly drained","Moderately well drained"],
      phMin: 4.0, phMax: 6.5, textures: ["Clay","Sandy loam","Loam","Clay loam"]
    },
    light: { tolerance: "Full sun to Part shade", minPAR: 10, optimalPAR: 22 },
    water: { droughtTol: "Low", floodTol: "High", annualPrecipMin: 35, annualPrecipMax: 70 },
    sites_credits: ["soil-3.4","veg-4.1","water-5.2","veg-4.3","veg-4.5"],
    ava_keywords: ["inkberry","ilex glabra","inkberry holly","gallberry"]
  },

  "itea_virginica": {
    commonName: "Virginia Sweetspire", scientificName: "Itea virginica",
    sizeClass: "Shrub", nativeToNC: true,
    soil: {
      drainageClasses: ["Somewhat poorly drained","Poorly drained","Moderately well drained","Well drained"],
      phMin: 4.5, phMax: 6.5, textures: ["Clay","Clay loam","Loam","Sandy loam"]
    },
    light: { tolerance: "Part shade to Full shade", minPAR: 6, optimalPAR: 16 },
    water: { droughtTol: "Moderate", floodTol: "High", annualPrecipMin: 35, annualPrecipMax: 70 },
    sites_credits: ["soil-3.4","veg-4.1","water-5.2","veg-4.5"],
    ava_keywords: ["virginia sweetspire","sweetspire","itea","itea virginica"]
  },

  "cephalanthus_occidentalis": {
    commonName: "Buttonbush", scientificName: "Cephalanthus occidentalis",
    sizeClass: "Shrub", nativeToNC: true,
    soil: {
      drainageClasses: ["Poorly drained","Very poorly drained","Somewhat poorly drained"],
      phMin: 5.0, phMax: 7.5, textures: ["Clay","Silty clay loam","Clay loam","Loam"]
    },
    light: { tolerance: "Full sun to Part shade", minPAR: 10, optimalPAR: 22 },
    water: { droughtTol: "Low", floodTol: "High", annualPrecipMin: 38, annualPrecipMax: 80 },
    sites_credits: ["soil-3.4","veg-4.1","water-5.2","veg-4.5"],
    ava_keywords: ["buttonbush","cephalanthus","button bush","honey-bells"]
  },

  "calycanthus_floridus": {
    commonName: "Sweetshrub", scientificName: "Calycanthus floridus",
    sizeClass: "Shrub", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained"],
      phMin: 5.0, phMax: 7.0, textures: ["Loam","Clay loam","Sandy loam"]
    },
    light: { tolerance: "Part shade to Full shade", minPAR: 6, optimalPAR: 15 },
    water: { droughtTol: "Moderate", floodTol: "Moderate", annualPrecipMin: 30, annualPrecipMax: 65 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["sweetshrub","calycanthus","carolina allspice","strawberry shrub"]
  },

  "fothergilla_gardenii": {
    commonName: "Dwarf Fothergilla", scientificName: "Fothergilla gardenii",
    sizeClass: "Shrub", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained"],
      phMin: 4.5, phMax: 6.0, textures: ["Sandy loam","Loam","Clay loam"]
    },
    light: { tolerance: "Full sun to Part shade", minPAR: 10, optimalPAR: 22 },
    water: { droughtTol: "Low", floodTol: "Low", annualPrecipMin: 35, annualPrecipMax: 60 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["fothergilla","dwarf fothergilla","witch-alder","fothergilla gardenii"]
  },

  "hydrangea_quercifolia": {
    commonName: "Oakleaf Hydrangea", scientificName: "Hydrangea quercifolia",
    sizeClass: "Shrub", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained"],
      phMin: 5.0, phMax: 6.5, textures: ["Loam","Clay loam","Sandy loam"]
    },
    light: { tolerance: "Part shade to Full shade", minPAR: 6, optimalPAR: 16 },
    water: { droughtTol: "Moderate", floodTol: "Low", annualPrecipMin: 30, annualPrecipMax: 60 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["oakleaf hydrangea","oak leaf hydrangea","hydrangea quercifolia"]
  },

  "callicarpa_americana": {
    commonName: "American Beautyberry", scientificName: "Callicarpa americana",
    sizeClass: "Shrub", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained"],
      phMin: 5.5, phMax: 7.0, textures: ["Sandy loam","Loam","Clay loam"]
    },
    light: { tolerance: "Part shade to Full sun", minPAR: 8, optimalPAR: 20 },
    water: { droughtTol: "Moderate", floodTol: "Moderate", annualPrecipMin: 30, annualPrecipMax: 65 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["beautyberry","american beautyberry","callicarpa","beauty berry"]
  },

  "lindera_benzoin": {
    commonName: "Spicebush", scientificName: "Lindera benzoin",
    sizeClass: "Shrub", nativeToNC: true,
    soil: {
      drainageClasses: ["Somewhat poorly drained","Moderately well drained","Poorly drained"],
      phMin: 4.5, phMax: 7.0, textures: ["Clay loam","Loam","Silty clay loam"]
    },
    light: { tolerance: "Part shade to Full shade", minPAR: 5, optimalPAR: 14 },
    water: { droughtTol: "Low", floodTol: "Moderate", annualPrecipMin: 35, annualPrecipMax: 70 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["spicebush","lindera benzoin","northern spicebush","benjamin bush"]
  },

  // ── GRASSES & SEDGES ──────────────────────────────────────────────────────

  "panicum_virgatum": {
    commonName: "Switchgrass", scientificName: "Panicum virgatum",
    sizeClass: "Grass", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained","Poorly drained"],
      phMin: 4.5, phMax: 7.5, textures: ["Sandy loam","Loam","Clay loam","Clay","Sandy clay"]
    },
    light: { tolerance: "Full sun", minPAR: 18, optimalPAR: 32 },
    water: { droughtTol: "High", floodTol: "High", annualPrecipMin: 20, annualPrecipMax: 70 },
    sites_credits: ["soil-3.4","veg-4.1","water-5.2","veg-4.5"],
    ava_keywords: ["switchgrass","panicum virgatum","panic grass","prairie panic grass"]
  },

  "schizachyrium_scoparium": {
    commonName: "Little Bluestem", scientificName: "Schizachyrium scoparium",
    sizeClass: "Grass", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained","Excessively drained"],
      phMin: 4.5, phMax: 7.5, textures: ["Sandy loam","Loam","Sandy clay loam","Clay loam"]
    },
    light: { tolerance: "Full sun", minPAR: 20, optimalPAR: 34 },
    water: { droughtTol: "High", floodTol: "Low", annualPrecipMin: 20, annualPrecipMax: 55 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["little bluestem","schizachyrium","beard grass","prairie beard grass"]
  },

  "andropogon_gerardii": {
    commonName: "Big Bluestem", scientificName: "Andropogon gerardii",
    sizeClass: "Grass", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained"],
      phMin: 5.0, phMax: 7.5, textures: ["Clay","Clay loam","Loam","Sandy loam","Silty clay loam"]
    },
    light: { tolerance: "Full sun", minPAR: 20, optimalPAR: 34 },
    water: { droughtTol: "High", floodTol: "Moderate", annualPrecipMin: 22, annualPrecipMax: 65 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["big bluestem","andropogon gerardii","turkeyfoot grass","turkeyfoot"]
  },

  "carex_pensylvanica": {
    commonName: "Pennsylvania Sedge", scientificName: "Carex pensylvanica",
    sizeClass: "Groundcover", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained"],
      phMin: 4.5, phMax: 6.5, textures: ["Sandy loam","Loam","Clay loam"]
    },
    light: { tolerance: "Part shade to Full shade", minPAR: 4, optimalPAR: 12 },
    water: { droughtTol: "Moderate", floodTol: "Low", annualPrecipMin: 30, annualPrecipMax: 65 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["pennsylvania sedge","carex pensylvanica","lawn sedge","sedge lawn","native sedge"]
  },

  "carex_stricta": {
    commonName: "Tussock Sedge", scientificName: "Carex stricta",
    sizeClass: "Groundcover", nativeToNC: true,
    soil: {
      drainageClasses: ["Poorly drained","Very poorly drained","Somewhat poorly drained"],
      phMin: 4.5, phMax: 7.0, textures: ["Clay","Silty clay loam","Clay loam","Loam"]
    },
    light: { tolerance: "Full sun to Part shade", minPAR: 10, optimalPAR: 22 },
    water: { droughtTol: "Low", floodTol: "High", annualPrecipMin: 38, annualPrecipMax: 75 },
    sites_credits: ["soil-3.4","veg-4.1","water-5.2","veg-4.5"],
    ava_keywords: ["tussock sedge","carex stricta","upright sedge","stiff sedge"]
  },

  "juncus_effusus": {
    commonName: "Soft Rush", scientificName: "Juncus effusus",
    sizeClass: "Groundcover", nativeToNC: true,
    soil: {
      drainageClasses: ["Poorly drained","Very poorly drained","Somewhat poorly drained"],
      phMin: 4.5, phMax: 7.5, textures: ["Clay","Silty clay loam","Clay loam","Loam"]
    },
    light: { tolerance: "Full sun to Part shade", minPAR: 10, optimalPAR: 22 },
    water: { droughtTol: "Low", floodTol: "High", annualPrecipMin: 38, annualPrecipMax: 80 },
    sites_credits: ["soil-3.4","veg-4.1","water-5.2","veg-4.5"],
    ava_keywords: ["soft rush","juncus effusus","common rush","rush"]
  },

  // ── PERENNIAL WILDFLOWERS ─────────────────────────────────────────────────

  "echinacea_purpurea": {
    commonName: "Purple Coneflower", scientificName: "Echinacea purpurea",
    sizeClass: "Perennial", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained"],
      phMin: 5.5, phMax: 7.5, textures: ["Sandy loam","Loam","Clay loam","Clay"]
    },
    light: { tolerance: "Full sun", minPAR: 18, optimalPAR: 32 },
    water: { droughtTol: "High", floodTol: "Low", annualPrecipMin: 20, annualPrecipMax: 60 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["purple coneflower","echinacea","coneflower","echinacea purpurea"]
  },

  "rudbeckia_fulgida": {
    commonName: "Orange Coneflower", scientificName: "Rudbeckia fulgida",
    sizeClass: "Perennial", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained"],
      phMin: 5.0, phMax: 7.0, textures: ["Clay loam","Loam","Sandy loam","Clay"]
    },
    light: { tolerance: "Full sun to Part shade", minPAR: 14, optimalPAR: 28 },
    water: { droughtTol: "Moderate", floodTol: "Moderate", annualPrecipMin: 28, annualPrecipMax: 65 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["orange coneflower","rudbeckia","black-eyed susan","black eyed susan","rudbeckia fulgida"]
  },

  "lobelia_cardinalis": {
    commonName: "Cardinal Flower", scientificName: "Lobelia cardinalis",
    sizeClass: "Perennial", nativeToNC: true,
    soil: {
      drainageClasses: ["Somewhat poorly drained","Poorly drained","Moderately well drained"],
      phMin: 5.0, phMax: 7.0, textures: ["Clay loam","Loam","Silty clay loam","Clay"]
    },
    light: { tolerance: "Part shade to Full sun", minPAR: 8, optimalPAR: 20 },
    water: { droughtTol: "Low", floodTol: "High", annualPrecipMin: 36, annualPrecipMax: 72 },
    sites_credits: ["soil-3.4","veg-4.1","water-5.2","veg-4.5"],
    ava_keywords: ["cardinal flower","lobelia cardinalis","cardinal lobelia","red lobelia"]
  },

  "iris_virginica": {
    commonName: "Blue Flag Iris", scientificName: "Iris virginica",
    sizeClass: "Perennial", nativeToNC: true,
    soil: {
      drainageClasses: ["Poorly drained","Very poorly drained","Somewhat poorly drained"],
      phMin: 4.5, phMax: 7.0, textures: ["Clay","Silty clay loam","Clay loam","Loam"]
    },
    light: { tolerance: "Full sun to Part shade", minPAR: 10, optimalPAR: 22 },
    water: { droughtTol: "Low", floodTol: "High", annualPrecipMin: 38, annualPrecipMax: 80 },
    sites_credits: ["soil-3.4","veg-4.1","water-5.2","veg-4.5"],
    ava_keywords: ["blue flag iris","iris virginica","southern blue flag","blue iris","water iris"]
  },

  "eupatorium_fistulosum": {
    commonName: "Joe-Pye Weed", scientificName: "Eutrochium fistulosum",
    sizeClass: "Perennial", nativeToNC: true,
    soil: {
      drainageClasses: ["Somewhat poorly drained","Moderately well drained","Poorly drained"],
      phMin: 5.0, phMax: 7.0, textures: ["Clay loam","Loam","Silty clay loam"]
    },
    light: { tolerance: "Full sun to Part shade", minPAR: 12, optimalPAR: 26 },
    water: { droughtTol: "Low", floodTol: "Moderate", annualPrecipMin: 35, annualPrecipMax: 68 },
    sites_credits: ["soil-3.4","veg-4.1","water-5.2","veg-4.5"],
    ava_keywords: ["joe pye weed","joe-pye weed","eupatorium","eutrochium","boneset"]
  },

  "pycnanthemum_muticum": {
    commonName: "Clustered Mountain Mint", scientificName: "Pycnanthemum muticum",
    sizeClass: "Perennial", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained"],
      phMin: 5.0, phMax: 7.0, textures: ["Loam","Clay loam","Sandy loam"]
    },
    light: { tolerance: "Full sun to Part shade", minPAR: 14, optimalPAR: 28 },
    water: { droughtTol: "Moderate", floodTol: "Moderate", annualPrecipMin: 28, annualPrecipMax: 65 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["mountain mint","pycnanthemum","clustered mountain mint","short-toothed mountain mint"]
  },

  "vernonia_noveboracensis": {
    commonName: "New York Ironweed", scientificName: "Vernonia noveboracensis",
    sizeClass: "Perennial", nativeToNC: true,
    soil: {
      drainageClasses: ["Somewhat poorly drained","Moderately well drained","Poorly drained"],
      phMin: 5.0, phMax: 7.0, textures: ["Clay","Clay loam","Loam","Silty clay loam"]
    },
    light: { tolerance: "Full sun", minPAR: 18, optimalPAR: 32 },
    water: { droughtTol: "Low", floodTol: "Moderate", annualPrecipMin: 35, annualPrecipMax: 68 },
    sites_credits: ["soil-3.4","veg-4.1","water-5.2","veg-4.5"],
    ava_keywords: ["ironweed","vernonia","new york ironweed","ironweed"]
  },

  "helenium_autumnale": {
    commonName: "Common Sneezeweed", scientificName: "Helenium autumnale",
    sizeClass: "Perennial", nativeToNC: true,
    soil: {
      drainageClasses: ["Somewhat poorly drained","Moderately well drained","Poorly drained"],
      phMin: 5.0, phMax: 7.5, textures: ["Clay loam","Loam","Silty clay loam"]
    },
    light: { tolerance: "Full sun", minPAR: 18, optimalPAR: 32 },
    water: { droughtTol: "Low", floodTol: "High", annualPrecipMin: 35, annualPrecipMax: 70 },
    sites_credits: ["soil-3.4","veg-4.1","water-5.2","veg-4.5"],
    ava_keywords: ["sneezeweed","helenium","helen flower","common sneezeweed"]
  },

  "asclepias_tuberosa": {
    commonName: "Butterfly Milkweed", scientificName: "Asclepias tuberosa",
    sizeClass: "Perennial", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Excessively drained","Moderately well drained"],
      phMin: 5.5, phMax: 7.0, textures: ["Sandy loam","Loam","Sandy clay loam"]
    },
    light: { tolerance: "Full sun", minPAR: 20, optimalPAR: 34 },
    water: { droughtTol: "High", floodTol: "Low", annualPrecipMin: 20, annualPrecipMax: 55 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["butterfly milkweed","milkweed","asclepias tuberosa","butterfly weed","pleurisy root"]
  },

  "symphyotrichum_novae_angliae": {
    commonName: "New England Aster", scientificName: "Symphyotrichum novae-angliae",
    sizeClass: "Perennial", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained"],
      phMin: 5.5, phMax: 7.0, textures: ["Loam","Clay loam","Clay"]
    },
    light: { tolerance: "Full sun", minPAR: 18, optimalPAR: 32 },
    water: { droughtTol: "Moderate", floodTol: "Moderate", annualPrecipMin: 28, annualPrecipMax: 65 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["aster","new england aster","symphyotrichum","fall aster","michaelmas daisy"]
  },

  "solidago_rugosa": {
    commonName: "Wrinkleleaf Goldenrod", scientificName: "Solidago rugosa",
    sizeClass: "Perennial", nativeToNC: true,
    soil: {
      drainageClasses: ["Somewhat poorly drained","Moderately well drained","Poorly drained"],
      phMin: 4.5, phMax: 7.0, textures: ["Clay loam","Loam","Sandy loam"]
    },
    light: { tolerance: "Full sun to Part shade", minPAR: 12, optimalPAR: 26 },
    water: { droughtTol: "Low", floodTol: "Moderate", annualPrecipMin: 32, annualPrecipMax: 68 },
    sites_credits: ["soil-3.4","veg-4.1","water-5.2","veg-4.5"],
    ava_keywords: ["goldenrod","solidago","wrinkleleaf goldenrod","rough-leaved goldenrod"]
  },

  "monarda_didyma": {
    commonName: "Bee Balm", scientificName: "Monarda didyma",
    sizeClass: "Perennial", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained"],
      phMin: 6.0, phMax: 7.0, textures: ["Loam","Clay loam","Sandy loam"]
    },
    light: { tolerance: "Full sun to Part shade", minPAR: 12, optimalPAR: 26 },
    water: { droughtTol: "Low", floodTol: "Low", annualPrecipMin: 35, annualPrecipMax: 65 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["bee balm","monarda","bergamot","wild bergamot","oswego tea","monarda didyma"]
  },

  // ── GROUNDCOVERS & FERNS ──────────────────────────────────────────────────

  "polystichum_acrostichoides": {
    commonName: "Christmas Fern", scientificName: "Polystichum acrostichoides",
    sizeClass: "Groundcover", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained"],
      phMin: 4.5, phMax: 6.5, textures: ["Loam","Clay loam","Sandy loam"]
    },
    light: { tolerance: "Part shade to Full shade", minPAR: 3, optimalPAR: 10 },
    water: { droughtTol: "Moderate", floodTol: "Low", annualPrecipMin: 30, annualPrecipMax: 65 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["christmas fern","polystichum","evergreen fern","christmas ferns"]
  },

  "osmundastrum_cinnamomeum": {
    commonName: "Cinnamon Fern", scientificName: "Osmundastrum cinnamomeum",
    sizeClass: "Groundcover", nativeToNC: true,
    soil: {
      drainageClasses: ["Somewhat poorly drained","Poorly drained","Very poorly drained"],
      phMin: 4.0, phMax: 6.5, textures: ["Clay","Clay loam","Silty clay loam","Loam"]
    },
    light: { tolerance: "Part shade to Full shade", minPAR: 4, optimalPAR: 12 },
    water: { droughtTol: "Low", floodTol: "High", annualPrecipMin: 38, annualPrecipMax: 75 },
    sites_credits: ["soil-3.4","veg-4.1","water-5.2","veg-4.5"],
    ava_keywords: ["cinnamon fern","osmunda","osmundastrum","fern","cinnamon ferns"]
  },

  "asarum_canadense": {
    commonName: "Wild Ginger", scientificName: "Asarum canadense",
    sizeClass: "Groundcover", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained"],
      phMin: 5.0, phMax: 7.0, textures: ["Loam","Sandy loam","Clay loam"]
    },
    light: { tolerance: "Full shade to Part shade", minPAR: 2, optimalPAR: 8 },
    water: { droughtTol: "Moderate", floodTol: "Low", annualPrecipMin: 30, annualPrecipMax: 65 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["wild ginger","asarum","canadian wild ginger","asarum canadense"]
  },

  "pachysandra_procumbens": {
    commonName: "Allegheny Spurge", scientificName: "Pachysandra procumbens",
    sizeClass: "Groundcover", nativeToNC: true,
    soil: {
      drainageClasses: ["Well drained","Moderately well drained"],
      phMin: 4.5, phMax: 6.5, textures: ["Loam","Sandy loam","Clay loam"]
    },
    light: { tolerance: "Part shade to Full shade", minPAR: 3, optimalPAR: 10 },
    water: { droughtTol: "Moderate", floodTol: "Low", annualPrecipMin: 30, annualPrecipMax: 65 },
    sites_credits: ["soil-3.4","veg-4.1","veg-4.5"],
    ava_keywords: ["allegheny spurge","pachysandra procumbens","native pachysandra","mountain spurge"]
  },

  // ── BIORETENTION / RAIN GARDEN SPECIALISTS ────────────────────────────────

  "spartina_pectinata": {
    commonName: "Prairie Cordgrass", scientificName: "Spartina pectinata",
    sizeClass: "Grass", nativeToNC: true,
    soil: {
      drainageClasses: ["Poorly drained","Very poorly drained","Somewhat poorly drained"],
      phMin: 5.0, phMax: 8.0, textures: ["Clay","Silty clay loam","Clay loam","Loam","Sandy loam"]
    },
    light: { tolerance: "Full sun", minPAR: 20, optimalPAR: 34 },
    water: { droughtTol: "Moderate", floodTol: "High", annualPrecipMin: 25, annualPrecipMax: 75 },
    sites_credits: ["soil-3.4","veg-4.1","water-5.2","veg-4.5"],
    ava_keywords: ["cordgrass","prairie cordgrass","spartina","riparian grass","wetland grass"]
  },

  "sagittaria_latifolia": {
    commonName: "Broadleaf Arrowhead", scientificName: "Sagittaria latifolia",
    sizeClass: "Perennial", nativeToNC: true,
    soil: {
      drainageClasses: ["Poorly drained","Very poorly drained"],
      phMin: 5.5, phMax: 8.0, textures: ["Clay","Silty clay loam","Clay loam","Loam"]
    },
    light: { tolerance: "Full sun to Part shade", minPAR: 10, optimalPAR: 22 },
    water: { droughtTol: "Low", floodTol: "High", annualPrecipMin: 40, annualPrecipMax: 80 },
    sites_credits: ["soil-3.4","veg-4.1","water-5.2","veg-4.5"],
    ava_keywords: ["arrowhead","sagittaria","broadleaf arrowhead","duck potato","wapato"]
  },

  // ── NON-NATIVE / INVASIVE FLAGS ───────────────────────────────────────────
  // These are flagged automatically as LOW FIT — important for SITES veg-4.3

  "cynodon_dactylon": {
    commonName: "Bermuda Grass", scientificName: "Cynodon dactylon",
    sizeClass: "Grass", nativeToNC: false, invasive: true,
    soil: { drainageClasses: ["Well drained","Moderately well drained"], phMin: 5.5, phMax: 8.0, textures: [] },
    light: { tolerance: "Full sun", minPAR: 20, optimalPAR: 34 },
    water: { droughtTol: "High", floodTol: "Low", annualPrecipMin: 15, annualPrecipMax: 80 },
    sites_credits: [],   // Penalizes veg-4.3
    penalizes: ["veg-4.3"],
    ava_keywords: ["bermuda grass","bermudagrass","cynodon","wiregrass","devils grass"]
  },

  "ligustrum_sinense": {
    commonName: "Chinese Privet", scientificName: "Ligustrum sinense",
    sizeClass: "Shrub", nativeToNC: false, invasive: true,
    soil: { drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained"], phMin: 5.0, phMax: 8.0, textures: [] },
    light: { tolerance: "Part shade to Full sun", minPAR: 6, optimalPAR: 18 },
    water: { droughtTol: "High", floodTol: "Moderate", annualPrecipMin: 20, annualPrecipMax: 70 },
    sites_credits: [],
    penalizes: ["veg-4.3"],
    ava_keywords: ["chinese privet","privet","ligustrum","shrub privet"]
  },

  "lonicera_japonica": {
    commonName: "Japanese Honeysuckle", scientificName: "Lonicera japonica",
    sizeClass: "Vine", nativeToNC: false, invasive: true,
    soil: { drainageClasses: ["Well drained","Moderately well drained","Somewhat poorly drained"], phMin: 5.0, phMax: 8.0, textures: [] },
    light: { tolerance: "Full sun to Part shade", minPAR: 8, optimalPAR: 22 },
    water: { droughtTol: "High", floodTol: "Low", annualPrecipMin: 20, annualPrecipMax: 70 },
    sites_credits: [],
    penalizes: ["veg-4.3"],
    ava_keywords: ["japanese honeysuckle","lonicera japonica","invasive honeysuckle"]
  },

  "rosa_multiflora": {
    commonName: "Multiflora Rose", scientificName: "Rosa multiflora",
    sizeClass: "Shrub", nativeToNC: false, invasive: true,
    soil: { drainageClasses: ["Well drained","Moderately well drained"], phMin: 5.5, phMax: 7.5, textures: [] },
    light: { tolerance: "Full sun to Part shade", minPAR: 10, optimalPAR: 24 },
    water: { droughtTol: "Moderate", floodTol: "Low", annualPrecipMin: 25, annualPrecipMax: 65 },
    sites_credits: [],
    penalizes: ["veg-4.3"],
    ava_keywords: ["multiflora rose","rosa multiflora","wild rose","invasive rose"]
  }

}; // end AVA_PLANTS
