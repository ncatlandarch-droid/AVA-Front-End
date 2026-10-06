/* sites-baseline.js — AI Vision Existing Conditions Audit & Net Ecological Lift Engine for AVA V.4
 * Conducts automated pre-design SITES v2 baseline audits via Gemini Vision AI,
 * calculates net ecological lift (+points / % gain), and renders live baseline badges.
 * Exposes: window.SITES_BASELINE
 */

window.SITES_BASELINE = (() => {
  const _cache = {};

  /* ── 1. Audit Site Baseline via Gemini Vision ── */
  async function auditSite(config) {
    if (!config || !config.baselineImage) return _defaultBaseline(config);

    const siteId = config.id || 'custom-site';
    if (_cache[siteId]) return _cache[siteId];

    // Check localStorage cache first
    const cached = localStorage.getItem(`ava_baseline_${siteId}`);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        _cache[siteId] = parsed;
        return parsed;
      } catch (e) {}
    }

    if (typeof showToast === 'function') {
      showToast(`🤖 Gemini Vision auditing existing conditions for ${config.shortName || config.name}...`, 'info');
    }

    try {
      let imageBase64 = null;
      try {
        const proxyUrl = `/.netlify/functions/image-proxy?url=${encodeURIComponent(config.baselineImage)}`;
        const resp = await fetch(proxyUrl);
        if (resp.ok) {
          const data = await resp.json();
          if (data.base64) imageBase64 = data.base64;
        }
      } catch (err) {
        console.warn('[SITES Baseline] Image proxy fetch fallback:', err);
      }

      if (!imageBase64) return _defaultBaseline(config);

      const acres = config.metrics?.totalAreaAcres || (config.parcelData?.acres ? (+config.parcelData.acres).toFixed(2) : '?');
      const soil  = config.metrics?.soilType || config.parcelData?.soil || 'Piedmont Clay Loam';
      const use   = config.metrics?.landUse || config.parcelData?.use || 'Urban / Educational';

      const prompt = `You are a licensed landscape architect performing a pre-design existing conditions audit for SITES v2 certification.

Analyze this satellite aerial photo of ${config.name} (${acres} acres, ${soil} soil, current use: ${use}).

Provide existing conditions assessment and return EXACTLY these fields:
1. Impervious Surface % (pavement, rooftop, bare hardscape)
2. Tree Canopy Coverage %
3. Open Green Space % (lawn, meadow, landscaping)
4. Hydrology / Erosion Risk (Low, Moderate, High)
5. Existing SITES v2 Baseline Score (Integer between 10 and 45 out of 200, reflecting unmanaged/degraded site conditions)

Format your response EXACTLY as valid JSON:
{
  "imperviousPct": 45,
  "canopyPct": 15,
  "greenPct": 40,
  "hydrologyRisk": "Moderate",
  "sitesBaselineScore": 22,
  "leedBaselineScore": 12,
  "carbonBaselineScore": 15,
  "topOpportunities": [
    "Replace impervious hardscape with bioretention swales",
    "Expand native canopy coverage along walkways",
    "Install permeable paving for stormwater infiltration"
  ]
}`;

      const payload = {
        contents: [{
          parts: [
            { text: prompt },
            { inlineData: { mimeType: 'image/jpeg', data: imageBase64 } }
          ]
        }],
        generationConfig: { maxOutputTokens: 2048, temperature: 0.1 }
      };

      const isLocal = location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
      let resp = null;

      if (!isLocal) {
        resp = await fetch('/.netlify/functions/gemini-proxy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: 'gemini-2.5-flash', payload })
        });
      }

      if (!resp || !resp.ok) {
        if (isLocal && window.state?.geminiKey) {
          resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${window.state.geminiKey}`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
        }
      }

      if (resp && resp.ok) {
        const data = await resp.json();
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
        let jsonStr = rawText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
        const match = jsonStr.match(/\{[\s\S]*\}/);
        if (match) jsonStr = match[0];

        const audit = JSON.parse(jsonStr);
        const result = {
          imperviousPct: audit.imperviousPct || 40,
          canopyPct: audit.canopyPct || 15,
          greenPct: audit.greenPct || 45,
          hydrologyRisk: audit.hydrologyRisk || 'Moderate',
          sitesBaselineScore: audit.sitesBaselineScore || config.baselineScore || 22,
          leedBaselineScore: audit.leedBaselineScore || 12,
          carbonBaselineScore: audit.carbonBaselineScore || 15,
          topOpportunities: audit.topOpportunities || [],
          auditedAt: new Date().toISOString()
        };

        _cache[siteId] = result;
        localStorage.setItem(`ava_baseline_${siteId}`, JSON.stringify(result));
        console.log('[SITES Baseline] 🌿 Vision Audit complete:', result);
        return result;
      }
    } catch (e) {
      console.warn('[SITES Baseline] Audit error, using defaults:', e.message);
    }

    return _defaultBaseline(config);
  }

  function _defaultBaseline(config) {
    return {
      imperviousPct: 45,
      canopyPct: 15,
      greenPct: 40,
      hydrologyRisk: 'Moderate',
      sitesBaselineScore: config?.baselineScore || 22,
      leedBaselineScore: 12,
      carbonBaselineScore: 15,
      topOpportunities: ['Bioretention infiltration', 'Native tree canopy', 'Permeable paving'],
      isDefault: true
    };
  }

  /* ── 2. Net Ecological Lift Calculation ── */
  function calculateLift(currentScore, baselineScore) {
    const base = Math.max(1, baselineScore || 22);
    const curr = currentScore || 0;
    const netGain = curr - base;
    const pctGain = Math.round((netGain / base) * 100);

    let tierLabel = 'Pre-Certification';
    if (curr >= 135) tierLabel = 'Platinum';
    else if (curr >= 115) tierLabel = 'Gold';
    else if (curr >= 95) tierLabel = 'Silver';
    else if (curr >= 70) tierLabel = 'Certified';

    return {
      baselineScore: base,
      currentScore: curr,
      netGain,
      pctGain,
      tierLabel
    };
  }

  /* ── 3. Render Net Lift Badge in Score Panel ── */
  function renderNetLiftBadge(currentScore, config) {
    const container = document.getElementById('tierMedalContainer') || document.querySelector('.score-ring-container');
    if (!container) return;

    let badge = document.getElementById('netLiftBadge');
    if (!badge) {
      badge = document.createElement('div');
      badge.id = 'netLiftBadge';
      badge.style.cssText = 'margin-top:12px;padding:8px 14px;background:rgba(20,22,30,0.85);border:1px solid rgba(76,175,80,0.4);border-radius:10px;display:flex;align-items:center;justify-content:space-between;font-family:"Outfit",sans-serif;box-shadow:0 4px 14px rgba(0,0,0,0.4);';
      if (container.nextSibling) {
        container.parentNode.insertBefore(badge, container.nextSibling);
      } else {
        container.parentNode.appendChild(badge);
      }
    }

    const baseScore = config?.baselineScore || 22;
    const isPreDesign = !currentScore || currentScore <= baseScore;
    const lift = calculateLift(currentScore, baseScore);

    if (isPreDesign) {
      badge.style.borderColor = 'rgba(253,185,39,0.4)';
      const isCourtyard = config?.id === 'inspiration-courtyard';
      const subLabel = isCourtyard
        ? '📍 Screening Scenario (44 fixed + 19 floor)'
        : '📍 Pre-Design Existing Conditions';
      badge.innerHTML = `
        <div style="display:flex;flex-direction:column;align-items:flex-start;">
          <span style="font-size:10px;color:rgba(255,255,255,0.5);font-weight:600;letter-spacing:0.5px;">SITES v2 SCREENING BASELINE</span>
          <span style="font-size:12px;color:#e0e0e0;margin-top:2px;">${subLabel}</span>
        </div>
        <div style="text-align:right;">
          <span style="font-size:14px;font-weight:800;color:#FDB927;">${baseScore} / 200 pts</span>
          <span style="display:block;font-size:10px;color:rgba(255,255,255,0.5);">Target: Certified 70+</span>
        </div>`;
    } else {
      badge.style.borderColor = 'rgba(76,175,80,0.4)';
      const gainSign = lift.netGain >= 0 ? '+' : '';
      const gainColor = lift.netGain >= 0 ? '#4CAF50' : '#FF5252';

      badge.innerHTML = `
        <div style="display:flex;flex-direction:column;align-items:flex-start;">
          <span style="font-size:10px;color:rgba(255,255,255,0.5);font-weight:600;letter-spacing:0.5px;">NET ECOLOGICAL LIFT</span>
          <span style="font-size:12px;color:#e0e0e0;margin-top:2px;">📍 Baseline: <strong>${lift.baselineScore}</strong> pts</span>
        </div>
        <div style="text-align:right;">
          <span style="font-size:15px;font-weight:800;color:${gainColor};">${gainSign}${lift.netGain} pts</span>
          <span style="display:block;font-size:10px;color:${gainColor};opacity:0.9;">(${gainSign}${lift.pctGain}%)</span>
        </div>`;
    }
  }

  return {
    auditSite,
    calculateLift,
    renderNetLiftBadge
  };
})();
