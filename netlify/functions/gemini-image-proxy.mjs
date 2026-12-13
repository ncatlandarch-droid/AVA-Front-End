// Netlify Function (v2 Streaming): Server-side Gemini Image & Vision Proxy
// Eliminates ALL client-side Gemini API key exposure while supporting 30-60s image generation
// via Web ReadableStream keep-alive chunks (Netlify streaming limit: 60s, 20 MB response).

const ALLOWED_MODELS = new Set([
  'gemini-3.1-flash-image',
  'gemini-3-pro-image',
  'gemini-2.5-flash-image',
  'gemini-2.5-flash',
  'gemini-2.0-flash'
]);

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
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }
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

  const key = Netlify.env.get('GEMINI_API_KEY');
  if (!key) {
    return new Response(JSON.stringify({ ok: false, error: 'Server Gemini key not configured' }), {
      status: 500, headers: { 'Content-Type': 'application/json' }
    });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid JSON request body' }), {
      status: 400, headers: { 'Content-Type': 'application/json' }
    });
  }

  const model = String(body?.model || 'gemini-3.1-flash-image').trim();
  if (!ALLOWED_MODELS.has(model)) {
    return new Response(JSON.stringify({ ok: false, error: `Unsupported model: ${model}` }), {
      status: 400, headers: { 'Content-Type': 'application/json' }
    });
  }

  const payload = body?.payload;
  if (!payload || typeof payload !== 'object') {
    return new Response(JSON.stringify({ ok: false, error: 'Missing payload' }), {
      status: 400, headers: { 'Content-Type': 'application/json' }
    });
  }

  // Budget & safety guardrail: refuse obvious graphic violence/gore/explicit abuse before burning Gemini API quota
  const userTexts = (payload?.contents || [])
    .flatMap((c) => (c?.parts || []).map((p) => (typeof p?.text === 'string' ? p.text : '')))
    .join('\n');
  if (/\b(pool of blood|fountain of blood|chunks of raw meat|gore|dismember|behead|swastika|pornograph|explicit nude)\b/i.test(userTexts)) {
    return new Response(JSON.stringify({
      ok: false,
      error: 'AVA is a campus landscape architecture studio and cannot generate graphic, violent, or explicit imagery.'
    }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  }

  // Open ReadableStream immediately (<50ms TTFB) so Netlify keeps the connection open up to 60s.
  // Leading ASCII spaces are ignored by JSON.parse() on the client.
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      controller.enqueue(encoder.encode(' '));
      const keepAlive = setInterval(() => {
        try { controller.enqueue(encoder.encode(' ')); } catch (_) {}
      }, 4000);

      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
        const upstream = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(56000)
        });
        const data = await upstream.json().catch(() => ({}));
        if (!upstream.ok) {
          const msg = data?.error?.message || `Gemini HTTP ${upstream.status}`;
          controller.enqueue(encoder.encode(JSON.stringify({ ok: false, status: upstream.status, error: msg })));
        } else {
          controller.enqueue(encoder.encode(JSON.stringify({ ok: true, status: 200, data })));
        }
      } catch (err) {
        controller.enqueue(encoder.encode(JSON.stringify({ ok: false, status: 504, error: err?.message || 'Upstream timeout' })));
      } finally {
        clearInterval(keepAlive);
        try { controller.close(); } catch (_) {}
      }
    }
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate'
    }
  });
};
