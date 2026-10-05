/* ============================================================
 * AVA Ecological Fit Engine — eco-fit.js
 * v1.0 · September 2026 · Think! Design and Planning, LLC
 *
 * Scores plant selections in a generated design against the
 * site's real ecological profile (soil, solar, climate).
 *
 * Depends on:
 *   window.AVA_PLANTS   — plant-database.js
 *   window.SITE_CONFIGS — site-configs.js
 *
 * Public API (window.ECO_FIT):
 *   scoreDesign(designText, siteId)  → Promise<EcoResult|null>
 *   scorePlant(plantKey, profile)    → PlantScore|null
 *   extractPlantsFromDesign(text)    → string[]
 * ============================================================ */

window.ECO_FIT = (() => {
  'use strict';

  const CACHE_TTL_MS = 24 * 60 * 60 * 1000;   // 24 hrs — soil data rarely changes

  // ── Public: score all detected plants in a design text ──────────────────
  async function scoreDesign(designText, siteId) {
    if (!window.AVA_PLANTS || !window.SITE_CONFIGS) {
      console.warn('[ECO_FIT] plant-database.js or site-configs.js not loaded');
      return null;
    }

    const config = SITE_CONFIGS[siteId];
    if (!config?.lat || !config?.lng) {
      console.warn('[ECO_FIT] No GPS coordinates for site:', siteId);
      return null;
    }

    const profile = await _getProfile(config.lat, config.lng, siteId);
    if (!profile) return null;

    const plantKeys = extractPlantsFromDesign(designText);
    if (plantKeys.length === 0) return null;

    const scores = plantKeys.map(k => scorePlant(k, profile)).filter(Boolean);
    const scored  = scores.filter(s => !AVA_PLANTS[s.plantKey]?.invasive);
    const flagged = scores.filter(s =>  AVA_PLANTS[s.plantKey]?.invasive);

    const overallScore = scored.length
      ? Math.round(scored.reduce((sum, s) => sum + s.score, 0) / scored.length)
      : null;

    // SITES v2 Vegetation credit contribution
    const sitesBonus = _calcSitesBonus(scored, flagged);

    return {
      siteId,
      profile,
      scores,        // all scored plants
      scored,        // native/non-invasive subset
      flagged,       // invasive/non-native flags
      overallScore,  // 0–100 average over native plants
      sitesBonus,    // { credits: string[], points: number }
      designText
    };
  }

  // ── Public: score one plant against a profile ────────────────────────────
  function scorePlant(plantKey, siteProfile) {
    const plant = AVA_PLANTS?.[plantKey];
    if (!plant) return null;

    // Invasive/non-native plants always score 0
    if (plant.invasive || !plant.nativeToNC) {
      return {
        plantKey,
        commonName:  plant.commonName,
        score:       0,
        label:       'Non-native / Invasive',
        badge:       'eco-invasive',
        issues:      ['Non-native species — penalizes SITES veg-4.3 compliance'],
        strengths:   [],
        sitesCredits: plant.penalizes ? plant.penalizes.map(c => `⚠ Penalizes ${c}`) : []
      };
    }

    let score = 100;
    const issues = [], strengths = [];

    // ── Soil drainage (25 pts) ──
    const soilDrain = siteProfile.soil?.drainageClass;
    if (soilDrain && plant.soil?.drainageClasses?.length) {
      if (plant.soil.drainageClasses.includes(soilDrain)) {
        strengths.push(`Drainage compatible (${soilDrain})`);
      } else {
        score -= 25;
        const preferred = plant.soil.drainageClasses.slice(0, 2).join(' or ');
        issues.push(`Drainage mismatch: site is "${soilDrain}" — prefers ${preferred}`);
      }
    }

    // ── Soil pH (20 pts) ──
    const sitePH = siteProfile.soil?.phLow;
    if (sitePH != null && plant.soil?.phMin != null) {
      const phInRange = sitePH >= plant.soil.phMin && sitePH <= plant.soil.phMax;
      if (phInRange) {
        strengths.push(`pH compatible (site ${sitePH}, range ${plant.soil.phMin}–${plant.soil.phMax})`);
      } else {
        score -= 20;
        issues.push(`pH ${sitePH} out of range — plant needs ${plant.soil.phMin}–${plant.soil.phMax}`);
      }
    }

    // ── Solar PAR (20 pts) ──
    const sitePAR = siteProfile.solar?.annualPAR;
    if (sitePAR != null && plant.light?.minPAR != null) {
      if (sitePAR >= plant.light.minPAR) {
        strengths.push(`Light sufficient (${sitePAR} mol/m²/day ≥ min ${plant.light.minPAR})`);
      } else {
        score -= 20;
        issues.push(`Low light: ${sitePAR} mol/m²/day — needs ≥${plant.light.minPAR}`);
      }
    }

    // ── Annual precipitation (15 pts) ──
    const sitePrecip = siteProfile.climate?.annualPrecipIn;
    if (sitePrecip != null && plant.water?.annualPrecipMin != null) {
      const inRange = sitePrecip >= plant.water.annualPrecipMin
                   && sitePrecip <= plant.water.annualPrecipMax;
      if (inRange) {
        strengths.push(`Precipitation compatible (${sitePrecip}" annual)`);
      } else {
        score -= 15;
        issues.push(`Precip ${sitePrecip}" outside tolerance ${plant.water.annualPrecipMin}–${plant.water.annualPrecipMax}"`);
      }
    }

    // ── Drought frequency bonus/penalty (10 pts) ──
    const drought = siteProfile.climate?.droughtFreq;
    if (drought === 'High' && plant.water?.droughtTol === 'Low') {
      score -= 10;
      issues.push('Low drought tolerance — site has high drought frequency');
    } else if (drought === 'High' && plant.water?.droughtTol === 'High') {
      strengths.push('Drought tolerant — good fit for dry site');
    }

    const finalScore = Math.max(0, score);
    return {
      plantKey,
      commonName:   plant.commonName,
      sizeClass:    plant.sizeClass,
      score:        finalScore,
      label:        finalScore >= 80 ? 'High Fit'
                  : finalScore >= 55 ? 'Moderate Fit'
                  : 'Low Fit',
      badge:        finalScore >= 80 ? 'eco-high'
                  : finalScore >= 55 ? 'eco-moderate'
                  : 'eco-low',
      issues,
      strengths,
      sitesCredits: plant.sites_credits || []
    };
  }

  // ── Public: extract plant names from free-text design output ─────────────
  function extractPlantsFromDesign(designText) {
    if (!designText || !window.AVA_PLANTS) return [];
    const lower = designText.toLowerCase();
    const found = new Set();
    Object.entries(AVA_PLANTS).forEach(([key, data]) => {
      const kws = data.ava_keywords || [data.commonName.toLowerCase()];
      if (kws.some(kw => lower.includes(kw.toLowerCase()))) {
        found.add(key);
      }
    });
    return [...found];
  }

  // ── Private: fetch or load cached ecological profile ────────────────────
  async function _getProfile(lat, lng, siteId) {
    const cacheKey = `ava_eco_${siteId}`;
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || 'null');
      if (cached && Date.now() - (cached._ts || 0) < CACHE_TTL_MS) {
        console.info('[ECO_FIT] Using cached eco profile for', siteId);
        return cached;
      }
    } catch (_) {}

    try {
      const resp = await fetch(`/.netlify/functions/eco-profile?lat=${lat}&lng=${lng}`);
      if (!resp.ok) throw new Error(`eco-profile HTTP ${resp.status}`);
      const profile = await resp.json();
      const toCache = { ...profile, _ts: Date.now() };
      localStorage.setItem(cacheKey, JSON.stringify(toCache));
      return toCache;
    } catch (err) {
      console.error('[ECO_FIT] Failed to fetch eco profile:', err.message);
      return null;
    }
  }

  // ── Private: calculate SITES v2 bonus from scored plants ─────────────────
  function _calcSitesBonus(scored, flagged) {
    const creditSet = new Set();
    let points = 0;

    scored.forEach(s => {
      s.sitesCredits?.forEach(c => {
        if (!creditSet.has(c) && s.score >= 60) {
          creditSet.add(c);
          // Each verified credit type contributes 1 point to SITES bonus
          points += 1;
        }
      });
    });

    // Invasive species penalize veg-4.3
    if (flagged.length > 0) {
      creditSet.add('veg-4.3 ⚠ Penalized');
      points = Math.max(0, points - flagged.length * 2);
    }

    return { credits: [...creditSet], points: Math.min(points, 8) };
  }

  return { scoreDesign, scorePlant, extractPlantsFromDesign };

})(); // window.ECO_FIT
