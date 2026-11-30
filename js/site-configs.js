/* site-configs.js — Site Configuration Data for AVA V3
 * Extracted from app.js monolith. Exposes: window.SITE_CONFIGS
 */

// ========== SITE CONFIGS ==========
const SITE_CONFIGS = {
  'holland-bowl': {
    id: 'holland-bowl', name: 'Holland Bowl', shortName: 'Holland Bowl',
    college: 'Landscape Architecture', slogan: 'Digital Twin for Holland Bowl',
    baselineImage: 'baselines/holland-bowl.jpg',
    metrics: { totalArea: 65340, totalAreaAcres: 1.5, elevationDrop: 18, soilType: 'Urban Land (Anthropogenic Fill)' }, baselineScore: 110,
    history: { title: 'The Story of Holland Bowl', summary: 'Known as "The Yard," the Holland Bowl is a dramatic 1.5-acre concave landscape between Carver Hall and Sockwell Hall.' },
    projectGoals: {
      focus: 'campus-stormwater-landscape',
      avoid: ['decorative water features', 'reflecting pools', 'fountains', 'open water channels'],
      prioritize: ['stormwater management', 'native Piedmont canopy', 'campus gathering', 'bold geometric forms', 'institutional pride'],
      character: 'Bold, dramatic, institutional pride — a world-class sustainable campus landscape.'
    },
    suggestedPrompts: [
      {
        label: '🪑 Make The Yard better',
        title: 'Casual — good starting point for students who just want a nicer outdoor space',
        prompt: 'Make The Yard more comfortable and inviting with shade trees, seating areas to hang out and study, and better pathways around the bowl'
      },
      {
        label: '🌿 Native plantings + bioretention',
        title: 'Sustainability-focused — tackles the biggest scoring gaps',
        prompt: 'Add terraced native plant beds along the bowl slopes with Little Bluestem and Black-eyed Susan, a bioretention meadow at the lowest center point to capture the stormwater that pools there naturally, Willow Oak shade trees ringing the perimeter, and an accessible gravel loop path connecting all sides of the bowl'
      },
      {
        label: '🏟️ Full campus living room',
        title: 'Context-aware — designed around what The Yard actually is: an 18-foot bowl with a steam vent problem, a 2/28 materials score, and 300 students walking through it every day',
        prompt: 'Redesign Holland Bowl as NC A&T\'s premier outdoor campus gathering space. Terrace the north and south bowl slopes with three levels of reclaimed brick seat walls forming a natural amphitheater holding 300 students for events, performances, and daily campus life. Plant a ring of 8 Willow Oaks on 30-foot centers along the rim — providing 60% canopy cover by year 10 and critical summer heat relief. At the bowl center install a 2,000 SF bioretention meadow planted with Little Bluestem, Switchgrass, Black-eyed Susan, and Joe-Pye Weed — treating the stormwater that already naturally collects in the concave basin. In the northern quadrant where the subterranean steam vent prevents turf growth, install heat-tolerant Miscanthus and Muhlenbergia grasses around a Corten steel interpretive art installation that celebrates the hidden campus steam infrastructure — turning the biggest liability into the most memorable campus landmark. Add an ADA-accessible decomposed granite loop path around the full bowl perimeter for daily use and evening safety with solar-powered path lighting. Install five interpretive signage stations explaining the SITES v2 digital twin research process — making the LA program\'s research visible to every student who walks through.'
      }
    ],
    sections: [
      { id: 1, name: 'Site Context', maxPts: 14, assumed: true, assumedPts: 14, keywords: [] },
      { id: 2, name: 'Pre-Design', maxPts: 4, assumed: true, assumedPts: 4, keywords: [] },
      { id: 3, name: 'Water', maxPts: 36, assumed: true, assumedPts: 24, keywords: [
        'rain garden','bioswale','stormwater','retention','infiltration','runoff','permeable','cistern','drainage','swale',
        'green infrastructure','greywater','irrigation','watershed','water harvest','water feature','fountain','pond','stream',
        'creek','channel','basin','rain','flood','drain','gutter','downspout','splash pad','wetland','bog','water recycl',
        'catch basin','flow','curb cut','trench','dry well','french drain','water collect','rain barrel','sprinkler',
        'drip irrig','water stor','overflow','detention','rooftop runoff','porous',
        // natural language additions
        'catch rainwater','collect rainwater','collect water','absorb water','soak up rain','reduce flooding',
        'flood prevention','flood control','water conservation','save water','drought resistant','drought tolerant',
        'water-wise','water friendly','water reuse','harvest rainwater','manage water','slow the water',
        'reduce runoff','water management','porous surface','pervious','water capture','water retention pond',
        'rain capture','no more flooding','fix flooding','water infiltration','groundwater recharge'
      ]},
      { id: 4, name: 'Soil + Vegetation', maxPts: 40, assumed: true, assumedPts: 28, keywords: [
        'soil','vegetation','native','plant','tree','canopy','meadow','compost','mulch','pollinator','habitat','biodiversity',
        'redbud','oak','prairie','groundcover','shrub','root zone','topsoil','flower','garden','grass','lawn','turf','hedge',
        'vine','moss','fern','ivy','bush','wildflower','bloom','seed','leaf','branch','forest','grove','orchard','herb',
        'planting bed','raised bed','planter','succulent','bamboo','dogwood','maple','magnolia','azalea','hydrangea',
        'butterfly','bee','bird','rose','lavender','daylil','hosta','ornamental','annual','perennial','landscape',
        'green space','meadow grass','clover','native grass','switchgrass','bluestem','sedge','aster','coneflower',
        'black-eyed susan','milkweed','ecosystem','food forest','fruit tree','shade tree','evergreen','pine','cedar',
        'holly','cherry','crepe myrtle','wisteria','jasmine','ground cover','cover crop','erosion control','root',
        // natural language additions
        'add trees','plant trees','more trees','colorful plants','colorful flowers','beautiful plants','lush planting',
        'lush garden','add flowers','flower bed','flower beds','add plants','more plants','garden bed','planting beds',
        'wildlife','wildlife habitat','animal habitat','attract birds','attract butterflies','attract bees',
        'carbon sequestration','air quality','oxygen','ecological restoration','restore ecology','naturalistic',
        'natural area','native landscape','living landscape','green buffer','add greenery','more green',
        'restore soil','heal the soil','healthy soil','soil health','organic soil','soil amendment',
        'urban forest','urban canopy','shade trees','more shade','lush','vibrant plants','colorful landscape',
        'restore vegetation','restore plants','ecological','nature-based'
      ]},
      { id: 5, name: 'Materials', maxPts: 28, assumed: true, assumedPts: 2, keywords: [
        'reclaimed','brick','FSC','recycled','gravel','local material','salvaged','permeable paver','concrete','timber',
        'steel','stone','sustainabl','wood','lumber','metal','iron','copper','glass','tile','mosaic','granite','marble',
        'slate','flagstone','cobble','paver','boardwalk','railing','fence','gate','wall','retaining','gabion','corten',
        'terracotta','composite','rubber','surface','asphalt','decking','terrace','step','stair','masonry','mortar',
        'aggregate','sandstone','bluestone','limestone','natural stone','rock','boulder','stepping stone','edging',
        'curb','bollard','post','column','arch','trellis','arbor','pergola frame','structure','material',
        // natural language additions
        'eco-friendly material','sustainable material','green material','low carbon material','responsible material',
        'ethical sourcing','upcycled','repurposed material','reused material','recycle material','environmentally friendly',
        'natural material','organic material','zero waste material','local stone','regional material','reuse',
        'recycled content','reclaimed wood','reclaimed brick','salvage','sustainable path','eco path',
        'green paving','responsible building','low impact material','durable material','long lasting'
      ]},
      { id: 6, name: 'Human Health', maxPts: 30, assumed: true, assumedPts: 5, keywords: [
        'health','well-being','accessibility','ADA','seating','shade','trail','path','gathering','plaza','recreation',
        'lighting','bench','wellness','mental health','outdoor classroom','walkway','sidewalk','ramp','handrail','sit',
        'chair','table','picnic','hammock','swing','play','sport','exercise','yoga','rest','relax','meditat','quiet',
        'calm','comfort','canopy cover','umbrella','pergola','gazebo','pavilion','shelter','amphitheater','stage',
        'court','field','lawn area','dog park','accessible','wheelchair','stroller','jogging','running','bike',
        'walk','stroll','social','community','people','inclusive','safe','night','evening','view','overlook',
        'terrace seat','lounge','reading','study','nook','pocket park','open space','fresh air','nature','outdoor',
        'shade structure','sun protection','cooling','mist','water play','splash','kids','children','family',
        'elder','senior','universal design','grab bar','tactile','braille','audio',
        // natural language additions
        'comfortable','welcoming','inviting','cozy','fun space','playful','social space','meeting place','hangout',
        'student hangout','student area','campus life','gather outside','community building','outdoor room',
        'lunch area','eating outside','outdoor dining','study spot','study outside','outdoor study',
        'stress relief','relaxation zone','restorative','biophilic','nature therapy','healing garden','therapeutic',
        'active transportation','pedestrian','pedestrian friendly','walkable','connected paths',
        'bike rack','bike parking','cyclist','bike lane','shade cover','shaded area','cool area',
        'comfortable seating','sitting area','rest area','gathering space','group seating','social seating',
        'people-friendly','human scale','inviting space','safe at night','well lit','lighting at night'
      ]},
      { id: 7, name: 'Construction', maxPts: 8, assumed: true, assumedPts: 8, keywords: [] },
      { id: 8, name: 'Operations', maxPts: 18, assumed: true, assumedPts: 18, keywords: [] },
      { id: 9, name: 'Education', maxPts: 14, assumed: true, assumedPts: 3, keywords: [
        'interpretive','signage','classroom','outdoor learning','educational','wayfinding','QR code','exhibit',
        'demonstration','living lab','sign','label','map','kiosk','display','mural','art','sculpture','monument',
        'memorial','history','heritage','cultural','story','narrative','plaque','marker','information','learn',
        'teach','tour','guide','museum','gallery','installation','interactive','student','campus','identity',
        'botanical label','species','nature trail','discover','explore','workshop','event','program','outreach',
        // natural language additions
        'add signs','informational signs','info signs','educational display','campus pride','aggie pride',
        'school pride','campus history','nature facts','plant information','environmental education',
        'STEM','outdoor STEM','science display','ecology education','biodiversity awareness',
        'sustainability awareness','environmental awareness','green campus','teaching garden',
        'learning station','learning path','discovery trail','campus story','heritage display',
        'explain','awareness','inform people','show students','educate visitors','campus identity'
      ]},
      { id: 10, name: 'Innovation', maxPts: 8, assumed: true, assumedPts: 4, keywords: [
        'IoT','sensor','grey water','smart','digital twin','drone','AI','solar','renewable','green roof','innovation',
        'technology','app','monitor','data','camera','wifi','charging','USB','electric','battery','LED','automated',
        'robot','panel','wind','turbine','geothermal','rain barrel','compost bin','smart irrig','weather station',
        'EV','electric vehicle','charging station','microgrid','net zero','carbon','climate','adaptive','resilient',
        'modular','prefab','3D print','biochar','mycorrhiz','phytoremedi','living wall','vertical garden',
        // natural language additions
        'high tech','smart campus','connected campus','digital campus','real-time monitoring','track data',
        'measure performance','analytics','automation','energy efficient','cutting edge','research pilot',
        'prototype','living laboratory','testbed','innovation hub','green tech','eco tech','smart water',
        'smart grid','zero waste tech','circular','sustainability tech','data collection','data-driven'
      ]}
    ],
    tierThresholds: { certified: 70, silver: 85, gold: 100, platinum: 135 },
    videoOverview: 'baselines/Holland_Bowl_History.mp4',
    downloadPrefix: 'AVA-HollandBowl', lat: 36.074849, lng: -79.774697, elevation: 270,
    pinColor: [253, 185, 39], tagClass: 'active', tagLabel: 'Holland Bowl',
    popupDesc: 'The Yard — 1.5-acre concave landscape for SITES v2 design',
    popupStats: [
      { value: '1.5 ac', label: 'Area' },
      { value: '18 ft', label: 'Elev. Drop' },
      { value: 'Urban Fill', label: 'Soil' },
      { value: '110/200', label: 'Baseline' }
    ],
    siteContext: 'The Holland Bowl ("The Yard") is a dramatic 1.5-acre concave intramural/event field between Carver Hall (red brick, north) and Sockwell Hall (red brick, south). The terrain drops 18 feet from rim to basin. SOIL: NRCS Web Soil Survey classifies the substrate as Urban Land (anthropogenic fill) rather than native Piedmont soil — disturbed, compacted conditions that narrow the ecologically appropriate native species palette. WATER (24/36): Concave topography naturally collects stormwater from surrounding impervious surfaces — passive precipitation management. CRITICAL CONSTRAINT: Linear zone of persistent turf dieback along the northern quadrant caused by a subterranean steam vent corridor producing localized soil heating, preventing turf establishment. VEGETATION (28/40): Overwhelmingly managed turfgrass. Zone 1 (bowl center): 50-70% cover rated FAIR-POOR from foot traffic compaction and standing water stress. Lowest-elevation zone: 40-60% cover under stress. Zone 3 (peripheral edges): Significant maintenance deficiencies — foundation shrubs with systemic stress, several Lagerstroemia indica (crape myrtles), one rated CRITICAL for structural failure. MATERIALS (2/28): Primarily turfgrass composition — no significant built infrastructure, material reuse, or sustainable sourcing. HUMAN HEALTH (5/30): Busy pedestrian thoroughfare and Dell Medical School focal point but provides minimal spatial differentiation, social affordance, or restorative quality — no accessible loop paths, study nooks, or inclusive seating. EDUCATION (3/14): Actively used as pedagogical digital twin pilot by LA program but no physical educational elements or interpretive signage. INNOVATION (4/8): SITES v2 as organizing schema for multi-source data architecture (UAV photogrammetry, AI planimetrics, field reconnaissance) bridging LA education and applied campus planning.',
    team: [
      { name: 'Dr. Christopher Hopper', role: 'PI' },
      { name: 'AVA AI', role: 'Designer' },
      { name: 'LA Students', role: 'Studio' }
    ]
  },
  'inspiration-courtyard': {
    id: 'inspiration-courtyard', name: 'Inspiration Courtyard', shortName: 'Inspiration Courtyard',
    college: 'College of Engineering', slogan: 'Digital Twin for Inspiration Courtyard',
    baselineImage: 'baselines/inspiration-courtyard.jpg',
    metrics: {
      totalArea: 17568,              // source: studio takeoff S27, corrected 24 Oct 2026 (17,567.7 SF hardscape + softscape inside the studio boundary; was 14845 summer model, 12196 legacy)
      totalAreaAcres: 0.40,          // source: studio takeoff (0.403 ac)
      elevationDrop: 3,              // source: studio boards (~1 m grade transition to east walk at the SE stair)
      soilType: 'Compacted Piedmont Clay', // unverified: no lab data (MI07)
      seedGift: 140000,              // $140,000 in hand; fundraising target not set here
      // ── Studio takeoff (MEASURED off the studio basemap, S27) ──
      existingHardscapeSF: 9011,     // source: 7409.7 walks + 770.6 seating and walls + 41.2 stair + 789.8 awnings (was 7121)
      existingPlazaSF: 7410,         // source: walks and plaza paving 7409.7 SF (was 5828)
      existingSoftscapeSF: 8556,     // source: softscape 8556.4 SF (was 5624)
      existingClassesSF: {           // source: studio takeoff S27 / Key Sheet (SOFT 1-9, HARD 1-9)
        lawn: 8556,                  // softscape (lawns, beds, planting spot)
        walks: 7410,                 // walks and plaza paving
        covered: 790,                // blue awnings (paving beneath counted as awning)
        seating: 771,                // concrete seating and walls
        stairs: 41                   // southeast stair
      },
      northStripUnclassifiedSF: 0,   // no unclassified strip: the north lawn along Monroe Hall (2302 SF) is softscape in the studio takeoff
      canopyCoverPct: 15.0,          // source: 2,642 SF crowns T1-T4 / 17,615 SF enclosed by the studio boundary
      buildingWallFace1SF: 4440,     // gross wall face, windows not netted, unverified, not in studio registers
      buildingWallFace2SF: 3796,     // gross wall face, windows not netted, unverified, not in studio registers
      existingTrees: 4,              // source: four mature trees T1-T4 (crowns ~63, 140, 38, 23 m2)
      existingSeatWalls: true,       // curved masonry seat walls present
      existingFurniture: true,       // metal table + seating cluster
      studioBaseline: {              // metadata provenance
        date: '2026-10-25',
        status: 'measured off the studio basemap; not a survey or property line',
        source: 'studio takeoff S27 (corrected 24 Oct 2026); boards reissued 25 Oct 2026'
      }
    }, baselineScore: 63,            // assumed starting values supplied by Chris; see studio Board 05 (AS12)
    history: {
      title: 'Inspiration Courtyard — Monroe Hall Environs',
      summary: 'An institutional courtyard and pedestrian thoroughfare framed by Monroe Hall, McNair Hall, and Fort IRC Building. Studio boundary of 0.40 acre (17,568 SF): 51% hardscape (9,011 SF) and 49% softscape (8,556 SF), measured off the studio basemap. Four mature canopy trees cover ~15% of the site, with about a third of unpaved ground worn. $140,000 in hand targets soil remediation, stormwater bioretention, and native Piedmont biodiversity restoration.'
    },
    projectGoals: {
      focus: 'engineering-ecology-showcase',
      avoid: ['decorative water features', 'reflecting pools', 'fountains', 'water channels'],
      prioritize: ['Patrick Blanc living walls', 'rain gardens at downspouts', 'parametric overhead structures', 'engineering heritage', 'permaculture guilds', 'parking lot screening'],
      character: 'Patrick Blanc-inspired — engineering meets ecology. The crown jewel where dramatic living walls celebrate the #1 producer of Black engineers.'
    },
    suggestedPrompts: [
      {
        label: '🌿 Make it green',
        title: 'Casual — good starting point',
        prompt: 'Add shade trees, native plants, and comfortable seating so students can relax and study outside between classes'
      },
      {
        label: '💧 Sustainable design',
        title: 'Sustainability-focused',
        prompt: 'Add permeable pavers, native Piedmont plantings, rain gardens at the building downspouts, and shaded seating areas with Eastern Redbud trees for fall color'
      },
      {
        label: '⚡ Full engineering lab',
        title: 'Context-aware — based on what this building actually is and who uses it',
        prompt: 'Design the Inspiration Courtyard as a living engineering laboratory. Center the design on The Bent monument with three Eastern Redbud trees in a south-facing arc for afternoon shade. Replace all concrete with permeable brick pavers reducing runoff by 90%. Install two bioretention rain gardens at Monroe Hall and McNair Hall downspouts planted with Juncus effusus, Carex, Swamp Milkweed, and Joe-Pye Weed. Add south-facing stone seat walls creating a sheltered outdoor classroom alcove. Include an IoT environmental sensor kiosk streaming soil moisture and stormwater data live to engineering classrooms. Decompact the existing tree root zones with AirSpade treatment. Add solar-powered LED pathway lighting integrated into the existing blue canopy structure. Native shrubs of Inkberry, Wax Myrtle, and Virginia Sweetspire along building bases.'
      }
    ],
    sections: [
      { id: 1, name: 'Site Context', maxPts: 14, assumed: true, assumedPts: 14, keywords: [] },
      { id: 2, name: 'Pre-Design', maxPts: 4, assumed: true, assumedPts: 4, keywords: [] },
      { id: 3, name: 'Water', maxPts: 36, assumed: true, assumedPts: 2, keywords: [
        'rain garden','bioswale','stormwater','retention','infiltration','runoff','permeable','drainage','bioretention',
        'flow-through planter','downspout','roof runoff','porous concrete','permeable paver','groundwater recharge',
        'water harvest','cistern','greywater','green infrastructure','water feature','fountain','pond','stream',
        'basin','rain','flood','drain','gutter','splash pad','wetland','water recycling','recycled water','catch basin','flow','curb cut',
        'trench','dry well','french drain','rain barrel','sprinkler','drip irrigation','water storage','detention','porous',
        'channel','swale','water collect','water collection','rooftop runoff','overflow',
        'catch rainwater','collect rainwater','absorb water','soak up rain','reduce flooding','flood prevention',
        'flood control','water conservation','save water','drought resistant','drought tolerant','water-wise',
        'water friendly','water reuse','harvest rainwater','manage water','slow the water','reduce runoff',
        'water management','porous surface','pervious','water capture','rain capture','fix flooding',
        'water infiltration','no more flooding'
      ]},
      { id: 4, name: 'Soil + Vegetation', maxPts: 40, assumed: true, assumedPts: 5, keywords: [
        'soil','vegetation','native','plant','tree','canopy','oak','Willow Oak','compost','mulch','pollinator','habitat',
        'biodiversity','root zone','topsoil','decompaction','AirSpade','Redbud','Dogwood','Carex','sedge','fern',
        'groundcover','Joe-Pye Weed','Swamp Milkweed','Juncus','understory','shrub','meadow','organic amendment',
        'flower','garden','grass','lawn','turf','hedge','vine','moss','ivy','bush','wildflower','bloom','seed',
        'planting bed','raised bed','planter','azalea','hydrangea','butterfly','bee','bird','rose','lavender',
        'perennial','annual','landscape','green space','native grass','coneflower','black-eyed susan','milkweed',
        'ecosystem','shade tree','evergreen','holly','cherry','crepe myrtle','ground cover','cover crop',
        'erosion control','root','living wall','green wall','vertical garden','herb','food','fruit','vegetable',
        'add trees','plant trees','more trees','colorful plants','colorful flowers','beautiful plants','lush planting',
        'add flowers','flower bed','flower beds','add plants','more plants','garden bed','planting beds',
        'wildlife','wildlife habitat','animal habitat','attract birds','attract butterflies','attract bees',
        'carbon sequestration','air quality','ecological restoration','naturalistic','natural area',
        'native landscape','living landscape','green buffer','add greenery','more green','restore soil',
        'healthy soil','soil health','organic soil','urban forest','urban canopy','lush','vibrant plants',
        'colorful landscape','restore vegetation','ecological','nature-based','green facade'
      ]},
      { id: 5, name: 'Materials', maxPts: 28, assumed: true, assumedPts: 6, keywords: [
        'reclaimed','brick','FSC','recycled','gravel','local material','salvaged','permeable paver','concrete','timber',
        'steel','stone','sustainable','sustainability','porous concrete','Corten','retaining wall','wood','lumber','metal','iron',
        'copper','glass','tile','mosaic','granite','marble','slate','flagstone','cobble','paver','boardwalk','railing',
        'fence','gate','wall','gabion','terracotta','composite','surface','asphalt','decking','terrace','step',
        'stair','masonry','aggregate','sandstone','bluestone','limestone','natural stone','rock','boulder',
        'stepping stone','edging','curb','bollard','post','column','arch','trellis','arbor','structure','material',
        'eco-friendly material','sustainable material','green material','low carbon material','responsible material',
        'upcycled','repurposed material','reused material','recycle material','environmentally friendly',
        'natural material','zero waste material','local stone','regional material','reuse','recycled content',
        'reclaimed wood','reclaimed brick','salvage','eco path','green paving','responsible building',
        'low impact material','durable material'
      ]},
      { id: 6, name: 'Human Health', maxPts: 30, assumed: true, assumedPts: 4, keywords: [
        'health','well-being','accessibility','ADA','seating','shade','path','gathering','plaza','lighting','LED',
        'solar','bench','meditation','wellness','outdoor classroom','pedestrian','walkway','walkways','dappled shade',
        'sit','chair','table','picnic','hammock','swing','play','sport','exercise','yoga','rest','relax',
        'meditate','quiet','calm','comfort','pergola','gazebo','pavilion','shelter','amphitheater','stage',
        'accessible','wheelchair','stroller','walk','stroll','social','socializing','socialize','community','people','inclusive','safe',
        'night','evening','view','lounge','reading','study','nook','open space','fresh air','nature','outdoor',
        'shade structure','cooling','mist','kids','children','family','elder','senior','universal design',
        'trail','recreation','jogging','bike','running','pocket park',
        'comfortable','welcoming','inviting','cozy','fun space','social space','meeting place','hangout',
        'student hangout','student area','campus life','gather outside','community building','outdoor room',
        'lunch area','eating outside','outdoor dining','study spot','study outside','outdoor study',
        'stress relief','relaxation zone','restorative','biophilic','nature therapy','therapeutic',
        'pedestrian friendly','walkable','connected paths','bike rack','shaded area','cool area',
        'comfortable seating','sitting area','rest area','gathering space','group seating',
        'people-friendly','inviting space','safe at night','well lit','lighting at night'
      ]},
      { id: 7, name: 'Construction', maxPts: 8, assumed: true, assumedPts: 8, keywords: [] },
      { id: 8, name: 'Operations', maxPts: 18, assumed: true, assumedPts: 18, keywords: [] },
      { id: 9, name: 'Education', maxPts: 14, assumed: true, assumedPts: 2, keywords: [
        'interpretive','signage','classroom','outdoor learning','educational','wayfinding','QR code','exhibit',
        'demonstration','living lab','stormwater education','plant ID','sign','label','map','kiosk','display',
        'mural','art','sculpture','monument','memorial','history','heritage','cultural','story','narrative',
        'plaque','marker','information','learn','teach','tour','guide','installation','interactive','student',
        'campus','identity','botanical label','species','nature trail','discover','explore','workshop','event',
        'program','outreach','engineering heritage','STEM',
        'add signs','informational signs','educational display','campus pride','aggie pride','school pride',
        'campus history','nature facts','plant information','environmental education','outdoor STEM',
        'science display','ecology education','biodiversity awareness','sustainability awareness',
        'green campus','teaching garden','learning station','learning path','discovery trail',
        'campus story','heritage display','explain','awareness','inform people','show students','educate visitors'
      ]},
      { id: 10, name: 'Innovation', maxPts: 8, keywords: [
        'IoT','sensor','grey water','smart','digital twin','drone','AI','solar panel','renewable','innovation',
        'flow-through','pneumatic','soil sensor','technology','app','monitor','data','camera','wifi','charging',
        'USB','electric','battery','LED','automated','robot','panel','wind','turbine','geothermal','rain barrel',
        'compost bin','smart irrigation','weather station','EV','electric vehicle','charging station','microgrid',
        'net zero','carbon','climate','adaptive','resilient','modular','living wall','vertical garden','green roof',
        'high tech','smart campus','connected campus','digital campus','real-time monitoring','track data',
        'analytics','automation','energy efficient','cutting edge','research pilot','prototype','living laboratory',
        'testbed','innovation hub','green tech','eco tech','smart water','zero waste tech','circular',
        'sustainability tech','data collection','data-driven','AI monitoring'
      ]}
    ],
    tierThresholds: { certified: 70, silver: 85, gold: 100, platinum: 135 },
    videoOverview: 'baselines/IC_Overview.mp4',
    downloadPrefix: 'AVA-InspirationCourtyard', lat: 36.072362, lng: -79.775697, elevation: 268,
    pinColor: [0, 70, 132], tagClass: 'active', tagLabel: 'Inspiration Courtyard',
    popupDesc: 'Monroe Hall Courtyard — $140K seed gift SITES v2 ecological renovation',
    popupStats: [
      { value: '0.40 ac', label: 'Area' },
      { value: '$140K', label: 'Seed Gift' },
      { value: 'Compacted Clay', label: 'Soil' },
      { value: '63/200', label: 'Baseline' }
    ],
    siteContext: 'The Inspiration Courtyard is an institutional courtyard and pedestrian thoroughfare framed by Monroe Hall and McNair Hall — multi-story red brick buildings with horizontal window banding, classical stone entryway surrounds, enclosed pedestrian bridges, and covered walkways with arched metal roofing (bright blue corrugated metal awning canopies on engineering buildings). MONUMENT: "The Bent" (Tau Beta Pi engineering monument) — a bronze/metal sculpture mounted on a brick pedestal with a dedication plaque — serves as the central spatial node between buildings, interacting with the blue architectural canopy structure, concrete seat walls, and building entrances. CURRENT CONDITIONS: Studio boundary of 0.40 acre (17,568 SF), measured off the studio basemap: 51% hardscape (9,011 SF: walks and plaza 7,410, seating and walls 771, southeast stair 41, blue awnings 790) and 49% softscape (8,556 SF). Four mature canopy trees provide about 15% canopy cover (2,642 SF), with approximately 34% of unpaved ground showing wear or bare soil. SOIL & WATER: Compacted Piedmont clay substrate with 4 building downspouts along the Monroe Hall frontage; stormwater currently managed through gray surface grates with no biological bioretention (Water: 2/36, Soil+Veg: 5/40). MATERIALS (6/28): Existing curved concrete seat walls, brick surfaces, and metal furnishings offer opportunities for adaptive reuse. GRADE & ACCESS: The courtyard floor is nearly level, transitioning ~3 ft (~1m) up to the east walkway via a 7-riser stair (with an ~84m stair-free route from the east). EDUCATION & INNOVATION: "The Bent" monument provides a pedagogical and heritage anchor for engineering identity, but currently lacks interpretive signage or environmental monitoring integration. PRIORITY INTERVENTIONS: (1) Soil decompaction and compost amendment in worn turf and root zones, (2) Bioretention rain gardens capturing Monroe Hall roof drainage, (3) Permeable pavers to improve infiltration and walking surfaces, (4) Native Piedmont planting palette (Eastern Redbud, Dogwood, Carex sedges, Inkberry, Joe-Pye Weed), (5) Interpretive and STEM educational elements, (6) Enhanced shaded seating and gathering spaces.',
    team: [
      { name: 'Dr. Christopher Hopper', role: 'PI' },
      { name: 'AVA AI', role: 'Designer' },
      { name: 'Engineering', role: 'Client' }
    ]
  },
  'woodland-garden': {
    id: 'woodland-garden', name: 'Woodland Garden', shortName: 'Woodland Garden',
    college: 'Dr. Yang\'s Research Lab', slogan: 'Digital Twin for Woodland Garden',
    baselineImage: 'baselines/woodland-garden.jpg',
    metrics: { totalArea: 21780, totalAreaAcres: 0.5, elevationDrop: 6, soilType: 'Piedmont Forest Loam' }, baselineScore: 110,
    history: {
      title: 'Woodland Garden — Forest Research Site',
      summary: 'A half-acre woodland terracing pilot study within NC A&T\'s mature deciduous forest canopy. Dr. Yang\'s five-layer "rice paddy" terracing system captures precipitation passively — no supplemental irrigation for two years. Tissue-culture ginger, Black Cohosh (est. 2014), and 100% organic compost from Brooks Contractors form the foundation of a living research laboratory.'
    },
    projectGoals: {
      focus: 'ecological-restoration',
      avoid: ['engineering', 'buildings', 'parking', 'concrete', 'brick', 'parametric', 'scaffolding', 'urban', 'plaza'],
      prioritize: ['native woodland plants', 'forest floor restoration', 'spring ephemerals', 'research infrastructure', 'contemplation', 'forest bathing', 'phenology', 'ADA trail upgrades', 'interpretive signage', 'terrace framing', 'immersive education'],
      character: 'A living laboratory — gentle, natural, research-focused. The design hand should be invisible.'
    },
    sections: [
      { id: 1, name: 'Site Context', maxPts: 14, assumed: true, assumedPts: 14, keywords: [] },
      { id: 2, name: 'Pre-Design', maxPts: 4, assumed: true, assumedPts: 4, keywords: [] },
      { id: 3, name: 'Water', maxPts: 36, assumed: true, assumedPts: 24, keywords: [
        'rain garden','bioswale','stormwater','retention','infiltration','runoff','permeable','cistern','drainage','swale',
        'green infrastructure','greywater','irrigation','watershed','water harvest','ephemeral stream','vernal pool',
        'terracing','water feature','fountain','pond','stream','creek','channel','basin','rain','flood','drain',
        'wetland','bog','water recycl','catch basin','flow','french drain','rain barrel','water collect','detention',
        'catch rainwater','collect rainwater','absorb water','soak up rain','reduce flooding','flood prevention',
        'water conservation','save water','drought resistant','drought tolerant','water-wise','water friendly',
        'water reuse','harvest rainwater','manage water','slow the water','reduce runoff','water management',
        'porous surface','pervious','water capture','rain capture','fix flooding','water infiltration'
      ]},
      { id: 4, name: 'Soil + Vegetation', maxPts: 40, assumed: true, assumedPts: 28, keywords: [
        'soil','vegetation','native','plant','tree','canopy','woodland','fern','compost','mulch','pollinator','habitat',
        'biodiversity','oak','hickory','maple','dogwood','groundcover','shrub','root zone','topsoil','mycorrhizal',
        'fungi','understory','wildflower','trillium','bloodroot','hepatica','mayapple','solomon seal','ginger',
        'Black Cohosh','flower','garden','grass','hedge','vine','moss','ivy','bush','bloom','seed','leaf','branch',
        'forest','grove','herb','planting bed','raised bed','planter','butterfly','bee','bird','rose','lavender',
        'perennial','annual','landscape','green space','native grass','sedge','aster','coneflower','milkweed',
        'ecosystem','food forest','fruit tree','shade tree','evergreen','pine','cedar','holly','cherry',
        'ground cover','cover crop','erosion control','root','meadow',
        'add trees','plant trees','more trees','colorful plants','colorful flowers','beautiful plants','lush planting',
        'add flowers','flower bed','add plants','more plants','garden bed','wildlife','wildlife habitat',
        'animal habitat','attract birds','attract butterflies','attract bees','carbon sequestration','air quality',
        'ecological restoration','naturalistic','natural area','native landscape','living landscape',
        'restore soil','healthy soil','soil health','organic soil','urban forest','lush','vibrant plants',
        'restore vegetation','ecological','nature-based','forest floor','woodland floor','spring ephemerals'
      ]},
      { id: 5, name: 'Materials', maxPts: 28, assumed: true, assumedPts: 2, keywords: [
        'reclaimed','wood','FSC','recycled','gravel','local material','salvaged','permeable','natural stone','timber',
        'log','boardwalk','sustainabl','decomposed granite','terrace framing','retaining wall','lumber','metal',
        'stone','flagstone','cobble','railing','fence','gate','wall','step','stair','stepping stone','edging',
        'post','trellis','arbor','bridge','handrail','deck','platform','boulder','rock','bark','chip','surface',
        'aggregate','material','structure','rustic','hand-hewn','split rail','cedar','locust','bamboo material',
        'eco-friendly material','sustainable material','green material','natural material','responsible material',
        'upcycled','repurposed material','reused material','recycle material','environmentally friendly',
        'zero waste material','local stone','regional material','reuse','recycled content','reclaimed wood',
        'salvage','low impact material','durable material','organic material'
      ]},
      { id: 6, name: 'Human Health', maxPts: 30, assumed: true, assumedPts: 5, keywords: [
        'health','well-being','accessibility','ADA','seating','shade','trail','path','gathering','meditation',
        'lighting','bench','wellness','mental health','forest bathing','shinrin-yoku','contemplation','quiet',
        'restorative','walkway','ramp','handrail','sit','chair','hammock','swing','rest','relax','calm',
        'comfort','pergola','gazebo','pavilion','shelter','accessible','wheelchair','stroller','walk','stroll',
        'social','community','people','inclusive','safe','view','overlook','lounge','reading','study','nook',
        'open space','fresh air','nature','outdoor','shade structure','cooling','family','elder','senior',
        'universal design','grab bar','tactile','picnic','table','exercise','yoga','jogging','running','bike',
        'comfortable','welcoming','inviting','cozy','fun space','social space','meeting place','hangout',
        'student area','campus life','stress relief','relaxation zone','biophilic','nature therapy',
        'therapeutic','healing garden','pedestrian friendly','walkable','shaded area','cool area',
        'comfortable seating','sitting area','rest area','gathering space','people-friendly','inviting space',
        'safe at night','well lit','sensory garden','peaceful','tranquil','immersive','mindful'
      ]},
      { id: 7, name: 'Construction', maxPts: 8, assumed: true, assumedPts: 8, keywords: [] },
      { id: 8, name: 'Operations', maxPts: 18, assumed: true, assumedPts: 18, keywords: [] },
      { id: 9, name: 'Education', maxPts: 14, assumed: true, assumedPts: 3, keywords: [
        'interpretive','signage','classroom','outdoor learning','educational','wayfinding','QR code','exhibit',
        'demonstration','living lab','plant ID','ecology','research','phenology','sign','label','map','kiosk',
        'display','mural','art','sculpture','monument','memorial','history','heritage','cultural','story',
        'narrative','plaque','marker','information','learn','teach','tour','guide','installation','interactive',
        'student','botanical label','species','nature trail','discover','explore','workshop','event','program','outreach',
        'add signs','informational signs','educational display','campus pride','nature facts','plant information',
        'environmental education','STEM','outdoor STEM','science display','ecology education',
        'biodiversity awareness','sustainability awareness','teaching garden','learning station','learning path',
        'discovery trail','explain','awareness','inform people','show students','educate visitors',
        'forest education','woodland education','research display','data display','field lab'
      ]},
      { id: 10, name: 'Innovation', maxPts: 8, assumed: true, assumedPts: 4, keywords: [
        'IoT','sensor','smart','digital twin','AI','solar','renewable','innovation','microclimate','monitoring',
        'camera trap','biodiversity index','tissue culture','technology','app','monitor','data','camera','wifi',
        'charging','USB','electric','battery','LED','automated','robot','panel','wind','turbine','geothermal',
        'rain barrel','compost bin','smart irrig','weather station','EV','net zero','carbon','climate','adaptive',
        'resilient','modular','living wall','vertical garden','green roof','biochar','phytoremedi',
        'high tech','smart campus','connected campus','real-time monitoring','track data','analytics',
        'automation','energy efficient','cutting edge','research pilot','prototype','living laboratory',
        'testbed','innovation hub','green tech','eco tech','smart water','zero waste tech','circular',
        'sustainability tech','data collection','data-driven','AI monitoring','biodiversity tracking'
      ]}
    ],
    tierThresholds: { certified: 70, silver: 85, gold: 100, platinum: 135 },
    downloadPrefix: 'AVA-WoodlandGarden', lat: 36.06974645321834, lng: -79.73421003157605, elevation: 275,
    pinColor: [34, 139, 34], tagClass: 'active', tagLabel: 'Woodland Garden',
    popupDesc: 'Dr. Yang\'s woodland garden — 110/200 Gold baseline, 90-pt gap for capstone teams',
    popupStats: [
      { value: '0.5 ac', label: 'Area' },
      { value: '6 ft', label: 'Elev. Drop' },
      { value: 'Forest Loam', label: 'Soil' },
      { value: '110/200', label: 'Baseline' }
    ],
    siteContext: 'A half-acre woodland terracing pilot study within NC A&T\'s mature Piedmont hardwood forest. TERRACING SYSTEM: Five-layer "rice paddy" style terraces passively capture and slow precipitation — no supplemental irrigation for 2 years (Water: 24/36 pts). CANOPY: Towering mature Quercus (Red Oak, White Oak), Carya (Hickory), Liriodendron tulipifera (Tulip Poplar), Liquidambar (Sweetgum) — 60-80ft cathedral canopy, dappled filtered light. SOIL + VEG (28/40): Preserved mature canopy; mulched understory in-place to retain biomass; 100% organic compost from Brooks Contractors; tissue-culture ginger plots; Black Cohosh plot (est. 2014); spring ephemerals (Trillium, Bloodroot, Hepatica, Mayapple). MATERIALS (2/28): Minimal built infrastructure — agricultural fencing, farm gates, 50-gal water troughs; mulched biomass kept on-site. HUMAN HEALTH (5/30): Half-mile trail but "very bumpy," requires Gator access; lacks ADA accessibility, restorative seating, designed spatial framing. EDUCATION (3/14): Active LA program partnership + stakeholder education goals, but no physical interpretive signage or wayfinding yet. INNOVATION (4/8): Tissue-culture ginger woodland terracing is regionally innovative — direct pilot study for local stakeholder adaptation. CAPSTONE OPPORTUNITY: 90-point gap to 200-pt ceiling. Students must target Materials (terrace framing), Human Health (trail ADA upgrades, restorative seating), and Education (immersive interpretive signage) to push toward Platinum.',
    team: [
      { name: 'Dr. Yang', role: 'PI' },
      { name: 'Dr. Christopher Hopper', role: 'Co-PI' },
      { name: 'AVA AI', role: 'Designer' }
    ]
  },
  'elijah-muddy-creek': {
    id: 'elijah-muddy-creek', isCapstone: true, capstoneClass: 'Class of 2027',
    name: 'Muddy Creek Corridor (Elijah — Capstone)', shortName: 'Muddy Creek',
    college: 'LDAR 440 Senior Capstone · Class of 2027',
    slogan: 'Urban Stream Restoration & Campus Green Stormwater Corridor',
    baselineImage: 'images/capstone/class-of-2027/elijah/muddy-creek-hero.jpg',
    metrics: { totalArea: 43560, totalAreaAcres: 1.0, existingHardscapeSF: 4500, existingSoftscapeSF: 39060, elevationDrop: 12, soilType: 'Urban Alluvial Clay Loam (Eroded Stream Banks)' },
    baselineScore: 76,
    history: {
      title: 'The Neglect of an Urban Waterway — Muddy Creek',
      summary: 'A senior capstone study of the eroding, flood-prone Muddy Creek corridor on NC A&T campus — restoring floodplain benches, native riparian buffers, and student-accessible trails between campus parking and student housing.'
    },
    projectGoals: {
      focus: 'urban-stream-restoration-lid',
      avoid: ['channelized concrete walls', 'ornamental non-native turf', 'blocking floodplain conveyance'],
      prioritize: ['regraded floodplain bench', 'native Piedmont riparian buffer', 'bioretention & bioswales', 'campus boardwalk & overlook access', 'bank stabilization'],
      character: 'Restored Piedmont urban stream corridor — naturalized rock riffles, lush native riparian sedges and shrubs, timber overlooks, and visible green stormwater performance.'
    },
    suggestedPrompts: [
      {
        label: 'Restored Riparian Buffer & Floodplain Bench',
        title: 'Stabilize eroding stream banks with terraced floodplain benches and native Piedmont wetland plantings',
        prompt: 'Restore Muddy Creek by regrading both steep eroding banks into gentle terraced floodplain benches planted with dense native Piedmont riparian buffers — River Birch, Sycamore, Silky Dogwood, Soft Rush, Carex sedges, Switchgrass, and Swamp Milkweed. Add natural stone cross-vane rock riffles in the stream channel to slow peak flow and stop bank erosion, keeping the existing mature trees and brick campus apartments intact.'
      },
      {
        label: 'Campus Creek Trail, Boardwalk & Bioswales',
        title: 'Connect student housing and campus parking with an elevated timber boardwalk, overlook seating, and parking-edge bioswales',
        prompt: 'Transform the Muddy Creek corridor into an active campus greenway: add a vegetated bioswale along the left parking lot fence to filter stormwater runoff before it reaches the creek, an elevated FSC timber boardwalk and accessible overlook deck with seating along the right bank near student housing, solar LED path lighting, and interpretive living-lab signage explaining peak-flow reduction and stream ecology.'
      }
    ],
    sections: [
      { id: 1, name: 'Site Context', maxPts: 14, assumed: true, assumedPts: 14, keywords: [] },
      { id: 2, name: 'Pre-Design', maxPts: 4, assumed: true, assumedPts: 4, keywords: [] },
      { id: 3, name: 'Water', maxPts: 36, assumed: true, assumedPts: 12, keywords: ['bioswale','rain garden','stormwater','retention','infiltration','runoff','permeable','floodplain','riffle','riparian','stream','wetland','bioretention','peak flow','erosion','bank stabilization','drainage','swale','cistern'] },
      { id: 4, name: 'Soil + Vegetation', maxPts: 40, assumed: true, assumedPts: 14, keywords: ['native','riparian','buffer','tree','canopy','sycamore','river birch','dogwood','sedge','carex','juncus','rush','switchgrass','milkweed','shrub','pollinator','meadow','soil','compost','mulch','habitat','biodiversity','wildflower','fern'] },
      { id: 5, name: 'Materials', maxPts: 28, assumed: true, assumedPts: 4, keywords: ['timber','boardwalk','fsc','stone','local stone','rock','boulder','reclaimed','brick','recycled','steel','permeable paver','decomposed granite','gravel','gabion','natural stone'] },
      { id: 6, name: 'Human Health', maxPts: 30, assumed: true, assumedPts: 6, keywords: ['boardwalk','trail','path','overlook','deck','seating','bench','ada','accessible','shade','lighting','solar led','walkway','campus','gathering','wellness','safe','bridge'] },
      { id: 7, name: 'Construction', maxPts: 8, assumed: true, assumedPts: 8, keywords: [] },
      { id: 8, name: 'Operations', maxPts: 18, assumed: true, assumedPts: 14, keywords: [] },
      { id: 9, name: 'Education', maxPts: 14, assumed: true, assumedPts: 0, keywords: ['interpretive','signage','living lab','outdoor classroom','qr code','educational','wayfinding','ecology','demonstration','monitoring','sign'] },
      { id: 10, name: 'Innovation', maxPts: 8, assumed: true, assumedPts: 0, keywords: ['iot','sensor','stream gauge','water quality sensor','digital twin','smart','solar','monitoring','phytoremediation','bioengineering'] }
    ],
    tierThresholds: { certified: 70, silver: 85, gold: 100, platinum: 135 },
    downloadPrefix: 'AVA-MuddyCreek-Capstone',
    lat: 36.0797444, lng: -79.7739806, elevation: 235,
    pinColor: [46, 139, 87], tagClass: 'active', tagLabel: 'Muddy Creek (Capstone)',
    popupDesc: 'Class of 2027 Senior Capstone (Elijah) — Muddy Creek urban stream restoration & LID corridor on NC A&T campus',
    popupStats: [
      { value: '~7 ac', label: 'Corridor' },
      { value: 'Phase 0', label: 'Capstone' },
      { value: 'Muddy Creek', label: 'Waterway' },
      { value: '76/200', label: 'Baseline' }
    ],
    siteContext: 'Muddy Creek northern corridor on NC A&T State University campus in Greensboro, NC — an incised, eroding urban stream channel sitting directly between the fenced Laurel Street campus parking lot on the left embankment and brick student residential apartments on the right bank, with an exposed utility pipe crossing the channel and two mature vine-draped sycamore/hardwood trees framing the corridor. Preserve the exact camera angle, surrounding brick student apartments on the right, fenced parking lot edge on the left, and mature tree trunks while transforming the degraded eroding stream channel and banks into a lush, stabilized Piedmont riparian restoration corridor with regraded floodplain benches, natural stone riffles, native wetland sedges/shrubs, bioswales, and accessible campus boardwalk/overlook paths.',
    team: [
      { name: 'Elijah', role: 'Class of 2027 Capstone' },
      { name: 'AVA AI', role: 'Stream Restoration Co-Pilot' }
    ]
  },
  'rethinking-the-leaf': {
    id: 'rethinking-the-leaf',
    excludeFromCampusOverview: true,
    name: 'ReThinking The Leaf — Agrotherapy & Agritourism Estate',
    shortName: 'ReThinking The Leaf',
    college: 'Prisscise Property Ventures, LLC · Think! Design & Planning (Lawrenceville, VA)',
    slogan: '66-Acre Agrotherapy, Lavender & Regenerative Agritourism Digital Twin',
    baselineImage: 'baselines/rethinking-the-leaf.jpg',
    metrics: {
      totalArea: 2874960,
      totalAreaAcres: 66.0,
      existingHardscapeSF: 18500,
      existingSoftscapeSF: 2856460,
      elevationDrop: 48,
      soilType: 'Brunswick County Piedmont Sandy Clay Loam & Bottomland Wetlands'
    },
    baselineScore: 84,
    history: {
      title: 'Reclaiming 66 Acres of Generational Legacy — 240 Halifax Road',
      summary: 'A 66-acre agrotherapy, lavender, and agritourism estate in Lawrenceville, Virginia (Brunswick County) owned by Shardell Gerald (RTTL Holdings) and master-planned with Think! Design and Planning, LLC (USDA TSP) alongside VSU Small Farm Outreach, NBFA, and regional heritage farm partners.'
    },
    projectGoals: {
      focus: 'working-agrotherapy-farm-high-tunnels-preserve-structures',
      avoid: ['demolishing existing homes or barns', 'clearing mature bottomland hardwood canopy', 'impervious asphalt lots', 'conventional empty turf sprawl'],
      prioritize: ['preserve existing home, red-roof barn & outbuildings intact', 'multiple gothic-arch high tunnels (hoop houses)', 'full-site working farm contoured crop & lavender beds', 'food forest & productive orchard rows', 'rainwater harvesting cisterns & drip irrigation', 'wetland education boardwalk', 'IoT soil & microclimate telemetry'],
      character: 'Full-site working regenerative farm & agrotherapy sanctuary — existing home, barn, driveway, and surrounding forest strictly preserved while the entire open acreage comes alive with parallel gothic-arch high tunnels, contoured purple lavender and specialty crop rows, productive orchards, farm service lanes, and rainwater cisterns.'
    },
    suggestedPrompts: [
      {
        label: 'Working Farm + High Tunnels (Keep Existing Home)',
        title: 'Design a full-site working farm with multiple gothic-arch high tunnels and crop rows while keeping the existing home and barn intact',
        prompt: 'Design a full-site working farm across the entire open property while strictly keeping the existing home, weathered red-roof barn, outbuildings, gravel drive, and mature surrounding forest completely intact in their exact positions: install 5 commercial gothic-arch translucent polycarbonate/polyethylene high tunnels (hoop houses) neatly arrayed on open level ground with compacted gravel tractor aisles, plant sweeping contoured production rows of blooming lavender and seasonal vegetables with drip irrigation across the entire open field, add a productive fruit-and-nut orchard along the woodland edge, rainwater harvesting cisterns beside the barn, and vegetated stormwater swales.'
      },
      {
        label: 'Lavender Fields, Farm Store & Pergola Walk',
        title: 'Transform the central barn clearing into fragrant lavender rows, restored farm store market, and strolling pergola gardens',
        prompt: 'Transform this 66-acre Lawrenceville, Virginia clearing into Phase 1 of ReThinking The Leaf: restore the weathered metal-roof barn into an inviting cedar-and-stone Farm Store & Community Market with a shaded timber pergola porch, plant sweeping contoured rows of blooming purple lavender and native pollinator meadow across the open sunlit clearing, add stabilized decomposed-granite strolling paths, shaded timber seating, and warm Dark-Sky solar bollard lights while preserving the mature surrounding pine and hardwood forest.'
      },
      {
        label: 'Agrotherapy Cabins, Food Forest & Wetland Boardwalk',
        title: 'Add boutique timber A-frame agrotherapy cabins, a permaculture food forest, and an elevated wetland education boardwalk',
        prompt: 'Design an agrotherapy retreat village along the forest edge of ReThinking The Leaf: tuck 3 elevated FSC timber A-frame cabins with private decks beneath the preserved tree canopy, weave a multi-layer permaculture food forest and rain gardens around the gravel drive, build an elevated cedar boardwalk leading into the bottomland wetland education zone with interpretive ecological signage, and integrate solar microgrid shading and LoRaWAN soil-moisture sensors.'
      }
    ],
    sections: [
      { id: 1, name: 'Site Context', maxPts: 14, assumed: true, assumedPts: 14, keywords: [] },
      { id: 2, name: 'Pre-Design', maxPts: 4, assumed: true, assumedPts: 4, keywords: [] },
      { id: 3, name: 'Water', maxPts: 36, assumed: true, assumedPts: 16, keywords: ['wetland','boardwalk','bioswale','rain garden','stormwater','cistern','infiltration','permeable','runoff','riparian','stream','phytoremediation','pond','swale','drip irrigation'] },
      { id: 4, name: 'Soil + Vegetation', maxPts: 40, assumed: true, assumedPts: 20, keywords: ['working farm','crop rows','orchard','lavender','food forest','permaculture','native','pollinator','butterfly','meadow','canopy','tree','shrub','compost','soil','organic','hemp','agroforestry','habitat','biodiversity','wildflower'] },
      { id: 5, name: 'Materials', maxPts: 28, assumed: true, assumedPts: 6, keywords: ['high tunnel','hoop house','greenhouse','polytunnel','fsc','cedar','timber','reclaimed','barn','preserve existing','stone','local stone','decomposed granite','gravel','boardwalk','a-frame','cabin','pergola','permeable paver','recycled'] },
      { id: 6, name: 'Human Health', maxPts: 30, assumed: true, assumedPts: 8, keywords: ['agrotherapy','cabin','retreat','trail','walk','strolling garden','seating','bench','ada','accessible','shade','dog park','farm store','market','gathering','wellness','pavilion','lighting'] },
      { id: 7, name: 'Construction', maxPts: 8, assumed: true, assumedPts: 8, keywords: [] },
      { id: 8, name: 'Operations', maxPts: 18, assumed: true, assumedPts: 8, keywords: [] },
      { id: 9, name: 'Education', maxPts: 14, assumed: true, assumedPts: 0, keywords: ['interpretive','signage','workshop','youth','education','classroom','demonstration','wayfinding','tour','wetland education','kiosk','sign'] },
      { id: 10, name: 'Innovation', maxPts: 8, assumed: true, assumedPts: 0, keywords: ['iot','sensor','hydroponic','aeroponic','digital twin','solar','microgrid','phytoremediation','monitoring','lorawan','smart'] }
    ],
    tierThresholds: { certified: 70, silver: 85, gold: 100, platinum: 135 },
    downloadPrefix: 'AVA-ReThinkingTheLeaf',
    lat: 36.661694, lng: -77.760971, elevation: 75, focusHeightOffset: 240,
    pinColor: [155, 126, 184], tagClass: 'active', tagLabel: 'ReThinking The Leaf (66 ac · VA)',
    popupDesc: '66-acre agrotherapy, lavender & agritourism estate at 240 Halifax Rd, Lawrenceville, VA — April 2026 RTK drone survey baseline (3,023 M4E photos)',
    popupStats: [
      { value: '66 ac', label: 'Estate Area' },
      { value: '10 Zones', label: 'Master Plan' },
      { value: '3,023 RTK', label: 'Drone Photos' },
      { value: '84/200', label: 'Baseline' }
    ],
    siteContext: 'ReThinking The Leaf — a 66-acre rural agrotherapy, lavender, and agritourism estate at 240 Halifax Road, Lawrenceville, VA (Brunswick County). Captured from the April 5, 2026 DJI Matrice 4E RTK drone survey showing the existing weathered red-roof agricultural barn, gravel entrance drive, sunlit open grass clearing, and lush surrounding Virginia Piedmont pine and mixed hardwood forest edge. STRICTLY PRESERVE every existing home, weathered red-roof barn, outbuilding, gravel driveway alignment, and mature perimeter forest tree line in their exact positions and scale—never demolish or overwrite existing structures. Design across the ENTIRE open working acreage around those preserved structures, implementing multiple commercial gothic-arch high tunnels (hoop houses), contoured lavender and specialty vegetable production beds with drip irrigation, productive orchard/food forest alleys, rainwater cisterns, farm service lanes, and wetland education boardwalks.',
    team: [
      { name: 'Shardell Gerald', role: 'Owner · RTTL Holdings' },
      { name: 'William "Chris" Harrison', role: 'Principal LA · Think! Design & Planning (USDA TSP)' },
      { name: 'VSU / NBFA Partners', role: 'Regional Farm Ecosystem' }
    ]
  }
};


// Expose globally
window.SITE_CONFIGS = SITE_CONFIGS;
