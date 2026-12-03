// js/studio/studio-phenology.js
// Authentic 8-species NC Piedmont botanical registry & continuous 365-day phenology engine
// (Real Greensboro solar declination, deciduous winter bare-branch leaf drop, spring bloom windows,
// species-accurate autumn pigmentation, and year-round evergreen canopy retention).

import * as THREE from 'three';

export const TREE_SPECIES_META = {
  trident_maple: {
    key: 'trident_maple',
    commonName: 'Trident Maple',
    scientificName: 'Acer buergerianum',
    habit: 'deciduous',
    nativeNC: false,
    url: 'data/models/trees/trident_maple.glb?v=6',
    baseHeightM: 11.5,
    baseCrownDiamM: 8.2,
    unitCost: 850,
    budStart: 88, budFull: 118, fallStart: 274, fallPeak: 302, dropEnd: 326,
    springTint: 0xd9f7b8,
    fallTint: 0xe65518 // Fiery orange-red autumn!
  },
  linden: {
    key: 'linden',
    commonName: 'American Linden',
    scientificName: 'Tilia americana',
    habit: 'deciduous',
    nativeNC: true,
    url: 'data/models/trees/linden.glb?v=6',
    baseHeightM: 10.8,
    baseCrownDiamM: 8.8,
    unitCost: 920,
    budStart: 92, budFull: 122, fallStart: 270, fallPeak: 296, dropEnd: 318,
    springTint: 0xd4f5b0,
    fallTint: 0xeec42c // Butter-gold autumn!
  },
  eastern_redbud: {
    key: 'eastern_redbud',
    commonName: 'Eastern Redbud (NC Native)',
    scientificName: 'Cercis canadensis',
    habit: 'deciduous',
    nativeNC: true,
    url: 'data/models/trees/eastern_redbud.glb?v=6',
    baseHeightM: 7.4,
    baseCrownDiamM: 6.6,
    unitCost: 640,
    budStart: 102, budFull: 132, fallStart: 276, fallPeak: 300, dropEnd: 320,
    bloomStart: 76, bloomEnd: 114, // Iconic Piedmont magenta flowers on bare limbs BEFORE leaves!
    springTint: 0xcdf2a8,
    fallTint: 0xe6c838
  },
  willow_oak: {
    key: 'willow_oak',
    commonName: 'Willow Oak (NC Native)',
    scientificName: 'Quercus phellos',
    habit: 'deciduous',
    nativeNC: true,
    url: 'data/models/trees/willow_oak.glb?v=6',
    baseHeightM: 14.0,
    baseCrownDiamM: 10.0,
    unitCost: 1150,
    budStart: 94, budFull: 124, fallStart: 288, fallPeak: 318, dropEnd: 344,
    springTint: 0xd0f2a6,
    fallTint: 0xc48b2c // Warm russet-bronze late autumn!
  },
  river_birch: {
    key: 'river_birch',
    commonName: 'River Birch (NC Native)',
    scientificName: 'Betula nigra',
    habit: 'deciduous',
    nativeNC: true,
    url: 'data/models/trees/river_birch.glb?v=6',
    baseHeightM: 11.6,
    baseCrownDiamM: 8.4,
    unitCost: 780,
    budStart: 84, budFull: 112, fallStart: 268, fallPeak: 292, dropEnd: 314,
    springTint: 0xdbf7ba,
    fallTint: 0xf0c932 // Glowing yellow autumn!
  },
  crape_myrtle: {
    key: 'crape_myrtle',
    commonName: 'Crape Myrtle (Summer Bloom)',
    scientificName: 'Lagerstroemia indica',
    habit: 'deciduous',
    nativeNC: false,
    url: 'data/models/trees/crape_myrtle.glb?v=6',
    baseHeightM: 6.6,
    baseCrownDiamM: 6.2,
    unitCost: 560,
    budStart: 108, budFull: 136, fallStart: 282, fallPeak: 308, dropEnd: 328,
    bloomStart: 162, bloomEnd: 266, // Long vibrant NC summer rose-pink panicles!
    springTint: 0xd4efb0,
    fallTint: 0xe06024
  },
  southern_magnolia: {
    key: 'southern_magnolia',
    commonName: 'Southern Magnolia (Evergreen)',
    scientificName: 'Magnolia grandiflora',
    habit: 'evergreen',
    nativeNC: true,
    url: 'data/models/trees/southern_magnolia.glb?v=6',
    baseHeightM: 11.8,
    baseCrownDiamM: 8.6,
    unitCost: 1250,
    bloomStart: 136, bloomEnd: 208, // Creamy white summer blossoms!
    springTint: 0xf4fff2,
    fallTint: 0xffffff
  },
  foster_holly: {
    key: 'foster_holly',
    commonName: 'Foster Holly (Evergreen)',
    scientificName: 'Ilex x attenuata',
    habit: 'evergreen',
    nativeNC: true,
    url: 'data/models/trees/foster_holly.glb?v=6',
    baseHeightM: 8.4,
    baseCrownDiamM: 5.0,
    unitCost: 690,
    bloomStart: 304, bloomEnd: 65, // Wraps around New Year: vibrant winter crimson berries!
    springTint: 0xf0ffec,
    fallTint: 0xffffff
  }
};

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function dayOfYearToDateParts(dayOfYear) {
  let d = Math.max(1, Math.min(365, Math.round(dayOfYear)));
  let m = 0;
  while (m < 11 && d > MONTH_DAYS[m]) {
    d -= MONTH_DAYS[m];
    m++;
  }
  let season = 'Winter';
  if (dayOfYear >= 75 && dayOfYear < 152) season = 'Spring';
  else if (dayOfYear >= 152 && dayOfYear < 258) season = 'Summer';
  else if (dayOfYear >= 258 && dayOfYear < 330) season = 'Autumn';
  return { monthName: MONTH_NAMES[m], day: d, season, label: `${MONTH_NAMES[m]} ${d} · ${season}` };
}

export function dayOfYearToSolarDeclinationDeg(dayOfYear) {
  // Exact Cooper equation for solar declination across the 365-day year (-23.44° Dec 21 .. +23.44° Jun 21)
  return -23.44 * Math.cos((2 * Math.PI / 365.0) * (dayOfYear + 10));
}

function isInDayWindow(day, start, end) {
  if (start === undefined || end === undefined) return false;
  if (start <= end) return day >= start && day <= end;
  return day >= start || day <= end; // Wraps across Dec 31 -> Jan 1 (e.g., Holly winter berries!)
}

export function evaluateSpeciesPhenology(speciesKey, dayOfYear) {
  const sp = TREE_SPECIES_META[speciesKey] || TREE_SPECIES_META.trident_maple;
  const d = Math.max(1, Math.min(365, dayOfYear));
  const bloomVisible = isInDayWindow(d, sp.bloomStart, sp.bloomEnd);
  const tint = new THREE.Color(0xffffff);

  if (sp.habit === 'evergreen') {
    // Evergreens hold 100% lush dark foliage across all 365 days (slight cooler deep winter hue)
    if (d < 70 || d > 335) {
      tint.setHex(0xe8efe8);
    } else if (d < 140) {
      tint.setHex(sp.springTint || 0xf4fff2);
    }
    return { leafVisible: true, leafScale: 1.0, leafTint: tint, autumnStrength: 0, fallHex: 0x000000, bloomVisible };
  }

  // Deciduous phenology curve:
  // 1. Dormant Winter (bare 3D trunk + fine twig skeleton!)
  if (d < sp.budStart || d > sp.dropEnd) {
    return { leafVisible: false, leafScale: 0.0, leafTint: tint, autumnStrength: 0, fallHex: 0x000000, bloomVisible };
  }

  // 2. Spring Budbreak (leaves expand smoothly from 0.35 -> 1.0 with fresh chartreuse tint)
  if (d < sp.budFull) {
    const t = (d - sp.budStart) / Math.max(1, sp.budFull - sp.budStart);
    tint.setHex(sp.springTint || 0xd9f7b8).lerp(new THREE.Color(0xffffff), t);
    return { leafVisible: true, leafScale: 0.36 + 0.64 * t, leafTint: tint, autumnStrength: 0, fallHex: 0x000000, bloomVisible };
  }

  // 3. Full Summer Canopy
  if (d < sp.fallStart) {
    return { leafVisible: true, leafScale: 1.0, leafTint: tint, autumnStrength: 0, fallHex: 0x000000, bloomVisible };
  }

  // 4. Progressive Autumn Color Wave (HDR red/gold channel lift overcomes green leaf texture multiplication!)
  const fallHex = sp.fallTint || 0xe68822;
  const fc = new THREE.Color(fallHex);
  // Target HDR multiplier that transforms green foliage texture into vivid sunlit crimson/orange/gold
  const hdrFall = new THREE.Color(
    0.55 + fc.r * 2.55,
    0.35 + fc.g * 1.45,
    0.08 + fc.b * 0.45
  );
  if (d <= sp.fallPeak) {
    const t = (d - sp.fallStart) / Math.max(1, sp.fallPeak - sp.fallStart);
    tint.setRGB(1, 1, 1).lerp(hdrFall, t);
    return { leafVisible: true, leafScale: 1.0 - 0.06 * t, leafTint: tint, autumnStrength: t, fallHex, bloomVisible };
  }
  const dropT = (d - sp.fallPeak) / Math.max(1, sp.dropEnd - sp.fallPeak);
  const lateBrown = new THREE.Color(1.45, 0.72, 0.22);
  tint.copy(hdrFall).lerp(lateBrown, dropT * 0.65);
  return {
    leafVisible: true,
    leafScale: Math.max(0.28, 0.94 - dropT * 0.66),
    leafTint: tint,
    autumnStrength: Math.max(0.15, 1.0 - dropT * 0.7),
    fallHex,
    bloomVisible
  };
}

export function evaluateTurfAndBedPhenology(dayOfYear) {
  const d = Math.max(1, Math.min(365, dayOfYear));
  const turfColor = new THREE.Color(0xffffff);
  let perennialVisible = true;
  let muhlyTint = new THREE.Color(0xffffff);
  let sedgeTint = new THREE.Color(0xffffff);

  if (d < 70 || d > 335) {
    // Cool Piedmont winter tall fescue (slightly muted olive-straw dormancy, evergreens stay green)
    turfColor.setHex(0xb8b896);
    perennialVisible = false;
    muhlyTint.setHex(0xb89e78);
    sedgeTint.setHex(0xa8a684);
  } else if (d < 130) {
    const t = (d - 70) / 60;
    turfColor.setHex(0xb8b896).lerp(new THREE.Color(0xf2ffe8), t);
    perennialVisible = d > 100;
    sedgeTint.setHex(0xa8a684).lerp(new THREE.Color(0xf4ffe8), t);
  } else if (d < 260) {
    turfColor.setHex(0xffffff);
    perennialVisible = true;
  } else {
    const t = (d - 260) / 75;
    turfColor.setHex(0xffffff).lerp(new THREE.Color(0xc2ba94), t);
    muhlyTint.setHex(0xffffff).lerp(new THREE.Color(0xf5c4d6), Math.sin(t * Math.PI) * 0.6); // Iconic NC Pink Muhly October bloom!
    sedgeTint.setHex(0xffffff).lerp(new THREE.Color(0xcbb87c), t * 0.8);
    perennialVisible = d < 308;
  }
  return { turfColor, perennialVisible, muhlyTint, sedgeTint };
}
