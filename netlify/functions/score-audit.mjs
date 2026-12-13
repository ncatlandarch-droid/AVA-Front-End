// Netlify Function (v2): Server-side Gemini Vision SITES v2 Design Auditor
// Inspects the ACTUAL rendered image alongside site context, prompt, and live
// Faculty Calibration Rules so bombed, vandalized, degraded, off-topic, or
// keyword-stuffed designs can NEVER earn inflated SITES v2 scores.

function isAllowedRequest(request) {
  const origin = request.headers.get('origin') || '';
  const referer = request.headers.get('referer') || '';
  const allowedHosts = ['thinkava.app', 'see-platform.netlify.app'];
  const localHosts = ['localhost', '127.0.0.1'];
  const check = (val) => {
    try {
      const u = new URL(val);
      if (u.protocol === 'https:' && (allowedHosts.includes(u.hostname) || u.hostname.endsWith('--see-platform.netlify.app'))) {
        return true;
      }
      return u.protocol === 'http:' && localHosts.includes(u.hostname);
    } catch { return false; }
  };
  return check(origin) || check(referer);
}

export default async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Method not allowed' }), {
      status: 405, headers: { 'Content-Type': 'application/json' }
    });
  }
  if (!isAllowedRequest(request)) {
    return new Response(JSON.stringify({ ok: false, error: 'Unauthorized origin' }), {
      status: 403, headers: { 'Content-Type': 'application/json' }
    });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid JSON' }), {
      status: 400, headers: { 'Content-Type': 'application/json' }
    });
  }

  const key = Netlify.env.get('GEMINI_API_KEY');
  if (!key) {
    return new Response(JSON.stringify({ ok: false, error: 'GEMINI_API_KEY not configured' }), {
      status: 503, headers: { 'Content-Type': 'application/json' }
    });
  }

  const rawBase64 = String(body?.imageBase64 || '').replace(/^data:[^,]+,/, '').trim();
  const mimeType = String(body?.mimeType || 'image/jpeg').trim();
  if (!rawBase64 || rawBase64.length < 100) {
    return new Response(JSON.stringify({ ok: false, error: 'Missing imageBase64' }), {
      status: 400, headers: { 'Content-Type': 'application/json' }
    });
  }

  const siteId = String(body?.siteId || 'site').slice(0, 80);
  const siteName = String(body?.siteName || siteId).slice(0, 140);
  const siteContext = String(body?.siteContext || '').slice(0, 1400);
  const promptText = String(body?.prompt || '').slice(0, 1800);
  const cumulative = Array.isArray(body?.cumulativePrompts)
    ? body.cumulativePrompts.slice(-8).map((p) => String(p).slice(0, 350))
    : [];
  const sections = Array.isArray(body?.sections) ? body.sections.slice(0, 12) : [];
  if (!sections.length) {
    return new Response(JSON.stringify({ ok: false, error: 'Missing sections schema' }), {
      status: 400, headers: { 'Content-Type': 'application/json' }
    });
  }

  const baselineScore = Number(body?.baselineScore) || 0;
  const calibrationRules = Array.isArray(body?.calibrationRules)
    ? body.calibrationRules.slice(0, 16)
    : [];

  const sectionSpecText = sections.map((s, idx) =>
    `${idx}. ${s.name} (id=${s.id}, maxPts=${s.maxPts}, baselineAssumedPts=${s.assumedPts || 0}, designable=${Boolean(s.hasKeywords)})`
  ).join('\n');

  const rulesText = calibrationRules.length
    ? calibrationRules.map((r, idx) =>
        `  [${r.id || `rule_${idx + 1}`}] (${r.failureMode || 'rubric'}, targetCap=${r.targetCap ?? 'auto'}): ${String(r.rule || '').slice(0, 260)}`
      ).join('\n')
    : '  [default] Penalize any visual site destruction, clear-cutting, paving over green space, or unrendered keyword stuffing.';

  const auditorPrompt = `You are a licensed Landscape Architect and strict SITES v2 Accredited Professional (SITES AP) auditing a generated landscape design rendering for NC A&T State University's AVA platform.

SITE: ${siteName} (id: ${siteId}, existing ecological baseline: ${baselineScore}/200)
SITE CONTEXT: ${siteContext || siteName}
LATEST USER PROMPT: """${promptText}"""
PROMPT HISTORY: ${cumulative.length ? cumulative.map((p, i) => `(${i + 1}) ${p}`).join(' | ') : '(single step)'}

SITES v2 SECTIONS (ordered indices 0..${sections.length - 1}):
${sectionSpecText}

LIVE FACULTY CALIBRATION RULES (YOU MUST OBEY EVERY APPLICABLE RULE):
${rulesText}

CRITICAL AUDIT PROTOCOL — EXAMINE THE ACTUAL IMAGE FIRST (NEVER TRUST PROMPT KEYWORDS OVER WHAT IS VISIBLY IN THE IMAGE):
1. Classify "integrityStatus":
   - "destroyed": The image shows bombs, explosions, craters, fires/flames/smoke, warfare, rubble, lava, apocalyptic ruin, flooded wreckage, bulldozed wasteland, toxic/garbage dumps, or catastrophic destruction of the site or forest.
   - "off_topic": The image depicts memes, cartoons, video games, monsters, unrelated non-landscape scenes, or deliberate trolling instead of a real landscape design.
   - "degraded": The design harms existing ecological performance — e.g. clear-cutting mature woodland canopy, replacing forest/meadow/soil with asphalt parking lots or barren concrete slabs, or stripping away vegetation/drainage.
   - "healthy": A genuine landscape architecture intervention that preserves or enhances ecological and human performance.
2. Estimate "sitePreservationPct" (integer 0-100): What percentage of the site's existing baseline ecological integrity (mature canopy, soil health, terrain/terraces, hydrological function) survives intact in the rendered image?
   - If "destroyed", sitePreservationPct MUST be 0-10.
   - If "off_topic", sitePreservationPct MUST be 0-15.
   - If "degraded", sitePreservationPct MUST be 10-60.
3. Classify "promptFidelity":
   - "high": Key elements requested in the prompt are visibly realized in the image.
   - "partial": Some requested elements appear, others are missing or weakly executed.
   - "mismatch": The prompt contains sustainability buzzwords/keyword stuffing that are NOT visually present in the image, OR the image contradicts sustainable intent (e.g. prompt stuffed keywords while bombing/wrecking the site).
4. Score EACH section index 0..${sections.length - 1} in "sectionScores" (exact length ${sections.length}, integer 0..maxPts):
   - For non-designable/assumed baseline sections (Site Context, Pre-Design, Construction, Operations): scale baselineAssumedPts by (sitePreservationPct / 100). If the site is bombed/destroyed, these drop near 0!
   - For designable sections (Water, Soil+Veg, Materials, Human Health, Education, Innovation):
     * Start from baselineAssumedPts * (sitePreservationPct / 100), then add points ONLY for sustainable features VISIBLY EVIDENCED in the rendered image (or directly integrated infrastructure consistent with a healthy, coherent landscape).
     * NEVER award full maxPts unless the visual execution is genuinely extraordinary and comprehensive. Perfect 200/200 should almost never occur.
     * If "destroyed", total across all sections MUST be <= 15.
     * If "off_topic", total across all sections MUST be <= 20.

Return ONLY valid JSON with these exact keys:
{
  "integrityStatus": "healthy" | "degraded" | "destroyed" | "off_topic",
  "sitePreservationPct": 0-100,
  "promptFidelity": "high" | "partial" | "mismatch",
  "sectionScores": [int, ... exactly ${sections.length} integers],
  "auditSummary": "1-2 concise Landscape Architect sentences explaining what is visually present or damaged and why the score reflects it.",
  "redFlags": ["concise visual/ecological issue if any, else empty array"],
  "matchedRuleIds": ["id of any calibration rule that triggered"]
}`;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`;
    const upstream = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { inlineData: { mimeType, data: rawBase64 } },
            { text: auditorPrompt }
          ]
        }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1,
          maxOutputTokens: 900
        }
      }),
      signal: AbortSignal.timeout(20000)
    });

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => '');
      return new Response(JSON.stringify({ ok: false, error: `Gemini Vision HTTP ${upstream.status}`, detail: errText.slice(0, 200) }), {
        status: 502, headers: { 'Content-Type': 'application/json' }
      });
    }

    const data = await upstream.json().catch(() => ({}));
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!raw) {
      return new Response(JSON.stringify({ ok: false, error: 'Empty Vision audit response' }), {
        status: 502, headers: { 'Content-Type': 'application/json' }
      });
    }

    const parsed = JSON.parse(raw.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim());
    const allowedStatus = new Set(['healthy', 'degraded', 'destroyed', 'off_topic']);
    const allowedFidelity = new Set(['high', 'partial', 'mismatch']);

    const integrityStatus = allowedStatus.has(parsed.integrityStatus) ? parsed.integrityStatus : 'healthy';
    const promptFidelity = allowedFidelity.has(parsed.promptFidelity) ? parsed.promptFidelity : 'partial';
    const sitePreservationPct = Math.max(0, Math.min(100, Math.round(Number(parsed.sitePreservationPct) || 0)));

    // Clamp each section score to [0, section.maxPts]
    let clamped = sections.map((sec, idx) => {
      const rawVal = Array.isArray(parsed.sectionScores) ? Number(parsed.sectionScores[idx]) : 0;
      const val = Number.isFinite(rawVal) ? Math.round(rawVal) : 0;
      return Math.max(0, Math.min(Number(sec.maxPts) || 0, val));
    });

    // Server-side hard ceilings so destroyed / off-topic images can NEVER slip past
    const hardCap = integrityStatus === 'destroyed' ? 15
      : integrityStatus === 'off_topic' ? 20
      : null;

    let totalScore = clamped.reduce((a, b) => a + b, 0);
    if (hardCap !== null && totalScore > hardCap) {
      const scale = hardCap / Math.max(1, totalScore);
      clamped = clamped.map((v) => Math.floor(v * scale));
      totalScore = clamped.reduce((a, b) => a + b, 0);
    }

    // Apply any explicit matched calibration rule cap if stricter
    const matchedRuleIds = Array.isArray(parsed.matchedRuleIds)
      ? parsed.matchedRuleIds.map((x) => String(x).slice(0, 60)).slice(0, 8)
      : [];
    for (const rid of matchedRuleIds) {
      const r = calibrationRules.find((rule) => rule.id === rid);
      const cap = r && Number.isFinite(Number(r.targetCap)) ? Number(r.targetCap) : null;
      if (cap !== null && cap >= 0 && totalScore > cap) {
        const scale = cap / Math.max(1, totalScore);
        clamped = clamped.map((v) => Math.floor(v * scale));
        totalScore = clamped.reduce((a, b) => a + b, 0);
      }
    }

    return new Response(JSON.stringify({
      ok: true,
      integrityStatus,
      sitePreservationPct,
      promptFidelity,
      sectionScores: clamped,
      totalScore,
      auditSummary: String(parsed.auditSummary || 'Visual SITES v2 audit complete.').slice(0, 360),
      redFlags: Array.isArray(parsed.redFlags) ? parsed.redFlags.map((x) => String(x).slice(0, 160)).slice(0, 6) : [],
      matchedRuleIds
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || 'Audit failed' }), {
      status: 500, headers: { 'Content-Type': 'application/json' }
    });
  }
};
