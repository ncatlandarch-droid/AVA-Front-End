// Netlify Function (v2): Server-side AI Moderation & Cultural Sentiment Triage
// Evaluates submitted AVA prompts in <1s using Gemini 2.5 Flash (server-side key only).
// Tags every submission cleanly for William's Admin Review Queue & IRB Research Archive.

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

const HARD_FLAG_PATTERNS = [
  /\b(pool of blood|fountain of blood|raw meat|gore|dismember|corpse|behead|swastika|nazi|terroris|bombing|shoot up|porn|nude|naked|genital)\b/i
];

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

  const promptText = String(body?.prompt || '').trim().slice(0, 2000);
  const siteId = String(body?.siteId || '').trim().slice(0, 80);

  // Instant deterministic pre-screen for explicit gore/hate/NSFW
  if (HARD_FLAG_PATTERNS.some((rx) => rx.test(promptText))) {
    return new Response(JSON.stringify({
      ok: true,
      aiVerdict: 'flag_inappropriate',
      aiCategory: 'graphic_inappropriate',
      aiNotes: 'Auto-flagged for graphic, violent, or inappropriate content; routed to private cultural research archive.'
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }

  const key = Netlify.env.get('GEMINI_API_KEY');
  if (!key || !promptText) {
    return new Response(JSON.stringify({
      ok: true,
      aiVerdict: 'needs_review',
      aiCategory: 'pending_manual',
      aiNotes: 'Queued for studio admin review.'
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }

  const classifierPrompt = `You are a content moderator and academic research tagger for AVA, a university landscape architecture public participation platform (NC A&T State University).
Classify the following user design submission for site "${siteId || 'campus'}":

USER PROMPT: """${promptText}"""

Return ONLY valid JSON with these exact 3 fields:
{
  "aiVerdict": "recommended_approve" | "needs_review" | "flag_inappropriate",
  "aiCategory": "landscape_design" | "playful_novelty" | "meme_troll" | "off_topic_troll" | "graphic_inappropriate",
  "aiNotes": "One concise sentence (<=140 chars) explaining why for the faculty researcher."
}

Rules:
- "recommended_approve" + "landscape_design": Genuine landscape, architecture, seating, plants, shade, recreation, sustainability, or student campus space ideas (even casual ones like pickleball, outdoor gym, Japanese garden, pavilion).
- "needs_review" + "playful_novelty": Harmless imaginative/whimsical ideas (e.g. luxury gold, theme garden) that faculty should check before publishing.
- "flag_inappropriate" + "meme_troll" / "off_topic_troll" / "graphic_inappropriate": Internet memes (Minecraft, SpongeBob, dinosaurs/lasers, quarks), political/military trolling, mud/hogs jokes, hate speech, sexual content, or gore/blood.`;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`;
    const upstream = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: classifierPrompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
      }),
      signal: AbortSignal.timeout(9000)
    });
    const data = await upstream.json().catch(() => ({}));
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = JSON.parse(raw);
    const allowedVerdicts = new Set(['recommended_approve', 'needs_review', 'flag_inappropriate']);
    const allowedCats = new Set(['landscape_design', 'playful_novelty', 'meme_troll', 'off_topic_troll', 'graphic_inappropriate']);
    return new Response(JSON.stringify({
      ok: true,
      aiVerdict: allowedVerdicts.has(parsed.aiVerdict) ? parsed.aiVerdict : 'needs_review',
      aiCategory: allowedCats.has(parsed.aiCategory) ? parsed.aiCategory : 'pending_manual',
      aiNotes: String(parsed.aiNotes || 'Reviewed by AVA AI triage.').slice(0, 180)
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (_) {
    return new Response(JSON.stringify({
      ok: true,
      aiVerdict: 'needs_review',
      aiCategory: 'pending_manual',
      aiNotes: 'AI triage unavailable; safely queued for admin review.'
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
};
